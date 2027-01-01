/**
 * Pure geometry, camera math, and motion-safe teleprompter controller for the mushaf's reading focus mode.
 * Kept DOM- and WebGL-free so every edge case (opening pages, continuous vertical page flow,
 * text-fill border cropping, velocity-capped Soft scroll, Gentle scroll, and Still mode) can be
 * verified deterministically in unit tests.
 */

import { PH, PW, type Layout, type Word } from "./page";

export type ViewMode = "focus" | "book";

export const ZOOM_STOPS = [0.6, 0.75, 0.9, 1.0, 1.15, 1.3, 1.5, 1.75, 2.0, 2.25, 2.5] as const;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;

/**
 * Three motion-sickness-safe reading movement styles:
 * - `soft`: true teleprompter scroll — slow, velocity-capped continuous glide that tracks reading pace across each line.
 * - `gentle`: smooth, bounce-free, velocity-capped slide between lines when you reach the next line.
 * - `still`: stationary page — zero scroll motion; only the active-line highlight moves.
 */
export const FOCUS_MOTION_MODES = ["soft", "gentle", "still"] as const;
export type FocusMotionMode = (typeof FOCUS_MOTION_MODES)[number];

export const SCROLL_SPEEDS = ["slow", "medium", "fast"] as const;
export type ScrollSpeed = (typeof SCROLL_SPEEDS)[number];

/** Maps current or legacy saved movement-style names onto a valid FocusMotionMode. */
export function normalizeFocusMotionMode(raw: string | null | undefined): FocusMotionMode {
  if (raw === "still" || raw === "jump" || raw === "quick") return "still";
  if (raw === "soft" || raw === "flow" || raw === "scroll") return "soft";
  if (raw === "gentle" || raw === "glide") return "gentle";
  return "soft";
}

export function normalizeScrollSpeed(raw: string | null | undefined): ScrollSpeed {
  if (raw === "slow" || raw === "medium" || raw === "fast") return raw;
  return "medium";
}

/** Cycles through focus movement styles. */
export function stepFocusMotionMode(current: FocusMotionMode): FocusMotionMode {
  const index = FOCUS_MOTION_MODES.indexOf(current);
  return FOCUS_MOTION_MODES[(index + 1) % FOCUS_MOTION_MODES.length];
}

/** Vertical distance between consecutive stacked pages in UV units (cropped vs full-border). */
export const STACK_STEP_CROPPED = 0.84;
export const STACK_STEP_FULL = 1.02;

export function pageStackStepUv(cropBorders: boolean): number {
  return cropBorders ? STACK_STEP_CROPPED : STACK_STEP_FULL;
}

export interface FocusVisualState {
  top: number;
  bot: number;
  feather: number;
  lineMid: number;
  lineHalf: number;
  ty: number;
}

interface SpringScalar {
  pos: number;
  vel: number;
}

/**
 * Exact analytical critically-damped spring with an optional max-velocity cap.
 * Guarantees smooth C1 velocity continuity across changing targets, zero overshoot, and zero sudden lunges
 * even on multi-line skips.
 */
function stepCriticallyDamped(
  s: SpringScalar,
  target: number,
  dtSec: number,
  omega: number,
  maxVel?: number,
): SpringScalar {
  if (dtSec <= 0) return s;
  const x = s.pos - target;
  const exp = Math.exp(-omega * dtSec);
  const a = x;
  const b = s.vel + omega * x;
  let nextPos = target + (a + b * dtSec) * exp;
  let nextVel = (b - omega * (a + b * dtSec)) * exp;

  if (maxVel !== undefined && maxVel > 0) {
    const maxStep = maxVel * dtSec;
    const delta = nextPos - s.pos;
    if (Math.abs(delta) > maxStep) {
      nextPos = s.pos + Math.sign(delta) * maxStep;
      nextVel = Math.sign(delta) * maxVel;
    } else if (Math.abs(nextVel) > maxVel) {
      nextVel = Math.sign(nextVel) * maxVel;
    }
  }

  return { pos: nextPos, vel: nextVel };
}

/** Spring frequency (rad/s) and max cruise speed (UV/sec) per mode & user speed setting. */
const MOTION_TUNING: Record<"soft" | "gentle", Record<ScrollSpeed, { omega: number; maxUvPerSec: number }>> = {
  soft: {
    slow: { omega: 1.35, maxUvPerSec: 0.055 },
    medium: { omega: 2.0, maxUvPerSec: 0.085 },
    fast: { omega: 2.9, maxUvPerSec: 0.13 },
  },
  gentle: {
    slow: { omega: 1.9, maxUvPerSec: 0.095 },
    medium: { omega: 2.7, maxUvPerSec: 0.145 },
    fast: { omega: 3.8, maxUvPerSec: 0.22 },
  },
};

/**
 * Estimates a smooth, jitter-free progress value in [0, 1] across the current line for Soft scroll.
 * Instead of stair-stepping abruptly on each word event, it filters detected word progress gently so
 * the teleprompter drifts steadily without twitching backward or lunging forward.
 */
export class SoftScrollPacer {
  private progress = 0;
  private page = 0;
  private line = -1;

  reset() {
    this.progress = 0;
    this.page = 0;
    this.line = -1;
  }

  step(page: number, lineIndex: number, rawWordProgress: number, dtMs: number, active: boolean): number {
    if (!active) {
      this.page = page;
      this.line = lineIndex;
      this.progress = 0;
      return 0;
    }
    if (this.page !== page || this.line !== lineIndex) {
      this.page = page;
      this.line = lineIndex;
      this.progress = clamp(rawWordProgress, 0, 1);
      return this.progress;
    }
    const target = clamp(rawWordProgress, 0, 1);
    const dtSec = Math.max(0, dtMs) / 1000;
    // Only drift smoothly toward target (~1.4s time constant) so discrete word ticks become a silky continuous glide.
    const k = 1 - Math.exp(-dtSec / 1.4);
    this.progress += (target - this.progress) * k;
    return this.progress;
  }
}

/**
 * Returns the reciter's normalized word position [0, 1] along `lineIndex`.
 */
export function lineWordProgress(lay: Layout | null, lineIndex: number, wordKey: string | null): number {
  if (!lay || !wordKey) return 0;
  const line = lay.lines[lineIndex];
  if (!line || line.words.length <= 1) return 0;
  const idx = line.words.findIndex((w) => w.k === wordKey);
  if (idx < 0) return 0;
  return clamp(idx / (line.words.length - 1), 0, 1);
}

/**
 * Dedicated motion-safe line-to-line controller, independent of zoom/tilt camera smoothing.
 * Supports seamless vertical coordinate shifts (`shiftPage`) when scrolling continuously across page boundaries.
 */
export class FocusMotionController {
  private top: SpringScalar | null = null;
  private bot: SpringScalar | null = null;
  private feather: SpringScalar | null = null;
  private lineMid: SpringScalar | null = null;
  private lineHalf: SpringScalar | null = null;
  private ty: SpringScalar | null = null;
  private page = 0;

  reset() {
    this.top = this.bot = this.feather = this.lineMid = this.lineHalf = this.ty = null;
    this.page = 0;
  }

  /**
   * Shifts internal positions seamlessly when moving from page `p` to `p + dir` in continuous vertical flow,
   * preserving velocity with zero jump across the page boundary.
   */
  shiftPage(newPage: number, deltaUv: number, deltaWorldY: number) {
    this.page = newPage;
    if (this.top) this.top.pos += deltaUv;
    if (this.bot) this.bot.pos += deltaUv;
    if (this.lineMid) this.lineMid.pos += deltaUv;
    if (this.ty) this.ty.pos += deltaWorldY;
  }

  step(
    page: number,
    nextTarget: FocusVisualState,
    dtMs: number,
    mode: FocusMotionMode,
    reducedMotion: boolean,
    speed: ScrollSpeed = "medium",
    pageWorldHeight = 600,
  ): { state: FocusVisualState; moving: boolean } {
    const safeDtSec = Math.max(0, dtMs) / 1000;

    // First frame, non-contiguous page jump, Still mode, or reduced-motion: settle immediately with zero scroll motion.
    if (
      !this.top ||
      !this.bot ||
      !this.feather ||
      !this.lineMid ||
      !this.lineHalf ||
      !this.ty ||
      this.page !== page ||
      mode === "still" ||
      reducedMotion
    ) {
      this.page = page;
      this.top = { pos: nextTarget.top, vel: 0 };
      this.bot = { pos: nextTarget.bot, vel: 0 };
      this.feather = { pos: nextTarget.feather, vel: 0 };
      this.lineMid = { pos: nextTarget.lineMid, vel: 0 };
      this.lineHalf = { pos: nextTarget.lineHalf, vel: 0 };
      this.ty = { pos: nextTarget.ty, vel: 0 };
      return { state: { ...nextTarget }, moving: false };
    }

    const tune = MOTION_TUNING[mode][speed];
    const maxUv = tune.maxUvPerSec;
    const maxWorldY = tune.maxUvPerSec * Math.max(200, pageWorldHeight);

    this.top = stepCriticallyDamped(this.top, nextTarget.top, safeDtSec, tune.omega, maxUv);
    this.bot = stepCriticallyDamped(this.bot, nextTarget.bot, safeDtSec, tune.omega, maxUv);
    this.feather = stepCriticallyDamped(this.feather, nextTarget.feather, safeDtSec, tune.omega);
    this.lineMid = stepCriticallyDamped(this.lineMid, nextTarget.lineMid, safeDtSec, tune.omega * 1.35, maxUv * 1.5);
    this.lineHalf = stepCriticallyDamped(this.lineHalf, nextTarget.lineHalf, safeDtSec, tune.omega);
    this.ty = stepCriticallyDamped(this.ty, nextTarget.ty, safeDtSec, tune.omega, maxWorldY);

    const dist = Math.max(
      Math.abs(this.top.pos - nextTarget.top),
      Math.abs(this.bot.pos - nextTarget.bot),
      Math.abs(this.lineMid.pos - nextTarget.lineMid),
      Math.abs(this.ty.pos - nextTarget.ty) / 1000,
    );
    const velMag = Math.max(
      Math.abs(this.top.vel),
      Math.abs(this.bot.vel),
      Math.abs(this.ty.vel) / 1000,
    );
    const moving = dist > 0.00035 || velMag > 0.0008;
    if (!moving) {
      this.top = { pos: nextTarget.top, vel: 0 };
      this.bot = { pos: nextTarget.bot, vel: 0 };
      this.feather = { pos: nextTarget.feather, vel: 0 };
      this.lineMid = { pos: nextTarget.lineMid, vel: 0 };
      this.lineHalf = { pos: nextTarget.lineHalf, vel: 0 };
      this.ty = { pos: nextTarget.ty, vel: 0 };
    }

    return {
      state: {
        top: this.top.pos,
        bot: this.bot.pos,
        feather: this.feather.pos,
        lineMid: this.lineMid.pos,
        lineHalf: this.lineHalf.pos,
        ty: this.ty.pos,
      },
      moving,
    };
  }
}

/** How many lines the focus view can show at once (odd, so one line stays centered). */
export const VISIBLE_LINE_OPTIONS = [3, 5, 7] as const;
export type VisibleLines = (typeof VISIBLE_LINE_OPTIONS)[number];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Snap an arbitrary count onto the supported line-window options. */
export function normalizeVisibleLines(v: number): VisibleLines {
  if (!Number.isFinite(v)) return 3;
  return VISIBLE_LINE_OPTIONS.reduce((best, opt) => (Math.abs(opt - v) < Math.abs(best - v) ? opt : best), VISIBLE_LINE_OPTIONS[0]);
}

/** Cycles the visible-line count through 3 → 5 → 7 → 3. */
export function stepVisibleLines(current: number, dir: 1 | -1 = 1): VisibleLines {
  const opts = VISIBLE_LINE_OPTIONS;
  const i = Math.round(current);
  const idx = opts.indexOf(i as VisibleLines);
  if (idx >= 0) return opts[(idx + dir + opts.length) % opts.length];
  if (dir > 0) return opts.find((o) => o > current) ?? opts[0];
  return [...opts].reverse().find((o) => o < current) ?? opts[opts.length - 1];
}

/** Adds opening context to a 3-line preference without changing the saved preference. */
export function focusVisibleLines(lay: Layout | null, rawLineIndex: number, preferredLines: number = 3): VisibleLines {
  const preferred = normalizeVisibleLines(preferredLines);
  if (!lay?.lines.length) return preferred;

  const i = clamp(Math.round(rawLineIndex), 0, lay.lines.length - 1);
  if (hasUpcomingSurah(lay, i)) return 7;
  if (preferred !== 3) return preferred;
  if (i <= 1) return 5;

  let opening = -1;
  for (let j = i; j >= 0; j--) {
    if (lay.lines[j].kind === "sura" || lay.lines[j].kind === "basmala") {
      opening = j;
      break;
    }
  }
  if (opening < 0) return preferred;

  const firstText = lay.lines.findIndex((line, index) => index > opening && line.kind === "text");
  return firstText >= 0 && i <= firstText + 1 ? 5 : preferred;
}

/** A new surah, its basmala (when present), and its first text line are just below the focused line. */
export function hasUpcomingSurah(lay: Layout | null, rawLineIndex: number): boolean {
  if (!lay?.lines.length) return false;
  const i = clamp(Math.round(rawLineIndex), 0, lay.lines.length - 1);
  const surahLine = lay.lines.findIndex((line, index) => index > i && index <= i + 3 && line.kind === "sura");
  if (surahLine < 0) return false;
  const firstText = lay.lines.findIndex((line, index) => index > surahLine && line.kind === "text");
  return firstText >= 0 && firstText <= surahLine + 2;
}

export interface FocusBand {
  /** Index of the focused line in lay.lines. */
  lineIndex: number;
  /** Vertical center of the focused line in page units (0..PH). */
  curMid: number;
  /** Pitch between consecutive lines in page units. */
  pitch: number;
  /** Top and bottom of the full-clarity band in page units (may extend past 0..PH in continuous page flow). */
  top: number;
  bot: number;
  /** Feather width outside [top, bot] in page units. */
  feather: number;
  /** Half-height of the active line highlight in page units. */
  lineHalf: number;
  /** Normalized UV coordinates for the WebGL shader (may extend past 0..1 in continuous page flow). */
  uvTop: number;
  uvBot: number;
  uvFeather: number;
  uvLineMid: number;
  uvLineHalf: number;
}

/** First readable line on a page (skips leading surah cartouche/basmala when text follows). */
export function defaultLineIndex(lay: Layout | null): number {
  if (!lay || !lay.lines.length) return 0;
  const firstText = lay.lines.findIndex((l) => l.kind === "text");
  return firstText >= 0 ? firstText : 0;
}

/**
 * Resolves which line on `lay` should be focused:
 * 1. The line containing `wordKey` (active recitation cursor), if on this page.
 * 2. The line containing the first word of `ayahKey` (just-locked ayah), if on this page.
 * 3. `fallbackIndex`, clamped to the page's lines.
 */
export function findLineIndex(
  lay: Layout | null,
  wordKey: string | null,
  ayahKey: string | null,
  fallbackIndex: number,
): number {
  if (!lay || !lay.lines.length) return 0;
  const matchWord = wordKey ? lay.words.get(wordKey) : undefined;
  if (matchWord) {
    const idx = lay.lines.findIndex((l) => l.words.some((w) => w.k === matchWord.k));
    if (idx >= 0) return idx;
    let best = 0;
    let bestDist = Infinity;
    lay.lines.forEach((l, i) => {
      const d = Math.abs(l.y - matchWord.y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    return best;
  }
  if (ayahKey) {
    const idx = lay.lines.findIndex((l) => l.words.some((w) => w.a === ayahKey));
    if (idx >= 0) return idx;
  }
  return clamp(Math.round(fallbackIndex), 0, lay.lines.length - 1);
}

/**
 * Computes the focus window in page units and UVs.
 * - When `continuousPages` is true, the window stays centered on the active line even at page edges so the
 *   stacked previous/next page's lines appear seamlessly above or below.
 * - Optional `softProgress` in [0, 1] gently drifts the window center forward by up to 0.78 line pitches as
 *   you recite across the line in Soft scroll mode, creating a continuous teleprompter glide.
 */
export function computeFocusBand(
  lay: Layout | null,
  rawLineIndex: number,
  visibleLines: number = 3,
  lookAhead = false,
  continuousPages = false,
  softProgress = 0,
): FocusBand {
  const opening = lay?.opening ?? false;
  const slot = opening ? (1110 - 470) / 8 : (1328 - 142) / 15;
  const want = Math.max(1, Math.round(Number.isFinite(visibleLines) ? visibleLines : 3));

  if (!lay || !lay.lines.length) {
    const curMid = (opening ? 470 : 142) + slot * 0.5;
    const top = Math.max(0, curMid - slot * 0.52);
    const bot = Math.min(PH, curMid + slot * (want - 0.48));
    const feather = slot * 0.36;
    const lineHalf = slot * 0.48;
    return {
      lineIndex: 0,
      curMid,
      pitch: slot,
      top,
      bot,
      feather,
      lineHalf,
      uvTop: top / PH,
      uvBot: bot / PH,
      uvFeather: feather / PH,
      uvLineMid: curMid / PH,
      uvLineHalf: lineHalf / PH,
    };
  }

  const n = lay.lines.length;
  const i = clamp(Math.round(rawLineIndex), 0, n - 1);
  const lineMid = (idx: number) => {
    const ln = lay.lines[idx];
    return ln.span ? (ln.span[0] + ln.span[1]) / 2 : ln.y - lay.f * 0.14;
  };
  const pitch = n > 1 ? Math.max(slot * 0.75, Math.abs(lineMid(1) - lineMid(0))) : slot;
  const curMid = lineMid(i);
  const feather = pitch * 0.78;
  const lineHalf = pitch * 0.46;
  const driftOffset = clamp(softProgress, 0, 1) * pitch * 0.78;

  if (continuousPages && !opening && !lookAhead) {
    const halfSpan = (Math.max(1, want) * 0.5 - 0.06) * pitch;
    const windowCenter = curMid + driftOffset;
    const top = windowCenter - halfSpan;
    const bot = windowCenter + halfSpan;
    return {
      lineIndex: i,
      curMid,
      pitch,
      top,
      bot,
      feather,
      lineHalf,
      uvTop: top / PH,
      uvBot: bot / PH,
      uvFeather: feather / PH,
      uvLineMid: curMid / PH,
      uvLineHalf: lineHalf / PH,
    };
  }

  const count = Math.min(n, Math.max(1, want));
  const half = Math.floor(count / 2);
  const topIdx = clamp(lookAhead ? i - 1 : i - half, 0, n - count);
  const botIdx = Math.min(n - 1, topIdx + count - 1);

  const topPad = topIdx === 0 ? 0.48 : 0.42;
  const botPad = botIdx === n - 1 ? 0.48 : 0.44;
  let top = Math.max(0, lineMid(topIdx) - pitch * topPad);
  let bot = Math.min(PH, lineMid(botIdx) + pitch * botPad);
  if (driftOffset > 0 && botIdx < n - 1) {
    top = Math.min(PH - pitch, top + driftOffset);
    bot = Math.min(PH, bot + driftOffset);
  }

  return {
    lineIndex: i,
    curMid,
    pitch,
    top,
    bot,
    feather,
    lineHalf,
    uvTop: top / PH,
    uvBot: bot / PH,
    uvFeather: feather / PH,
    uvLineMid: curMid / PH,
    uvLineHalf: lineHalf / PH,
  };
}

export interface FocusCameraInput {
  W: number;
  H: number;
  pw: number;
  ph: number;
  side: "r" | "l";
  band: FocusBand;
  userZoom: number;
  pageScale?: number;
  textOnly?: boolean;
  word?: Word | null;
  manualPanX?: number;
}

export interface FocusCameraResult {
  baseZoom: number;
  zoom: number;
  tx: number;
  ty: number;
  maxPanX: number;
}

export function computeFocusCamera(input: FocusCameraInput): FocusCameraResult {
  const { W, H, pw, ph, side, band } = input;
  const userZoom = clamp(input.userZoom, MIN_ZOOM, MAX_ZOOM);
  const pageScale = clamp(input.pageScale ?? 1, 0.6, 1.25);

  const safeW = Math.max(120, W - 24);
  const safeH = Math.max(120, H - 56);
  const bandSpan = band.bot - band.top;
  const heightFrac = input.textOnly
    ? (bandSpan + band.pitch * 0.35) / PH
    : Math.max(band.pitch * 3.85, bandSpan + band.pitch * 0.6 + band.feather * 2) / PH;
  const zW = safeW / (pw * (input.textOnly ? 0.776 : 1));
  const zH = safeH / (ph * heightFrac);
  const baseZoom = Math.max(1, Math.min(zW, zH));
  const zoom = baseZoom * userZoom * pageScale;

  const pageCenterX = side === "r" ? pw / 2 : -pw / 2;
  const visW = W / zoom;
  const maxPanX = Math.max(0, (pw - visW) / 2);

  let tx = pageCenterX;
  if (maxPanX > 0.5 && input.manualPanX !== undefined) {
    tx = clamp(pageCenterX + input.manualPanX, pageCenterX - maxPanX, pageCenterX + maxPanX);
  }

  const windowMid = (band.top + band.bot) / 2;
  const ty = ph / 2 - (windowMid / PH) * ph;

  return { baseZoom, zoom, tx, ty, maxPanX };
}

export function stepZoomLevel(current: number, dir: 1 | -1): number {
  const eps = 0.015;
  if (dir > 0) {
    for (const s of ZOOM_STOPS) if (s > current + eps) return s;
    return MAX_ZOOM;
  }
  for (let i = ZOOM_STOPS.length - 1; i >= 0; i--) {
    if (ZOOM_STOPS[i] < current - eps) return ZOOM_STOPS[i];
  }
  return MIN_ZOOM;
}

export function computeTextureScale(
  pw: number,
  dpr: number,
  effectiveZoom: number,
  maxTextureSize: number,
): { scale: number; cacheCap: number } {
  const gpuMax = Math.max(1.3, (Math.max(2048, maxTextureSize) - 64) / PH);
  const hardMax = Math.min(gpuMax, 3.6);
  const raw = (pw * dpr * 1.1 * effectiveZoom) / PW;
  const scale = Math.round(clamp(raw, 0.5, hardMax) * 10) / 10;
  const cacheCap = scale > 2.6 ? 5 : scale > 1.8 ? 8 : 16;
  return { scale, cacheCap };
}

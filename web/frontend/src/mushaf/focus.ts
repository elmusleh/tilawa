/**
 * Pure geometry, camera math, and motion-safe line controller for the mushaf's reading focus mode.
 * Kept DOM- and WebGL-free so every edge case (opening pages, continuous vertical page flow,
 * text-fill border cropping, critically-damped gentle scroll, and stationary still mode) can be
 * verified deterministically in unit tests.
 */

import { PH, PW, type Layout, type Word } from "./page";

export type ViewMode = "focus" | "book";

export const ZOOM_STOPS = [0.6, 0.75, 0.9, 1.0, 1.15, 1.3, 1.5, 1.75, 2.0, 2.25, 2.5] as const;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;

/**
 * Two motion-sickness-safe reading movement styles:
 * - `gentle`: critically-damped teleprompter scroll (continuous velocity, zero bounce, zero sudden jerks).
 * - `still`: stationary page — only the active-line highlight moves; the page shifts only when a line leaves the window.
 */
export const FOCUS_MOTION_MODES = ["gentle", "still"] as const;
export type FocusMotionMode = (typeof FOCUS_MOTION_MODES)[number];

/** Maps current or legacy saved movement-style names onto a valid FocusMotionMode. */
export function normalizeFocusMotionMode(raw: string | null | undefined): FocusMotionMode {
  if (raw === "still" || raw === "jump" || raw === "quick") return "still";
  return "gentle";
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
 * Exact analytical critically-damped spring step.
 * Guarantees smooth C1 velocity continuity across changing targets with zero overshoot and zero sudden snaps.
 */
function stepCriticallyDamped(s: SpringScalar, target: number, dtSec: number, omega: number): SpringScalar {
  if (dtSec <= 0) return s;
  const x = s.pos - target;
  const exp = Math.exp(-omega * dtSec);
  const a = x;
  const b = s.vel + omega * x;
  const nextPos = target + (a + b * dtSec) * exp;
  const nextVel = (b - omega * (a + b * dtSec)) * exp;
  return { pos: nextPos, vel: nextVel };
}

const GENTLE_OMEGA = 4.4; // smooth ~0.9s critically-damped settle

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
   * so there is zero jump or velocity break across the page boundary.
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
  ): { state: FocusVisualState; moving: boolean } {
    const safeDtSec = Math.max(0, dtMs) / 1000;

    // First frame, non-contiguous page jump, Still mode, or reduced-motion: settle immediately with zero scroll motion.
    if (!this.top || !this.bot || !this.feather || !this.lineMid || !this.lineHalf || !this.ty || this.page !== page || mode === "still" || reducedMotion) {
      this.page = page;
      this.top = { pos: nextTarget.top, vel: 0 };
      this.bot = { pos: nextTarget.bot, vel: 0 };
      this.feather = { pos: nextTarget.feather, vel: 0 };
      this.lineMid = { pos: nextTarget.lineMid, vel: 0 };
      this.lineHalf = { pos: nextTarget.lineHalf, vel: 0 };
      this.ty = { pos: nextTarget.ty, vel: 0 };
      return { state: { ...nextTarget }, moving: false };
    }

    this.top = stepCriticallyDamped(this.top, nextTarget.top, safeDtSec, GENTLE_OMEGA);
    this.bot = stepCriticallyDamped(this.bot, nextTarget.bot, safeDtSec, GENTLE_OMEGA);
    this.feather = stepCriticallyDamped(this.feather, nextTarget.feather, safeDtSec, GENTLE_OMEGA);
    this.lineMid = stepCriticallyDamped(this.lineMid, nextTarget.lineMid, safeDtSec, GENTLE_OMEGA * 1.25);
    this.lineHalf = stepCriticallyDamped(this.lineHalf, nextTarget.lineHalf, safeDtSec, GENTLE_OMEGA);
    this.ty = stepCriticallyDamped(this.ty, nextTarget.ty, safeDtSec, GENTLE_OMEGA);

    const dist = Math.max(
      Math.abs(this.top.pos - nextTarget.top),
      Math.abs(this.bot.pos - nextTarget.bot),
      Math.abs(this.lineMid.pos - nextTarget.lineMid),
      Math.abs(this.ty.pos - nextTarget.ty) / 1000,
    );
    const speed = Math.max(
      Math.abs(this.top.vel),
      Math.abs(this.bot.vel),
      Math.abs(this.ty.vel) / 1000,
    );
    const moving = dist > 0.0004 || speed > 0.001;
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
 * When `continuousPages` is true (default in Focus mode for non-opening pages), the window stays centered on
 * the current line even at the top or bottom of a page, allowing the stacked previous/next page's lines to
 * appear seamlessly above or below.
 */
export function computeFocusBand(
  lay: Layout | null,
  rawLineIndex: number,
  visibleLines: number = 3,
  lookAhead = false,
  continuousPages = false,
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

  // Continuous vertical page stack (PDF-style): keep the window centered on the active line so the
  // previous page's ending or next page's opening is visible right across the page boundary.
  if (continuousPages && !opening && !lookAhead) {
    const halfSpan = (Math.max(1, want) * 0.5 - 0.06) * pitch;
    const top = curMid - halfSpan;
    const bot = curMid + halfSpan;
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
  const top = Math.max(0, lineMid(topIdx) - pitch * topPad);
  const bot = Math.min(PH, lineMid(botIdx) + pitch * botPad);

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
  /** Optional scale applied after fitting; below 1 leaves more breathing room around the page. */
  pageScale?: number;
  /** Fit the clear reading band and text block, cropping decorative frame borders and outer white space. */
  textOnly?: boolean;
  /** Current recited word (ignored for horizontal panning so zoom stays anchored to the page). */
  word?: Word | null;
  /** Optional manual horizontal pan offset in world units (when user drags horizontally while zoomed). */
  manualPanX?: number;
}

export interface FocusCameraResult {
  /** Base 100% zoom that fits the visible band cleanly in the stage. */
  baseZoom: number;
  /** Final camera zoom (baseZoom * userZoom * pageScale). */
  zoom: number;
  /** Camera world X target (anchored to page center + user manualPanX). */
  tx: number;
  /** Camera world Y target (centers visible line window vertically). */
  ty: number;
  /** Maximum horizontal pan range (world units) beyond page center when zoomed past page width. */
  maxPanX: number;
}

/**
 * Computes camera zoom and position for focus mode.
 * With `textOnly` (default), fits the Quran text block width (77.6% of page width) so decorative borders
 * and empty side margins are cropped cleanly to maximize readable text.
 * Zoom is always anchored to the page center (never auto-panning to the spoken word).
 */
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

/** Steps userZoom to the next/previous discrete stop. */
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

/**
 * Computes the page canvas texture scale (`pixels per page unit`) needed for razor-sharp typography
 * at the active zoom level, bounded by GPU MAX_TEXTURE_SIZE and memory limits.
 */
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

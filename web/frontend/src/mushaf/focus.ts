/**
 * Pure geometry, camera math, and line-movement controller for the mushaf's reading focus mode and user zoom.
 * Kept DOM- and WebGL-free so every edge case (opening pages, page boundaries, page-anchored zoom,
 * distinct movement styles, and high-DPI texture scaling) can be verified deterministically in unit tests.
 */

import { PH, PW, type Layout, type Word } from "./page";

export type ViewMode = "focus" | "book";

export const ZOOM_STOPS = [0.6, 0.75, 0.9, 1.0, 1.15, 1.3, 1.5, 1.75, 2.0, 2.25, 2.5] as const;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;

export const FOCUS_MOTION_MODES = ["jump", "glide", "flow"] as const;
export type FocusMotionMode = (typeof FOCUS_MOTION_MODES)[number];

/** Maps current or legacy saved movement-style names onto a valid FocusMotionMode. */
export function normalizeFocusMotionMode(raw: string | null | undefined): FocusMotionMode {
  if (raw === "jump" || raw === "quick") return "jump";
  if (raw === "flow" || raw === "scroll") return "flow";
  if (raw === "glide" || raw === "gentle") return "glide";
  return "glide";
}

/** Cycles through focus movement styles. */
export function stepFocusMotionMode(current: FocusMotionMode): FocusMotionMode {
  const index = FOCUS_MOTION_MODES.indexOf(current);
  return FOCUS_MOTION_MODES[(index + 1) % FOCUS_MOTION_MODES.length];
}

/** Smooth cubic ease-in-out curve for Glide / Flow transitions. */
export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

const GLIDE_DURATION_MS = 520;
const FLOW_STEP_DURATION_MS = 1050;
const FLOW_DRIFT_TAU_MS = 700;

export interface FocusVisualState {
  top: number;
  bot: number;
  feather: number;
  lineMid: number;
  lineHalf: number;
  ty: number;
}

/**
 * Dedicated line-to-line movement controller, independent of zoom/tilt camera smoothing.
 * - `jump`: immediate snap to the new line.
 * - `glide`: clear 520ms cubic ease-in-out slide when the target line changes.
 * - `flow`: continuous slow drift following progress across the current line, and gentle 1050ms slide on manual steps.
 */
export class FocusMotionController {
  private current: FocusVisualState | null = null;
  private from: FocusVisualState | null = null;
  private target: FocusVisualState | null = null;
  private page = 0;
  private elapsed = 0;
  private duration = 0;

  reset() {
    this.current = null;
    this.from = null;
    this.target = null;
    this.page = 0;
    this.elapsed = 0;
    this.duration = 0;
  }

  step(
    page: number,
    nextTarget: FocusVisualState,
    dt: number,
    mode: FocusMotionMode,
    reducedMotion: boolean,
    isContinuousDrift = false,
  ): { state: FocusVisualState; moving: boolean } {
    const safeDt = Math.max(0, dt);

    // First frame, page change, instant Jump mode, or reduced-motion: snap cleanly.
    if (!this.current || this.page !== page || mode === "jump" || reducedMotion) {
      this.page = page;
      this.current = { ...nextTarget };
      this.from = { ...nextTarget };
      this.target = { ...nextTarget };
      this.elapsed = 0;
      this.duration = 0;
      return { state: { ...this.current }, moving: false };
    }

    // Flow mode during continuous word-by-word drift: gentle exponential follow without restarting a timed curve.
    if (mode === "flow" && isContinuousDrift) {
      this.target = { ...nextTarget };
      this.duration = 0;
      const k = 1 - Math.exp(-safeDt / FLOW_DRIFT_TAU_MS);
      this.current = lerpVisualState(this.current, nextTarget, k);
      const moving = visualDistance(this.current, nextTarget) > 0.0004;
      if (!moving) this.current = { ...nextTarget };
      return { state: { ...this.current }, moving };
    }

    // Timed ease-in-out slide (Glide = 520ms, Flow manual step = 1050ms).
    if (!this.target || visualDistance(this.target, nextTarget) > 0.0004) {
      this.from = { ...this.current };
      this.target = { ...nextTarget };
      this.elapsed = 0;
      this.duration = mode === "flow" ? FLOW_STEP_DURATION_MS : GLIDE_DURATION_MS;
    }

    if (this.duration > 0 && this.from && this.target) {
      this.elapsed += safeDt;
      const q = clamp(this.elapsed / this.duration, 0, 1);
      const e = easeInOutCubic(q);
      this.current = lerpVisualState(this.from, this.target, e);
      if (q >= 1) {
        this.current = { ...this.target };
        this.duration = 0;
        return { state: { ...this.current }, moving: false };
      }
      return { state: { ...this.current }, moving: true };
    }

    return { state: { ...this.current }, moving: false };
  }
}

function lerpVisualState(a: FocusVisualState, b: FocusVisualState, q: number): FocusVisualState {
  return {
    top: a.top + (b.top - a.top) * q,
    bot: a.bot + (b.bot - a.bot) * q,
    feather: a.feather + (b.feather - a.feather) * q,
    lineMid: a.lineMid + (b.lineMid - a.lineMid) * q,
    lineHalf: a.lineHalf + (b.lineHalf - a.lineHalf) * q,
    ty: a.ty + (b.ty - a.ty) * q,
  };
}

function visualDistance(a: FocusVisualState, b: FocusVisualState): number {
  return Math.max(
    Math.abs(a.top - b.top),
    Math.abs(a.bot - b.bot),
    Math.abs(a.lineMid - b.lineMid),
    Math.abs(a.ty - b.ty) / 1000,
  );
}

/**
 * Returns the reciter's normalized progress [0, 1] along `lineIndex` for continuous Flow drift.
 * Returns 0 if the word isn't on the line or the line has <= 1 word.
 */
export function lineWordProgress(lay: Layout | null, lineIndex: number, wordKey: string | null): number {
  if (!lay || !wordKey) return 0;
  const line = lay.lines[lineIndex];
  if (!line || line.words.length <= 1) return 0;
  const idx = line.words.findIndex((w) => w.k === wordKey);
  if (idx < 0) return 0;
  return clamp(idx / (line.words.length - 1), 0, 1);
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
  /** Top and bottom of the full-clarity band in page units (0..PH). */
  top: number;
  bot: number;
  /** Feather width outside [top, bot] in page units. */
  feather: number;
  /** Half-height of the active line highlight in page units. */
  lineHalf: number;
  /** Normalized UV coordinates (0..1) for the WebGL shader. */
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
 * Optionally accepts `flowAdvance` in [0, 1] to smoothly drift the band toward the next line during Flow mode.
 */
export function computeFocusBand(
  lay: Layout | null,
  rawLineIndex: number,
  visibleLines: number = 3,
  lookAhead = false,
  flowAdvance = 0,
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

  const count = Math.min(n, Math.max(1, want));
  const half = Math.floor(count / 2);
  const topIdx = clamp(lookAhead ? i - 1 : i - half, 0, n - count);
  const botIdx = Math.min(n - 1, topIdx + count - 1);

  const topPad = topIdx === 0 ? 0.48 : 0.42;
  const botPad = botIdx === n - 1 ? 0.48 : 0.44;
  let top = Math.max(0, lineMid(topIdx) - pitch * topPad);
  let bot = Math.min(PH, lineMid(botIdx) + pitch * botPad);

  // In Flow mode, smoothly drift the window toward the next line as the reciter progresses across the current line.
  const drift = clamp(flowAdvance, 0, 1);
  if (drift > 0 && i < n - 1 && botIdx < n - 1) {
    const nextTopIdx = clamp(lookAhead ? i : i + 1 - half, 0, n - count);
    const nextBotIdx = Math.min(n - 1, nextTopIdx + count - 1);
    const nextTop = Math.max(0, lineMid(nextTopIdx) - pitch * (nextTopIdx === 0 ? 0.48 : 0.42));
    const nextBot = Math.min(PH, lineMid(nextBotIdx) + pitch * (nextBotIdx === n - 1 ? 0.48 : 0.44));
    top += (nextTop - top) * drift * 0.85;
    bot += (nextBot - bot) * drift * 0.85;
  }

  const feather = pitch * 0.78;
  const lineHalf = pitch * 0.46;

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
  /** Fit the clear reading band and text block, allowing the soft outside preview and page margins to crop. */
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
 * Zoom is always anchored to the page center (never auto-panning to the spoken word), so the user can zoom
 * past the decorative margins while keeping the start of every line visible. Manual horizontal drags are preserved.
 */
export function computeFocusCamera(input: FocusCameraInput): FocusCameraResult {
  const { W, H, pw, ph, side, band } = input;
  const userZoom = clamp(input.userZoom, MIN_ZOOM, MAX_ZOOM);
  const pageScale = clamp(input.pageScale ?? 1, 0.6, 1.25);

  const safeW = Math.max(120, W - 24);
  const safeH = Math.max(120, H - 56);
  const bandSpan = band.bot - band.top;
  const heightFrac = input.textOnly
    ? (bandSpan + band.pitch * 0.3) / PH
    : Math.max(band.pitch * 3.85, bandSpan + band.pitch * 0.6 + band.feather * 2) / PH;
  const zW = safeW / (pw * (input.textOnly ? 0.776 : 1));
  const zH = safeH / (ph * heightFrac);
  const baseZoom = Math.max(1, Math.min(zW, zH));
  const zoom = baseZoom * userZoom * pageScale;

  const pageCenterX = side === "r" ? pw / 2 : -pw / 2;
  const visW = W / zoom;
  const maxPanX = Math.max(0, (pw - visW) / 2);

  // Page-anchored zoom: stay centered on the page (plus any manual user drag), never chasing the spoken word.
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

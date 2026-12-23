// 3-line reading focus band, camera zoom, RTL word tracking, and crisp texture scaling.
import { describe, expect, test, vi } from "vitest";
import type { Layout, Word } from "../src/mushaf/page";

vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({}) }) });
const { PH, PW } = await import("../src/mushaf/page");
const {
  computeFocusBand,
  computeFocusCamera,
  computeTextureScale,
  defaultLineIndex,
  findLineIndex,
  MAX_ZOOM,
  MIN_ZOOM,
  stepZoomLevel,
} = await import("../src/mushaf/focus");

function makeLayout(page: number, opening = false): Layout {
  const slots = opening ? 8 : 15;
  const top = opening ? 470 : 142;
  const bottom = opening ? 1110 : 1328;
  const pitch = (bottom - top) / slots;
  const f = 46.5;
  const words = new Map<string, Word>();
  const lines: Layout["lines"] = [];
  for (let i = 0; i < slots; i++) {
    const y0 = top + pitch * i;
    const kind = opening && i === 0 ? "sura" : "text";
    const y = kind === "sura" ? y0 + pitch * 0.5 : y0 + pitch * 0.64;
    const lineWords: Word[] = [];
    if (kind === "text") {
      // Right-to-left words on this line: word 0 on the right, word 2 on the left.
      for (let w = 0; w < 3; w++) {
        const x1 = 860 - w * 240;
        const x0 = x1 - 180;
        const word: Word = { k: `2:${i + 1}:${w}`, a: `2:${i + 1}`, text: "كلمة", x0, x1, y, end: false, sx: 1 };
        lineWords.push(word);
        words.set(word.k, word);
      }
    }
    lines.push({ kind, y, words: lineWords, span: [y0, y0 + pitch] });
  }
  return { page, f, lines, opening, head: ["سورة البقرة", "الجزء ١"], number: String(page), words };
}

describe("3-line focus band", () => {
  test("frames strictly 1 line before, the current line, and 1 line after on a 15-line page", () => {
    const lay = makeLayout(10);
    const band = computeFocusBand(lay, 6);
    const mid = (i: number) => (lay.lines[i].span![0] + lay.lines[i].span![1]) / 2;

    expect(band.lineIndex).toBe(6);
    expect(band.curMid).toBeCloseTo(mid(6), 3);

    // Lines 5, 6, 7 (prev, current, next) are completely inside [top, bot].
    expect(mid(5)).toBeGreaterThan(band.top);
    expect(mid(6)).toBeGreaterThan(band.top);
    expect(mid(6)).toBeLessThan(band.bot);
    expect(mid(7)).toBeLessThan(band.bot);

    // Lines 4 and 8 (two lines away, including their descenders/ascenders) are completely faded out.
    expect(mid(4) + band.pitch * 0.42).toBeLessThanOrEqual(band.top - band.feather + 1);
    expect(mid(8) - band.pitch * 0.42).toBeGreaterThanOrEqual(band.bot + band.feather - 1);
  });

  test("handles first and last lines of a page cleanly without going out of bounds", () => {
    const lay = makeLayout(10);
    const first = computeFocusBand(lay, 0);
    expect(first.lineIndex).toBe(0);
    expect(first.top).toBeGreaterThanOrEqual(0);
    expect(first.uvTop).toBeGreaterThanOrEqual(0);
    expect(first.uvBot).toBeLessThanOrEqual(1);

    const last = computeFocusBand(lay, 14);
    expect(last.lineIndex).toBe(14);
    expect(last.bot).toBeLessThanOrEqual(PH);
    expect(last.uvBot).toBeLessThanOrEqual(1);
  });

  test("defaultLineIndex skips a leading surah cartouche on opening pages", () => {
    const opening = makeLayout(1, true);
    expect(defaultLineIndex(opening)).toBe(1);
    const regular = makeLayout(3, false);
    expect(defaultLineIndex(regular)).toBe(0);
  });

  test("findLineIndex prioritizes current word, then locked ayah, then clamped fallback", () => {
    const lay = makeLayout(10);
    expect(findLineIndex(lay, "2:9:1", "2:3", 0)).toBe(8);
    expect(findLineIndex(lay, null, "2:4", 0)).toBe(3);
    expect(findLineIndex(lay, null, null, 999)).toBe(14);
    expect(findLineIndex(lay, null, null, -5)).toBe(0);
  });
});

describe("focus camera and user zoom", () => {
  test("zooms desktop stage much closer than the old 1.6x cap and scales proportionally with userZoom", () => {
    const lay = makeLayout(10);
    const band = computeFocusBand(lay, 7);
    const pw = 380;
    const ph = Math.round(pw / (PW / PH));

    const at100 = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 1.0, word: null });
    expect(at100.zoom).toBeGreaterThan(3.5);
    expect(at100.tx).toBeCloseTo(pw / 2, 3);
    // Centers the current line vertically (line 7 is the exact middle of 0..14).
    expect(Math.abs(at100.ty)).toBeLessThan(1);

    const at175 = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 1.75, word: null });
    expect(at175.zoom).toBeCloseTo(at100.zoom * 1.75, 4);
    expect(at175.maxPanX).toBeGreaterThan(0);
  });

  test("centers even line 1 and line 15 vertically instead of clamping them to screen edges", () => {
    const lay = makeLayout(10);
    const pw = 380;
    const ph = Math.round(pw / (PW / PH));
    const topBand = computeFocusBand(lay, 0);
    const botBand = computeFocusBand(lay, 14);

    const topCam = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band: topBand, userZoom: 1, word: null });
    const botCam = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band: botBand, userZoom: 1, word: null });

    expect(topCam.ty).toBeCloseTo(ph / 2 - (topBand.curMid / PH) * ph, 4);
    expect(botCam.ty).toBeCloseTo(ph / 2 - (botBand.curMid / PH) * ph, 4);
    expect(topCam.ty).toBeGreaterThan(150);
    expect(botCam.ty).toBeLessThan(-150);
  });

  test("tracks active word right-to-left when user zooms past full-line width", () => {
    const lay = makeLayout(10);
    const band = computeFocusBand(lay, 5);
    const pw = 380;
    const ph = Math.round(pw / (PW / PH));
    const rightWord = lay.words.get("2:6:0")!;
    const leftWord = lay.words.get("2:6:2")!;

    const camRight = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 2.0, word: rightWord });
    const camLeft = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 2.0, word: leftWord });

    expect(camRight.maxPanX).toBeGreaterThan(50);
    expect(camRight.tx).toBeGreaterThan(camLeft.tx);
  });

  test("stepZoomLevel moves cleanly through discrete stops and clamps at bounds", () => {
    expect(stepZoomLevel(1.0, 1)).toBe(1.15);
    expect(stepZoomLevel(1.0, -1)).toBe(0.9);
    expect(stepZoomLevel(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(stepZoomLevel(MIN_ZOOM, -1)).toBe(MIN_ZOOM);
  });

  test("computeTextureScale upgrades resolution for high zoom while respecting GPU texture limits", () => {
    const normal = computeTextureScale(380, 1, 1.45, 8192);
    const focused = computeTextureScale(380, 2, 4.5, 8192);
    const smallGpu = computeTextureScale(380, 2, 6.0, 4096);

    expect(focused.scale).toBeGreaterThan(normal.scale);
    expect(focused.scale).toBeLessThanOrEqual(3.6);
    expect(focused.cacheCap).toBeLessThanOrEqual(8);
    expect(smallGpu.scale * PH).toBeLessThanOrEqual(4096);
  });
});

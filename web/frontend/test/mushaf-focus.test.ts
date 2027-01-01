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
  FOCUS_MOTION_MODES,
  FocusMotionController,
  focusVisibleLines,
  findLineIndex,
  hasUpcomingSurah,
  lineWordProgress,
  MAX_ZOOM,
  MIN_ZOOM,
  normalizeFocusMotionMode,
  normalizeScrollSpeed,
  normalizeVisibleLines,
  pageStackStepUv,
  SCROLL_SPEEDS,
  SoftScrollPacer,
  stepVisibleLines,
  stepFocusMotionMode,
  stepZoomLevel,
  VISIBLE_LINE_OPTIONS,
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
  test("offers soft scroll, gentle, and still modes with speed capping, pace smoothing, and seamless page shifts", () => {
    expect(FOCUS_MOTION_MODES).toEqual(["soft", "gentle", "still"]);
    expect(SCROLL_SPEEDS).toEqual(["slow", "medium", "fast"]);
    expect(stepFocusMotionMode("soft")).toBe("gentle");
    expect(stepFocusMotionMode("gentle")).toBe("still");
    expect(stepFocusMotionMode("still")).toBe("soft");
    expect(normalizeFocusMotionMode("quick")).toBe("still");
    expect(normalizeFocusMotionMode("jump")).toBe("still");
    expect(normalizeFocusMotionMode("glide")).toBe("gentle");
    expect(normalizeFocusMotionMode("flow")).toBe("soft");
    expect(normalizeFocusMotionMode("scroll")).toBe("soft");
    expect(normalizeScrollSpeed("slow")).toBe("slow");
    expect(normalizeScrollSpeed("unknown")).toBe("medium");

    const start = { top: 0.1, bot: 0.3, feather: 0.04, lineMid: 0.2, lineHalf: 0.025, ty: 100 };
    const next = { top: 0.2, bot: 0.4, feather: 0.04, lineMid: 0.3, lineHalf: 0.025, ty: 0 };

    // Still: zero scrolling motion, settles immediately.
    const stillCtrl = new FocusMotionController();
    stillCtrl.step(10, start, 16, "still", false);
    const stillRes = stillCtrl.step(10, next, 16, "still", false);
    expect(stillRes.moving).toBe(false);
    expect(stillRes.state.ty).toBe(0);

    // Soft scroll (slow) is noticeably gentler and slower than Gentle (fast), with zero overshoot.
    const softSlow = new FocusMotionController();
    const gentleFast = new FocusMotionController();
    softSlow.step(10, start, 16, "soft", false, "slow", 600);
    gentleFast.step(10, start, 16, "gentle", false, "fast", 600);
    let prevSoftY = 100;
    for (let step = 0; step < 15; step++) {
      const rSoft = softSlow.step(10, next, 32, "soft", false, "slow", 600);
      const rFast = gentleFast.step(10, next, 32, "gentle", false, "fast", 600);
      expect(rSoft.state.ty).toBeLessThanOrEqual(prevSoftY + 1e-6);
      expect(rSoft.state.ty).toBeGreaterThanOrEqual(-1e-6);
      if (step >= 3) expect(rSoft.state.ty).toBeGreaterThan(rFast.state.ty);
      prevSoftY = rSoft.state.ty;
    }

    // SoftScrollPacer smooths discrete word ticks into a gradual continuous drift.
    const pacer = new SoftScrollPacer();
    const p0 = pacer.step(10, 5, 0, 16, true);
    const p1 = pacer.step(10, 5, 1, 200, true);
    expect(p0).toBe(0);
    expect(p1).toBeGreaterThan(0.05);
    expect(p1).toBeLessThan(0.3);

    // Seamless page boundary shift preserves position cleanly across pages.
    const shiftCtrl = new FocusMotionController();
    shiftCtrl.step(10, { ...start, top: 0.8, bot: 1.0, lineMid: 0.9, ty: -200 }, 16, "soft", false, "medium", 500);
    const stepUv = pageStackStepUv(true);
    shiftCtrl.shiftPage(11, -stepUv, stepUv * 500);
    const afterShift = shiftCtrl.step(11, { ...start, top: 0.05, bot: 0.25, lineMid: 0.15, ty: 200 }, 16, "soft", false, "medium", 500);
    expect(afterShift.moving).toBe(true);
    expect(afterShift.state.lineMid).toBeLessThan(0.2);

    // Reduced motion always settles immediately.
    const reducedCtrl = new FocusMotionController();
    reducedCtrl.step(10, start, 16, "soft", true);
    const reducedRes = reducedCtrl.step(10, next, 16, "soft", true);
    expect(reducedRes.moving).toBe(false);
    expect(reducedRes.state.ty).toBe(0);
  });

  test("continuous page mode and softProgress drift the focus band smoothly across lines and page edges", () => {
    const lay = makeLayout(10);
    expect(lineWordProgress(lay, 5, "2:6:0")).toBe(0);
    expect(lineWordProgress(lay, 5, "2:6:1")).toBeCloseTo(0.5, 4);
    expect(lineWordProgress(lay, 5, "2:6:2")).toBe(1);

    const base = computeFocusBand(lay, 5, 5, false, true, 0);
    const drifted = computeFocusBand(lay, 5, 5, false, true, 0.8);
    expect(drifted.top).toBeGreaterThan(base.top);
    expect(drifted.bot).toBeGreaterThan(base.bot);

    const lastLine = computeFocusBand(lay, 14, 5, false, true);
    expect(lastLine.uvBot).toBeGreaterThan(1);
    const firstLine = computeFocusBand(lay, 0, 5, false, true);
    expect(firstLine.uvTop).toBeLessThan(0.05);
  });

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

    // Lines 4 and 8 remain as the soft preview; lines 3 and 9 are fully faded out.
    expect(mid(3) + band.pitch * 0.42).toBeLessThanOrEqual(band.top - band.feather + 1);
    expect(mid(9) - band.pitch * 0.42).toBeGreaterThanOrEqual(band.bot + band.feather - 1);
    // The wider feather leaves a small, soft preview of the neighboring lines.
    expect(band.feather).toBeCloseTo(band.pitch * 0.78, 4);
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

  test("slides the window at page edges instead of leaving blank space", () => {
    const lay = makeLayout(10);
    const mid = (i: number) => (lay.lines[i].span![0] + lay.lines[i].span![1]) / 2;
    // First line: shows lines 0, 1, 2 (surah header, basmala, first text) all fully inside the band.
    const first = computeFocusBand(lay, 0);
    expect(first.top).toBeLessThan(mid(0));
    expect(first.bot).toBeGreaterThan(mid(2));
    // There are no lines above 0, so the window grows downward rather than showing empty above the header.
    expect(first.bot - first.top).toBeGreaterThanOrEqual(first.pitch * 2.8);
    // Last line: shows 12, 13, 14.
    const last = computeFocusBand(lay, 14);
    expect(last.top).toBeLessThan(mid(12));
    expect(last.bot).toBeGreaterThan(mid(14));
  });

  test("shows 5 or 7 consecutive lines centered on the current line", () => {
    const lay = makeLayout(10);
    const mid = (i: number) => (lay.lines[i].span![0] + lay.lines[i].span![1]) / 2;
    const five = computeFocusBand(lay, 7, 5);
    for (const i of [5, 6, 7, 8, 9]) {
      expect(mid(i)).toBeGreaterThan(five.top);
      expect(mid(i)).toBeLessThan(five.bot);
    }
    expect(mid(4)).toBeLessThan(five.top);
    expect(mid(10)).toBeGreaterThan(five.bot);

    const seven = computeFocusBand(lay, 7, 7);
    for (let i = 4; i <= 10; i++) {
      expect(mid(i)).toBeGreaterThan(seven.top);
      expect(mid(i)).toBeLessThan(seven.bot);
    }
    expect(mid(3)).toBeLessThan(seven.top);
    expect(mid(11)).toBeGreaterThan(seven.bot);
  });

  test("at a page start, 5-line mode reveals lines 0..4 in full", () => {
    const lay = makeLayout(10);
    const mid = (i: number) => (lay.lines[i].span![0] + lay.lines[i].span![1]) / 2;
    const start = computeFocusBand(lay, 0, 5);
    for (const i of [0, 1, 2, 3, 4]) {
      expect(mid(i)).toBeGreaterThan(start.top);
      expect(mid(i)).toBeLessThan(start.bot);
    }
    expect(start.top).toBeGreaterThanOrEqual(0);
    expect(start.bot).toBeLessThanOrEqual(PH);
  });

  test("defaultLineIndex skips a leading surah cartouche on opening pages", () => {
    const opening = makeLayout(1, true);
    expect(defaultLineIndex(opening)).toBe(1);
    const regular = makeLayout(3, false);
    expect(defaultLineIndex(regular)).toBe(0);
  });

  test("temporarily expands a 3-line preference at page and surah openings", () => {
    const lay = makeLayout(10);
    expect(focusVisibleLines(lay, 0, 3)).toBe(5);
    expect(focusVisibleLines(lay, 1, 3)).toBe(5);
    expect(focusVisibleLines(lay, 2, 3)).toBe(3);

    lay.lines[6].kind = "sura";
    lay.lines[7].kind = "basmala";
    expect(focusVisibleLines(lay, 6, 3)).toBe(5);
    expect(focusVisibleLines(lay, 7, 3)).toBe(5);
    expect(focusVisibleLines(lay, 8, 3)).toBe(5);
    expect(focusVisibleLines(lay, 9, 3)).toBe(5);
    expect(focusVisibleLines(lay, 10, 3)).toBe(3);
  });

  test("does not override an explicit 5- or 7-line preference", () => {
    const lay = makeLayout(10);
    expect(focusVisibleLines(lay, 8, 5)).toBe(5);
    expect(focusVisibleLines(lay, 8, 7)).toBe(7);
  });

  test("opens the focus window upward to show a surah starting below the current line", () => {
    const lay = makeLayout(10);
    lay.lines[8].kind = "sura";
    lay.lines[9].kind = "basmala";
    expect(hasUpcomingSurah(lay, 7)).toBe(true);
    expect(focusVisibleLines(lay, 7, 3)).toBe(7);
    const band = computeFocusBand(lay, 7, 7, true);
    const mid = (i: number) => (lay.lines[i].span![0] + lay.lines[i].span![1]) / 2;
    expect(mid(7)).toBeGreaterThan(band.top);
    expect(mid(7)).toBeLessThan(mid(10));
    expect(mid(8)).toBeGreaterThan(band.top);
    expect(mid(10)).toBeLessThan(band.bot);
    expect(hasUpcomingSurah(lay, 11)).toBe(false);
    expect(focusVisibleLines(lay, 12, 3)).toBe(3);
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
    expect((1440 - 24) / at100.zoom).toBeCloseTo(pw, 0);
    expect(at100.tx).toBeCloseTo(pw / 2, 3);
    // Centers the current line vertically (line 7 is the exact middle of 0..14).
    expect(Math.abs(at100.ty)).toBeLessThan(1);

    const at175 = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 1.75, word: null });
    expect(at175.zoom).toBeCloseTo(at100.zoom * 1.75, 4);
    expect(at175.maxPanX).toBeGreaterThan(0);
  });

  test("centers the visible window vertically at page edges instead of pushing the start off screen", () => {
    const lay = makeLayout(10);
    const pw = 380;
    const ph = Math.round(pw / (PW / PH));
    const topBand = computeFocusBand(lay, 0);
    const botBand = computeFocusBand(lay, 14);

    const topCam = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band: topBand, userZoom: 1, word: null });
    const botCam = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band: botBand, userZoom: 1, word: null });

    const topMid = (topBand.top + topBand.bot) / 2;
    const botMid = (botBand.top + botBand.bot) / 2;
    expect(topCam.ty).toBeCloseTo(ph / 2 - (topMid / PH) * ph, 4);
    expect(botCam.ty).toBeCloseTo(ph / 2 - (botMid / PH) * ph, 4);
    // At the first line, the whole 3-line window (header + following lines) is on screen rather than only the header.
    expect(topBand.bot - topBand.top).toBeGreaterThan(topBand.pitch * 2.8);
    expect(topCam.ty).toBeGreaterThan(150);
    expect(botCam.ty).toBeLessThan(-150);
  });

  test("pageScale leaves margins in regular 3-line mode and stays neutral in fullscreen", () => {
    const lay = makeLayout(10);
    const band = computeFocusBand(lay, 7);
    const shared = { W: 1440, H: 650, pw: 380, ph: Math.round(380 / (PW / PH)), side: "r" as const, band, userZoom: 1, word: null };
    const regular = computeFocusCamera({ ...shared, pageScale: 0.88 });
    const fullscreen = computeFocusCamera({ ...shared, pageScale: 1 });
    expect(regular.zoom).toBeCloseTo(fullscreen.zoom * 0.88, 5);
    expect(1440 / regular.zoom).toBeGreaterThan(1440 / fullscreen.zoom);
  });

  test("text-only framing crops page margins and centers the text block in 7-line fullscreen", () => {
    const lay = makeLayout(10);
    const band = computeFocusBand(lay, 7, 7);
    const shared = { W: 1440, H: 900, pw: 380, ph: Math.round(380 / (PW / PH)), side: "r" as const, band, userZoom: 1, word: null };
    const fullPage = computeFocusCamera(shared);
    const textOnly = computeFocusCamera({ ...shared, textOnly: true });

    expect(textOnly.zoom).toBeGreaterThan(fullPage.zoom);
    expect(textOnly.tx).toBeCloseTo(shared.pw / 2, 4);
    expect((shared.W - 24) / textOnly.zoom).toBeLessThan(shared.pw);
    expect(textOnly.ty).toBeCloseTo(fullPage.ty, 4);
    const heightFitZoom = (shared.H - 56) / (shared.ph * (band.bot - band.top + band.pitch * 0.35) / PH);
    // Add a small epsilon to account for floating-point precision issues
    expect(textOnly.zoom).toBeLessThanOrEqual(heightFitZoom + 1e-7);
  });

  test("more lines fit the stage by zooming out proportionally while keeping full line width", () => {
    const lay = makeLayout(10);
    const pw = 380;
    const ph = Math.round(pw / (PW / PH));
    const cam3 = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band: computeFocusBand(lay, 7, 3), userZoom: 1, word: null });
    const cam5 = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band: computeFocusBand(lay, 7, 5), userZoom: 1, word: null });
    const cam7 = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band: computeFocusBand(lay, 7, 7), userZoom: 1, word: null });
    expect(cam3.zoom).toBeGreaterThan(cam5.zoom);
    expect(cam5.zoom).toBeGreaterThan(cam7.zoom);
    // 5-line view still shows the whole line width at 100%.
    expect((1440 - 24) / cam5.zoom).toBeGreaterThanOrEqual(pw * 0.82 - 1);
  });

  test("visibleLines options cycle 3 → 5 → 7 → 3 and normalize to a supported option", () => {
    expect(VISIBLE_LINE_OPTIONS).toEqual([3, 5, 7]);
    expect(stepVisibleLines(3, 1)).toBe(5);
    expect(stepVisibleLines(5, 1)).toBe(7);
    expect(stepVisibleLines(7, 1)).toBe(3);
    expect(stepVisibleLines(3, -1)).toBe(7);
    expect(normalizeVisibleLines(5)).toBe(5);
    expect(normalizeVisibleLines(4)).toBe(3); // exact tie favors the default 3
    expect(normalizeVisibleLines(7)).toBe(7);
    expect(normalizeVisibleLines(Number.NaN)).toBe(3);
    expect(normalizeVisibleLines(99)).toBe(7);
  });

  test("keeps zoom anchored to the page center instead of chasing the spoken word, while preserving manual drag", () => {
    const lay = makeLayout(10);
    const band = computeFocusBand(lay, 5);
    const pw = 380;
    const ph = Math.round(pw / (PW / PH));
    const rightWord = lay.words.get("2:6:0")!;
    const leftWord = lay.words.get("2:6:2")!;

    const camRight = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 2.0, word: rightWord });
    const camLeft = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 2.0, word: leftWord });

    expect(camRight.maxPanX).toBeGreaterThan(50);
    // Both stay centered on the page — never jumping deep into the end of the line.
    expect(camRight.tx).toBeCloseTo(pw / 2, 4);
    expect(camLeft.tx).toBeCloseTo(pw / 2, 4);

    // Manual horizontal drag is respected and clamped within [-maxPanX, +maxPanX].
    const panned = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 2.0, manualPanX: 30 });
    expect(panned.tx).toBeCloseTo(pw / 2 + 30, 4);
    const clamped = computeFocusCamera({ W: 1440, H: 650, pw, ph, side: "r", band, userZoom: 2.0, manualPanX: 9999 });
    expect(clamped.tx).toBeCloseTo(pw / 2 + clamped.maxPanX, 4);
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

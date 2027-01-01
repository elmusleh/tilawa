import { describe, expect, test } from "vitest";
import {
  bestContrastInk,
  buildPageTheme,
  contrastRatio,
  DEFAULT_NIGHT_PALETTE,
  NIGHT_PRESETS,
  resolveTheme,
} from "../src/mushaf/theme";

describe("mushaf theme and night palette", () => {
  test("system theme follows prefers-color-scheme while explicit day/night override it", () => {
    expect(resolveTheme("system", false)).toBe("day");
    expect(resolveTheme("system", true)).toBe("night");
    expect(resolveTheme("day", true)).toBe("day");
    expect(resolveTheme("night", false)).toBe("night");
  });

  test("all night presets have high text contrast (>= 7:1) and distinct current-word accent contrast (>= 4.5:1)", () => {
    for (const preset of NIGHT_PRESETS) {
      const textRatio = contrastRatio(preset.palette.text, preset.palette.bg);
      const accentRatio = contrastRatio(preset.palette.accent, preset.palette.bg);
      expect(textRatio, `${preset.id} text contrast`).toBeGreaterThanOrEqual(7);
      expect(accentRatio, `${preset.id} accent contrast`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("bestContrastInk picks dark ink on bright accents and white ink on dark accents", () => {
    expect(bestContrastInk("#f59e0b")).toBe("#0a0b0e");
    expect(bestContrastInk("#38bdf8")).toBe("#0a0b0e");
    expect(bestContrastInk("#1c2ad2")).toBe("#ffffff");
  });

  test("buildPageTheme produces crisp night theme with computed pill ink", () => {
    const night = buildPageTheme("night", DEFAULT_NIGHT_PALETTE);
    expect(night.mode).toBe("night");
    expect(night.text).toBe("#ffffff");
    expect(night.bg).toBe("#0a0b0e");
    expect(night.accentInk).toBe("#0a0b0e");

    const day = buildPageTheme("day", DEFAULT_NIGHT_PALETTE);
    expect(day.mode).toBe("day");
    expect(day.bg).toBe("#f5edd9");
  });
});

/**
 * Theme management for the Tilawa reading view:
 * - System-following Day/Night mode (default: "system")
 * - Customizable Night reading palette (background, text, current-word accent) with presets
 * - WCAG contrast utilities so the current word and text remain crisp and legible.
 */

export type ThemeMode = "system" | "day" | "night";
export type ResolvedTheme = "day" | "night";

export interface NightPalette {
  bg: string;
  text: string;
  accent: string;
}

export interface PageTheme {
  mode: ResolvedTheme;
  bg: string;
  text: string;
  accent: string;
  accentInk: string;
}

export interface ThemePreset {
  id: string;
  labelEn: string;
  labelAr: string;
  palette: NightPalette;
}

export const DEFAULT_NIGHT_PALETTE: NightPalette = {
  bg: "#0a0b0e",
  text: "#ffffff",
  accent: "#f59e0b",
};

export const NIGHT_PRESETS: readonly ThemePreset[] = [
  {
    id: "bw",
    labelEn: "Black & White",
    labelAr: "أبيض وأسود",
    palette: { bg: "#0a0b0e", text: "#ffffff", accent: "#f59e0b" },
  },
  {
    id: "blue",
    labelEn: "Blue Night",
    labelAr: "ليلي أزرق",
    palette: { bg: "#0b132b", text: "#f0f4ff", accent: "#38bdf8" },
  },
  {
    id: "amber",
    labelEn: "Warm Amber",
    labelAr: "كهرماني دافئ",
    palette: { bg: "#14100c", text: "#f7ead6", accent: "#fb923c" },
  },
  {
    id: "sepia",
    labelEn: "Dark Sepia",
    labelAr: "سيبيا داكن",
    palette: { bg: "#1a1612", text: "#ede2cf", accent: "#eab308" },
  },
] as const;

export const DAY_STAGE_BG = "#f3efe6";
export const DAY_PAPER_HEX = "#f5edd9";

const PREF_THEME_MODE = "tilawa:mushaf-theme-mode";
const PREF_NIGHT_BG = "tilawa:mushaf-night-bg";
const PREF_NIGHT_TEXT = "tilawa:mushaf-night-text";
const PREF_NIGHT_ACCENT = "tilawa:mushaf-night-accent";
const LEGACY_PREF_NIGHT_INK = "tilawa:mushaf-night-ink";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeHex(hex: string | null | undefined, fallback: string): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  return HEX_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, "#000000").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function hexToRgb01(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/** WCAG 2.1 relative luminance in [0, 1]. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb01(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.1 contrast ratio in [1, 21]. */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/** Picks dark or light ink for maximum legibility inside a coloured pill. */
export function bestContrastInk(bgHex: string): string {
  const dark = "#0a0b0e";
  const light = "#ffffff";
  return contrastRatio(bgHex, dark) >= contrastRatio(bgHex, light) ? dark : light;
}

export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === "day" || mode === "night") return mode;
  return systemPrefersDark ? "night" : "day";
}

export function buildPageTheme(resolved: ResolvedTheme, night: NightPalette): PageTheme {
  if (resolved === "day") {
    return {
      mode: "day",
      bg: DAY_PAPER_HEX,
      text: "#1f1a12",
      accent: "#1c2ad2",
      accentInk: DAY_PAPER_HEX,
    };
  }
  const bg = normalizeHex(night.bg, DEFAULT_NIGHT_PALETTE.bg);
  const text = normalizeHex(night.text, DEFAULT_NIGHT_PALETTE.text);
  const accent = normalizeHex(night.accent, DEFAULT_NIGHT_PALETTE.accent);
  return {
    mode: "night",
    bg,
    text,
    accent,
    accentInk: bestContrastInk(accent),
  };
}

export function themeSignature(t: PageTheme): string {
  return `${t.mode}|${t.bg}|${t.text}|${t.accent}`;
}

export interface StoredThemePrefs {
  mode: ThemeMode;
  night: NightPalette;
}

export function loadThemePrefs(): StoredThemePrefs {
  try {
    const rawMode = localStorage.getItem(PREF_THEME_MODE);
    let mode: ThemeMode = "system";
    if (rawMode === "day" || rawMode === "night" || rawMode === "system") {
      mode = rawMode;
    } else if (localStorage.getItem(LEGACY_PREF_NIGHT_INK) === "1") {
      mode = "night";
    }
    const night: NightPalette = {
      bg: normalizeHex(localStorage.getItem(PREF_NIGHT_BG), DEFAULT_NIGHT_PALETTE.bg),
      text: normalizeHex(localStorage.getItem(PREF_NIGHT_TEXT), DEFAULT_NIGHT_PALETTE.text),
      accent: normalizeHex(localStorage.getItem(PREF_NIGHT_ACCENT), DEFAULT_NIGHT_PALETTE.accent),
    };
    return { mode, night };
  } catch {
    return { mode: "system", night: { ...DEFAULT_NIGHT_PALETTE } };
  }
}

export function saveThemePrefs(prefs: StoredThemePrefs): void {
  try {
    localStorage.setItem(PREF_THEME_MODE, prefs.mode);
    localStorage.setItem(PREF_NIGHT_BG, prefs.night.bg);
    localStorage.setItem(PREF_NIGHT_TEXT, prefs.night.text);
    localStorage.setItem(PREF_NIGHT_ACCENT, prefs.night.accent);
  } catch {}
}

/** Applies the resolved theme and CSS custom properties to the document. */
export function applyDocumentTheme(resolved: ResolvedTheme, night: NightPalette): void {
  if (typeof document === "undefined") return;
  const body = document.body;
  const root = document.documentElement;
  body.classList.toggle("mushaf-day", resolved === "day");
  body.classList.toggle("mushaf-night", resolved === "night");

  const stageBg = resolved === "day" ? DAY_STAGE_BG : normalizeHex(night.bg, DEFAULT_NIGHT_PALETTE.bg);
  const accent = resolved === "day" ? "#1c2ad2" : normalizeHex(night.accent, DEFAULT_NIGHT_PALETTE.accent);
  const accentInk = bestContrastInk(accent);

  root.style.setProperty("--mushaf-stage-bg", stageBg);
  root.style.setProperty("--mushaf-accent", accent);
  root.style.setProperty("--mushaf-accent-ink", accentInk);
  if (resolved === "night") {
    root.style.setProperty("--mushaf-night-text", normalizeHex(night.text, DEFAULT_NIGHT_PALETTE.text));
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", stageBg);
}

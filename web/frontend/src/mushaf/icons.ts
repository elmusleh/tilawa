/**
 * Uniform monochrome stroke SVG icons (24x24, currentColor) for the reading ribbon and settings popover.
 * No emojis or inconsistent Unicode glyphs.
 */

const svg = (body: string, cls = "") =>
  `<svg${cls ? ` class="${cls}"` : ""} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON_MIC = svg(`<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1"/><path d="M12 18v3.5M8.5 21.5h7"/>`);
export const ICON_STOP = svg(`<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>`);
export const ICON_REPLAY = svg(`<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>`);
export const ICON_MINUS = svg(`<path d="M5 12h14"/>`);
export const ICON_PLUS = svg(`<path d="M12 5v14M5 12h14"/>`);
export const ICON_UP = svg(`<path d="M12 19V5M6 11l6-6 6 6"/>`);
export const ICON_DOWN = svg(`<path d="M12 5v14M6 13l6 6 6-6"/>`);
export const ICON_CHEVRON = svg(`<path d="M6 9l6 6 6-6"/>`);
export const ICON_SETTINGS = svg(`<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`);
export const ICON_EXPAND = svg(`<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>`);
export const ICON_COMPRESS = svg(`<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/>`);
export const ICON_SUN = svg(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`);
export const ICON_MOON = svg(`<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>`);
export const ICON_MONITOR = svg(`<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>`);
export const ICON_BELL = svg(`<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>`);
export const ICON_CLOSE = svg(`<path d="M18 6L6 18M6 6l12 12"/>`);

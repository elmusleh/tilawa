# Changelog

## Unreleased

### Added
- **3-line focus reading mode (`web/frontend`)**: Centers the active Quran line on a single full-width page and softly masks away everything beyond 1 line before and 1 line after, eliminating two-page and 15-line clutter when reading from a distance.
- **Working zoom controls & crisp high-DPI rendering**: Added a floating reading toolbar (`3-line focus` / `Full book`, `−` / `%` / `+`, and `↑` / `↓` line controls), keyboard shortcuts (`+`, `-`, `0`, `f`, `↑`/`↓`, `←`/`→`), `Ctrl+Wheel` / pinch zoom (`50%`–`250%`), RTL horizontal word-tracking auto-pan when zoomed past full-line width, and dynamic high-resolution texture scaling bounded by GPU limits.
- **Unit tests**: Added `web/frontend/test/mushaf-focus.test.ts` covering 3-line band geometry, boundary lines, camera zoom, RTL word tracking, and texture scaling.

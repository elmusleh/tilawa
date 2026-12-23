# Changelog

## Unreleased

### Added
- **Interactive CLI launcher (`cli.sh`)**: Added an executable `cli.sh` at the repo root with an interactive menu and direct subcommands (`start`, `stop`, `restart`, `status`, `open [ar]`, `logs`, `setup`) that works from any directory, wraps the server in `systemd-inhibit` (`sleep:idle`) by default, opens the browser automatically, and stops the full process group cleanly.
- **Always-on Screen Wake Lock & `Awake` toggle (`web/frontend`)**: Added `ScreenWakeController` (`src/lib/wake-lock.ts`) and an `Awake` / `مضاءة` toolbar toggle (enabled by default, with live green active indicator) that keeps the screen from sleeping or locking while reading, reciting, or presenting—re-acquiring automatically after tab switches, external releases, or user gestures.
- **Calm matte black reading canvas (`web/frontend`)**: Replaced the bright cobalt blue hero/stage background and glow with a low-glare matte dark charcoal-black (`#0c0d10`) surface and warm neutral controls so attention stays on the Quran text.
- **Presentation fullscreen mode (`web/frontend`)**: Added a `Full screen` / `ملء الشاشة` presentation toggle (shortcut `P`, exit with `Esc`) that hides all page chrome, expands the 3-line reading view to `100vw × 100svh`, keeps compact Start/Stop and zoom controls accessible with 3.5 s HUD auto-dimming, and acquires the Screen Wake Lock API so the display stays awake while reciting.
- **3-line focus reading mode (`web/frontend`)**: Centers the active Quran line on a single full-width page and softly masks away everything beyond 1 line before and 1 line after, eliminating two-page and 15-line clutter when reading from a distance.
- **Working zoom controls & crisp high-DPI rendering**: Added a floating reading toolbar (`3-line focus` / `Full book`, `−` / `%` / `+`, and `↑` / `↓` line controls), keyboard shortcuts (`+`, `-`, `0`, `f`, `↑`/`↓`, `←`/`→`), `Ctrl+Wheel` / pinch zoom (`50%`–`250%`), RTL horizontal word-tracking auto-pan when zoomed past full-line width, and dynamic high-resolution texture scaling bounded by GPU limits.
- **Unit tests**: Added `web/frontend/test/mushaf-focus.test.ts` covering 3-line band geometry, boundary lines, camera zoom, RTL word tracking, and texture scaling.

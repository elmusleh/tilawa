### Post-Implementation Suggestions

1. **Quick Surah / Page Jump inside Presentation Mode** — Priority 84% (High value) [Professionalism]
   - **What:** Add a compact Surah / Ayah / Page jumper right in the presentation toolbar so you can jump straight to any place in the Quran without exiting full screen.
   - **Why:** Currently, jumping to a distant surah in presentation mode requires either reciting from memory or exiting full screen to use the passage picker below.
   - **How:** Add a lightweight modal popover triggered from a button in `.mushaf-controls` (or shortcut `G`) that reads the loaded surah metadata and calls `mushaf.lock(mushaf.index(surah, ayah))`.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Awaiting user prioritization; separate navigation feature outside the CLI launcher scope.

2. **Cross-Page 3-Line Continuity** — Priority 82% (High value) [Professionalism]
   - **What:** Show the last line of the previous page above line 1 and the first line of the next page below line 15 in 3-line focus mode.
   - **Why:** When reciting across a page boundary from a distance, seeing the first line of the upcoming page before the page turns prevents pauses between pages.
   - **How:** When `lineIndex` is at the top or bottom of a page, sample the neighboring page's edge line into a lightweight continuity strip rendered right above or below the active band.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Awaiting user prioritization; current focus mode cleanly turns across pages at page boundaries without changing the WebGL dual-sheet architecture.

3. **Dark Parchment / Night-Mode Paper Palette** — Priority 78% (High value) [Professionalism]
   - **What:** Add a toggle to invert the parchment strip itself into soft warm ivory letters on deep charcoal paper (plus an optional brightness/dimmer control) for dark rooms.
   - **Why:** Even with a black outer background, warm cream paper can still feel bright in a completely dark room during Fajr or Qiyam; dark paper removes glare altogether.
   - **How:** Add a paper-theme toggle that swaps `PAPER` and `INK` in `web/frontend/src/mushaf/page.ts` (and the paper blend vector in `gl.ts`) and flushes cached page textures on switch.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Awaiting user preference between authentic cream parchment on black versus fully inverted dark-on-dark calligraphy.

4. **Linux Start Menu / Desktop App Launcher (`.desktop`)** — Priority 75% (High value) [Professionalism]
   - **What:** Add an installable `.desktop` shortcut (or `./cli.sh install-desktop`) so Tilawa appears right in your Linux Mint application menu and can be pinned to the taskbar.
   - **Why:** Lets you start or stop Tilawa with a single click from your desktop menu without opening a terminal at all.
   - **How:** Write a `~/.local/share/applications/tilawa.desktop` entry pointing `Exec=` to `~/dev/tilawa/cli.sh start` (and an action for `cli.sh stop`) with `web/frontend/public/icon-192.png` as its icon.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** User asked for a `cli.sh` terminal launcher; desktop launcher entry is an optional next step if they want zero-terminal GUI startup.

5. **End-to-End Playwright Test for Focus, Zoom, Wake Lock, and Presentation Mode** — Priority 72% (High value) [Best practices]
   - **What:** Add a permanent Playwright browser test covering 3-line focus, zoom controls, line stepping, dark background, Awake toggle, and entering/exiting presentation mode (`P` / `Esc`).
   - **Why:** Automatically catches WebGL shader regressions, CSS cascade conflicts, or HUD overlap before future edits ship.
   - **How:** Create a test spec in `web/frontend/e2e/` that drives the toolbar buttons and keyboard shortcuts and asserts viewport geometry, wake-lock state, and zero console errors.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Verified via headless Chromium runs and unit tests; permanent E2E spec awaits user preference on CI runtime budget.

6. **Disable Outbound Telemetry in Local Custom Runs** — Priority 60% (Nice to have) [Security]
   - **What:** Make local development and self-hosted runs disable SDK telemetry by default (controlled via an env var like `VITE_TILAWA_TELEMETRY=0`).
   - **Why:** Keeps your private local recitation setup strictly offline with zero unexpected background requests.
   - **How:** Update `loadTilawa()` in `web/frontend/src/main.ts` to pass `telemetry: false` when `import.meta.env.VITE_TILAWA_TELEMETRY === "0"` (or unconditionally in your personal fork).
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Outside the CLI launcher scope; straightforward opt-in if the user wants a strictly offline local build.

7. **Auto-expand lines only at page/surah openings** — Priority 90% (High value) [Professionalism]
   - **What:** Automatically show 5 lines whenever a page or surah starts, then return to your chosen 3-line view once you read on.
   - **Why:** The first lines of a new page or surah (title, basmala, opening ayah) are where context matters most; you would not have to press the lines button each time.
   - **How:** In the focus render block, temporarily pass `Math.max(focusLines, 5)` to `computeFocusBand` while the current line is among the first two lines of a page, then restore `focusLines` automatically.

8. **Zoom-out automatically reveals more lines** — Priority 65% (Nice to have) [Professionalism]
   - **What:** When you press `−` below 100%, grow the line window (e.g. 3 → 5 → 7) instead of just shrinking the same 3 lines.
   - **Why:** Zooming out currently leaves black empty space because the band stays fixed at 3 lines.
   - **How:** In the focus render block, if `focusZoom < 0.95` and the user has not picked a line count manually, derive `visibleLines` from `focusZoom` (e.g. `Math.ceil(3 / focusZoom)`) snapped to `VISIBLE_LINE_OPTIONS`.

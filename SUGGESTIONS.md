### Post-Implementation Suggestions

1. **Quick Surah / Page Jump inside Presentation Mode** — Priority 84% (High value) [Professionalism]
   - **What:** Add a compact Surah / Ayah / Page jumper right in the presentation toolbar so you can jump straight to any place in the Quran without exiting full screen.
   - **Why:** Currently, jumping to a distant surah in presentation mode requires either reciting from memory or exiting full screen to use the passage picker below.
   - **How:** Add a lightweight modal popover triggered from a button in `.mushaf-controls` (or shortcut `G`) that reads the loaded surah metadata and calls `mushaf.lock(mushaf.index(surah, ayah))`.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Awaiting user prioritization; separate navigation feature outside the wake-lock scope.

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

4. **One-Command Linux Launcher (`dev:awake`)** — Priority 75% (High value) [Best practices]
   - **What:** Add an npm script (e.g., `npm run dev:awake`) that wraps `vite` with `systemd-inhibit --what=idle:sleep` on Linux.
   - **Why:** Guarantees Linux Cinnamon will never suspend or lock the laptop while the local Tilawa dev server is running, even if you switch browser tabs or use a browser that ignores Wake Lock.
   - **How:** Add `"dev:awake": "systemd-inhibit --what=idle:sleep --why='Tilawa reading session' vite"` to `web/frontend/package.json` once your existing `package.json` edits are settled.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Left `web/frontend/package.json` untouched because it already contains pre-existing local edits outside this change.

5. **Configurable Line Window Size (1 / 3 / 5 Lines)** — Priority 74% (High value) [Professionalism]
   - **What:** Let the reader choose how many surrounding lines stay visible around the current line (for example 1, 3, or 5 lines) from the reading toolbar.
   - **Why:** Readers standing far across a room may prefer a massive 1-line strip, while closer readers reviewing longer ayahs may prefer 5 lines at once.
   - **How:** Parameterize `computeFocusBand()` in `web/frontend/src/mushaf/focus.ts` with a persisted `contextLines` setting (`0`, `1`, or `2`) and expose a compact selector in `.mushaf-controls`.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** User specifically requested 1 line before and 1 line after (3 lines); keeping the toolbar minimal until more line presets are needed.

6. **End-to-End Playwright Test for Focus, Zoom, Wake Lock, and Presentation Mode** — Priority 72% (High value) [Best practices]
   - **What:** Add a permanent Playwright browser test covering 3-line focus, zoom controls, line stepping, dark background, Awake toggle, and entering/exiting presentation mode (`P` / `Esc`).
   - **Why:** Automatically catches WebGL shader regressions, CSS cascade conflicts, or HUD overlap before future edits ship.
   - **How:** Create a test spec in `web/frontend/e2e/` that drives the toolbar buttons and keyboard shortcuts and asserts viewport geometry, wake-lock state, and zero console errors.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Verified via headless Chromium runs and unit tests (`test/mushaf-focus.test.ts`, `test/wake-lock.test.ts`); permanent E2E spec awaits user preference on CI runtime budget.

7. **Disable Outbound Telemetry in Local Custom Runs** — Priority 60% (Nice to have) [Security]
   - **What:** Make local development and self-hosted runs disable SDK telemetry by default (controlled via an env var like `VITE_TILAWA_TELEMETRY=0`).
   - **Why:** Keeps your private local recitation setup strictly offline with zero unexpected background requests.
   - **How:** Update `loadTilawa()` in `web/frontend/src/main.ts` to pass `telemetry: false` when `import.meta.env.VITE_TILAWA_TELEMETRY === "0"` (or unconditionally in your personal fork).
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Outside the wake-lock scope; straightforward opt-in if the user wants a strictly offline local build.

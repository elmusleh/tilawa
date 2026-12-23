### Post-Implementation Suggestions

1. **Cross-Page 3-Line Continuity** — Priority 82% (High value) [Professionalism]
   - **What:** Show the last line of the previous page above line 1 and the first line of the next page below line 15 in 3-line focus mode.
   - **Why:** When reciting across a page boundary from a distance, seeing the first line of the upcoming page before the page turns prevents pauses between pages.
   - **How:** When `lineIndex` is at the top or bottom of a page, sample the neighboring page's edge line into a lightweight continuity strip rendered right above or below the active band.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Awaiting user prioritization; current focus mode cleanly turns across pages at page boundaries without changing the WebGL dual-sheet architecture.

2. **Configurable Line Window Size (1 / 3 / 5 Lines)** — Priority 76% (High value) [Professionalism]
   - **What:** Let the reader choose how many surrounding lines stay visible around the current line (for example 1, 3, or 5 lines) from the reading toolbar.
   - **Why:** Readers standing far across a room may prefer a massive 1-line strip, while closer readers reviewing longer ayahs may prefer 5 lines at once.
   - **How:** Parameterize `computeFocusBand()` in `web/frontend/src/mushaf/focus.ts` with a persisted `contextLines` setting (`0`, `1`, or `2`) and expose a compact selector in `.mushaf-controls`.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** User specifically asked for 1 line before and 1 line after (3 lines); keeping the toolbar minimal until additional line counts are requested.

3. **Full-Screen & Screen Wake Lock Reading Mode** — Priority 74% (High value) [Best practices]
   - **What:** Add a Fullscreen toggle button that also acquires the browser Screen Wake Lock API while reciting.
   - **Why:** Maximizes screen area by hiding browser bars and stops the computer or tablet from dimming or sleeping while reciting hands-free from a distance.
   - **How:** Add a button to `.mushaf-controls` that calls `document.documentElement.requestFullscreen()` and `navigator.wakeLock?.request("screen")`, releasing the wake lock on stop or tab hide.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Awaiting user prioritization; separate UX enhancement outside the initial zoom and 3-line focus scope.

4. **End-to-End Playwright Test for Focus Mode & Zoom** — Priority 72% (High value) [Best practices]
   - **What:** Add a permanent Playwright browser test covering 3-line focus, zoom controls, line stepping, and switching between Focus and Full Book on desktop and mobile viewports.
   - **Why:** Automatically catches WebGL shader regressions, CSS mask clipping, or control overlap before future edits ship.
   - **How:** Create a test spec in `web/frontend/e2e/` that drives the toolbar buttons and keyboard shortcuts (`+`, `-`, `ArrowDown`, `f`) and asserts zoom labels, `localStorage` persistence, and zero console errors.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Core math is covered by unit tests in `test/mushaf-focus.test.ts` and live rendering was verified manually; permanent Playwright E2E spec awaits user preference on CI runtime budget.

5. **High-Contrast Night / Dark Reading Theme** — Priority 64% (Nice to have) [Professionalism]
   - **What:** Provide a dark-room reading theme (warm ivory Arabic ink on a deep charcoal/navy surface) for low-light or Fajr/Qiyam recitation.
   - **Why:** Eliminates bright parchment glare in dim rooms while keeping letters easy to read from a distance.
   - **How:** Add a theme setting that swaps the ink and parchment palette in `web/frontend/src/mushaf/page.ts` and `gl.ts` and flushes the page texture cache when toggled.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Nice-to-have polish awaiting user preference; default Madani parchment theme matches upstream Tilawa aesthetics.

6. **Disable Outbound Telemetry in Local Custom Runs** — Priority 60% (Nice to have) [Security]
   - **What:** Make local development and self-hosted runs disable SDK telemetry by default (controlled via an env var like `VITE_TILAWA_TELEMETRY=0`).
   - **Why:** Keeps your private local recitation setup strictly offline with zero unexpected background requests.
   - **How:** Update `loadTilawa()` in `web/frontend/src/main.ts` to pass `telemetry: false` when `import.meta.env.VITE_TILAWA_TELEMETRY === "0"` (or unconditionally in your personal fork).
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Outside the visual reading layout change; straightforward opt-in if the user wants a strictly offline local build.

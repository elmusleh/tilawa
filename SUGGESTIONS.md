### Post-Implementation Suggestions

1. **Keyboard shortcut for Settings (`S`) and Record (`Space`)** — Priority 80% (High value) [Professionalism]
   - **What:** Let readers press `Space` to start or stop reciting and `S` to open or close the Settings popover without reaching for the mouse.
   - **Why:** Makes hands-free and fullscreen reading sessions much faster and keeps the focus on the Quran text.
   - **How:** Add `Space` and `S` cases to the global `keydown` handler in `web/frontend/src/mushaf.ts` (ignoring key presses while typing inside inputs or buttons) and list them in the Settings shortcut footer.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Kept keyboard changes minimal to avoid conflicts with browser scrolling; easy to add if desired.

2. **Save and export custom Night themes** — Priority 72% (High value) [Professionalism]
   - **What:** Let readers save their own custom color combinations as named presets alongside Black & White and Blue Night.
   - **Why:** Readers who switch between evening lighting and dark rooms won't have to re-pick their favorite colors each time.
   - **How:** Store an array of custom `{ name, bg, text, accent }` presets in `localStorage` inside `src/mushaf/theme.ts` and render them in the Settings preset grid with a delete button.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Four curated presets plus live color pickers cover most needs first.

3. **Automated Playwright visual regression suite for Day/Night & Ribbon** — Priority 78% (High value) [Best practices]
   - **What:** Turn the headless browser check into a permanent Playwright test covering Day/Night themes, Focus dropdown, Settings popover, Worth-a-second-look toggle, and mobile RTL ribbon fit.
   - **Why:** Catches layout clipping, contrast regressions, or broken toggles automatically before any future change ships.
   - **How:** Add a dedicated spec under `web/frontend/e2e/ribbon.spec.ts` that runs against `vite preview` without needing model weights.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Verified manually with headless Chromium this session; adding a permanent CI spec is a clean follow-up.

4. **Strict validation and CSP-safe handling for stored theme colors** — Priority 68% (Nice to have) [Security]
   - **What:** Guard all CSS custom property updates and `localStorage` reads with strict allowlists and avoid inline `style=""` attributes on preset swatches.
   - **Why:** Tightens defense-in-depth so a strict Content Security Policy (`style-src 'self'`) works without needing `'unsafe-inline'`.
   - **How:** Apply preset swatch colors via `.style.setProperty(...)` after DOM creation in `src/mushaf/ribbon.ts` instead of inline `style="..."` template strings.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Hex values are already validated by `HEX_RE`; removing inline style attributes is a clean CSP hardening pass.

5. **Smooth Flow speed slider in Settings** — Priority 62% (Nice to have) [Professionalism]
   - **What:** Add a gentle Slow / Medium / Fast pacing slider under the `Flow` movement style so readers can match their personal recitation speed.
   - **Why:** Different reciters read at very different paces (hadr vs tahqiq), and matching the drift speed keeps the eyes effortlessly centered.
   - **How:** Expose a multiplier (`0.6×`, `1.0×`, `1.4×`) on `FLOW_DRIFT_TAU_MS` in `src/mushaf/focus.ts` and persist it alongside `PREF_FOCUS_MOTION`.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Default `Flow` timing works smoothly for typical recitation; fine-tuning can be added after real-world use.

6. **ARIA live announcements for Settings changes** — Priority 58% (Nice to have) [Best practices]
   - **What:** Announce theme switches, zoom percentage changes, and movement-style changes to screen readers via a polite live region.
   - **Why:** Ensures non-visual and low-vision users get immediate feedback when pressing keyboard shortcuts like `+`, `-`, `L`, or `F`.
   - **How:** Add a visually-hidden `aria-live="polite"` element in `ReadingRibbon` and write a short localized status string on preference updates.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** All controls already have accessible labels and `aria-pressed` states; live announcements are an extra accessibility polish.

7. **Quick Surah / Page Jump inside Presentation Mode** — Priority 84% (High value) [Professionalism]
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

3. **Linux Start Menu / Desktop App Launcher (`.desktop`)** — Priority 75% (High value) [Professionalism]
   - **What:** Add an installable `.desktop` shortcut (or `./cli.sh install-desktop`) so Tilawa appears right in your Linux Mint application menu and can be pinned to the taskbar.
   - **Why:** Lets you start or stop Tilawa with a single click from your desktop menu without opening a terminal at all.
   - **How:** Write a `~/.local/share/applications/tilawa.desktop` entry pointing `Exec=` to `~/dev/tilawa/cli.sh start` (and an action for `cli.sh stop`) with `web/frontend/public/icon-192.png` as its icon.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** User asked for a `cli.sh` terminal launcher; desktop launcher entry is an optional next step if they want zero-terminal GUI startup.

4. **End-to-End Playwright Test for Focus, Zoom, Wake Lock, and Presentation Mode** — Priority 72% (High value) [Best practices]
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

5. **Zoom-out automatically reveals more lines** — Priority 65% (Nice to have) [Professionalism]
   - **What:** When you press `−` below 100%, grow the line window (e.g. 3 → 5 → 7) instead of just shrinking the same 3 lines.
   - **Why:** Zooming out currently leaves black empty space because the band stays fixed at 3 lines.
   - **How:** In the focus render block, if `focusZoom < 0.95` and the user has not picked a line count manually, derive `visibleLines` from `focusZoom` (e.g. `Math.ceil(3 / focusZoom)`) snapped to `VISIBLE_LINE_OPTIONS`.

8. **Respect reduced-motion settings for page turns** — Priority 52% (Nice to have) [Best practices]
   - **What:** Reduce or disable page-turn animations when the device requests reduced motion.
   - **Why:** This makes long reading sessions more comfortable for people sensitive to motion.
   - **How:** Read `prefers-reduced-motion` in the view layer and use shorter or immediate transitions while keeping the same final page and focus positions.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Focus line movement now follows reduced-motion preferences; page-turn animation remains a separate behavior.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** It is a separate discoverability improvement and does not affect the focus-window behavior.

10. **Resume the last reading location** — Priority 46% (Nice to have) [Professionalism]
   - **What:** Offer to restore the last page or ayah after the reader reloads the app.
   - **Why:** A browser refresh or accidental tab close would not force readers to find their place again.
   - **How:** Store the most recently followed ayah locally and show a small resume prompt on the next visit, with a clear option to dismiss it.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** This needs a separate privacy and persistence design for the reading session.

11. **Add a high-contrast active-word option** — Priority 42% (Nice to have) [Best practices]
   - **What:** Let readers choose a stronger contrast for the currently recited word and mistake markers.
   - **Why:** More distinguishable highlights can help readers with low vision or glare on different displays.
   - **How:** Add an accessible contrast setting that changes highlight colors while preserving the page artwork and text.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current task changes focus-window size only; color preferences need a broader accessibility pass.

12. **Follow the device's night appearance** — Priority 39% (Optional) [Best practices]
   - **What:** Offer an option to switch the page to monochrome automatically when the device enters its dark appearance.
   - **Why:** Readers who already schedule their device's night appearance would not need to toggle the page palette separately.
   - **How:** Add a setting that follows `prefers-color-scheme: dark`, while keeping the manual night-reading button available as an override.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The new manual toggle is predictable across browser and device settings; automatic switching can be added if desired.

13. **Adjust the amount of surrounding-line preview** — Priority 38% (Optional) [Professionalism]
   - **What:** Let readers choose how strongly the lines above and below the focus band fade in.
   - **Why:** A fixed preview can be too subtle for some readers and too distracting for others.
   - **How:** Add a small preference with a few tested levels and persist it alongside the selected line count.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current change establishes one soft default before adding another control.

14. **Move or enlarge the reading-location badge** — Priority 37% (Optional) [Professionalism]
   - **What:** Let readers place the surah/page/juz badge at the top or bottom and choose a larger text size.
   - **Why:** Different screen shapes and reading distances make one fixed badge position or size unsuitable for everyone.
   - **How:** Add simple placement and size choices and ensure neither position covers the focused Arabic text.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current badge uses a responsive size and a clear top position; placement can be revisited after use.

15. **Add an optional haptic page-change cue** — Priority 36% (Optional) [Best practices]
   - **What:** Offer a brief vibration when the detected page changes on a supported phone.
   - **Why:** Readers looking at the Quran rather than the location badge could notice an unexpected page jump without relying on color.
   - **How:** Use the browser vibration API only after an explicit opt-in, and keep the visual green cue as the default.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The visual cue is less intrusive and works on every device.

16. **Copy the current reading reference** — Priority 35% (Optional) [Professionalism]
   - **What:** Let readers tap the location badge to copy the current surah, page and juz reference.
   - **Why:** It makes it easier to share or write down a reading location without switching to another screen.
   - **How:** Add a keyboard-accessible copy action and a short confirmation that does not cover the page.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The badge is currently informational; clipboard interaction is a separate convenience feature.

17. **Choose regular-view page breathing room** — Priority 54% (Nice to have) [Professionalism]
   - **What:** Offer a small choice of how much page margin is visible in regular 3-line focus.
   - **Why:** A fixed margin may feel too loose on one screen and too tight on another.
   - **How:** Add a few named zoom-out levels for regular focus and keep fullscreen behavior independent.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current request asks for one consistent regular-view framing first.

18. **Adjust the chapter-opening look-ahead amount** — Priority 52% (Nice to have) [Professionalism]
   - **What:** Let readers choose how early the focus view starts showing a nearby surah opening.
   - **Why:** Some readers may prefer seeing a new chapter sooner, while others may want to keep focus on the current ending.
   - **How:** Add a simple preference for the number of lines before a surah opening that activates the temporary expanded window.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current look-ahead is limited to a small, tested range to avoid unnecessary zoom changes.

19. **Add a non-color page-change signal** — Priority 49% (Nice to have) [Best practices]
   - **What:** Offer a brief shape or text cue alongside the green page-number highlight.
   - **Why:** Readers who cannot distinguish the green color can still notice an unexpected page change.
   - **How:** Add a short-lived arrow or “page changed” label with accessible contrast and reduced-motion support.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The page number already updates in a live status element; an additional visual cue can follow accessibility feedback.

20. **Add a focused-view layout regression screenshot** — Priority 47% (Nice to have) [Best practices]
   - **What:** Capture representative screenshots for regular and fullscreen focus at desktop and phone sizes.
   - **Why:** Automated visual comparisons can catch overlays or page crops that geometry-only unit tests do not see.
   - **How:** Add a deterministic browser fixture and approve snapshots for 3-line, 5-line and chapter-opening states.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Full frontend tests and geometry checks pass; screenshot infrastructure would be a separate CI addition.

21. **Remember separate zoom levels for regular and fullscreen focus** — Priority 44% (Nice to have) [Professionalism]
   - **What:** Keep independent user zoom choices for regular focus and presentation fullscreen.
   - **Why:** A comfortable close reading size on a monitor may not be the best fit for a room display.
   - **How:** Store two zoom preferences and switch between them when presentation mode starts or ends.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The request changes only the automatic framing, not the existing user-controlled zoom preference.

23. **Bookmark a verse for later** — Priority 61% (Nice to have) [Professionalism]
   - **What:** Let readers save several named Quran locations, not just resume one last location.
   - **Why:** Multiple bookmarks make it easier to return to study or memorization passages.
   - **How:** Add an explicit bookmark action on the current location and a small list for opening or removing saved locations.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Bookmark storage and its privacy expectations need a separate design.

24. **Show progress through a selected passage** — Priority 55% (Nice to have) [Best practices]
   - **What:** Show how far the locked reading position has progressed within the selected passage.
   - **Why:** A simple progress cue helps readers see how much remains without changing the Quran display.
   - **How:** Compare the locked ayah with the selected start and end, and present a small accessible progress indicator.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current location badge shows where the reader is, but passage progress needs a distinct, non-distracting design.

25. **Return to the live recitation position** — Priority 53% (Nice to have) [Professionalism]
   - **What:** Add a control to resume automatic following after manually browsing other lines.
   - **Why:** A reader can inspect nearby text without losing an easy way back to the currently detected position.
   - **How:** Keep the manual focus position separate from the latest locked position and add a clearly labeled return action.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Manual navigation and active-recitation behavior should be validated before adding another control.

26. **Save separate portrait and landscape layouts** — Priority 41% (Optional) [Best practices]
   - **What:** Remember different zoom and line-count preferences for portrait and landscape screens.
   - **Why:** The best reading layout can differ between a phone held upright and a wide monitor.
   - **How:** Store a small preference per orientation and switch only when the screen orientation changes.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Existing responsive framing should be used and observed before adding orientation-specific settings.

27. **Preview movement styles without changing the reading location** — Priority 67% (Nice to have) [Professionalism]
   - **What:** Add a short sample animation for each movement style in the reading controls.
   - **Why:** Readers can compare the feel of each option before moving through real Quran text.
   - **How:** Animate a temporary sample focus position, then restore the exact live position without emitting a reading event.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The new movement selector can be tried during ordinary reading before adding a separate preview action.

28. **Add a keyboard shortcut for movement styles** — Priority 55% (Nice to have) [Best practices]
   - **What:** Let keyboard users cycle movement styles without reaching the toolbar.
   - **Why:** A shortcut makes it easier to compare settings while keeping hands on navigation keys.
   - **How:** Add an unambiguous shortcut, document it in the toolbar tooltip, and test that text fields are unaffected.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The movement control is currently a single keyboard-focusable toolbar button.

29. **Tune focus and camera movement independently** — Priority 49% (Nice to have) [Professionalism]
   - **What:** Allow the focus highlight and camera to use different movement speeds.
   - **Why:** Some readers may prefer a steady camera with a more responsive line highlight, or the reverse.
   - **How:** Add two linked-by-default speed preferences and test them at line and page boundaries.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Keeping both motions synchronized is the calmer default; gather feedback on the three presets first.

30. **Keep movement controls available in full-book mode** — Priority 44% (Nice to have) [Professionalism]
   - **What:** Expose a distinct page-following movement setting in full-book view.
   - **Why:** Readers who use the full-book view may also want to soften how the camera follows the recitation.
   - **How:** Reuse the saved movement preference only if a separate full-book behavior can be defined without affecting page-turn gestures.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current control deliberately applies to focused line navigation only.

31. **Use a visible non-motion cue for line changes** — Priority 42% (Nice to have) [Best practices]
   - **What:** Add a brief subtle cue when the tracked line changes, alongside the animated movement.
   - **Why:** Readers who prefer less movement could still notice that tracking advanced.
   - **How:** Add a short-lived high-contrast label or outline that respects reduced-motion settings and screen readers.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Existing focus highlighting already identifies the active line; validate it with the movement presets first.

32. **Choose fullscreen page framing** — Priority 54% (Nice to have) [Professionalism]
   - **What:** Let readers switch fullscreen reading between full-page and text-focused framing.
   - **Why:** Some readers may want to see page edges for orientation while others prefer larger text.
   - **How:** Add a two-state framing control and keep the selected mode separate from user zoom.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The current 7-line fullscreen text crop should be tried before adding another display control.

33. **Apply text-focused framing to 5-line fullscreen** — Priority 51% (Nice to have) [Professionalism]
   - **What:** Offer the same optional side-margin crop when fullscreen focus shows five lines.
   - **Why:** Readers using five lines may also want larger text without switching to seven.
   - **How:** Reuse the text-band fit calculation and verify the full five-line band at short viewport heights.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The user specifically requested seven-line fullscreen; keep other line counts unchanged until feedback.

34. **Expose the current framing mode accessibly** — Priority 48% (Nice to have) [Best practices]
   - **What:** Announce whether fullscreen is showing full-page or text-focused framing.
   - **Why:** Readers using assistive technology or keyboard controls can understand why the page edges are hidden.
   - **How:** Add a localized accessible description that updates when the framing mode changes.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** Text-focused framing is currently automatic only for fullscreen seven-line mode.

35. **Preview fullscreen crop before reciting** — Priority 45% (Nice to have) [Professionalism]
   - **What:** Show a short preview of the fullscreen text crop before starting a recitation.
   - **Why:** Readers can confirm that their display size keeps the desired lines in view.
   - **How:** Add a preview action that uses the same camera calculation without changing the saved reading position.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The fullscreen view itself can be used to evaluate the new framing without an extra step.

36. **Offer text-focused framing in portrait fullscreen** — Priority 42% (Nice to have) [Best practices]
   - **What:** Check and tune text-focused framing for narrow portrait screens.
   - **Why:** A crop that works on a wide monitor may feel too close or clip text on a phone.
   - **How:** Test representative portrait sizes and cap the crop based on the visible line band and text block.
   - **Status:** ⏳ Unimplemented
   - **Reason Deferred:** The camera fit is bounded by available height; test the requested 7-line mode on the user's display first.

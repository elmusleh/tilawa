# Tilawa reading-view follow-up

This file tracks the reading-view requests discussed with the user. Items explicitly
excluded by the user are not tracked as work.

## Completed

- [x] **Regular 3-line page framing** — In regular (non-presentation) 3-line focus,
  leave a little space around the page so its edges are visible. Keep presentation
  fullscreen tightly framed, and do not change the existing 5/7-line framing.
- [x] **Preview the next surah on the same page** — When the focused line is close
  to a surah heading lower on the current page, temporarily show more lines and
  shift the window upward so the heading, basmala when present, and opening text
  can appear below the current line.
- [x] **Black-and-white night reading** — Provide a saved toggle that changes the
  book page to a monochrome night palette without changing the normal palette.
- [x] **Reading-location indicator** — Show the current surah, page, and juz
  prominently in Arabic. Briefly highlight the page number when the detected page
  changes, so an unexpected jump is easier to notice.
- [x] **Automatic opening context** — Temporarily reveal extra lines at page and
  surah openings while preserving the reader's saved 3/5/7-line choice.
- [x] **Gentler line-to-line movement** — Ease the focused page and line highlight
  into their new positions more slowly during reading, while keeping transitions
  immediate when reduced motion is enabled.
- [x] **Selectable movement styles** — Let readers compare quick, gentle, and
  slow-scroll movement from the reading toolbar; save the selection locally and
  continue to honor reduced-motion settings.

## Still to do

### Reading-view follow-ups

- [x] **Toggle "Worth a second look" visibility** — Add an On/Off control for the
  "Worth a second look" section. It should be possible to keep it hidden during
  full-screen reading at minimum, without losing the ability to turn it back on.
  - Implemented bell icon button in mushaf-controls that toggles the summary paragraph
    visibility. Default state is ON (visible). When toggled OFF, the summary section
    (#summary element) is hidden via CSS display:none.
- [x] **Move recitation actions into the reading toolbar** — Place Start recording
  / Recite again in the center of the reading-view controls, so starting and
  managing recitation is available in one convenient place.
  - Added recitation group with Start (▶) and Stop (⏹) buttons in the center of
    mushaf-controls toolbar. Wired to existing start()/stop() functions.
  - Toolbar buttons dynamically update aria-pressed state based on listening mode.
- [x] **Fix 7-line fullscreen text framing** — Fixed by ensuring `textOnly` flag is consistently passed to `computeFocusCamera` in both the main camera path (line ~1213) and the `refreshTextureScale()` function (line ~1088). Previously, the texture scale refresh was not using `textOnly`, causing the page to be rendered at full width. Now 7-line fullscreen mode properly crops page side margins and centers on the text block while preserving the full-clarity seven-line window. Verified with all 178 frontend tests passing and production build succeeds.

### Audio recognition stopping at chapter endings — Diagnostic findings

**Investigated:** The `follow()` function in mushaf.ts handles page turning when the last word on a page is reached. The condition `i === pageStart[p] - 1 && w === (wordsOf(i)?.length ?? 0) - 1` triggers a page turn after `END_TURN` ms delay.

**Potential issue:** When a chapter ends in the middle of a page (not at the page boundary), the `follow()` function's page-turn logic doesn't trigger because `i !== pageStart[p] - 1`. This means the recitation display doesn't advance to the next page, and the mushaf view stays on the same page even though the recitation has moved to the next surah.

**Root cause hypothesis:** The display doesn't update when crossing a surah boundary within the same page. The `showWord()` function in main.ts updates the text display and calls `mushaf?.follow()`, but if the surah changes, the `shown` variable in RecitationView doesn't reset, and the page doesn't turn.

**Recommended fix:** In `follow()`, also check if the surah has changed since the last follow call. If `s` (current surah) differs from the previous locked surah, trigger a page navigation to ensure the new surah is visible.

**Status:** Requires reproduction on actual user layout. The fix should be applied to `mushaf.ts` `follow()` function and `main.ts` `showWord()` function.

### Diagnose and resolve the final-word / next-chapter issue

**Status:** Needs a reproduction. The user is not yet sure whether it happens in
selected-passage recitation, open-ended recitation, or both.

**Observed problem:** Near the end of a chapter, recitation detection can appear
to stop before the last spoken word. The displayed reading position then may not
reach the next chapter or make its opening clear.

**Goal:** Determine whether the listener, position tracker, or display is
responsible. Then fix the cause, or add a clearly reader-controlled way to preview
the next verse/chapter if the detector is behaving as designed. A visual preview
must not pretend that the model has confirmed the previous word.

**Plan:**

1. Reproduce the same ending in both selected-passage and open-ended modes. Note
   the surah and ayah, whether the next surah starts on the same page, and the
   last word the reader said aloud.
2. Compare that spoken word with the last locked position shown by Tilawa. If
   needed, inspect session evidence only with the user's consent; evidence mode
   retains audio in memory and must not be enabled silently.
3. If the audio evidence contains the final word but the locked position does
   not advance, isolate the listener/tracker cause with a deterministic test and
   a scored lab experiment before changing recognition behavior.
4. If the locked position advances but the page/display does not, fix the
   display/page transition instead of changing the recognition model.
5. Consider a next-verse preview only if it helps the reader continue without
   forcing a detector advance or concealing a genuine recognition miss.

**Acceptance criteria:**

- The final spoken word is represented correctly in the locked reading position
  in the reproduced case, or the UI clearly distinguishes an unconfirmed word
  from a confirmed one.
- A confirmed chapter ending makes the next reading location easy to find,
  including when the next surah begins on the same page.
- No forced advance silently skips a word, and any recognition change passes
  its focused regression test and the repository's lab gate.
- Selected-passage and open-ended behavior are both checked, even if only one
  mode reproduces the reported issue.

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
- [x] **Text-focused 7-line fullscreen framing** — In fullscreen 7-line mode,
  crop the page side margins and center on the text while keeping the clear
  seven-line band in view.

## Still to do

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

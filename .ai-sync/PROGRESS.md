# Progress

## Reading-view improvements
- [x] Fit the page width in 3-line focus while keeping useful vertical context.
- [x] Show a little of the neighboring lines above and below the focus band.
- [x] Add persistent monochrome night-mode toggle.
- [x] Add Arabic surah/page/juz indicator and green page-change cue.
- [x] Add geometry tests, update changelog/ledger, pass the full frontend suite and production build.
- [x] Commit the implementation (`5da0daf`) and record its SHA.

## Current follow-up
- [x] Slightly zoom out in regular 3-line view only; leave fullscreen and 5/7-line views unchanged.
- [x] When a new surah begins a few lines below, expand and shift the focus window upward to show its opening.
- [x] Add tests, update changelog/suggestions, run frontend tests/build.
- [x] Commit and record the follow-up changes (`67416f7`).

## End-of-surah recognition
- [x] Trace the event flow and report a safe diagnosis/solution plan without changing recognition behavior.
- [ ] Compare selected-passage and open-ended mode because the user is unsure which reproduces the issue.

## Documentation request
- [x] Create `todo.md` with completed items, one unresolved issue, a safe diagnosis plan, and acceptance criteria.
- [x] Commit the checklist and changelog update (`8082118`).

## Gentler line movement
- [x] Add a toolbar control to cycle quick, gentle, and slow-scroll movement.
- [x] Save the choice locally and keep reduced-motion transitions immediate.
- [x] Test mode cycling and that movement speeds differ.
- [x] Run focused tests (19 passed), full frontend suite (177 passed), and production build/typecheck.
- [x] Commit implementation and documentation (`452ee28`).

## Text-focused 7-line fullscreen
- [ ] Reproduce and correct the reported extra page width in the actual fullscreen 7-line layout.

## New reading-view follow-ups
- [ ] Add an On/Off visibility toggle for “Worth a second look,” hidden in fullscreen at minimum.
- [ ] Move Start recording / Recite again into the center of the reading-view toolbar.
- [ ] Verify the 7-line fullscreen text crop against the user's actual layout before marking it complete.
- [x] Record these requests in `todo.md` and commit the documentation (`ba387d2`).

# QA record

**Automated run:** 22 December 2026, build `2026-12-21T19:16Z` (UTC, also shown under Exercise setup).
Windows 11, Google Chrome 159.0.8154.110, Node 24.18.0. Production build served from localhost, with phone
sizes emulated.
**Result:** 74 of 74 unit tests and 12 of 12 browser tests passed. Lint, typecheck and build passed.

PASS below means the automated test passed. **It does not certify a physical phone.** Those checks are listed
separately and none has been run.

## Nine acceptance checks (automated)

| # | Status | Action | Expected | Observed | Evidence |
|---|---|---|---|---|---|
| 1 | PASS | With the web server stopped and the browser set offline, save RM-001, then read IndexedDB directly | One request with the entered values | One row, all values match, status `pending` | `offline.spec.ts`, [request](screenshots/mobile-390-request.png) |
| 2 | PASS | After one online visit to the first screen only, close and reopen Chrome with the server stopped. Fully reload all 8 routes | Data and every route work | RM-001 present, 8 of 8 routes open, no console errors or failed requests | `offline.spec.ts` |
| 3 | PASS (image) | Both devices offline. Read a screenshot of A's code on B with the app's image import | ID, location and quantities match | Stored record equals A's, apart from local status | `handoff.spec.ts`, [preview](screenshots/mobile-360-import-preview.png) |
| 4 | PASS (image) | Import the same request again from the downloaded PNG | No new record | "Already on this phone", still 4 requests | `handoff.spec.ts` |
| 5 | PASS | Import a link, HTML, version 2, a negative count, an extra field, a broken file and an image with no code. Block the camera | Clear refusal, data unchanged | Each refused, database identical before and after | `handoff.spec.ts`, [camera unavailable](screenshots/mobile-390-camera-unavailable.png) |
| 6 | PASS | Simulate sync, keep both, reload, undo, confirm overlap, reload, simulate again | Decisions hold and the pair is not flagged again | 1,500 people after keep both, 1,000 after confirm, nothing to review | `handoff.spec.ts`, [review](screenshots/desktop-1440-plan-review.png) |
| 7 | PASS | Set all stock to 0 | All allocations are 0 | 0 for all 3 shelters and all 3 items | `handoff.spec.ts` |
| 8 | PASS | Set stock to 1500 / 2500 / 101 | Allocation capped, unused stock shown | 500, 500 and 1 unused | `handoff.spec.ts` |
| 9 | PASS | Change food from 600 to 800 | 300/180/120, then 400/240/160 | Exact match. The saved draft is marked out of date | `handoff.spec.ts`, [600](screenshots/desktop-1440-plan-600.png), [800](screenshots/desktop-1440-plan-800.png) |

## Other automated checks

| Status | Check |
|---|---|
| PASS | Camera path with a **simulated** video feed: a Bangla place name is read and imported. Camera tracks end after a read and when leaving 0, 30 and 400 ms after opening. Also under React Strict Mode |
| PASS | Same ID with changed contents: original kept, conflict shown |
| PASS | A failed write keeps the form, stores nothing, and works on retry. A double tap saves one request |
| PASS | A new build waits for **Refresh now**. A form open in another tab is not reloaded |
| PASS | Resetting the exercise leaves My register untouched |
| PASS | 360, 390, 768 and 1440 px: no sideways scrolling, touch areas at least 44 px, screenshots inspected |
| PASS | Overlap boundary (500/450 flagged, 500/449 not), chained overlaps, 2,000 random allocations, simultaneous imports |

## Physical phone checks: still open

These need two phones and the HTTPS address https://relief-mesh-liard.vercel.app. Fill in device, browser,
observed result and evidence.

| Status | Check | Device and browser | Observed | Evidence |
|---|---|---|---|---|
| NOT RUN | Offline ready on the Vercel production address (https://relief-mesh-liard.vercel.app) | | | |
| NOT RUN | Save, close and reopen in airplane mode on Phone A | | | |
| NOT RUN | **Night gate:** Phone B's live camera reads Phone A's screen, both in airplane mode | | | |
| NOT RUN | Rescan with the live camera adds nothing | | | |
| NOT RUN | Camera light goes off after a read, on Close, and when switching apps | | | |
| NOT RUN | Refuse the camera permission, then use a photo of the code | | | |
| NOT RUN | iPhone Safari: camera, offline reopen and PNG download | | | |
| NOT RUN | On-screen keyboard does not cover fields or Save | | | |
| NOT RUN | Screen reader pass (TalkBack or VoiceOver) | | | |

## Found and fixed during testing

- html5-qrcode's own reader missed some clean, valid codes (as few as 2 of 6 in one measurement). A second
  reader, jsQR, now checks full-resolution camera frames and images too.
- Leaving the scan screen while the camera was starting caused an unhandled error.
- Closing the full-screen code did not return keyboard focus.

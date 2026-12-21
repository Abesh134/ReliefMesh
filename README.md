# ReliefMesh

An offline field register for a **simulated** flood exercise in Feni, Bangladesh. A volunteer records a
shelter's needs without internet, hands the record to a second phone as a QR code, and a coordinator
settles possible overlaps and plans supplies. Everything runs and stays on the device.

"Mesh" describes people carrying records. There is no radio mesh, server, live sync, dispatch or identity
check, and the allocation is a demonstration, not humanitarian triage.

![Supply plan with 800 food packets](docs/screenshots/desktop-1440-plan-800.png)

## Run it

Tested with Node 24.18.0 and npm 11.16.0 on Windows 11.

```sh
npm ci
npm run dev        # development server, no offline support
npm run build      # typecheck and production build into dist/
npm run preview    # serve dist/ at http://localhost:4173, offline support included
```

| Check | Command |
|---|---|
| Lint, types, unit tests, build | `npm run check` |
| Browser tests against a fresh production build | `npm run test:e2e` |
| Regenerate app icons | `npm run icons` |

The browser tests and the icon script need Google Chrome installed. The browser tests also rewrite
`docs/screenshots`.

## Deploy on Vercel

Import the repository with the root directory left at the top level. `vercel.json` sets the rest: framework
Vite, build command `npm run build`, output `dist`. There are no environment variables.

Use one stable HTTPS address for the whole rehearsal. Each preview URL is a separate origin, so it has its
own storage and its own offline copy.

## Before going offline

1. Open the HTTPS address on each phone while online.
2. Wait for **Offline ready** under the header.
3. Turn on airplane mode, close the browser, then open the same address again.

The camera needs HTTPS (or localhost). When a new version is available the app shows **Refresh now** and
never reloads by itself.

## How it works

| Folder | Responsibility |
|---|---|
| `src/types.ts` | The frozen `ReliefRequest` contract, version 1 |
| `src/domain` | Validation, QR format, overlap review and allocation, with no React or storage |
| `src/db` | IndexedDB through Dexie, one transaction per action |
| `src/demo` | The fictional exercise |
| `src/features`, `src/ui`, `src/app` | Screens, shared parts, routing and offline support |

- **Two registers.** The exercise lives in its own database, `reliefmesh-exercise`. Resetting it cannot
  reach requests in `reliefmesh`.
- **Locking.** A request can be edited until its QR code is first shown, or it is consolidated.
- **QR format.** JSON with keys `v i s l p f w k u t d`, at most 480 bytes. Notes, status and review
  decisions are never included. Anyone who sees the code can read it.
- **Overlaps.** Same normalized location, and people counts within 10% of the larger. Nothing merges by
  itself. If a kept request is later excluded in favour of a third, the first one returns to review.
- **Allocation.** Each item is shared in proportion to confirmed requests, rounded by largest remainder.

Limits: 100,000 people and 1,000,000 of each item per request, 80 characters for a location.

## Limitations

- Not yet tested on physical phones. See [docs/QA.md](docs/QA.md).
- Data exists only in that browser. Clearing site data deletes it, and there is no export or backup.
- "Simulate sync" only processes records already on the phone.
- The interface is in English. Bangla place names and Bangla digits work.
- Saving a PNG depends on the browser. If a phone blocks the download, use a screenshot.
- `npm audit` reports 4 moderate advisories in the build tool chain (`vite-plugin-pwa` → `workbox-build` →
  `glob` → `minimatch`). None of that code ships to the browser.

## Credits

React, Vite, Tailwind CSS, Dexie, Zod, Recharts, qrcode.react, html5-qrcode, jsQR, Lucide, vite-plugin-pwa
and Workbox. The typeface is IBM Plex Sans (SIL Open Font License), bundled through Fontsource. Tested with
Vitest, fake-indexeddb and Playwright.

This code was written with AI assistance (Claude Code). The team is responsible for reviewing,
understanding, customizing and testing it before submission.

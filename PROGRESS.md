# Progress

**Stopping point:** FE0 to FE8 are built and pass automated checks. Physical checks remain. Backend work
(BE1 onwards) is not started and needs a new explicit instruction.

Branch `feature/reliefmesh-frontend` is pushed. `main` holds only an empty first commit. Nothing is deployed.

| Milestone | State | Where |
|---|---|---|
| FE0 Foundation, contract | Done. Vercel preview blocked | `src/types.ts`, `vite.config.ts`, `vercel.json` |
| FE1 Storage, offline | Done | `src/db`, `src/app/serviceWorker.ts` |
| FE2 Request form | Done | `src/domain/form.ts`, `src/features/requests` |
| FE3 QR share | Done | `src/domain/qr.ts`, `ShareScreen.tsx` |
| FE4 Scan and import | Done. Live phone camera not tested | `src/features/scan` |
| FE5 Overlaps, simulated sync | Done | `src/domain/review.ts`, `src/db/repository.ts` |
| FE6 Allocation | Done | `src/domain/allocation.ts` |
| FE7 Coordinator view | Done. No map (optional) | `src/features/plan` |
| FE8 QA and handoff | Automated part done, physical part open | `docs/QA.md`, `docs/DEMO.md` |

Checks last run on 22 December 2026: lint, typecheck, build, 74 unit tests, 12 browser tests. All passed.

## Blockers

- **Vercel preview:** needs Abesh's project and permission.
- **Physical handoff:** needs that HTTPS address and two phones.

## Next actions

1. Team: open the pull request into `main` and review it.
2. Abesh: connect Vercel (settings in README) and share one stable address.
3. Two people: run the physical table in `docs/QA.md`, starting with the night gate.
4. Shihab: record the demo with `docs/DEMO.md`.

## Choices the brief left open

- The exercise and a person's own requests are separate databases, not a flag on each record.
- Showing the QR code locks a request, because a copy may then exist elsewhere.
- jsQR was added as a second QR reader. See the end of `docs/QA.md`.
- Exercise IDs and times are fixed, so every rehearsal behaves the same.

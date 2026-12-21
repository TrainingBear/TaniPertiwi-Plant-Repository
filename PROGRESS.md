# Plant editor progress

The persistent specification is `~/Downloads/02-plant-editor-ui.md`. Server semantics come from `~/Downloads/01-plant-contributions.md` and the current checkout’s `docs/contributions.md`. Scope is U0–U5 in the web repository.

| Milestone | State | Evidence |
|---|---|---|
| U0 | Verified | Compared web `d7466e5` with handoff pin `b6835fe`. Android pin `6b6aab5` and its three contract files were inspected read-only. Incumbent desktop and narrow images are in `docs/plant-editor/before/`. The first new Chromium test failed because explicit edit was absent. |
| U1 | Implemented | Public browse and explicit editing, UUID validation, list restoration, optional session failure and localized states. T01–T02 in `tests/ui/plant-editor.spec.js`. |
| U2 | Implemented | All 55 EcoCrop keys, disambiguation gates, localized range validation and leaf operations. T03–T05 browser and Node tests. |
| U3 | Implemented | Field evidence, private staging, provisional preview, account-scoped recovery, and idempotent submit. T06–T09 in browser and Node suites. |
| U4 | Implemented | Existing private author and admin routes retain attempts, field-level comments, review checks and stable approval links. T10–T11 and T13 browser scenarios plus the PostgreSQL-backed workflow tests. |
| U5 | Revision link fixed. Physical mobile check open | 42 Chromium cases, 17 Node cases and four PostgreSQL-backed history cases passed in this checkpoint. The synthetic contributor flow passed in Firefox with Orca at 200% zoom. Older history was checked with Orca at 100%. The prior checkpoint recorded 30 Gradle cases, including the Firefox walkthrough at desktop and 360 px. |

## Modified files

| Path under `src/main/resources` | Editor work |
|---|---|
| `templates/plant-manager.html`, `templates/admin-review.html` | Indonesian catalog, edit and review page shells. |
| `static/plant-ui.css`, `static/plant-manager.css`, `static/admin-review.css`, `static/plant-images.css` | Shared tokens, responsive work areas, media and motion. |
| `static/plant-manager.js`, `static/admin-review.js`, `static/shared.js` | Browse and history routes, private review, shared controls and focus. |
| `static/plant-fields.js`, `static/plant-editor-state.js`, `static/plant-form.js`, `static/plant-editor.js` | Field registry, normalization and editor. |
| `static/plant-sources.js`, `static/plant-images.js`, `static/plant-drafts.js`, `static/plant-recovery.js`, `static/contribution-api.js` | Evidence, private staging, recovery, and typed requests. |

- `SessionController.kt` advertises capabilities and `ContributionReviewService.kt` supplies the stable approved revision. Tests cover both.
- `tests/ui`, the development-only Playwright config and lockfile, and the existing `src/test/browser` walkthrough cover the new flow.
- `docs/plant-editor` contains screenshot pairs and visual verification. `README.md` now documents the browser commands. The existing README Docker setup change is separate.
- The initial checkout already had Docker, Compose, README, skill-lock, handoff skill and IDE changes. The worktree and index are shared with the user. See `git status --short` for the exact current state.

## U5 checkpoint

- Approved links use the existing public history cursor to open and focus the published revision even when more than 25 newer revisions exist. The v14 link under a v65 head is covered by T13, including evidence, return to latest history, and keyboard pagination.
- The validation summary has an accessible name. Keyboard focus moves to loaded revision evidence and to the first entry after paging. Firefox ESR 153.5.1 at native 200% zoom gave a 330 × 447 CSS px viewport with no horizontal overflow during the synthetic contributor flow. Orca 48.1 emitted the validation, preview, receipt and revision announcements in the captured speech trace.
- See `docs/plant-editor/README.md` for the check scope and `build/plant-editor-evidence/u5-*` for logs and captures.

## Remaining verification

- Physical mobile software-keyboard coverage remains open. The captured Orca run covers one desktop screen-reader and browser pairing.
- Source dictionary resolution for gated EcoCrop fields is a separate data dependency.
- No commit was made. The shared index and pre-existing changes remain in place.

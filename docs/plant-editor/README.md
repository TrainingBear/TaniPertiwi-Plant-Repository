# Plant editor verification

## Direction contract

**Thesis** A contributor correcting one limit sees the plant, previous value, range and evidence requirement together.

**Visual language** A warm light canvas and white controls support reading in daylight. Green marks the active location and primary action. Text accompanies errors and missing evidence.

**Journey** Find Tomat, enter edit mode, change minimum pH, cite the matching table, preview and submit for independent review.

**First viewport** Within 1200 px the section index and evidence flank the pH controls. The optimal segment sits inside the absolute range. On phones the section selector and inline source action keep one reading order. A measured action bar yields to the keyboard.

**Form** seed: none (pinned) “a single work surface and a narrow margin for evidence”

**Finish** Inspect both widths and the exception states, document results and verify that public reads remain unchanged until approval.

## Test interfaces

The handoff specifies browser roles, labels, HTTP traffic and the registry for T01–T14. Synthetic fixtures isolate failure handling and visual states. The existing Firefox walkthrough and Spring tests exercise actual policy, storage, publication and review with disposable identities.

## Checkout and skill record

U0 compared web `d7466e5` with `b6835fe`. The later checkout already implements P0–P5. There were no applicable `AGENTS.md` files in the project or its ancestors and no maintained `DESIGN.md`. Read `PRODUCT.md`, `README.md`, `skills-lock.json`, `docs/contributions.md`, and the companion plan before work. The Android snapshot at `6b6aab5` matched the consumer’s pinned `PlantRepository.kt`, `Constants.kt`, and `Evaluator.kt`. The 55-column CSV and web registry match. Android consumer mappings gave context for disputed source definitions. The authoritative dictionary remains a dependency.

| Phase | Skill and decision | Evidence |
|---|---|---|
| U0–U5 | Local Impeccable, including shape, new-work, new-work-world, operate, and craft-floor. Used the supplied layout and tokens for an Operate surface. | The context launcher ran once and reported that engine 0.1.36 was unavailable. Read project context directly and used Chromium for the renders. |
| U0–U5 | Local TDD and codebase-design. Used the browser, API and pure operations as test interfaces. | Tomat’s first Chromium test failed at the missing explicit edit action. The final test observes the previous value, typed correction, and 25% diagram offset and width. Subsequent increments added red cases for missing evidence, draft recovery, typed submission, review reasons, and stale decisions. |
| U0 and U5 | Local better-interface and review-format. Fetched the seven accessibility, layout, writing, typography, color, UI and motion skill files from the locked upstream revision. | Reviewed the catalog, Tomat editor and review. The findings table below records the observed fixes and verification limits. [Pinned upstream skills](https://github.com/jakubkrehel/skills/tree/102958398bc713f27ac352d84c0d3efce0544e95/skills) |
| U1–U5 | Read the pinned Emil design engineering, animate, review-animations and its standards. Used native focus, responsive presses and interruptible dialog transitions. | T14 interrupts pointer transitions with Escape and the keyboard. Reduced motion uses only a pointer fade. [Pinned upstream skills](https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95/skills) |
| Checkpoint | Local handoff skill. Keep current phase and architectural decisions in persistent files and put the short handoff in the OS temporary directory. | See `PROGRESS.md` and `DECISIONS.md`. |

## Visual matrix

Six incumbent screenshots were captured at 1440 × 900 and 390 × 844. The editor and review were populated with synthetic records. A pending receipt and request-changes state in the new layout were outside the incumbent capture. Dates, author labels and plant values in these images are fixtures. Use the commands in the root README to reproduce the current captures.

| Viewport | Catalog | Missing photo | Invalid pH | Unsourced pH | Care preview | Feedback | Conflict | Pending receipt |
|---|---|---|---|---|---|---|---|---|
| 1440 × 900 | [PNG](after/1440-browse.png) | [PNG](after/1440-missing.png) | [PNG](after/1440-invalid.png) | [PNG](after/1440-unsourced.png) | [PNG](after/1440-care.png) | [PNG](after/1440-feedback.png) | [PNG](after/1440-conflict.png) | [PNG](after/1440-pending.png) |
| 1024 × 768 | [PNG](after/1024-browse.png) | [PNG](after/1024-missing.png) | [PNG](after/1024-invalid.png) | [PNG](after/1024-unsourced.png) | [PNG](after/1024-care.png) | [PNG](after/1024-feedback.png) | [PNG](after/1024-conflict.png) | [PNG](after/1024-pending.png) |
| 768 × 1024 | [PNG](after/768-browse.png) | [PNG](after/768-missing.png) | [PNG](after/768-invalid.png) | [PNG](after/768-unsourced.png) | [PNG](after/768-care.png) | [PNG](after/768-feedback.png) | [PNG](after/768-conflict.png) | [PNG](after/768-pending.png) |
| 390 × 844 | [PNG](after/390-browse.png) | [PNG](after/390-missing.png) | [PNG](after/390-invalid.png) | [PNG](after/390-unsourced.png) | [PNG](after/390-care.png) | [PNG](after/390-feedback.png) | [PNG](after/390-conflict.png) | [PNG](after/390-pending.png) |
| 360 × 800 | [PNG](after/360-browse.png) | [PNG](after/360-missing.png) | [PNG](after/360-invalid.png) | [PNG](after/360-unsourced.png) | [PNG](after/360-care.png) | [PNG](after/360-feedback.png) | [PNG](after/360-conflict.png) | [PNG](after/360-pending.png) |
| 320 × 640 | [PNG](after/320-browse.png) | [PNG](after/320-missing.png) | [PNG](after/320-invalid.png) | [PNG](after/320-unsourced.png) | [PNG](after/320-care.png) | [PNG](after/320-feedback.png) | [PNG](after/320-conflict.png) | [PNG](after/320-pending.png) |

The desktop evidence column shows the exact pH change. The phone uses a compact inline source notice before subsequent controls. At 320 px the four range inputs stack, so the full group requires scrolling. Narrow conflict values remain labeled and the approval control is disabled. The short viewport test verifies that the sticky bar returns to normal document flow.

## Interface review

| Domain | Evidence | Result |
|---|---|---|
| Accessibility | Native controls, focus return, visible error links, narrow 200% text and forced colors in T12 and T14. T13 exercises keyboard focus on the linked revision, evidence and older pages. | See the T12 follow-up for native Firefox zoom, Orca and hardware coverage. |
| Layout | Screenshots at all six widths with actual wrap and reflow assertions. | Corrected lost section clicks on blur at 1024 px. Verified after the fix. |
| Writing | Empty list, missing sources, blocked upload, conflict and pending states in T01, T06–T07, T09 and T11. | Indonesian copy names the state and the next action. |
| Typography | Checked system fallback in Chromium and Firefox, multiline care values, long names and URLs. | Preview uses labeled values for long fields. |
| Colors | Compared shared token pairs and ran forced-colors reflow. | Ink on canvas 12.22:1, muted on white 6.16:1, primary text 7.43:1, input edge 4.32:1, focus on white 6.51:1, warning 6.58:1, error 6.72:1. |
| UI | The author and review matrix shows the changed value, evidence and next available action. | Resolved state-specific layout and enabled-control problems below. |
| Motion | T14 compares pointer, reduced-motion and keyboard behavior and reverses the dialog during open. | Keyboard actions are immediate. Pointer movement is opt-in and only enters on infrequent actions. |

| Severity | Domain | Location | Before | After and observed result |
|---|---|---|---|---|
| High | UI | `static/admin-review.js:160` | Failed comparison refresh left the old decision usable. | T11 simulates HEAD_CHANGED and a failed refresh. The stale decision stays disabled and the note survives. |
| High | Accessibility | `static/plant-form.js:253` | Blurring a changed input rebuilt the section link during click dispatch. | Kept anchors and labels connected. The 1024 px matrix successfully advances to care and sources. |
| High | UI | `static/plant-manager.js:201` | A signed-out visitor opening an approved link older than the first 25 revisions landed on the latest history page. | A second cursor request opens and focuses the linked revision. T13 follows an author’s v14 link under a v65 head, opens its evidence, and returns to the latest history. |
| High | Accessibility | `static/plant-manager.js:231` | Loading published evidence or an older page removed the focused button and lost keyboard position. | Focus advances to the loaded evidence or the first newly loaded revision. T13 exercises both transitions. |
| High | Accessibility | `static/plant-editor.js:25` | Orca received focus on an unnamed validation summary without announcing its heading. | Orca announces the named landmark, the pH error link, and the invalid field with its message. T12 verifies the named region and focus return. |
| High | Layout | `static/plant-manager.css:61` | The incumbent fixed work area and a Firefox WebDriver click could obscure source controls at a viewport edge. | Measured sticky bar and scroll padding, static bar in short viewports, and centered native WebDriver clicks. Browser and narrow screenshot evidence in the test reports. |
| Medium | Writing | `static/admin-review.js:248` | Overlap displayed a result alongside conflicting values. | Verified T11 shows the three inputs and withholds a merged result on overlap. |
| Medium | Writing | `static/admin-review.js:122` | Blank request-changes reason was sent to the server before focusing the reason. | Verified T10 focuses a linked reason error before sending. |

Paths in the findings table are relative to `src/main/resources`. The review covers the automated and rendered scope above. Manual checks must close before full accessibility sign-off.

## Backend dependencies

- P0–P3 in the checked-out server provide stale-write rejection, stable UUIDs and heads, typed operations, reference validation, and transactional independent review. The client sends only fields that changed and keeps unsupported commands disabled when a capability flag is absent. See `docs/contributions.md`.
- This change adds capability flags to `/api/session` and `approvedVersion` to review detail. These describe wire support and the accepted revision. Role, ownership, exact attempt, sequence, head version and review token remain server checks.
- Private photo uploads use the existing authenticated staging route. Preview is explicit and account drafts omit files. Test coverage uses synthetic payloads and separate user sessions.
- Pending dependencies are the authoritative EcoCrop dictionary and the remaining accessibility checks below. Real Google OAuth and production deployment were outside this run. Android remains a read-only contract.

## Known limits for handoff

- T12 covers a mobile viewport and emulated touch. A physical mobile software keyboard still needs verification.
- Reviews require an independent administrator. Account availability and production data migration belong to the server runbook.

## Test evidence

Chromium 161 used Playwright 1.66.1. Node checks used Node 26.15.1. The Gradle checks used Java 21, PostgreSQL 17.12 and Firefox 153.5.1 ESR. The PostgreSQL test fixture generated its own database, test credentials and synthetic identities.

| Case | Observed automated behavior |
|---|---|
| T01 | Delayed results cannot replace the latest search. Search survives optional lookup or session failure. Empty and retry actions work. |
| T02 | Guest login fixture returns to the UUID. Wrong UUIDs block editing. CREATE omits target ID and base version. Missing capabilities hide mutation entry points. |
| T03 | 55 unique source headers. Six sections. Protected data stays visible and read-only. Resize preserves the raw edit without duplicating IDs. |
| T04 | Comma and dot normalize to one numeric leaf change. Undo restores the base. Invalid pH, negative rainfall and fractional days fail. Signed temperatures pass. |
| T05 | A watering correction sends one SET. It omits the missing EcoCrop record and unrendered siblings. |
| T06 | One source can cover two fields. Coverage updates after unlinking. AI alone and incomplete citations block send. Inline evidence retains focus and input across reflow. |
| T07 | Invalid files are rejected. HTTP preview is explicit. Local selections can be cancelled and recovered staged paths require no automatic requests. |
| T08 | Account changes isolate drafts. Storage failure shows memory-only status. Back asks before discarding. A newer head requires comparison and revalidation. |
| T09 | Enter in edit does not submit. Double-click and a lost response preserve one payload and key. 403 refreshes the session. 422 links to the field. 401 and 500 retain the proposal. |
| T10 | The reviewer requests changes with a reason. The author can reply, resubmit, and withdraw. Previous attempts remain readable. Rejection and approval have distinct outcomes. |
| T11 | Overlap and invalid merged ranges stop approval. Independent edits survive refreshed review. Old tokens cannot be retried with a new head. |
| T12 | The six viewport captures complete with no page overflow. 200% text, forced colors, keyboard focus, emulated touch, native Firefox 200% page zoom and the sampled Orca path pass. A physical mobile software keyboard remains open. |
| T13 | Guest public history makes no private request. An approved deep link opens the published revision beyond the first page with at most two page requests. Synthetic sentinels remain private. Server tests verify authorization and staged image protection. |
| T14 | Escape restores the safe opener during a pointer transition. Keyboard reversal, repeated section selection and a reduced-motion fade pass. |

The final Chromium command `CAPTURE=1 npx --no-install playwright test tests/ui/plant-editor.spec.js tests/ui/images.spec.js tests/ui/review.spec.js --output=build/editor-ui` passed 41 cases and refreshed 48 after screenshots. The separate `node --test --test-isolation=none tests/ui/*.test.mjs` run passed 17 checks. Exact PNG dimensions were checked for all 54 captures.

### Gradle and Firefox results

The combined run was interrupted, so the existing suite ran in two invocations. `./gradlew --offline --max-workers=4 test --rerun` with Firefox disabled passed 29 server cases, with the conditional browser case skipped. `./gradlew --offline --max-workers=4 test --tests '*BrowserWalkthroughTests' --rerun` with `GECKODRIVER` and `FIREFOX_MOBILE=1` passed the browser case at desktop and 360 CSS px in 1 minute 11 seconds. The updated WebDriver wait tolerates document replacement during navigation without dropping the expected text check. The walkthrough exercised two independent synthetic accounts, a request for changes, response, resubmission, stale review rejection, fresh review, approval, published history, withdrawal and rejection.

The combined result is 30 passed Gradle cases. XML and logs are under `build/plant-editor-evidence/`, with browser screenshots in `build/screens/`. The whitespace check passed for staged and unstaged changes.

### U5 follow-up on 2026-12-21

- Chromium passed 42 cases without recapturing the visual matrix. The approved deep-link test failed on the original first-page behavior and passed after the fix. Node passed 17 checks. A focused PostgreSQL-backed `PlantHistoryTests` run passed all four cases. See `u5-chromium-verified.log`, `u5-history-link.log`, `u5-node.log` and `u5-plant-history.xml` under `build/plant-editor-evidence/`.
- In headed Firefox ESR 153.5.1, the native zoom shortcut changed the viewport from 660 × 894 to 330 × 447 CSS px at 200% page zoom. Keyboard traversal with synthetic input reached the catalog, invalid pH, linked error, citation, preview and receipt. The botanical record’s long display name and the long citation URL reflowed without horizontal page scroll. The focused error and send controls were visible. See `u5-firefox-orca.log` and the two `u5-firefox-zoom-*.png` captures.
- Orca 48.1 on AT-SPI2 2.56.2 emitted the search and pH field names, the named validation region, the error link and the invalid field description. The validation region, preview heading, receipt heading, v14 disclosure and evidence heading each appeared once in the sampled trace. The historical path ran at 100% zoom. The isolated session captured Orca’s Speech Dispatcher output in `u5-orca-speech.log` without testing audible playback or other screen-reader pairings.
- No physical mobile device was available for the software-keyboard path. The Chromium touch emulation and the short-viewport layout check passed.

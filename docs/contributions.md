# Plant contribution handoff

## Scope and starting point

Web main b6835fe43b55799cc775a8b3b852a15cfa1c34a9 was clean. Android 6b6aab501c9e86f85a172cbab071616df202c912 had unrelated untracked IDE and build files. Both match the review. Android is read-only. No applicable AGENTS.md, glossary, interface ADR, or DESIGN.md was found. PRODUCT.md, the Gradle build, V1, tests, README and skills-lock.json were checked. Impeccable is present outside the lockfile.

The test surfaces specified in C01–C15 guide the TDD cycles. HTTP exercises policy, response shape and persisted outcomes. The pure merge and validation functions isolate edge cases. PostgreSQL checks migrations, constraints and transaction ordering. Browser checks cover interaction and recovery. The dataset fixture checks wire compatibility independently of native rendering.

### Changed files by responsibility

Kotlin files below are under `src/main/kotlin/com/trbear/tanipertiwi`. Resources are under `src/main/resources`. The six local commits follow P0–P5 in order. Review with `git log --reverse --oneline b6835fe..HEAD`. Use the complete series for rollout. P0 pauses the old approval path by default and P1 retires the old write routes. P3 enables the replacement review API and P4 supplies its matching client.

| Area | Files |
|---|---|
| Import and storage | `db/migration/V2__contribution_history.sql`, `db/baseline.sql`, CatalogReadiness, LegacyPlantDataImporter, DatasetService, ContributionBackfill, PlantDatabase, PlantRevisionStore |
| Commands and workflow | ContributionController, ContributionLedger, ContributionErrors, PlantContributionService, PlantFields, PlantMerge, PlantValidation, FieldEvidence, ContributionReviewService, ContributionQueue |
| Read and access policy | PlantManagerController, PlantManagerService, PlantHistoryController, SecurityConfig, SessionController, ContributionImages |
| Downloads and Android fixture | ContributionExportService, PlantDatabaseExportService, PlantRelease |
| Browser | `templates/{plant-manager,admin-review}.html`, `static/{plant-manager,admin-review}.{js,css}`, `static/shared.js` |
| Verification and setup | `build.gradle.kts`, `.gitignore`, `README.md`, this handoff, PostgresFixture, application and utility tests, contribution and plant test suites, FieldEvidenceTests, BrowserWalkthroughTests, `src/test/{resources,browser,android}` |

## Cutover and recovery

1. Require a second verified allowlisted admin before an admin submits an edit or revert. Stop all old application instances, revoke old writer access, and invalidate old review pages. Keep the site out of rotation during reconciliation. Take a custom-format pg_dump and restore to a separate empty database with pg_restore --exit-on-error. Verify the following inventory in both before starting a single upgraded instance.

```sql
select version, count(*), count(*) filter (where nullif(trim(scientific_name),'') is null) as missing
from plant_data.plant group by version;
select * from plant_data.import_run;
select status, count(*) from contributions.plant_contribution group by status;
select plant_id,count(*) from plant_data.ecocrop_record
group by plant_id having plant_id is null or count(*) > 1;
```

2. Compare counts with the saved inventory and archive a private contribution export separately from the public snapshot. Use a dedicated application writer. Restrict other roles to the public HTTP projections. Never grant direct table access to clients. History begins at the baseline number.
3. Before accepting writes, restore the tested dump on any failure. After accepting writes, pause publication and save a new dump including all attempts and events. Inspect the latest immutable snapshot and source binding against the projection, repair projections forward in one maintenance transaction, and rerun reconciliation. Never run the old writer. Correct a bad approved value through a selective revert.

### Reconciliation queries

Both missing-head checks should be empty. Compare the remaining reports to the pre-migration inventory. Never grant a person access to a legacy contribution solely because they present the same email address.

```sql
select p.id,p.version from plant_data.projection p
left join plant_data.plant_revision r on (r.plant_id,r.version)=(p.id,p.version)
where r.id is null or r.snapshot<>p.snapshot or r.eco_id is distinct from p.eco_id
   or r.candidates is distinct from p.candidates;

select c.id from contributions.plant_contribution c
left join contributions.contribution_version v on (c.id,c.current_attempt)=(v.contribution_id,v.attempt)
where v.contribution_id is null;

select id,version,jsonb_array_length(candidates) as sources
from plant_data.plant_revision where candidates is not null;
select c.id,c.status,c.quarantine,v.base_version,v.base_revision_id
from contributions.plant_contribution c join contributions.contribution_version v
  on (c.id,c.current_attempt)=(v.contribution_id,v.attempt) where v.legacy;
select a.event,count(*) from contributions.activity a where event like 'MIGRATED_%' group by a.event;
```

The disposable PostgreSQL 17.12 rehearsal used V1 and `src/test/resources/upgrade.sql`. A private Unix socket cluster ran `pg_dump -Fc -f before.dump initial` and `pg_restore --exit-on-error -d restored before.dump`. Sorted ID, version, JSON, status, and import marker comparisons matched. Three plants, four source rows (one orphan), five contributions and one import marker survived. The plant missing its scientific name remained addressable by ID. Running the post-import step twice produced three baselines at 12, 1 and 1, one two-candidate archive, five legacy attempts, two terminal decisions and eight events. Three open items require changes. Four owners were unknown and the remaining item lacked a target. Changing one v12 payload caused reconciliation to fail. Restoring the payload from the corresponding immutable head allowed reconciliation to pass again. The JDBC test repeats the drift and repair checks.

Unknown ownership and ambiguous links require a separate audited operator decision. The MVP has no automatic matching process. For an authorized identity reconciliation, verify the original provider and subject against independent records, record the evidence privately, link only the verified profile, and retain the old attempt and migration events. Do not turn a missing target into a new plant. Do not change an archived candidate in place. Keep ambiguous plants excluded until a reviewed mapping can be recorded.

## Review increments and verification

| Phase | Guidance and implementation decision | Evidence |
|---|---|---|
| P0 | TDD and codebase-design put the guard at the command interface and removed force approval from the browser. | C01, including the isolated comparison below. |
| P1 | TDD and codebase-design keep the post-import lock, canonical projection and immutable history separate from HTTP. | C05–C06, V2 reconciliation and the restore exercise. |
| P2 | TDD and codebase-design isolate leaf operations, normalized comparisons, merged validation and evidence. | C02–C04, C07 and C11. |
| P3 | TDD and codebase-design centralize receipts, row locks and publication. Controllers do not issue SQL. | C01, C07–C13 and C15. Races use a start barrier with independent committed requests. |
| P4 | Impeccable's Operate and Read guidance preserves the existing green palette, native disclosure controls and two-column catalog. TDD uses actual browser actions. | Firefox walkthrough, private sessions, error focus and narrow screens. |
| P5 | TDD checks the release interface against PostgreSQL. Better-interface and Impeccable guide the manual interface review. | C14, compatibility output and browser evidence. |

### Initial failures and red-to-green checks

The wrapper required a valid JAVA_HOME and a temporary writable GRADLE_USER_HOME. The first overlapping Kotlin builds hit an incremental cache collision. Subsequent comparisons used separate build directories. The original application with only Flyway core failed on an empty database with missing plant_data.import_run. The managed Spring Boot Flyway starter activates migrations. The original utilities test expected a string list while origin routes already returned translation and origin pairs. Its assertion now checks both properties and the response remains unchanged.

The original C01 HTTP test then failed on PostgreSQL's UUID versus varchar comparison. Repairing only the lock binding still gave a misleading 409 because updating an existing source sent varchar to JSONB. With both bindings corrected and the original overwrite logic preserved in a disposable copy, the override returned 200 instead of the expected 409. Removing the override passed the containment test. The final test also checks HEAD_CHANGED, independent merge and the applied diff. Other initial failures included deferred migration triggers during constraint validation, a missing source name in a validation fixture, and a browser test selecting an unrelated open proposal. The Gradle build and browser iterations were batched where shared build dependencies were unavailable. A separate failing execution was not captured for every assertion.

The second review reproduced a second baseline for one plant, an identity mismatch at merge, an incomplete cycle or harvest pair, a missing refresh instruction for an old browser, an empty 403 error, and a nested legacy value in a published diff. A separate release test rewound the projection to an older valid revision and demonstrated why checking the matching snapshot alone is insufficient. The migration now enforces a single root and an exact same-plant predecessor. During this review V2 was still unreleased and had only run on disposable databases. Never apply different V2 checksums to an existing installation.

The P0 and P1 snapshots passed their Gradle checks in 36 and 22 seconds. P2 started with three failures in ten tests and passed in 32 seconds after the fixes. The focused P3 run exposed the 403 and privacy regressions in two of seven tests. The corrected P3 suite passed in 65 seconds. The P4 walkthrough first failed at the missing second reference control. Testing the stale decision then exposed a missing CSRF token in the test's simulated second tab. Each browser now uses a separate WebDriver and BiDi port.

### Local checks

```sh
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
export GRADLE_USER_HOME=/tmp/tani-gradle
export TEST_PG_BIN=/tmp/tani-pg/usr/lib/postgresql/17/bin
export LD_LIBRARY_PATH=/tmp/tani-pg/usr/lib/x86_64-linux-gnu
./gradlew --version
./gradlew --max-workers=4 test --tests '*PlantMergeTests' --tests '*PlantValidationTests'
./gradlew --max-workers=4 test --tests '*Contribution*Tests' --tests '*PlantHistoryTests'
./gradlew --max-workers=4 test --tests '*FieldEvidenceTests' --tests '*PlantReleaseTests'
export GECKODRIVER=/tmp/tani-browser/geckodriver
export FIREFOX_MOBILE=1
./gradlew --offline --max-workers=4 clean test
```

The /tmp paths above describe this verification environment. Other installations can use the Docker fallback or installed PostgreSQL binaries and Firefox driver. The offline option assumes a warm Gradle cache. The mobile option also needs Python websocket-client 1.8.0. This run used the Debian python3-websocket package in a temporary PYTHONPATH. Browser screenshots are written to build/screens. Test logins are available only in the conditional test configuration on a loopback port with an ephemeral path.

The wrapper reported Gradle 9.7.1 and Java 21.0.13. The original three focused commands succeeded in 21, 54 and 50 seconds respectively. They used local PostgreSQL 17 binaries. Docker, real Google accounts and production data were outside the run. The backup and recovery exercise was repeated with the final V2 SQL and completed after the deliberate drift failure.

The final `clean test` completed in 2 minutes 36 seconds. The JUnit XML reports contain **28 tests, 0 failures, 0 errors and 0 skipped** across 15 classes. This includes the Firefox walkthrough at both widths. The isolated P4 run also passed in 68 seconds with `./gradlew --offline --max-workers=4 test --tests '*BrowserWalkthroughTests'`. The report is at `build/reports/tests/test/index.html`. The synthetic manifest was independently checked against the 88-byte JSON and 480-byte CSV using SHA-256. Git's whitespace check passed. The build still warns about the experimental Kotlin Lombok plugin, annotation processor discovery and deprecated CSV builder calls.

| Checks | What to look for in the tests |
|---|---|
| C01, C02, C03 | At v14 the lower pH is 5.5 and minimum temperature is 12. Only temperature is credited to the second author. Overlap returns 5, 5.5 and 5.8 with v13 intact. Both merge orders cover equivalent decimals, coupled ranges, mixed conflicts, preserved siblings and inaccessible paths. |
| C04, C05, C06 | Bounds and blanks are validated in context. Both startup paths reconcile. Missing sources remain absent on care edits, an existing UUID stays stable, and the two-source archive is locked. |
| C07, C08 | Two attempts, one merge, private notes, obsolete views, independent review, role mapping, CSRF, unknown owners, private export and image access. |
| C09, C10 | Simultaneous commands yield a single committed outcome. The same key replays. A forced insert failure permits a clean retry. Case-only duplicates produce one creation. |
| C11, C12 | Generated-only and unrelated evidence fail. The verified pH field has its own citation. A selective revert retains a later image. A subsequent conflicting edit prevents the inverse. |
| C13 | Renaming preserves counts and opt-out credit. Sentinel strings are checked in public JSON, the page and both CSV files. The list uses one grouped JDBC statement in PlantManagerService. A counting connection recorded one prepared statement for one, two and three matching plants. A replaced legacy object containing private text is excluded from the published diff. |
| C14, C15 | A repeatable-read export spans a concurrent approval. A blank dataset ID, an unverified contributed field on an allowed legacy plant, a rewound projection, a rename awaiting reassessment, an invalid number and an orphan each prevent a cut. Assignment, rejection, replay and stale resubmission are covered. |

### Operational limits

- An admin can start a correction or revert with a single configured account. Publication requires a different allowlisted admin. The deployment owner must provision that account before using these paths.
- Legacy open proposals require a new attempt even when a baseline number matches. Read-only original snapshots remain available to authorized reviewers. The system never derives edits from an unavailable base. Identity and source mapping need an operator. Public aliases are opt-in profile data with no self-service moderation screen.
- The browser and API support multiple references. Check the affected fields under each reference. Select additional fields explicitly when editing again. Citation titles, locators, creator and publisher information are public once approved. Reviewers should check those for personal information. The URL, context, method, usage details and private notes stay in the private workflow. Reviewers assess the scientific meaning and units. The server can check structure and numeric limits.
- Drafts are scoped to a browser tab and account. Closing the tab clears them. Missing mobile inputs, disputed claims and species changes requiring reassessment prevent a compatibility cut. A successful cut returns the complete set of files to its caller. No release distribution service is included.

## Android compatibility

`PlantRelease.capture` takes a dataset ID, an explicit timestamp and a set of permitted plant IDs for pre-existing unverified values. Start with the empty set. This exception covers only unverified values inherited from an import. Unverified contributed values, disputed claims, outdated heads and unknown schema versions block the cut. A discrepancy yields a private list and no files. No previous artifact is replaced. An accepted result contains the JSON catalog, CSV in the existing EcoCrop order, and a manifest with exact revision IDs and versions, byte lengths and SHA-256 checksums. The same inputs and database cut must yield the same bytes. The synthetic fixture deliberately permits one unverified legacy plant and labels it. Newly initialized databases allocate fresh revision UUIDs.

The pinned Android repository loads a serialized repository and attaches CSV rows by lowercased ScientificName. It expects float-compatible rainfall, temperature, pH, altitude and latitude bounds, integer cycle bounds, and source labels for texture, drainage and climate. The evaluator uses absolute latitude. Cycle scoring is disabled in this revision. Missing or malformed evaluator data is held for review even if the Android evaluator would silently ignore an exception. The web fixture is an intermediate compatibility check. There is no mobile asset installation, packaging, synchronization, public release endpoint or deployment.

The consumer's default Jackson mapper has no properties for web metadata. The UUID-keyed manifest maps scientific name to revision ID and plant version. The mobile JSON excludes `id`, `version` and `needs_scientific_name`. Web downloads retain their own shape. Android populates searchable aliases from EcoCrop COMNAME in `Plant.load`. A change to `common_names` alone can be visible in the web search while Android still finds only the old aliases. The fixture gives Testa prima the same alias, Contoh, in both sources. The pinned Android loader also assigns maximum display temperature and pH from the minimum optimal columns. The evaluator uses the separate absolute limits. Those consumer behaviors are unchanged.

To repeat the consumer check, use the Android SDK for the pinned build and work in a disposable source copy. No assets or local signing properties are copied from the Android project.

```sh
android="$HOME/StudioProjects/TaniPertiwi"
scratch=$(mktemp -d)
git -C "$android" archive 6b6aab501c9e86f85a172cbab071616df202c912 \
    build.gradle.kts settings.gradle.kts gradle gradlew gradle.properties app/build.gradle.kts \
    app/src/main/AndroidManifest.xml app/src/main/java app/src/main/res | tar -x -C "$scratch"
mkdir -p "$scratch/app/src/test/java/com/trbear9/internal"
cp src/test/android/CompatibilityTest.kt "$scratch/app/src/test/java/com/trbear9/internal/"
cp -r build/compatibility "$scratch/app/fixture"
(cd "$scratch" && bash gradlew --no-configuration-cache :app:testDebugUnitTest --tests '*CompatibilityTest')
```

The synthetic case uses rainfall 600, temperatures 15–25 °C, latitude −7°, altitude 200 m and the default tropical wet and dry climate. It expects scores 9 and 7 for the Android alluvial and laterite soil presets. It checks name lookup, the alias and the watering model value. PlantDetail uses that watering value for “Penyiraman”. Native screen rendering requires a separate device or emulator check.

The first offline builds lacked the Maven AAPT2 and Kotlin build tools. The verification used the installed SDK binary, resolved missing dependencies and retried interrupted compilations with Gradle 9.3.1. The final check used the warm cache and forced the unit test to read the newly generated fixture. The command in the temporary checkout used these options.

```sh
export ANDROID_HOME="$HOME/Android/Sdk"
export GRADLE_USER_HOME=/tmp/tani-android-gradle
export GRADLE_RO_DEP_CACHE="$HOME/.gradle/caches"
"$HOME"/.gradle/wrapper/dists/gradle-9.3.1-bin/*/gradle-9.3.1/bin/gradle \
  --max-workers=2 --no-daemon --no-configuration-cache --offline \
  -Dorg.gradle.jvmargs="-Xmx1300m -XX:ActiveProcessorCount=2" \
  -Pkotlin.compiler.execution.strategy=in-process \
  -Pandroid.aapt2FromMavenOverride="$ANDROID_HOME/build-tools/36.0.0/aapt2" \
  :app:testDebugUnitTest --rerun --tests '*CompatibilityTest'
```

The strict Android test rejected the first draft with UnrecognizedPropertyException on `id`. After moving metadata to the manifest, the compiled consumer test passed against the final artifacts. Android's Searcher matched TESTA and contoh, the model contained Pagi, and Evaluator returned 9 and 7. The Android checkout was unchanged.

## Interface review

The review covers the two Indonesian Thymeleaf pages, ES modules, native controls and CSS in the web project. PRODUCT.md describes a compact catalog for ongoing work. The Impeccable context helper could not run in the available runtime and cache, so the product document and available references were read directly. The seven domain helpers for better-interface were unavailable. All seven automated skill reviews are **Not reviewed**. The manual inspection and Firefox results follow.

| Domain | Evidence inspected manually | Result |
|---|---|---|
| better-accessibility | Form labels, live regions, invalid submission, approval and history keyboard actions | Focus and label checks passed |
| better-layout | Catalog at 320 and 360 CSS pixels and review comparison at 360 | Values stack vertically and long content wraps |
| better-writing | Indonesian feedback, disabled reasons and approved detail | Obsolete request and merge prompt corrected |
| better-typography | Long botanical names and source URL, 200% root text size in catalog | No document overflow |
| better-colors | CSS foreground and background pairs | Body on white 13.6 to 1, secondary text on page 6.4 to 1, primary button above 10 to 1 |
| better-ui | Anonymous detail, draft, changed values, attempts, history, empty search | Publication state and action availability checked |
| better-motion | CSS and native disclosure controls | No custom motion or animated transition |

| Severity | Domain | Location and reproduction | Before | After | Why |
|---|---|---|---|---|---|
| HIGH | UI | Sign out and open a plant | Editable controls still visible | Read-only fields and a sign-in link | Prevents starting edits that cannot be submitted |
| HIGH | UI | Open an imported plant with an unfamiliar difficulty and edit another field | Missing select option could produce a removal | Add a labeled legacy option | Preserves the value until explicitly edited |
| MEDIUM | Writing | Reopen an accepted resubmission | Earlier change request and merge instructions appeared current | Show instructions only while open and retain feedback in its attempt | Prevents unnecessary resubmission |
| MEDIUM | Layout | Compare a long source URL at 360 px | Four columns compete with the link | Stack comparison values and wrap links | Keeps the decision and its evidence readable |

Run `BrowserWalkthroughTests` with GECKODRIVER and FIREFOX_MOBILE as above. Independent Firefox sessions take the roles of author and reviewer. The author submits pH 5.5 with two references after recovering a draft across a reload. The reviewer asks for the table number. The author replies on the pH path and resubmits with Tabel 2. The test simulates releasing and reclaiming the item in another tab. The outdated decision returns 409. The note survives and approval stays disabled until the reviewer checks the claim again. Use Space on the checkbox, Tab through the decision controls and Enter on approval.

The author sees two attempts and both sources. After withdrawal and rejection of separate proposals, a signed-out search still finds two revisions including import. Enter expands the history disclosure and the evidence view shows Tabel 2. The script checks focus on the first missing title, the presence of labels and status regions, stacked comparison values and no results for an unknown name. Generated evidence is under `build/screens` in review, attempts, history and catalog PNG files.

The second pair of Firefox sessions repeats the workflow at 360 CSS pixels and proposes 5.6. Signed-out history shows v3, the change from 5.5 to 5.6 and both sources. Each pass accepts the native withdrawal and rejection prompts and checks the resulting private statuses. An earlier driver run missed a prompt. The test now waits for the expected text before accepting. Overlapping runs interfered with Gradle report generation. Run one build per working directory.

**Not verified** with a speech synthesizer, physical phone, browser-level page zoom, or a complete keyboard-only session. The 200% test enlarges root text in the catalog. The 320 px check uses an embedded catalog. The 360 px workflow uses a live Firefox viewport set with WebDriver BiDi.

**Approve** for the manually inspected states. Automated domain reviews remain **Not reviewed** for accessibility, layout, writing, typography, colors, UI and motion.

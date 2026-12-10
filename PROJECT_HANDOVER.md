# Continuity AI — PROJECT HANDOVER (for a new conversation)
Last update: 2026-12-10 — **AI Project Builder (Live only)** added; see §10 and `reports/project_builder/`. Before that: 2026-12-09 Final Pre-Freeze (HF-07..HF-10; `reports/FINAL_PREFREEZE_REPORT.md`, spec deltas `reports/SPEC_UPDATES_FINAL_PREFREEZE.md`). Development PC: `C:\Users\shale\Desktop\ClaudeAI_ServiceNow-Project\continuity-ai` (no .git; Git `ClaudePC` is an old empty state — never use it as source). Use `npx.cmd` (PowerShell execution policy blocks npx.ps1); REST checks with `curl.exe` (Windows PowerShell 5.1 drops the SDK cookie). Language with the user: Hebrew. This file is the entry point; details are in `reports/`.

## 1. What this is
- **Project:** Hackathon POC "Continuity AI" for ServiceNow, built with the Fluent SDK (now-sdk 4.14.3).
- **What it does:** absence request in the portal → real Flow → manager approval in a native Workspace → simulated AI agents (scan, match, handover) → replacement decision → execution engine moves hours (EWT + Time Cards) → Action Log, alerts, handover.
- **Agents:** the 3 AI agents are SIMULATED by deterministic server scripts, by user decision.
  - Everything else is real.
  - On hackathon day the simulation layer is to be replaced by real LLM agents, keeping the rest unchanged.
- **Spec:** `continuity-ai-hackathon.zip` (received via WhatsApp on the new PC; same content as "(2)": U-1 + updated Phase 04). Its `visuals/` folder = the 24 UI reference images + prototype.
  - 16 phases, plus `DECISION_UPDATE_U1.md` (U-1 overrides D-3 / D-4 / D-9).
  - The UPDATED Phase 04 (6 variables, CCS-1..4, `ContinuityCatalogAjax`) is in that ZIP.
  - UI references: `visuals/` inside the spec ZIP (24 images + `prototype_interactive.html`).
  - The references are visual only; the spec and decisions are the source of truth (e.g. no skill-match %).

## 2. Instance and scope
- **Instance:** `https://dev493739.service-now.com` — POC only, not the competition instance.
  - SDK alias `ContinuityAI` (admin).
  - Never type passwords; the user signs in.
- **Active scope:** `x_2326042_contin` (sys_app `390eda637d014c12a7a5b91fb66cb93d`). Every spec name `x_2316178_contin_0…` maps to `x_2326042_contin…`.
- **Old scope:** `x_2316178_contin_0` (`35f8e15683a85310e1615529feaad35a`) must NOT be touched.
  - It holds documented leftovers: F1 (3 metadata records + 13 `update_xml` rows) and 4 platform `one_api_*` records created 13:13 by an admin UI session.
  - Do not delete without approval.
- **admin's `apps.current_app` = new scope.**
  - The user authorized switching to Global only when the spec needs Global records, then back to the new scope.
  - Persist the setting with `gs.getUser().savePreference('apps.current_app', …)`.
- **Global records:**
  - Catalog item "בקשת היעדרות" `6632da1993815b10be68f925b503d633`, bound to Flow `Continuity – Absence Request` (`39aaf50f6cdb4906ae65ed485aeb2f66`).
  - 6 variables and 4 CCS (CCS-1..CCS-4).
  - Seed users / groups / department.
- **Workspace (Shell A):**
  - `/x/2326042/continuity-ai/app`.
  - Page registry `6499ff5389384feea36ba04d53a1d43d`, app config `0ce071c090c440eb8e23fbe8d61f3de0`.
  - Custom element `x-2326042-contin-app`.
  - Shell B UI page `x_2326042_contin_workspace.do` is kept as a backup only. Its menu module is "Continuity AI – Shell B (גיבוי)"; the main module is "Continuity AI Workspace".
- **Seed users:**

  | User | sys_id | Role |
  |---|---|---|
  | cai.maya | e6e0965593815b10be68f925b503d680 | dept head SOW |
  | cai.or | 76e0965593815b10be68f925b503d689 | team lead DEV |
  | cai.itzik | b2e0965593815b10be68f925b503d692 | member DEV |
  | cai.lior | f2e0965593815b10be68f925b503d68f | — |
  | cai.daniel | 36e0965593815b10be68f925b503d68c | — |
  | cai.shira | 3ae0965593815b10be68f925b503d6a1 | — |
  | cai.omri | b6e0965593815b10be68f925b503d6a7 | — |
  | cai.noa | f6e0965593815b10be68f925b503d6a4 | — |
  | cai.tamar | 76e0965593815b10be68f925b503d6aa | — |
  | cai.yair | fae0965593815b10be68f925b503d6b9 | — |
  | cai.sivan | bae0965593815b10be68f925b503d6bc | — |
  | admin | 6816f79cc0a8016401c5a33be04be441 | — |

  - DEV group `26e0965593815b10be68f925b503d634`, QA `26e0965593815b10be68f925b503d63c`.
- **Full component inventory with sys_ids:** `reports/INSTANCE_INVENTORY.csv` (830 rows).

## 3. Working rules (the user's, binding)
- No deletions of components or data.
- No Reinstall.
- No Reset of demo data. Resets only through the verified isolated RESET-01/02, and only if the user asks.
- No changes to the old scope.
- No changes to global System Properties without approval. `sn_atf.runner.enabled` is approved only temporarily per ATF run; restore it to `false` afterwards.
- No Commit / Push without approval. Repo `shalev1730/ContinuityAI`, branch `ClaudePC`, folder `ContinuityAI\continuity-ai`.
- Don't rebuild working components, don't create duplicates, don't add features beyond the spec, don't change approved business decisions.
- Do not mark anything PASS without real testing (not code existence, not UI only). Manual tests ≠ ATF.
- Business actions are done through the intended UI as the right user. Read-only queries for verification are allowed. Test data must be isolated from the demo.
- Work autonomously; document blockers and continue.
- The user prefers focused rounds: no full re-audit, test only what changed, deliver one ZIP. Avoid token waste.
- The user tests in the instance between rounds (as maya). Start each round with a read-only "changes since last round" scan.

## 4. Architecture
- **Fluent sources:**
  - `src/fluent/tables/tables.now.ts`: 7 tables. Unique indexes on `employee_profile.employee` and `resource_plan.project_task`; RQ-EWT-1 qualifier with `,m2m` (spec fix).
  - `src/fluent/security/security.now.ts`: role `x_2326042_contin.user`, ACLs.
  - `src/fluent/server/server-logic.now.ts`: Script Includes, BRs, REST API `Continuity Contract` (base `/api/x_2326042_contin/continuity/v1`, contracts C-01..C-17), `ContinuityCatalogAjax`, the test property `x_2326042_contin.test.fail_transfer`.
  - `src/fluent/actions/*`, `src/fluent/flows/absence-request.now.ts`: Flow with script steps: validate → approval → freeze → Agent 1 + 2 → decision loop → finalize → close.
    - **Round 4:** the loop waits **4 h** per iteration (was 30 s; the platform caps a loop at 1000 iterations → ≈166 days of life). It is the FALLBACK executor of decided items and the period-end closer; it stops when the request is inactive, every live item is executed, or there are no live items left (U-1).
  - `src/fluent/ui-pages/workspace-shell-a.now.ts`:
    - The Workspace with `defaultRecordOverrides` for `chrome_toolbar` (Round 4 rail: דף הבית→`app` (landing), רשימת היעדרויות→`absences`, היעדרויות שמחכות להחלפה→`pending`, התראות→`alerts`, עובדים→`employees`, then platform `List` LAST with `availability.roles=['admin']`; the generic platform Home item is removed).
    - ux_route ACLs: `continuity-ai.*` (role x_2326042_contin.user) and `now.continuity-ai.list` (admin only).
    - `chrome_tab.contextual` = record, ritm, profile, handover.
    - Routes `absences`/`pending`/`alerts`/`employees`/`absent` share the app screen type; `ritm`/`profile`/`handover` take field `sysId` and open as tabs.
  - `src/fluent/ui-pages/workspace.now.ts`: Shell B and the menu modules.
  - `src/fluent/tests/cai-core.now.ts`: 22 tests in suite `CAI – Core` (sys_id `4a37f50c8ea948579ad844fba7daa1d8`) plus suite `CAI – Core (safe, server)` (T01–T10, T17, sys_id `606e95ba7b1b41f8b0b2819d5ed3f8d9`). Round 4: T18–T22 self-contained (own fixtures in the week of 2027-04-04, marker `absence_description=CAI-ATF-Txx`); UI steps T11/T11b–T16 on the native Workspace, step timeout 5 min.
- **Server code:** `src/server/script-includes/`
  - `ContinuityContract` (C-01..C-17; C-05 has additive `tasks` / `marks`, C-13 additive `required_skills`). Round 4:
    - **C-12 executes at once:** a RITM decision → `FlowSupport.executeItemNow` (Agent 3 for the item: execution + handover; engine alone in degraded mode) → `finishIfDone` (FL-3 + close when every live item is executed / none left) → the answer is the REAL result (`_ritmResult`: executed / executing / failed / blocked + reason). Manual decisions execute as before and also finish a formal request they fully covered (`_finishCoveredRequests`).
    - **C-12 replay** (same request_id) returns the stored result only to the department head of the absent employee (D-6), also after the request closed.
    - **C-10** is live: ranking / capacity / skills / explanation from current data via `CV.rankCandidates` + `CV.explain`; a stored Agent-2 text is used only if free hours, skills AND required hours are unchanged; stored options only while still recommended and valid, otherwise `CV.buildOptions` builds current ones. `manualOptions` = non-recommended team members + department, zero capacity not selectable.
    - **C-14** `canManualContinuty` = **HF-05:** department head of the user AND the user has a relevant freeze / absence period (`_mayManual`; not dependent on the number of tasks; no tasks → "אין משימות הדורשות החלפה."). The same check is enforced by C-16, C-17 and C-12 (manual path, at decision time). Supersedes R4-17.
    - **C-08** details include `description` (catalog variable `absence_description`) — HF-01.
    - **HF-04:** EWTs whose hours were all moved (planned 0) are kept (history / rollback / Action Log references — the spec defines no deletion) but are ignored by the scan (C-15, Agent 1) and shown as "השעות הועברו למחליף" in Profile / QuickPreview / handover.
  - `ContinuityCoverage`: items per U-1 live (Round 4: live required hours win over the Agent-1 snapshot), candidates, placement / validation, `isExecuted` = latest decision has an `exec_item` success row; Round 4: `execState` / `itemStatus` (pending / decided / executing / executed / failed / blocked + reason), `rankCandidates`, `explain`, `buildOptions`.
  - `ContinuityExecution`: engine with exec_claim, per-row restore §4.4, deep-copied before snapshot, test fault hook; Round 4: **post-write capacity guard** — after writing a replacement row the day totals are re-read; an over-capacity day (concurrent execution in another session) restores that row and fails it with a clear reason.
  - `ContinuityFlowSupport`: Flow steps, `_closeRequestIfDone` closes the REQ; Round 4: `executeItemNow`, `finishIfDone`, `runStatus` (all_executed also when 0 live items), `closeRitm` replay-safe (an inactive request is not closed twice).
  - `ContinuityAgentTools` / `ContinuityAgentRunner`: agent simulation; replace `Runner.run` with real agents later.
  - `ContinuityStore`, `ContinuityStatus`, `ContinuityCapacity`, `ContinuityDates`, `ContinuityAccess`.
- **Client:** `src/client/` (React in a shadow root)
  - `app.tsx`: no own sidebar; the route comes from the Workspace URL. Navigation = `history.pushState` + `popstate`, which the shell routes or opens as a tab. The main tab follows main routes; record tabs are fixed to their record.
  - `components/common.tsx`: routing, `useLoad` (refetch on `cai:changed`), own Modal / TabBar / PageHead / Field / Pill / AiBox.
  - `views/*`: Home + board, AbsenceList, AbsentEmployees, Alerts, Employees, Profile, RitmPage, CoveragePicker, ManualWizard, ScanModal, QuickPreview, HandoverPage. Round 4: RitmPage shows the real item state + reason + next step (no "≈30 s" promise); CoveragePicker shows recommended cards (team, free hours, matched / missing skills, short text) and a manual select; wording per the R4-16 dictionary (החלפה יזומה, סריקת משימות, …).
  - `app.css`: tokens from the prototype palette, light and dark. `styles.ts` is generated by `now.prebuild.mjs`.
- **Build / deploy:**
  - `npx.cmd now-sdk build` then `npx.cmd now-sdk install -a ContinuityAI --connect-timeout 60`. Retry on a connect timeout. Before every install compare `dist/app/update` with the previous build: no record file may disappear.
  - Background scripts: `npx now-sdk exec -a ContinuityAI --scope <x_2326042_contin|global> -f <file> --reason "..."`.
- **Seed / test scripts:** `seed_scripts/`
  - SEED-01/02, RESET-01/02 (isolated).
  - CATALOG-01: Phase 04 Global records; switches the app to Global, then to the new scope.
  - VERIFY-03/04/16, AUDIT-01/02/03 (inventory), TEST-01 (unique constraints), TEST-04 (ref qualifier).
  - Round 3: TESTDATA-R3_fixture, EVIDENCE-R3_probe / manual, TEST-R3_fault_switch, TEST-R3_parallel_execute, ATF-R3_runner_switch.
  - Pre-freeze hotfix: TESTDATA-HF_fixture (sets base / new / new2 / freeze / freeze_new, weeks 2027-05-02 and 2027-05-09), HF-PROBE_tasks (read-only Before/After).
  - Round 4: R4-DIAG-01..04, R4-TEST-01/01b/12/12b, TESTDATA-R4_fixture (F1–F7), TEST-R4_fault_switch, ATF-R4_runner_switch, R4-ATF-RESULTS_read, R4-RECOVER-01, R4-SKILLS-01, R4-CATALOG-02 (CCS-1/2 text), R4-FIX-DEPTHEAD_restore_maya. SEED-02 source carries the R4-15 skills (not re-run).
- **Browser impersonation for tests:** `POST /api/now/ui/impersonate/<user sys_id>` with header `X-UserToken: g_ck`, run from a page on the instance. Return to admin the same way.

## 5. Spec decisions in force
- **U-1 (overrides D-3 / D-4 / D-9):**
  - An item exists for every EWT of the absent employee whose RP window overlaps the absence and whose planned_hours > 0. Required hours = that EWT's planned hours.
  - Item days = the employee's workdays in the overlap.
  - Placement fills from the earliest day, within free capacity.
  - The absent employee's hours are reduced from the latest day backward.
  - 1–2 replacements per decision.
- **U-2:** seed / reset are scoped background scripts.
- **D-6:** decisions and Manual Continuity belong to the department head only.
- **D-7:** role scoping (head = department, lead = team, member = own team).
- **D-1:** "absent" = absence cards only, not freeze.
- **Updated Phase 04:** absent_user defaults to the logged-in user; `dept_head` is read-only and filled by CCS-3/4 through GlideAjax; the existing Flow binding is kept.
- **No skill-match percentages** anywhere.
- **Final Pre-Freeze spec deltas (`reports/SPEC_UPDATES_FINAL_PREFREEZE.md`):**
  - HF-07: a new Project Task automatically gets ONE Resource Plan (AUTO-RP; VAL-5 copies group/dates; unique index kept).
  - HF-08 (replaces Phase 02 §4.3): department head / team lead create + update tasks, plans, EWT and WORK cards in their
    scope (ACL on the stored record + SEC-1 `ContinuityWorkGuard` on the saved values, incl. re-assignment source and target).
    Members read only; no delete rights added; Action Log append-only; computed hours read-only on every channel; freeze /
    absence cards only via the absence process. The engine (execution / Flow support) runs inside `ContinuityWorkGuard.engine()`.
  - VAL-8 one EWT per employee per plan; VAL-9 one work card per EWT per week; VAL-10 an EWT's employee / plan are fixed once
    time cards point to it. `is_replacement` is engine-only (field ACL + SEC-1) — review follow-up, evidence 65.
  - POC limitations: duplicate EWT/cards created by two sessions at the same instant rely on VAL-8/9 (no unique index); C-13
    still accepts a flag set by admin / seed (demo record PRJTASK001248).
  - HF-10: `new_task_absent` disappears only when the hours were actually moved; labelled by the latest decision's state.
    C-12 → 409 while the previous decision of the item is executing (claim < 10 min).
  - HF-09: handover = structured, source-based output of the simulated Handover agent (`analyzeHandover`, rules version 3);
    ownership only from explicit text; C-13 only for the replacement (others 403); page with 4 tabs.
  - HF-04: emptied EWT / cards are KEPT (approved).

## 6. Done so far (summary; details in REMEDIATION_REPORT.md)
- **Rounds 1–2:**
  - Audit F1–F17, with REST path, handover, labels and meter fixes.
  - Shell A built.
  - Phase 04 completed per the updated spec.
  - Workspace menu entries added.
  - Unique constraints verified.
  - Phase 16 demo created (RITM0010006–0010010, D=14 dates).
- **Round 3:**
  - Native left-rail navigation, routes and tabs.
  - Full UI rework to the references; C-05 / C-13 additive fields.
  - Defects fixed:
    - R3-1: RITM items are live per U-1. This was the cause of RITM0010010 not closing.
    - R3-2: false future-involvement alert.
    - R3-3: before-snapshot deep copy.
    - R3-4: `isExecuted` after a partial failure.
    - R3-5: RITM page refresh.
    - R3-6: handover skills.
  - Route and tab labels are in Hebrew.

- **Round 4 (2026-12-09, details `reports/ROUND4_REPORT.md`, log `reports/ROUND4_PROGRESS.md`):**
  - R4-10 root cause: the Flow's 30 s decision loop hit the platform cap of 1000 iterations (~8.6 h) → RITM0010009's Flow in
    ERROR; decisions never executed. Now C-12 executes a RITM decision at once (FlowSupport.executeItemNow) and finishes the
    request (finishIfDone); Flow wait = 4 h (fallback + period-end closer); item state = execState (pending/decided/executing/
    executed/failed/blocked + reason). RITM0010009 recovered with approval (Closed Complete).
  - Also fixed: covered requests stayed "בעיבוד" (runStatus 0 items + _finishCoveredRequests); post-write capacity guard for
    parallel executions (ContinuityExecution); snapshot required_hours overrode the live remainder after a partial failure.
  - R4-01/03 shared rules CV.rankCandidates / CV.explain (C-10 live); R4-17 C-14 = department head always; R4-02 CCS-1/2 text
    (R4-CATALOG-02); R4-08/09 rail (no Home, List last admin-only + ux_route ACL now.continuity-ai.list); R4-16 wording;
    R4-15 skills added to 7 profiles (R4-SKILLS-01, approved).
  - ATF reworked (reports/R4_ATF_CHANGES.md): mtom lookup, isolated self-contained T18–T22 (April 2027 fixtures), native UI
    tests T11–T16 (step timeout 5 min).
  - Isolated R4 data: PRJTASK002008–002012, 002015; RITM0010017–0010020 (closed), RITM0010024 (standing ATF T15 fixture,
    replacement_review, keep undecided). ATF write runs create REQ/RITM 0010021+ and CAI-ATF tasks in the week of 2027-04-04.

## 7. Tests
- **Manual / functional:** all PASS (round 3). See `reports/MANUAL_TEST_REPORT.md` §Round 3 and evidence 20–38.
  - 25-step E2E: RITM0010011 / PRJTASK002003.
  - Manual Continuity: PRJTASK002004.
  - Rollback: PRJTASK002005; then a new decision on the remaining hours.
  - Concurrency: RITM0010012 / PRJTASK002006.
  - Server date validation: RITM0010013.
  - Rejection: RITM0010014.
  - Unauthorized REST, Scan, C-14/C-16, dark mode, refresh persistence.
- **Earlier rounds:** results in the same report, plus `evidence/06–17`.
- **ATF (real run, round 3):** 8 Success; 3 Failure (T05, T09, T10 — seed / demo state changed, not a defect). See `reports/evidence/36_r3_atf_results.md` and `reports/ATF_REPORT.md`.
  - T18–T22 not run: they write through the real Flow.
  - T11–T16 not run: they need re-recording for the native navigation.

- **Round 4:** manual/browser tests evidence 40–47, screenshots 49–56; R4-11 REST matrix (evidence 42); R4-12 true
  two-session race (R4-TEST-12, evidence 43/44); R4-13 fault injection (evidence 45/46). ATF (real): safe suite 11/11; full suite
  run 3 = 21/22, run 4 = 20/22 — remaining failures are Client-Test-Runner timeouts (T11; T12 in run 4), no assertion
  failure; every test except T11 passed with the final code; T11 passed in run 2 (ROUND4_REPORT §5, evidence 47–50). ATF runs: `ATF-R4_runner_switch.js` on → CI/CD API with the SCHEDULED client runner open
  (`atf_test_runner.do?sysparm_scheduled_tests_only=true`) → restore off. Results: `R4-ATF-RESULTS_read.js` ('latest:<suite>').

- **Pre-freeze hotfix (2026-12-09):** `reports/HOTFIX_PREFREEZE_REPORT.md` — HF-01/03/04/05/06 PASS, HF-02 behaviour PASS (original observation not reproduced). Tested as cai.maya (no admin) through the Workspace; safe ATF 11/11.
  Scheduled Flow checks: RITM0010017–0010020 COMPLETE after the 4 h wake (evidence 60).
- **Final Pre-Freeze (2026-12-09):** `reports/FINAL_PREFREEZE_REPORT.md` — HF-07/08/09/10 PASS; REST matrix with authenticated
  business identities (evidence 61); HF-10 lifecycle incl. fault injection (62, `TEST-HF10_*`); demo + 17-step integration + C-10
  (63); safe ATF 11/11 after the last deploy (64); screenshots 61–70 (4 handover tabs, dark mode, integration).
  Demo task for screenshots/video: **PRJTASK002052** (RITM0010048, daniel → itzik 8 + shira 6; 11 documentation entries).
  Test data: PRJTASK002043–002056, RITM0010047–0010049 (all closed).

## 8. Remaining gaps / next possible work
1. ATF UI steps are slow (the runner waits up to 60 s for the Workspace page to be "calm"); see ROUND4_REPORT §5 for the final status.
2. ATF write tests leave the Flow's async writes (approval, freeze cards, Agent rows, Flow context) in the isolated week 2027-04-04.
3. The demo state differs from Phase 16 (omri approved, RITM0010010 closed, RITM0010009 recovered). Reset/rebuild only with approval.
4. Record tabs show a static label ("בקשת היעדרות"), not the RITM number.
5. The UI Builder page editor was not opened in verification; the experience is listed.
6. Old-scope leftovers (F1 + 4 `one_api` records): deletion only with approval.
7. A direct engine execution (outside the Flow / Manual path) creates no handover row. That is by design and documented.
8. F17 partial: some UI uses own components instead of `@servicenow/react-components` (Loader is still used).
9. Nothing is committed. Commit / push only on approval.
10. Since HF-10, two demo-data alerts are visible that the old rule hid: PRJTASK001247 (daniel 8 h) and PRJTASK001250 (noa 2 h)
    still hold hours after an executed decision (left by earlier test runs). Correct per U-1; demo data not changed. Also an alert for shira on
    PRJTASK002052 (her absence 18–19.1.2027 lies inside the demo task window). USER DECISION 2026-12-09: leave all three as is.

## 9. Reports and evidence
- **Index:** `reports/README_REVIEW.md`.
- **Main reports:**
  - `reports/REMEDIATION_REPORT.md` (§0 = round 3; §6 = gaps).
  - `reports/FULL_COMPLIANCE_AUDIT.md` (initial audit).
  - `reports/MANUAL_TEST_REPORT.md`, `reports/ATF_REPORT.md`.
  - `reports/phase_16_demo_report.md`, `reports/demo_script.md`.
- **Evidence and inventory:**
  - Evidence: `reports/evidence/00–39` (round 3 = 20–39; changed files `39_r3_changed_files.txt`).
  - Screenshots: `reports/screenshots/01–48` (round 3 = 29–48).
  - Inventory: `reports/INSTANCE_INVENTORY.csv`.
- **Deliverable ZIPs:**
  - `deliverables/ContinuityAI_POC_review_20261208.zip` (round 2).
  - `deliverables/ContinuityAI_POC_review_round3_20261208.zip`.
  - `deliverables/ContinuityAI_POC_review_round4.zip`.
  - `deliverables/ContinuityAI_POC_Final_PreFreeze.zip` (Final Pre-Freeze — kept unchanged).
  - `deliverables/ContinuityAI_Project_Builder_Live.zip` (latest — full code + AI Project Builder Live only, docs, demo documents, QA scripts).
- **Code restore points:**
  - Old PC: `C:\Users\User\Desktop\ClaudeAI_ServiceNow-Project\backups_continuity\before_audit_20261208_1316`, `…\before_round3_20261208_1554`.
  - This PC: `C:\Users\shale\Desktop\ClaudeAI_ServiceNow-Project\backups_continuity\before_round4_20261209_0013`, `…\before_hotfix_20261209_1146`, `…\before_final_20261209_1305`, `…\before_projectbuilder_20261210_1256` (before AI Project Builder), `…\before_pb_live_20261210_1407` (before the Live-only change).
  - Instance rollback contexts of the Final Pre-Freeze installs are printed by `now-sdk install` (last: 0ee3ffe193491f10be68f925b503d65a).
- **Instance rollback contexts:** each `now-sdk install` prints a `sys_rollback_context` link.
- **Memory file:** `C:\Users\User\.claude\projects\C--Users-User-Desktop-ClaudeAI-ServiceNow-Project\memory\continuity-ai-working-rules.md`.

## 10. AI Project Builder ("יצירת פרויקט חכמה") — Live only
- **What:** Workspace route `builder` (rail item at order 750), for department heads (their department's teams), team leads (their own team) and admin.
  - Flow: upload a spec (DOCX/PDF/PPTX/XLSX/TXT/MD/PNG/JPG, ≤ 8 MB) → extraction in the browser (Format Router: text goes as text; only images, diagrams, scanned or diagram pages go to Vision) → **Document Analyzer** (vision LLM, one call per visual) → **Project Generator** (LLM, JSON contract) → review and edit (source refs and basis document / inferred / recommendation / user) → **one** `x_2326042_contin_project_task` record.
  - The created record gets `project_spec.md`, `project_builder.json` and a copy of the source.
- **Server:** `ContinuityProjectBuilder` (REST `project_builder` PB-01…16), `ContinuityLLM` (OpenAI-compatible; per-engine Connection & Credential alias), `ContinuityPBSchema` (validation, rendering), `ContinuityPBPrompts` (`pb-prompts-1`).
  - Queue: event `x_2326042_contin.pb.process` + Script Action.
  - The only staging table: `x_2326042_contin_pb_import` (owner-only ACLs).
  - Duplicate creation is prevented through the Action Log idempotency key.
- **Live only (2026-12-10):** there is no Mock, no mode switch and no fault injection; they were removed (see `reports/project_builder/PB_CHANGE_LOG.md`).
  - An unconfigured engine blocks start and retry (HTTP 422, engine named; the Analyzer is needed only for documents with visuals).
  - A runtime failure leaves the import in `failed` with all completed work kept; Retry resumes it.
  - Imports made with the removed test engine are kept as history (`mode=mock`), marked, and blocked.
- **Engine settings:** admin → "הגדרות מנועים" (alias, endpoint, model ID, timeout, max tokens, temperature, retry limit, separate connection test).
  - Properties `x_2326042_contin.pb.{analyzer|generator}.*`.
  - The URL and API key live only in the aliases `Continuity PB – Document Analyzer` / `Continuity PB – Project Generator`. The admin enters the key; never type it for them.
- **Status:**
  - **No model connection details have been supplied, so all Live model tests are BLOCKED.** No Live PASS has been claimed.
  - Server regression and isolated QA tests pass: `tests/project_builder/`, evidence `reports/project_builder/evidence/PB_10…`, `PB_20…`.
  - Browser checks of the Live-only UI and the impersonated REST permission checks need a signed-in browser pane; see `PB_TEST_MATRIX.md` for their status.
- **Not in scope (do not add):** Resource Plan logic (AUTO-RP keeps creating its single plan), EWT, Time Cards, hours, allocations, employee recommendations, capacity, scheduling.
- **Records created by the user while testing (left as is):** PRJTASK002059 and PRJTASK002060 (2026-12-10, admin, made with the former test engine).
- **Docs:** `reports/project_builder/` — `PB_OPERATION_GUIDE.md` (model setup), `PB_PROMPTS_AND_CONTRACT.md`, `PB_ARCHITECTURE_AND_LIMITATIONS.md`, `PB_CHANGE_LOG.md`, `PB_TEST_MATRIX.md`, `demo_docs/` (A–E + negatives; generator `..\pb_demo_tools\make_docs.js`).
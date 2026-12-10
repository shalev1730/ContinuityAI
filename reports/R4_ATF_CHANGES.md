# Round 4 — ATF changes (R4-04 / R4-05 / R4-06 / R4-07, isolated T18–T22)

Local source edits only; nothing was built, deployed or run on the instance. No file deleted, no test or step removed
(existing step records keep their ids; new steps use new `Now.ID` keys).

## R4-04 — RITM lookup by catalog variable
- `ritmOf()` used `addQuery('variables.absent_user', …)` on `sc_req_item` (invalid field → T09 log error). Replaced in **all 33**
  definitions (32 `src/server/atf/*.server.js` + template `atf-ui/_header.js.txt`) by `ritmsBy(varName, value, onlyActive)`:
  `sc_item_option_mtom` (`sc_item_option.item_option_new.name`, `sc_item_option.value`, `request_item.cat_item.name`) →
  RITMs ordered newest first. New helpers: `ritmByMarker(marker)` (variable `absence_description`), `ritmByNumber(num)`.
- Write tests no longer use "latest RITM of a user": each uses its own marker (`CAI-ATF-T18/T19/T20/T21/T22`).
- UI wait scripts locate the scenario RITM the same way through the Table API (`sc_item_option_mtom`).

## R4-05 — isolation from changing demo data
- **T05**: seed population identified exactly by number (PRJTASK001245/1247/1248/1249/1250/1251): each exists once and has
  exactly one resource plan; 6 seed tasks / 6 seed plans counted *within that set*. Kept: 11 role users, 11 profiles, seed EWTs,
  PRJTASK001247 plan total 24 (U-1 moves hours between EWTs, total stays), D multiple of 7, every week_start a Sunday.
- **T09**: explicit stable RITMs — RITM0010011 completed with summary rows, RITM0010014 and RITM0010013 rejected, no decisions
  on closed requests. New step file `T09_itzik.server.js` (new steps `CAI_T09_s3` impersonate itzik, `CAI_T09_s4`): RITM0010009
  (noa, QA) → 403, RITM0010011 (lior, DEV) → 200.
- **T10** (R4-17): maya on daniel → canScan + canManualContinuty; maya on an employee of her department with **no** relevant work
  (found from data) → canManualContinuty true and C-16 = 200 `items: []`; if someone has work, C-16 lists exactly
  `manualItems()` and every item has planned hours > 0 and ≥ 1 day (eligibility unchanged). itzik: no buttons on daniel, scan
  only on self, **C-16 → 403 and C-17 → 403** for daniel (server-side enforcement).

## R4-07 — T21 is_replacement + idempotency (+ R4-10)
- `T21_decide_maya`: records, per option row, whether the replacement already had an EWT on the plan and its `is_replacement`;
  after C-12 asserts: new EWT → `is_replacement=true`; existing EWT → same record and unchanged value. Asserts C-12 executed at
  once (`execState = executed`) and the request is `completed` right after the last decision (R4-10).
- `T21_check_maya`: created replacement EWT → true; non-created → the replacement had an EWT before; repeat C-12 with the same
  request_id → no new allocation_approved / exec_claim / transfer_hours rows, no extra EWT / work Time Cards; freeze → absence.
- `T21_wait.ui.js` (existing step kept) now only confirms the request is already closed (20 s), no 30 s-loop wait.

## Isolated, self-contained write tests (T18–T22)
- ATF rolls back each test's own changes when the test ends, so a request ordered in T18 no longer exists in T19. Every write
  test now creates its own scenario: fixture (week **2027-04-04..08**, tasks `CAI-ATF · מסך דוחות (lior)` / `CAI-ATF · שירות נתונים (daniel)`,
  DEV, PM or, 4 h Sun–Wed = 16 h) + its own order (`sn_sc.CartJS().orderNow`, same call as TEST-13a, variable
  `absence_description` = marker).
- New files: `T18_setup`, `T19_order_lior`, `T21_order_lior`, `T21_approve_maya`, `T22_setup` (server);
  `T19_wait_approval`, `T21_wait_approval`, `T21_wait_agents` (UI). New steps: `CAI_T18_s0`, `CAI_T19_s00`/`s0a`–`s0c`,
  `CAI_T21_s00`/`s0a`–`s0f`, `CAI_T22_s0`.
- All wait scripts are scenario-specific (approval / freeze cards / match rows / closed state of THAT RITM), 120 s max.

## R4-06 — UI tests on the native Workspace (T11–T16)
- New shared preamble: path routes `/x/2326042/continuity-ai/<route>[/<sysId>]`, plain `button.cai-btn`, `role=tab`, `.cai-modal`,
  and `RAIL()` reading the platform chrome_toolbar (labels by aria-label / leaf text, same column as "דף הבית", top→bottom).
- T11 maya: lands on app; rail = 5 app entries in order; no "Home"; no "List". Then admin: "List" present and LAST.
- T12 employees rows 11/6/6 · T13 itzik on daniel: read-only subtitle, no "סריקת משימות"/"החלפה יזומה" · T14 tab sets
  (RITM0010011 completed, RITM0010014 rejected + any open phase present) · T15 picker: no %, approve disabled until valid, max 2
  rows · T16 scan modal: 3 tabs, subtitle "הסריקה אינה משנה נתונים", footer only "סגירה".

## Open risks / not verified (no live run)
1. **Rail DOM** (T11): the chrome_toolbar markup was not inspected live; `RAIL()` relies on aria-label or leaf text. If the
   collapsed rail exposes labels only in tooltips, T11 needs a selector tweak after the first real run.
2. **Labels** come from the current source (R4-16 wording in progress in parallel): "סריקת משימות", "החלפה יזומה",
   "אישור ההחלפה", "סגירה", tab names "החלטות החלפה"/"סיכום החלפות". Re-check after the wording round settles.
3. **T15** needs one request in `replacement_review` visible to maya; it fails with an explicit message when none exists.
4. **Async Flow writes are not rolled back by ATF** (approval record, freeze cards, Agent 1/2 Action Log rows, and the Flow
   context) — after T18–T22 these remain as orphans in the isolated week 2027-04-04 for lior / itzik / daniel. Run T18–T22
   only with approval; they do not touch demo dates.
5. Fixture inserts in T19/T21 run as the ATF runner (separate `T18_setup` step before impersonation); the order steps run
   impersonated as the employee (as in R3).
6. `absence_description` must exist as a catalog variable named exactly that (it is one of the 6 variables) and accept text.

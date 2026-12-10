# ATF report — suite `CAI – Core` (22 tests)

## Round 3 (2026-12-08): REAL ATF execution
With the user's approval `sn_atf.runner.enabled` was set to true for the run and restored to its original value (false) right after.
Suite `CAI – Core (safe, server)` = T01–T10 + T17 ran through the CI/CD API: **8 Success, 3 Failure** (T05, T09, T10 — all three
assert seed / demo state that legitimately changed; no product defect). Details per test: `evidence/36_r3_atf_results.md`.
Not run: T18–T22 (write through the real Flow on the demo instance), T11–T16 (UI tests recorded for the former in-app sidebar;
must be re-recorded for the native Workspace navigation). The manual tests below and in MANUAL_TEST_REPORT.md are NOT ATF runs.

## Round 1 status (kept for history): suite BUILT, execution BLOCKED
- Suite `CAI – Core` (sys_id `4a37f50c8ea948579ad844fba7daa1d8`) with 22 tests is installed from `src/fluent/tests/cai-core.now.ts`
  (server steps from `src/server/atf/*.server.js`, UI steps from `atf-ui/*.ui.js`, impersonation steps for maya / or / itzik / lior).
- **Execution is blocked by the instance:** `now-sdk` ATF run → "Start ATF test Failed"; the global system property
  `sn_atf.runner.enabled = false`. Changing a global system property is forbidden by the task rules, so it was **not changed**.
  To run the suite the developer must set `sn_atf.runner.enabled = true` (System Properties) — a one-line decision for the user.
- `gs.sleep` is not allowed in a scoped app, so the Flow waits in T18–T22 use UI "wait" steps (`atf-ui/T*_wait*.ui.js`).

## Equivalent execution (same assertions, real users, no ATF runner)
| Test | Area | Assertion (Phase 08) | Executed as | Result | Evidence |
|---|---|---|---|---|---|
| T01 | Data model | 7 tables, field counts 2/14/3/6/5/12/16, choices | background script (T01 step body) | PASS | evidence/05d |
| T02 | Security | profiles readable maya/or/itzik = 11/6/6 | Table API under impersonation | PASS | evidence/06 |
| T03 | Security | itzik cannot read QA Action Log rows; maya can | Table API under impersonation (demo state) | PASS — itzik 0 rows; maya 11 rows (tamar, noa, daniel, shira) | this report |
| T04 | Security | Action Log `canWrite`/`canDelete` false for admin and maya | background script as admin; Table API as maya (403) | PASS — admin false/false; maya create/update 403 | this report, evidence/06 |
| T05 | Seed | counts, D multiple of 7, Sundays | background script + VERIFY-03 | PASS | evidence/05, 11 |
| T06 | Catalog | Global item, 4 mandatory vars, 6 reasons, flow bound | background script | PASS (after test fix) | evidence/05c |
| T07 | Contract | C-01 flags per user | REST under impersonation | PASS | evidence/06 |
| T08 | Contract | C-03 scoping | REST under impersonation on demo state | PASS | phase_16_demo_report |
| T09 | Contract | C-08 uiPhase omri / daniel | REST on demo state | PASS | phase_16_demo_report |
| T10 | Contract | C-14 maya on daniel true/true; itzik false/false; itzik self canScan | REST on demo state | PASS | this report |
| T11 | UI | sidebar = 5 entries in W order, no "עובדים נעדרים" | browser | PASS | screenshots 01, 19 |
| T12 | UI | employees rows 11/6/6 | browser + Table API | PASS | screenshot 12, evidence/06 |
| T13 | UI | itzik on daniel: read-only subtitle, no buttons | browser | PASS | screenshot 15 |
| T14 | UI | tab sets per uiPhase | browser | PASS | screenshots 03, 04, 07, 10 |
| T15 | UI | picker: no %, 3rd disabled, approve disabled before valid | browser (demo state, cancelled) | PASS | screenshot 17 |
| T16 | UI | scan popup 3 tabs, read-only, only "סגור" | browser | PASS | screenshot 13 |
| T17 | Read-only proof | scan → no count change | REST + counts | PASS (31/10/15 before = after) | evidence/10 U6 |
| T18 | Flow | lior orders → RITM + 1 approval for maya | portal | PASS | evidence/07 |
| T19 | Flow | approve → freeze cards on workdays, max hours | Workspace + script read | PASS | evidence/07, 08 (E2E-3 Sun 8 / Mon 8) |
| T20 | Flow | rejection → RITM + REQ closed, uiPhase rejected | portal + Workspace | PASS | evidence/08 E2E-2 |
| T21 | Execution | C-12 success rows; same request_id again → no new row | REST as maya | PASS | evidence/09 L6–L7, L10–L11 |
| T22 | Execution | 3 replacements rejected + blocked row | REST as maya | PASS | evidence/09 L8 |

**22 / 22 assertions pass by equivalent execution. 0 / 22 executed by the ATF runner (BLOCKED).**

## Phases 07–09 — which criteria still apply
| Phase | Criterion | Relevance after the decision "real Flow + simulated agents, no mock" | Result |
|---|---|---|---|
| 07 | mock Flow / `[MOCK]` texts / `mock_state` | not applicable — no mock layer was built (0 `mock_` records) | N/A |
| 07 AC 9–10 | execution rows + C-12 idempotency | applies to the real engine | PASS (L6–L11) |
| 07 AC 11 | rejection closes RITM + REQ, uiPhase rejected | applies | PASS (E2E-2) |
| 07 AC 12 | visibility itzik / or | applies | PASS (T08) |
| 07 AC 13 | Manual Continuty → no RITM, empty `absence_ritm` | applies | covered earlier by TEST-11 (engine); UI wizard E2E not re-run in this session — NOT TESTED (UI) |
| 07 AC 16 | nothing deleted by the build agent | applies | PASS (`evidence/13_changed_files_vs_backup.txt`: 0 removed; instance: only RESET scripts on POC data) |
| 08 | 22 tests defined | applies | BUILT; run BLOCKED |
| 08 | manual tests M-01…M-13 | applies | see MANUAL_TEST_REPORT.md |
| 09 | mock teardown | not applicable (no mock) | N/A |
| 09 | competition baseline 16.12 | not applicable to POC (run date 08.12, D=14) | DEVIATION (documented) |

# Business-logic tests (U-1 / U-2, Phase 10–13) — 2026-12-08

Request: REQ0010005 / RITM0010005 (sys_id 2a7a2e1593855b10be68f925b503d613), submitted by `cai.daniel` in the Service
Portal (2026-12-13 → 2026-12-14), approved by `cai.maya` through C-09 (the same endpoint as the Workspace button).
Allocation calls went through C-11 / C-12 as `cai.maya` (platform impersonation). The Flow loop executed decisions.
The only fixture is one **external timesheet change** (admin, Table API) that simulates a user reporting more hours on
another task between the decision and the execution — that is the scenario under test, not a bypass of the logic.

| # | Test | User | Input | Expected | Actual | Status |
|---|---|---|---|---|---|---|
| L1 | Items per U-1 | Flow / Agent 1 | daniel absent 13–14/12 | only EWTs with `planned_hours > 0` → PRJTASK001247 (18 h); PRJTASK001245 is 0 after E2E-3 → no item | 1 item, 18 h | PASS |
| L2 | C-11 validate | maya | itzik 10 + lior 8 | valid, covered 18 | `{valid:true, covered:18, remaining:0}` | PASS |
| L3 | C-12 decision | maya | same | `allocation_approved` success with signature | row at 12:04:26 by cai.maya | PASS |
| L4 | Capacity change after decision | admin fixture, 1.6 s after L3 | itzik PRJTASK001248 card week 13/12: Sun 2→6, Mon 2→6 (itzik free 12 → 4) | loop re-validates, **blocked**, no writes | `exec_item blocked` "אין מספיק שעות פנויות ב-13/12/2026 עבור איציק מור"; no `exec_claim`, no `transfer_hours`; daniel EWT still 18 | PASS |
| L5 | Blocked item returns to decision (FL-2, V-8) | Flow `runStatus` | — | item in `undecided`, RITM Open | `undecided:[item]`, `stop:false`, RITM Open | PASS |
| L6 | New decision | maya | lior 10 + shira 8, request_id R | success | `allocation_approved` success 12:05:00 | PASS |
| L7 | Idempotency of C-12 | maya | the same body with the same request_id R again | no second row | 200 ok; only ONE `alloc:…:R` row | PASS |
| L8 | Max 2 replacements (T22) | maya | 3 rows × 6 h | rejected + logged | `ok:false` "ניתן לבחור עד 2 מחליפים, ללא כפילויות"; `allocation_approved` row `outcome=blocked` | PASS |
| L9 | Unknown / unavailable user | maya | `{user_sys_id:'nope', hours:18}` | invalid | `valid:false`, "העובד אינו זמין לבחירה" | PASS |
| L10 | Execution of the new decision | Flow loop | — | claim → 2 transfers → exec_item → handover | `exec_claim`, `transfer_hours` ×2 (lior, shira), `exec_item` success, `handover_summary` at 12:05:13 | PASS |
| L11 | D-9' hours | — | — | daniel 18 → 0; lior +10 (existing EWT keeps `is_replacement=false`, D-5); shira new EWT 8 `is_replacement=true` | exactly that | PASS |
| L12 | Closure | Flow | — | all executed → Closed Complete; REQ closed | RITM Closed Complete, `stop:true` | PASS |
| L13 | Signature | engine | same alloc / reordered rows / changed hours | equal / equal / different; stored decision matches its allocation | true / true / true / true | PASS |
| L14 | Repeat execution | engine | `executeItem` again, `executeRun` again | `already_done`, 0 new Action Log rows | `already_done`, rows added = 0 | PASS |
| L15 | exec_claim key reuse | engine | append `claim:<decision>` again | existing returned, no new row | `{existing:true}` | PASS |
| L16 | Snapshots | — | — | before/after snapshots on every transfer | 2 transfer rows; after keys `item_id, task_sys_id, decision_id, hours, days, absent, replacement` | PASS |
| L17 | Rollback inside a transfer row (§4.4) | — | — | restore changed cards / delete created rows on an exception | Code path reviewed (`ContinuityExecution._transferRow` catch block). Not induced: every failure that can be produced from data is caught by the pre-checks before any write (L4), so the catch block is reachable only by a platform write failure; inducing one would need fault injection in code | NOT TESTED (documented) |

Side effect of L4 (expected, test data): itzik PRJTASK001248 EWT `planned_hours` 4 → 12 through SYNC-1. Removed by RESET-02 before the demo.

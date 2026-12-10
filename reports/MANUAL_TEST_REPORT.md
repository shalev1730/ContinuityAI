# Manual test report — Continuity AI POC (dev493739, 2026-12-08)

Every test below was executed in this session against the live instance. Users were real seed users switched with the
platform impersonation endpoint; requests went through the Service Portal; approvals and allocations through the
Workspace (Shell A) or the same Data Contract endpoints the Workspace calls. Read-only verification used `now-sdk exec`.
Each row lists what was tested, user, input, expected, actual, status; the detailed tables are in the evidence files.

## Summary
| Group | Tests | PASS | PARTIAL | NOT TESTED | Evidence |
|---|---|---|---|---|---|
| Permissions / REST bypass (maya, or, itzik, no-role user) | 22 | 22 | 0 | 0 | evidence/06, 10 (U9, U13), ATF_REPORT T03/T04/T10 |
| E2E-1 lior: portal → approval → agents → picker → execution → handover | 8 | 8 | 0 | 0 | evidence/07, screenshots 01–09 |
| E2E-2 rejection | 6 | 6 | 0 | 0 | evidence/08, screenshot 10 |
| E2E-3 partial coverage / period over | 8 | 8 | 0 | 0 | evidence/08, screenshots 11, 11a |
| Business logic L1–L17 (capacity change, re-decision, idempotency, max 2, signature, repeat, claim, snapshots, rollback) | 17 | 16 | 0 | 1 (L17 rollback — not inducible without fault injection) | evidence/09 |
| UI U1–U19 (RTL, dark, states, roles, scan, buttons) | 19 | 18 | 1 (U4 modal frame in dark mode) | 0 | evidence/10, screenshots 12–16 |
| Quick Preview | 1 | 1 | 0 | 0 | screenshot 20 |
| Unique constraints (4) | 4 | 4 | 0 | 0 | evidence/14 |
| Reset isolation + reseed + baseline | 1 | 1 | 0 | 0 | evidence/11 |
| Old scope untouched | 1 | 1 | 0 | 0 | evidence/12 |
| Phase 16 demo + T08/T09/T14/T15 | 9 | 9 | 0 | 0 | phase_16_demo_report.md, screenshots 17–21 |

## Round 3 — functional acceptance (2026-12-08, after the native Workspace / UI rework)
Isolated test data: January–February 2027 only (fixture tasks PRJTASK002003–002006, evidence/20, 24, 29 — data only, no RITM /
approval / decision / transfer / Action Log written by script). Users switched with platform impersonation; business actions in
the portal and the Workspace. Read-only probes (`seed_scripts/EVIDENCE-R3_*.js`) verify the tables before / after.

### R3-E2E — full business flow (25 steps)
| # | Step | User | Result (actual) | Status | Evidence |
|---|---|---|---|---|---|
| 1–2 | Portal request, 11–12.1.2027, defaults per Phase 04 | cai.lior | REQ0010011 / RITM0010011 (cca9439d…60a); "מנהל המחלקה" = maya | PASS | evidence/21 |
| 3–4 | REQ / RITM / Flow / approval | — | Flow context d4a9439d… WAITING; approval 05a9839d… requested for cai.maya | PASS | evidence/21 |
| 5–6 | Open Continuity AI from the top Workspaces menu | cai.maya | opened (`/x/2326042/continuity-ai/app`); the shell restored the last tab (platform tab persistence) — Home is the first tab | PASS (note) | screenshot 32 |
| 7 | Request on Home | cai.maya | "היעדרויות מחכות לאישורך" = 1 with RITM0010011 | PASS | screenshot 32 |
| 8–9 | Approve in the Workspace (own confirm modal → C-09) | cai.maya | approval approved by cai.maya (`approval_decision` f81a83dd…); page switched by itself to "החלטות החלפה" | PASS | evidence/22 |
| 10 | Freeze + analysis | Flow / simulated agents | freeze card 341a83dd… week 10.1 Mon 8 Tue 8; `scan_items` 341ac3dd…, `match_candidates` c91ac3dd… | PASS | evidence/22 |
| 11–12 | Decisions screen, picker | cai.maya | item PRJTASK002003 16 h with summary + skills (API·SQL·Security·JavaScript); candidates with free hours, matched / missing skills, explanation, no %; itzik 16 + or 0 → server error, approve disabled; itzik 10 + or 6 → "כיסוי 16/16 · תקינה" | PASS | screenshots 33–35 |
| 13 | Approve allocation (C-12) | cai.maya | `allocation_approved` 9eea4b91…; item "הוחלט"; processing banner | PASS | screenshot 36 |
| 14–18 | Engine executed by the Flow loop | Flow (system) | 14:25:39 `exec_claim` → `transfer_hours` ×2 → `exec_item` → `handover_summary`; lior EWT 16→0 (cards 3–6.1 → 0, latest first); itzik new EWT 10 (`is_replacement`) cards Mon 8 Tue 2; or new EWT 6 Mon 6; RP 16 unchanged | PASS | evidence/23 |
| 19 | Closure | Flow | freeze → absence; RITM Closed Complete; REQ closed_complete; Flow COMPLETE; UI "הושלם" + "סיכום החלפות" itzik 10 / or 6 without manual refresh | PASS | screenshot 37, evidence/23 |
| 20–21 | Alert for the replacement | cai.itzik | "שובצת כמחליף" PRJTASK002003 | PASS | screenshot 38 |
| 22–23 | Handover page (Workspace tab) + my Time Card | cai.itzik | all task / plan / EWT fields, Agent 3 summary, skills, done / to-do, my assignment 10 h, week 10.1: 11.1 8 h + 12.1 2 h | PASS | screenshots 39, 40 |
| 24 | Refresh | cai.itzik | full reload → same server data | PASS | screenshot 40 |
| 25 | Home + board updated | cai.maya | pending approval 0; lior in absent employees; January 2027 board: task bar 3–21.1, lior absence bar, 11.1 14/40 35%, 12.1 2/40 5%, 3–6.1 0% | PASS | screenshot 42 |

### R3 — additional tests
| Test | User | Input | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|---|
| Native navigation | maya, itzik | left rail entries under List | 5 app entries, active highlighted, records in Workspace tabs | rail Home/List + 5 entries; active entry highlighted; RITM / profile / handover open as tabs ("בקשת היעדרות", "פרופיל עובד", "חפיפת משימה") | PASS | screenshots 29–31, 37–40 |
| Board without planned work | maya | November 2026 | 0% on days with capacity, — on non-workdays | as expected | PASS | screenshot 41 |
| Manager alerts | maya | new test tasks for absent lior | "משימה חדשה לעובד שנעדר" per task | PRJTASK002004 / 002005 alerts; a false "future involvement" alert for an already moved task was found and fixed (U-1 planned_hours > 0) | PASS after fix | screenshot 43, evidence/25 |
| Manual Continuty (12 steps) | maya → daniel | lior profile → Manual Continuty → PRJTASK002004 → analysis → daniel 6 → אשר ובצע | transfer, EWT, cards, log, handover, alert, no RITM | lior 6→0; daniel new EWT 6 (replacement), card 11.1 6 h; RP 6; log chain with empty `absence_ritm`; newest RITM unchanged; daniel alert "שובצת כמחליף" | PASS | evidence/25, screenshots |
| C-14 / C-16 under U-1 | maya, or, itzik | profile actions | items = EWT planned > 0 overlapping freeze/absence, workdays | only PRJTASK002004 / 002005 offered (002003 at 0 h excluded); or: scan yes / manual no / C-16 403; itzik: lior 403, self scan | PASS | evidence (round-3 JS check) |
| Scan User Tasks | maya on lior | Scan | Agent 1 scan_only, dynamic, read-only | current PRJTASK001247; future = the 3 tasks created today with their own summaries; counts 64/20/31 unchanged | PASS | screenshot (scan), evidence |
| Rollback after partial write | maya | fault armed for PRJTASK002005 row maya (test switch), shira 4 + maya 4 | row 1 kept, failing row restored, failure shown | UI "הכיסוי לא בוצע … הושלמו קודם: שירה בן דוד"; shira EWT 4 + card kept; maya transfer `failed` with after `{restored:true}`, no maya EWT / card; lior reduced only once (8→4); RP 8; switch off after | PASS | evidence/26–28b, screenshot 44 |
| New decision after a failure | maya → daniel | remaining 4 h | item re-offered, executes | defect found: the item showed "בוצע" after the partial failure → fixed (`isExecuted` = latest decision's `exec_item` success); then daniel 4 h executed, lior 0, RP 8 | PASS after fix | evidence/37, screenshot 46 |
| Concurrency C-12 | maya | two simultaneous C-12 calls, same `request_id` | one decision | both 200; ONE `allocation_approved` row | PASS | evidence/31 |
| Concurrency executeItem | admin scripts ×2 + Flow loop | same decision | one executor | A `success`, B `already_done`; one `exec_claim`, one transfer (itzik 8, not 16); shira 8→0; Flow then closed the request | PASS | evidence/30, 31 |
| Server date validation bypass | cai.lior | Service Catalog REST `order_now`, end 8.2 < start 10.2 | no approval / freeze / allocation | RITM0010013 Closed Incomplete, REQ closed_incomplete, note "תאריך הסיום אינו יכול להיות לפני תאריך ההתחלה", 0 approvals, 0 cards, 0 log rows | PASS | evidence/32 |
| Unauthorized user | cai.itzik | C-09 approve / Table API approval / C-12 | blocked | C-09 403 + `approval_decision` blocked row; approval not readable; C-12 403 | PASS | evidence/31 (log) |
| Rejection | cai.maya | RITM0010014 → דחייה → confirm | RITM + REQ closed, no cards | RITM Closed Incomplete, REQ closed_rejected, note "הבקשה נדחתה", 0 cards; UI "נדחה", tabs details + activity | PASS | evidence/33, screenshot 45 |
| Dark mode | maya | OS dark | consistent theme incl. modals | profile, picker, wizard all dark (own modal) | PASS | screenshots 46, 47 |
| Before-snapshot accuracy | — | transfer rows | before = pre-transfer values | defect found (shared array mutated) → fixed (deep copy); verified on the retry transfer (before Sun 4 → after 0) | PASS after fix | evidence/28b, 37b |

## Phase 04 (updated spec, ZIP "continuity-ai-hackathon (2)") — added 2026-12-08, round 2
Spec names mapped to the new scope (`x_2316178_contin_0` → `x_2326042_contin`). The existing Flow binding (Phase 13) was preserved (user decision).
Global records were written with the admin's current application switched to Global, then set to `x_2326042_contin` (user decision); 0 records / 0 update_xml in the old scope (evidence/15, 15b, 12b).

| AC | Test | User | Input | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|---|---|
| 1–3 | Item Global, Service Catalog, Submit, qty/delivery hidden; none in old scope | — | VERIFY-04 | as spec | as spec | PASS | evidence/17 |
| 4 | Item not bound to a Flow | — | — | empty in Phase 04 | bound to "Continuity – Absence Request" (Phase 13), kept by user decision | N/A (by decision) | evidence/17 |
| 5 | 6 variables: names, types, order, mandatory, default, read-only | — | VERIFY-04 | §3.2 | exact | PASS | evidence/17 |
| 6 | 6 reason choices | — | — | §3.3 | exact | PASS | evidence/17 |
| 7 | 4 catalog client scripts CCS-1…4, UI Type All | — | — | §3.4 | 4, ui_type 10, Global | PASS | evidence/17 |
| 8 | `ContinuityCatalogAjax` client callable, public, `getDeptHead` only, read-only | — | — | §5.1 | as spec (inline script) | PASS | evidence/17, server-logic.now.ts |
| 9a | Portal form defaults | cai.daniel | open `/sp` item | 6 fields; "שם היוזר הנעדר" = daniel; "מנהל המחלקה" = maya, read-only; 6 reasons | exactly that (GlideAjax works for a non-admin) | PASS | screenshot 22 |
| 9b | End before start (CCS-1) | cai.daniel | 20/12 → 18/12 | field error | "תאריך הסיום לא יכול להיות לפני תאריך ההתחלה" under end date | PASS | screenshot 23 |
| 9c | Submit blocked (CCS-2) | cai.daniel | Submit with the invalid range | error + no request | error message; still on form; newest REQ still REQ0010010 | PASS | screenshot 23 |
| 9d | Dept head follows the user (CCS-4) | cai.daniel | clear user → choose תמר גפן | cleared, then maya | cleared, then "מאיה לוי" | PASS | screenshot 24 |
| 10 | CS-PT-1 | admin | new (unsaved) Project Task: group DEV → QA | `cai.or` → cleared | אור שלו → empty | PASS | — |
| 11 | CS-EP-1 / CS-EP-2 | admin | omri profile: 9 → Update; 8 → Update | error + save blocked; 8 saves | message shown, server value stayed 8 (blocked); 8 accepted (no field change) | PASS | — |
| 12 | CS-EWT-1 / CS-EWT-2 | admin | daniel EWT (unsaved): uncheck "האם מחליף"; change Resource Plan | employee cleared + info messages | both cleared with the exact messages; record unchanged on server | PASS | — |
| 13 | RQ-EWT-1 | — | installed qualifier evaluated on a DEV EWT | false → 6 DEV members; true → any active user | **spec expression returned 121 users** (group sub-condition ignored); with `,m2m` added → 6 DEV members / 652 | PASS after fix (spec correction) | evidence/16 |
| 14 | 5 form client scripts in the app scope, UI All | — | — | 5 | 5 | PASS | evidence/17 |
| 15 | Only `ContinuityCatalogAjax` added; no BR / UI Policy / ACL | — | code review | — | no other records added | PASS | — |

## Workspace access — round 2
| Check | User | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|
| Workspaces menu lists "Continuity AI" | admin, maya | listed | listed for both | PASS | screenshot 25 |
| All → "Continuity AI" opens the Workspace | maya | `/x/2326042/continuity-ai/app` | opened, Home with real data (1/2/2) | PASS | screenshots 26, 27 |
| Member view | itzik | DEV only, no manager cards | as expected; tab title "Continuity AI" (was "app") | PASS | screenshot 28 |

## Scenario coverage requested by the task
| Scenario | Where | Status |
|---|---|---|
| Rejection | E2E-2 (RITM0010003) | PASS |
| No suitable candidates | E2E-3 L4 (the only chosen replacement lacked capacity → blocked, "אין מספיק שעות פנויות…"); unknown / unavailable user → "העובד אינו זמין לבחירה" (L9) | PASS (engine + picker); a request whose candidate list is empty was not constructed — the seed pool always has members |
| Capacity change after approval | L4–L6 | PASS |
| No items | demo rows 1 and 2 (shira, tamar → 0 items → Closed Complete immediately) | PASS |
| Partial coverage | E2E-3 (one item executed, one uncovered → Closed Incomplete with the list) | PASS |
| Re-run / repeat | L7 (same request_id), L14 (executeItem / executeRun again), L15 (claim key) | PASS |
| freeze → absence | E2E-1, E2E-3, demo rows 1–2 | PASS |
| Action Log chain | E2E-1, E2E-3, L10 | PASS |

## Not tested in this session (with reason)
| Item | Reason |
|---|---|
| Manual Continuty wizard end-to-end in the UI | After the Phase 16 demo started, Phase 16 rule 3 forbids changing the demo state; the wizard would transfer daniel's hours and invalidate RITM0010010. The engine path was exercised earlier by TEST-11 (Action Log rows with empty `absence_ritm`). Button visibility verified (U7, screenshot 21). |
| Invalid request (end before start) → Closed Incomplete (Phase 13 AC 3) | Same demo-freeze reason (it would add a 6th RITM). Server code path `validateRequest` reviewed. |
| Rollback inside a transfer row (L17) | Not reachable from data; would need fault injection. |
| ATF runner execution | BLOCKED: `sn_atf.runner.enabled=false` (global property, not changed). See ATF_REPORT.md. |

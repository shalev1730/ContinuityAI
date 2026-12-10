# E2E-2 (rejection) and E2E-3 (partial coverage / period over) — real users, portal + Workspace + real Flow (2026-12-08)

No record was updated by hand. Requests were submitted in the Service Portal under platform impersonation; approvals
and allocations were done in the Workspace (Shell A) as `cai.maya`. Server state was read afterwards with read-only
background scripts (`now-sdk exec`).

## E2E-2 — rejection (Phase 13 H-4 / Phase 07 AC 11)

| Step | User | Input | Expected | Actual | Status |
|---|---|---|---|---|---|
| 1 | cai.itzik (portal) | absent = איציק מור, 2026-12-15 → 2026-12-16, חופשה | REQ + RITM, approval to maya | REQ0010003 / RITM0010003, approval requested for cai.maya | PASS |
| 2 | cai.maya (Workspace) | RITM page → "אישור מנהל" → "דחייה" → confirm "דחייה" | C-09 sets approval rejected; Flow closes | approval `rejected`, updated_by cai.maya; `approval_decision` row by cai.maya | PASS |
| 3 | Flow | — | RITM Closed Incomplete, work note "הבקשה נדחתה" | Closed Incomplete, active=false, note "הבקשה נדחתה" | PASS |
| 4 | Flow (`_closeRequestIfDone`) | — | REQ closed | REQ0010003 `request_state=closed_rejected`, state Closed Incomplete, active=false | PASS |
| 5 | — | — | no Time Cards for this RITM | 0 cards | PASS |
| 6 | cai.maya (Workspace) | reload | `uiPhase = rejected` → tabs "פרטי בקשה · פעילות" only; status "נדחה" | as expected (screenshot 10) | PASS |

Screenshot: `reports/screenshots/10_ritm_rejected_maya.jpg`.

Note: REQ0010002 (E2E-1) was closed **before** the `_closeRequestIfDone` fix was installed, so its REQ stayed
`in_process` / Open. It was not touched by hand (no manual record updates). It will be removed by RESET-02/RESET-01
before the Phase 16 demo; every request closed after the fix closes its REQ (E2E-2, E2E-3).

## E2E-3 — partial coverage, period over (Phase 13 FL-2, AC 10)

Absence period in the past on purpose (2026-12-06 → 2026-12-07) so the loop's `period_over` fires on its first status check.
The portal accepted a past start date because the Phase 04 catalog client scripts are BLOCKED (see deviations); the server
validation (`validateRequest`) does not forbid a past date in the spec.

| Step | User | Input | Expected | Actual | Status |
|---|---|---|---|---|---|
| 1 | cai.daniel (portal) | absent = דניאל אלון, 2026-12-06 → 2026-12-07, חופשה | REQ + RITM | REQ0010004 / RITM0010004 | PASS |
| 2 | cai.maya (Workspace) | "אישור הבקשה" → confirm | approved; freeze cards; Agent 1 + Agent 2 | freeze card week 2026-12-06 (Sun 8, Mon 8); `scan_items` + 2 × `match_candidates` | PASS |
| 3 | cai.maya | "החלטות החלפה" tab | 2 items: PRJTASK001247 (18 h), PRJTASK001245 (6 h), skills + summary | as expected (screenshot 11a) | PASS |
| 4 | cai.maya | Picker on PRJTASK001245 → "בחר" ליאור כהן → 6 h → "אשר הקצאה" | `allocation_approved`; item status הוחלט | as expected (screenshot 11) | PASS |
| 5 | Flow loop | — | the decided item executes; the other stays uncovered | `exec_claim` → `exec_item` → `transfer_hours` (lior) → `handover_summary`; lior EWT 6 h `is_replacement=true`; daniel EWT on 1245 → 0; lior work card Mon +6; RP 1245 unchanged (6) | PASS |
| 6 | Flow finalize | — | freeze → absence; Closed Incomplete with the uncovered list | card `absence`; RITM Closed Incomplete; note "תקופת ההיעדרות הסתיימה ללא כיסוי עבור: PRJTASK001247" | PASS |
| 7 | Flow (`_closeRequestIfDone`) | — | REQ closed | REQ0010004 `closed_incomplete`, active=false | PASS |
| 8 | — | — | PRJTASK001247 untouched | daniel 18 h, itzik 6 h, lior 0 (from E2E-1) — unchanged | PASS |

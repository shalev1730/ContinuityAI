# R4-11 — server-side authorization (real REST calls, browser session impersonating each user, 2026-12-09)

Base `/api/x_2326042_contin/continuity/v1`. Test request RITM0010018 (tamar, QA, isolated March 2027), item
`85ada6ed…:b39d66ed…` (PRJTASK002011). Handover task PRJTASK002008 (itzik is a replacement there).

## Approval (RITM0010018 pending, approver maya)
| user | POST /ritm/{id}/approval | GET /ritm/{id} |
|---|---|---|
| itzik | 403 "רק מנהל/ת המחלקה רשאי/ת להחליט" | 403 |
| or | 403 (same) | 403 |
| admin | 403 (same) | 403 |
| maya | (approved through the Workspace UI afterwards) | 200 pending_approval, canDecide=true |
The approval stayed `requested` after the three denied attempts (maya still canDecide=true).

## Item / profile / scan / handover
| call | itzik | or | admin | tamar | maya |
|---|---|---|---|---|---|
| GET /items/{QA item}/candidates (C-10) | 403 | 403 | 403 | 403 | 200 |
| POST …/allocation/validate (C-11) | 403 | 403 | 403 | 403 | 200 |
| POST …/allocation (C-12) | 403 | 403 | 403 | 403 | (not sent) |
| GET /profile/daniel/actions (C-14) | 200 {canScan:false, canManual:false} | 200 {canScan:true, canManual:false} | 403 | 403 | 200 {true, true} |
| GET /manual/daniel/items (C-16) | 403 | 403 | 403 | 403 | 200 |
| POST /manual/daniel/items/x/analyze (C-17) | 403 | 403 | 403 | 403 | 404 (fake item id) |
| GET /scan/daniel (C-15, DEV) | 403 | 200 | 403 | 403 | 200 |
| GET /scan/noa (C-15, QA) | 403 | 403 | 403 | 403 | 200 |
| GET /handover/PRJTASK002008 (C-13) | 200 isReplacement=true | 200 (team lead of DEV) | 403 | 403 | 200 |

## Action Log through the platform Table API (ACL)
`GET /api/now/table/x_2326042_contin_action_log?sysparm_query=target_user=<noa>`: itzik 200 with **0 rows**, maya 200 with 28 rows.

Notes: every denial is decided on the server (the UI hides the same actions). `admin` has no organizational scope in the
contracts (not a department head / team member) → 403 by design (D-6/D-7); admin keeps the platform List (R4-09).

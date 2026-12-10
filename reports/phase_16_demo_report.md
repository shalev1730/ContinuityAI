# Phase 16 — Demo report (POC dev493739, 2026-12-08)

## Pre-run check
| Check | Expected | Actual | Status |
|---|---|---|---|
| Baseline after RESET-01 → RESET-02 → SEED-02 | 0 RITMs, 0 Action Log rows | VERIFY-03 AC1–AC13, AC18 PASS; AC14 RITMs=0, log=0 (`evidence/11_reset_before_demo.txt`) | PASS |
| Today (C-01) | 2026-12-16 (D=21) | **2026-12-08, D=14** (POC run date) | DEVIATION (POC) |
| Item bound to `Continuity – Absence Request` | yes | yes (RESET-01 guard + T06) | PASS |
| Agents | available or degraded | simulated, not degraded | PASS |
| Items per row 4 / 5 | ≥ 1 | noa 1, daniel 2 | PASS |

## Demo state (all through portal → Flow → simulated agents → Workspace)
| # | Employee | Period (D=14) | RITM / REQ | State | uiPhase | Flow ctx | Agent rows | Cards |
|---|---|---|---|---|---|---|---|---|
| 1 | cai.shira | 09–13/12 | RITM0010006 / REQ0010006 | Closed Complete, REQ closed_complete | completed | 1 | scan_items 1 | absence ×2 |
| 2 | cai.tamar | 13–15/12 | RITM0010007 / REQ0010007 | Closed Complete, REQ closed_complete | completed | 1 | scan_items 1 | absence ×1 |
| 3 | cai.omri | 21–23/12 | RITM0010008 / REQ0010008 | Open | pending_approval | 1 | — | — |
| 4 | cai.noa | 10–14/12 | RITM0010009 / REQ0010009 | Open | replacement_review | 1 | scan_items 1, match_candidates 1 | freeze ×2 |
| 5 | cai.daniel | 10–16/12 | RITM0010010 / REQ0010010 | Open | replacement_review | 1 | scan_items 1, match_candidates 2 | freeze ×2 |

Approvals of rows 1, 2, 4, 5 were clicked by `cai.maya` in the Workspace ("אישור הבקשה" + confirm); `approval_decision` rows by cai.maya.
Evidence: `seed_scripts/VERIFY-16_demo_state.js` output (this report), screenshots 18, 19.

## Read-only tests on the demo state
| Test | Expected | Actual | Status |
|---|---|---|---|
| T08 | itzik: no QA RITMs; maya: all 5 | itzik/or: RITM0010010, RITM0010006 (DEV); maya: 5 | PASS |
| T09 | omri pending_approval; daniel replacement_review | as expected (+ noa replacement_review, shira/tamar completed) | PASS |
| T14 | tab sets omri / daniel / shira | approval tabs / decisions tabs / summary tabs | PASS |
| T15 | picker on daniel's item: no "%", 3rd disabled, approve disabled before valid; close without approving | visible text has no "%"; with 2 selected all other "בחר" + "הוסף" disabled; lior 0 h → "יש להזין מספר שעות חיובי", "אשר הקצאה" disabled; closed by "ביטול" | PASS |
| After tests | no `allocation_approved` rows | 0 | PASS |

Home as maya: מחכות לאישורך 1 · החלפות לבדיקתך 2 · עובדים נעדרים 2 (shira + tamar future absences; see deviation 1).

## Live-demo readiness (cai.yair) — read-only, not submitted
See `demo_script.md` §"מוכנות ההדגמה החיה". Summary: 1 item (U-1), 24 h required on 21–22/12, sivan 8/8 → **needs a 2nd replacement (8 h)**; yair has 0 `work` hours on 21–22/12 (spec check fails; U-1 still yields the item). Approver cai.maya. sivan has no EWT → `is_replacement=true` on execution.

## Deviations
1. POC dates D=14 / today 08/12 instead of D=21 / 16/12 → shira is "היעדרות עתידית", not "נעדרת כעת" (AC 6 not reproducible on this date).
2. yair live case needs two replacements under U-1.
3. The ATF runner is disabled on the instance (`sn_atf.runner.enabled=false`), so T08/T09/T14/T15 ran as equivalent REST / browser checks, not as ATF executions.
4. No reset was run after §3 started.

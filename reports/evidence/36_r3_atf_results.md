# Round 3 — real ATF execution (2026-12-08)

- Runner: `sn_atf.runner.enabled` false → **true** (user-approved, temporary) → restored to **false** (evidence/34, 35).
- Suite: `CAI – Core (safe, server)` (sys_id 606e95ba7b1b41f8b0b2819d5ed3f8d9) = T01–T10 + T17. Started with the CI/CD API
  (`POST /api/sn_cicd/testsuite/run`), progress 8ca193d5930d5b10be68f925b503d666, results 9ca193d5930d5b10be68f925b503d6a8. Duration 29 s.
- Not run: T18–T22 (they order / approve / allocate through the real Flow → would create requests and move hours on the demo instance);
  T11–T16 (UI tests recorded against the former in-app sidebar — must be re-recorded for the native Workspace navigation).

| Test | Result | ATF step output (summary) | Cause of failure |
|---|---|---|---|
| CAI-T01 | Success | 7 tables, field counts 2/14/3/6/5/12/16, choices | — |
| CAI-T02 | Success | profiles readable maya 11 / or 6 / itzik 6 (impersonation steps) | — |
| CAI-T03 | Success | itzik cannot read QA Action Log row; maya can (probe row rolled back by ATF) | — |
| CAI-T04 | Success | Action Log canWrite / canDelete false for admin and maya | — |
| CAI-T05 | **Failure** | "FAIL 6 tasks / FAIL 6 resource plans" | the 4 round-3 fixture tasks PRJTASK002003–006 (seed baseline assertion; not a product defect) |
| CAI-T06 | Success | Global item, flow bound, 4 mandatory, exactly 6 variables, dept_head read-only, 4 CCS, 6 reasons | — |
| CAI-T07 | Success | C-01 flags maya / or / itzik, today = system date, itzik manager cards null | — |
| CAI-T08 | Success | itzik sees no QA employees in C-03; maya sees 9 RITMs | — |
| CAI-T09 | **Failure** | "FAIL omri → pending_approval / FAIL daniel → replacement_review" | demo rows changed: RITM0010008 was approved in the user's own test session (13:33); RITM0010010 closed after its items were covered (Manual Continuty + live-item fix) |
| CAI-T10 | **Failure** | "FAIL maya on daniel canManualContinuty" | daniel's remaining work was transferred → U-1 gives no item → button correctly hidden |
| CAI-T17 | Success | C-15 200, no change in EWT / Time Card / Action Log counts | — |

**Totals: 8 Success, 3 Failure, 0 Error, 0 Skipped.** The 3 failures are assertions on demo/seed state that legitimately changed; no product defect was found by ATF.

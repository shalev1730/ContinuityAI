# Round 4 — working log (kept current during the round)

Restore point: `C:\Users\shale\Desktop\ClaudeAI_ServiceNow-Project\backups_continuity\before_round4_20261209_0013` (project without node_modules).

## Change scan since Round 3 (read-only, R4-DIAG-01, 2026-12-08 22:14 UTC)
- New RITMs since R3: RITM0010015 (Closed Incomplete), RITM0010016 (Closed Complete) — Codex QA, tag CAI-QA-CODEX-20261208-B. Kept.
- RITM0010009 (noa, 2026-12-10..14) is the only active RITM of the item.

## R4-10 — root cause (PROVEN)
- Flow context `bc9c6a595d855b105d0d65fe65ef48b3` of RITM0010009: state **ERROR**, `max iteration limit exceeded`
  at 2026-12-08 20:51:04 (IncrementIndexInstruction, loop c14). Flow started 12:12; the decision loop
  (wait 30 s → runStatus → execute → runStatus, until stop) ran ~1000 iterations (~8.6 h) and the platform killed it.
- Maya's 3 allocation_approved rows (21:56, 21:59, 22:03) came AFTER the Flow died → no exec_claim / transfer_hours /
  exec_item rows exist → nothing was executed, no hours moved.
- UI: item status `decided` → RitmPage shows the "waiting for the engine (≈30 s)" banner forever.
- Design flaw: execution of RITM decisions depended only on a 30 s polling loop whose lifetime is capped at ~8.6 h by the
  platform loop limit. Any request whose decisions come later than ~8 h after approval, or whose period ends later, breaks.
- Same issue elsewhere: no other active RITM (all others closed). 
- Second finding (R4-DIAG via R4-TEST-01): RITM0010009 now has 0 live items — the user's Manual Continuity for noa moved the
  same task's hours (U-1 live items) → uiPhase 'other' ("בעיבוד") forever; runStatus.all_executed required items>0 → the
  loop would never stop before the period end; Manual execution never finished the covered formal request.

## Fixes deployed (rollback contexts: cb787ca1…, f38978a5…, 15ba7069…)
- R4-10: C-12 RITM path executes at once (FlowSupport.executeItemNow: Agent 3 item-level + handover; engine in degraded mode),
  then FlowSupport.finishIfDone closes the request when all items are done. CV.execState/itemStatus = real state
  (pending/decided/executing/executed/failed/blocked + reason). closeRitm replay-safe. Flow wait 30 s → 4 h (loop cap 1000).
  runStatus.all_executed true when 0 live items. Manual execution finishes covered formal requests (_finishCoveredRequests).
  RitmPage: no more "≈30 s" banner; status pill + reason + next-step hint; picker returns the server's real message.
- R4-01/R4-03: CV.rankCandidates + CV.explain shared by Agent 2 and C-10; C-10 fully live; stored Agent-2 text only when its
  data is unchanged; stored options only while they still validate. Manual select: non-recommended team members + dept,
  zero-capacity disabled. Empty: "לא נמצאו מחליפים מתאימים וזמינים בתקופה שנבחרה."
- R4-17: C-14 canManualContinuty = department head of the user (no item dependency). Wizard empty state + close button.
- R4-02: R4-CATALOG-02 updated CCS-1/CCS-2 script text only (4 CCS / 6 variables / flow binding verified after the run).
- R4-08/09: rail without generic Home; List last with availability.roles=[admin]; new ux_route ACL now.continuity-ai.list (admin).
- R4-16: wording across RitmPage, CoveragePicker, ManualWizard, Profile, ScanModal, Home, Alerts, Employees, AbsenceList,
  AbsentEmployees, HandoverPage, QuickPreview, common AiBox, C-08 activity, C-15 notes, Flow work notes, Agent 2/3 texts.

## Isolated R4 test data (tag "CAI-TEST R4", week 2027-03-07)
- PRJTASK002008 (F1, lior 16 h, JS/HTML/CSS/Security), PRJTASK002009 (F2, or 40 h full load)
- REQ0010017 / RITM0010017 (lior 2027-03-07..11, ordered server-side like TEST-13a) — waiting for maya's approval

## Approved actions done (user approval 2026-12-09: recovery, fault injection, skills, ATF write tests)
- R4-RECOVER-01: RITM0010009 preconditions OK (active, approved, 0 live items, 0 exec rows) → finishIfDone →
  Closed Complete, REQ0010009 closed_complete, freeze 2 → absence 2. Rollback context a7d9e2619349db10be68f925b503d682.
- R4-SKILLS-01: 7 profiles, skills added (add-only). Rollback context c4f9a6619349db10be68f925b503d62d.
- ATF fork rework (reports/R4_ATF_CHANGES.md) deployed (rollback 6a1aa6619349db10be68f925b503d666).
- ATF safe suite (CI/CD API, runner on → run → restored false): 11/11 success — evidence/40_r4_atf_safe_suite.txt
  (suite result 918a26259349db10be68f925b503d691). Note: T06 made the platform add a cross-scope privilege (read
  catalog_script_client from Continuity AI) — platform behaviour, logged in the step output.

## Browser tests (signed in 2026-12-09, impersonation via /api/now/ui/impersonate)
- R4-08/09: admin rail = דף הבית … עובדים + List last (shot 49); maya rail without List (shot 50).
- R4-10 E2E RITM0010017 (lior, PRJTASK002008 16 h): maya approved in UI → Agent 1/2 → R4-01 load change (F3 daniel 32 h,
  PRJTASK002010) → C-10 daniel 8 h + regenerated text + partial matches added (shot 51) → split daniel 8 + itzik 8 in UI →
  "ההחלפה אושרה ובוצעה" within 3 s, RITM/REQ Closed Complete, RP 16 kept, new EWTs is_replacement=1 (shot 52, evidence 41).
- R4-17: noa profile → button shown, empty state + close (shot 53). R4-02 portal: field+form message, submit blocked (54),
  message gone after fixing START and after fixing END (accessibility tree checked), nothing submitted.
- R4-11 REST matrix (evidence 42) — all denials server-side.
- R4-12: same-session race (serialized) + TRUE two-session race (R4-TEST-12, same ms): A success, B failed by the new
  post-write capacity guard; itzik 8/8 every day (evidence 43). Double click same request_id → 1 decision / 1 claim /
  1 transfer / 1 EWT; new request_id afterwards refused (evidence 44). RITM0010019 auto-closed.
- R4-13 (fault armed → disarmed): partial failure keeps noa row, restores tamar row, omri reduced latest-first, RP 12
  (evidence 45, shot 55); BUG found+fixed: snapshot required_hours overrode the live remainder (ritmItems/_enrich);
  retry in UI for 6 h → completed (shot 56, evidence 46).
- Isolated R4 data: PRJTASK002008–002012, RITM/REQ 0010017–0010020 (all closed), week 2027-03-07 / 2027-03-14.

## Pending (needs the browser pane signed in as admin)
- UI checks: rail (R4-08/09), RitmPage states (R4-10), picker (R4-01/03), wizard empty state (R4-17), CCS (R4-02), dark mode.
- RITM0010017: approve as maya → recommendations → split decision (immediate execution) → closure.
- R4-11 REST as maya / or / itzik / admin; R4-12 concurrency; R4-13 fault injection (approved).
- ATF full suite incl. UI tests T11–T16 and write tests T18–T22 (client test runner in the browser).

## R4-15 proposal (simulation R4-DIAG-04, read-only) — APPLIED after approval (R4-SKILLS-01)
Current: nobody has Security. Proposed additions: daniel +Security; lior +CSS +Security; itzik +HTML; shira +Security;
or +Management; omri +Selenium; sivan +API. Effect on demo tasks (recommended before → after):
- 001245 API/Security: maya, shira, lior (all partial) → shira, lior (full)
- 001247 UI (JS/HTML/CSS/Security, owner lior): daniel, itzik, or, shira (all partial) → daniel (full); maya excluded both
- 001249 Security/HTML/JS: none → lior, daniel (full; daniel 8 h = full match with partial capacity → split)
- 001250 QA SQL/Selenium: omri, tamar (partial) → omri (full); tamar stays available manually
- 001251 Integration API/Python: sivan (partial) → sivan (full)

# Continuity AI POC — review package (dev493739, 2026-12-08)

| What | Where |
|---|---|
| Source (Fluent SDK project, scope `x_2326042_contin`) | `src/`, `atf-ui/`, `now.config.json`, `package*.json`, `now.*.mjs` |
| Background scripts (seed / reset / catalog / verify / tests) | `seed_scripts/` |
| Initial audit (before fixes) | `reports/FULL_COMPLIANCE_AUDIT.md` |
| Remediation, before/after, Shell A vs B, Workspace access, **remaining gaps and blockers (§6)** | `reports/REMEDIATION_REPORT.md` |
| ATF report | `reports/ATF_REPORT.md` |
| Manual test report (incl. Phase 04 and Workspace round 2) | `reports/MANUAL_TEST_REPORT.md` |
| Phase 16 demo report + presentation script | `reports/phase_16_demo_report.md`, `reports/demo_script.md` |
| Instance components with sys_ids (796 rows) | `reports/INSTANCE_INVENTORY.csv` |
| Raw evidence (script outputs) | `reports/evidence/` (00–17) |
| Screenshots | `reports/screenshots/` (01–28) |
| Changed files vs the pre-audit backup | `reports/evidence/13_changed_files_vs_backup.txt` |

Workspace: `https://dev493739.service-now.com/x/2326042/continuity-ai/app` — or Workspaces → Continuity AI, or All → "Continuity" → Continuity AI.
Round 3 (native left-rail navigation, UI per references, acceptance with evidence): `reports/REMEDIATION_REPORT.md` §0, `reports/MANUAL_TEST_REPORT.md` §Round 3,
`reports/evidence/20–38`, screenshots 29–48, real ATF run `reports/evidence/36_r3_atf_results.md`. Changed files in round 3: `reports/evidence/39_r3_changed_files.txt`.
Nothing was committed or pushed.

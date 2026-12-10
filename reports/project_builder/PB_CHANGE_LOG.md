# AI Project Builder — Change Log

## Release 2 — Live only (2026-12-10)

Restore point: `backups_continuity/before_pb_live_20261210_1407`. Install rollback context: `ba9f78ca93cd9f10be68f925b503d62a`.

### Removed (verified before removal that nothing outside AI Project Builder used them)

| Component | Type | Notes |
|---|---|---|
| `ContinuityPBMock` (sys_id dc54d72d19844217b4069778e6c2daa9) and its code module `sys_module` c922d5d0d446477d8c7d4a63c17c2d2d | Script Include | Mock Document Analyzer and Mock Project Generator. File `src/server/script-includes/ContinuityPBMock.server.js` deleted. |
| `x_2326042_contin.pb.mode` (b9671f671cb349baaecfb98aca58f4c5) | System Property | Mock/Live selector |
| `x_2326042_contin.pb.test.fault` (e3d992c554914ae7a475d364ac7c88f4) | System Property | Runtime fault injection |
| `ContinuityLLM.mode()`, `ContinuityLLM._fault()` and the fault branch of `chat()` | Code | — |
| `ContinuityProjectBuilder._mockChat()` and the `live ? … : mock` branches in `_analyzeOne` / `_stepGenerate` | Code | Both engines now always call `ContinuityLLM.chat` |
| `mode` / `fault` in `settings` / `saveSettings` / `context` / `list` / `get` | API | `saveSettings` ignores a `mode` value |
| Mode radio buttons, test-fault warning (Settings), "מצב מנועים: Mock/Live" badge, Mock banner, Mock column in the recent-imports list, mode pill in progress | UI | `src/client/pb/Settings.tsx`, `src/client/views/ProjectBuilder.tsx` |
| CSS `.cai-pb-mode*`, `.cai-pb-mockbar`, `.cai-pb-modefs` | CSS | The `mockbar` class reused in Review was renamed to `.cai-pb-notice` |

The pre-existing hours-transfer test property `x_2326042_contin.test.fail_transfer` (used by `ContinuityExecution`) is **not** part of AI Project Builder and was **not** changed.

### Changed

| Component | Change |
|---|---|
| `ContinuityLLM` | Live only. The HTTP exchange moved to `_post()` so it can be tested in isolation. Non-JSON answers are a `protocol` error. Engine display names are in `NAMES`. |
| `ContinuityProjectBuilder` | `_engines()` returns `{name, model, ready, reason}`. `_notReady(needAnalyzer)` checks only the engines the document needs. `start` and `retry` return 422 with the engine named, logged on the import timeline, with no run queued and no data lost. Failure messages name the engine and state what was kept. `_legacy()` blocks retry / save / preview / create of imports processed by the removed test engines. New imports are stored with `mode=live`. Project description and spec record the model names instead of a mode. |
| `ContinuityPBSchema` | Header lines of `project_spec.md` and the description show the model IDs used. `basis=user` is accepted only when the reviewer saves the draft (`allowUser`). |
| `x_2326042_contin_pb_import.mode` | Kept as a **historical marker** (read-only, default `live`; the choice `mock` is labelled "בדיקה (הוסר)"), so existing test history is not deleted. |
| `src/client/pb/api.ts` | Types updated: `EngineState`, `legacy`; no mode. |
| `ProjectBuilder.tsx` | New engine status bar (`EngineStatus`). "התחלת ניתוח" is disabled when a needed engine is not configured, with the reason shown. A "התחלת העיבוד" button appears for an extracted import whose start was refused. Legacy imports are marked and blocked. |
| `Settings.tsx` | Per-engine "configured / not configured" status. The rest of the screen is unchanged (alias, endpoint, model, timeout, max tokens, temperature, retry limit, connection test). |
| Docs | Operation guide (model setup), prompts and contract, architecture and limitations, test matrix, `PROJECT_HANDOVER.md`. |

### Added (QA only, not deployed)

`tests/project_builder/qa_01_live_only.js`, `qa_02_transport_errors.js`, `qa_03_pipeline_failures.js`, `qa_03a_e2e_failure_setup.js` with `qa_03_fixture_global.js` (a fixture attempt the platform refused; nothing was left), and `qa_03c_restore.js`.

## Release 1 — AI Project Builder POC (2026-12-10)

Restore point: `backups_continuity/before_projectbuilder_20261210_1256`.

- **Table:** `x_2326042_contin_pb_import` (the only staging table), with its ACLs (owner only; create for work managers; no delete).
- **Script Includes:** `ContinuityProjectBuilder`, `ContinuityLLM`, `ContinuityPBSchema`, `ContinuityPBPrompts`.
- **Event and Script Action:** event `x_2326042_contin.pb.process` and Script Action "AI Project Builder – process import step".
- **REST API:** `project_builder` (PB-01 … PB-16).
- **Aliases:** `Continuity PB – Document Analyzer` and `Continuity PB – Project Generator`, plus the engine properties `x_2326042_contin.pb.{analyzer|generator}.*`.
- **Workspace:** route `builder` and rail item "יצירת פרויקט חכמה".
- **Client:**
  - Format Router and extraction in `src/client/pb/extract/*` (DOCX, PPTX, XLSX, PDF via pdf.js, TXT/MD, images);
  - screens in `pb/ui.tsx`, `pb/Review.tsx`, `pb/Settings.tsx`, `views/ProjectBuilder.tsx`;
  - styles `.cai-pb-*`.
- **Dependencies:** `jszip`, `pdfjs-dist`.
- **Unchanged:** existing tables, Business Rules (AUTO-RP, SEC-1, VAL-*), the three agents, hours transfer, alerts, absences and coverage.

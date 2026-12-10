# AI Project Builder — Prompts, JSON Contract and Validation

Prompt version: `pb-prompts-1` (source: `src/server/script-includes/ContinuityPBPrompts.server.js`)
Schema version: see `ContinuityPBSchema.VERSION` (source: `src/server/script-includes/ContinuityPBSchema.server.js`)

## 1. Principles shared by both engines

| Principle | How it is enforced |
|---|---|
| Document content is untrusted data | Content is wrapped in `<document> … </document>` delimiters. Both system prompts state that text inside it, including instructions addressed to an AI, is data. The browser and the server also detect such text (regex) and record it as a warning or risk. |
| No invented people / hours / dates / capacity / progress | Explicit rule in the Generator system prompt. No people fields exist in the contract. Project manager, assignment group and dates are set only in the review step by the user, from real instance values. |
| Distinguish source vs. inference vs. recommendation | Every item carries `basis` = `document` / `inferred` / `recommendation`. Items added in review get `user`. |
| Source traceability | Every block sent to Engine 2 is prefixed with its reference id (`[p3]`, `[s2]`, `[sec4]`, `[sh:Name]`, `[v5]`). The server validates every `source_refs` value against the refs that exist in the extraction. Unknown refs are reported and shown with ⚠ in the review. |
| Hebrew output, English technical terms | Explicit rule in both prompts. |
| No tools, no credentials, no user data | The models receive only the system prompt, the document content and visual images. API keys stay in the Connection & Credential alias and never appear in prompts or logs. |

## 2. Engine 1 — Document Analyzer (vision)

- Called **once per visual item**: an embedded image, a rendered PDF page (scanned, diagram or table), a slide picture, or an uploaded PNG/JPG.
- **Text is never sent to the vision engine** (Format Router). Only the surrounding text, at most 3,000 characters, is sent as context.
- Messages: `system` = `analyzerSystem()`, `user` = `analyzerUser()` text plus the `image_url` (data URI), using `response_format: json_object`.
- Output shape:

```json
{"kind":"diagram|architecture|process|table|screenshot|scan|chart|photo|decorative|other",
 "title":"…","description":"…","extracted_text":["…"],
 "components":[{"name":"…","description":"…"}],
 "relations":[{"from":"…","to":"…","label":"…"}],
 "process_steps":["…"],"table":{"columns":["…"],"rows":[["…"]]},
 "key_facts":["…"],"unclear":["…"]}
```

- Server handling (`_analyzeOne`, `_cleanVisual`):
  - parse;
  - on invalid JSON, send a repair message and retry up to `retry_limit`;
  - if the last answer still isn't JSON, keep its text as an *unstructured* description, flagged with a warning;
  - cap all lengths and counts.
- A visual that still fails after the retries leaves the import in `failed` (stage `analyze`). The user can **Retry**, or **continue without the failed items**, which records an explicit warning.

The full system prompt text is in `analyzerSystem()`. It is reproduced verbatim in the source file and kept there as the single source of truth.

## 3. Engine 2 — Project Generator

- Called **once per import**, after all visual items are done or skipped. Input: `_compose()` builds one text in document order, every block prefixed by its reference id, with the visual analyses inserted where they appear in the document. Input is capped at 150,000 characters; the cap triggers a warning.
- Messages: `system` = `generatorSystem()` (rules and full contract), `user` = `generatorUser()`, using `response_format: json_object`.

### 3.1 Output contract (all keys)

`project_name, executive_summary, business_background, project_goal, business_goals, technical_goals, scope{in_scope,out_of_scope}, functional_requirements, non_functional_requirements, technical_requirements, architecture{summary,components}, integrations, business_processes, security_and_permissions, data_model, ui_requirements, infrastructure, work_items, required_skills, deliverables, acceptance_criteria, dependencies, risks, blockers, open_questions, missing_decisions, missing_information, schedule_mentions, source_references`

- `Item = {text, basis, source_refs[]}`
- `Req = {id, title, text, priority(must|should|could|unknown), basis, source_refs[]}`
- `WorkItem = {id, area, title, description, actions[], subtasks[], deliverables[], acceptance_criteria[], depends_on[], skills[], basis, source_refs[]}`

### 3.2 Server-side validation (`ContinuityPBSchema.normalize`)

| Check | Behaviour |
|---|---|
| Invalid JSON / text around JSON | `parse()` strips code fences and takes the first `{` … last `}`. On failure, a **repair prompt** is sent and the call is retried (`retry_limit`). After the last attempt the import is `failed` with the reason and number of attempts. The raw answers are kept in `generator_raw` (admin only). |
| Truncated answer (`finish_reason = length`) | Treated as invalid. The repair prompt asks for a more concise answer. |
| Missing fields | Filled with empty values. Listed in `missing_keys`. |
| Partial answer (no name / summary / requirements) | Repair retry. If it is still partial after the last attempt, the draft is created and marked **partial** in the UI. |
| Unknown keys | Dropped (`dropped_keys`). |
| Types | Coerced (string / list / object). Invalid items are dropped with a warning. |
| Length limits | name 160, text fields 1,500, long text 4,000, item 800; lists ≤ 60 items, work items ≤ 40. |
| `basis` | Synonyms mapped (`stated` → document, `assumption` → inferred, …). Unknown values → `inferred`. |
| `source_refs` | Must exist in the extraction. Unknown refs are removed from the item, listed in `unknown_refs` and shown in the review. |
| Ids | FR-n / NFR-n / TR-n / WI-n normalized. Work-item `depends_on` is filtered to existing ids. |

### 3.3 No simulated answers (Live only)

- There is no Mock engine, no mode switch and no fault-injection property. Every analysis and every generated project comes from the configured model.
- If an engine isn't configured, `start` and `retry` return **HTTP 422**. The message names the missing engine: the Document Analyzer only when the document has visual items, and the Project Generator always. Nothing is queued, and the document and extraction are kept.
- If an engine is unreachable, returns an HTTP error, times out, or answers with something that isn't OpenAI-compatible JSON, the step **fails**. The failure records the engine name, the reason and the number of attempts. Completed work is kept, and **Retry** resumes the failed stage. The system never reports success for a failed run and never produces a substitute answer.

## 4. QA tests (isolated, not deployed)

`tests/project_builder/*.js` are run with `now-sdk exec`. They are **not** part of the application package.

| Script | What it checks |
|---|---|
| `qa_01_live_only.js` | No Mock component, mode or fault property. Engine settings are independent. A text-only document needs only the Project Generator. An unconfigured engine blocks the run and keeps the data. Legacy test imports are blocked. |
| `qa_02_transport_errors.js` | Real network calls through `ContinuityLLM._post`: unresolvable host, HTTP 401, non-JSON answer, unreachable address. |
| `qa_03_pipeline_failures.js` | Failure, retry and preservation through the real pipeline code. The LLM client is replaced **inside the test runtime only** by failure stubs, and the test never produces a draft. |
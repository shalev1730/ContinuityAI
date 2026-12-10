/**
 * AI Project Builder (POC) — spec "Continuity AI — AI Project Builder, Final POC Scope & Implementation Instructions".
 * Upload → Extract (browser, Format Router) → Analyze (engine 1, vision) → Generate (engine 2) → Review → Create.
 * One staging table (x_2326042_contin_pb_import); the business record is the EXISTING Continuity Project Task.
 * The LLM engines never write ServiceNow records: they only return text that the server validates; the Project Task is
 * created by the user's own request (GlideRecordSecure, existing ACLs + SEC-1 / VAL-4 / AUTO-RP unchanged).
 * Out of scope (spec §12): resource plans, EWT, time cards, allocations — nothing here creates or changes them.
 */
import {
    Table,
    StringColumn,
    ReferenceColumn,
    DateColumn,
    ChoiceColumn,
    IntegerColumn,
    Acl,
    Property,
    Alias,
    ScriptInclude,
    ScriptAction,
    RestApi,
    Record,
} from '@servicenow/sdk/core'
import { continuityUser } from '../security/security.now'

/* ---------- Staging: one row per uploaded specification document ---------- */
export const x_2326042_contin_pb_import = Table({
    name: 'x_2326042_contin_pb_import',
    label: [{ label: 'AI Project Builder Import', language: 'en' }, { label: 'יבוא פרויקט חכם', language: 'he' }],
    display: 'file_name',
    // not exposed through the Table API: the only channel is the Project Builder REST API (owner checks, validation)
    allowWebServiceAccess: false,
    schema: {
        owner: ReferenceColumn({ label: 'בעלים', referenceTable: 'sys_user', mandatory: true, readOnly: true }),
        file_name: StringColumn({ label: 'שם הקובץ', maxLength: 255 }),
        file_type: StringColumn({ label: 'סוג הקובץ', maxLength: 20 }),
        file_size: IntegerColumn({ label: 'גודל (bytes)' }),
        content_type: StringColumn({ label: 'Content type', maxLength: 120 }),
        state: ChoiceColumn({
            label: 'מצב',
            maxLength: 40,
            default: 'uploaded',
            dropdown: 'dropdown_without_none',
            choices: {
                uploaded: { label: 'הועלה', sequence: 10 },
                extracted: { label: 'חולץ', sequence: 20 },
                queued: { label: 'בתור לעיבוד', sequence: 30 },
                analyzing: { label: 'ניתוח תוכן חזותי', sequence: 40 },
                generating: { label: 'הפקת פרויקט', sequence: 50 },
                ready: { label: 'טיוטה מוכנה לסקירה', sequence: 60 },
                failed: { label: 'נכשל', sequence: 70 },
                creating: { label: 'יוצר פרויקט', sequence: 80 },
                created: { label: 'הפרויקט נוצר', sequence: 90 },
            },
        }),
        stage: StringColumn({ label: 'שלב', maxLength: 40 }),
        // historical marker only: imports processed before the Live-only release keep 'mock' and are blocked from use; new imports are always 'live'
        mode: ChoiceColumn({
            label: 'מצב עיבוד',
            maxLength: 20,
            default: 'live',
            readOnly: true,
            choices: { mock: { label: 'בדיקה (הוסר)', sequence: 10 }, live: { label: 'Live', sequence: 20 } },
        }),
        progress_done: IntegerColumn({ label: 'הושלמו' }),
        progress_total: IntegerColumn({ label: 'סה"כ' }),
        stage_detail: StringColumn({ label: 'פירוט שלב', maxLength: 1000 }),
        run_token: StringColumn({ label: 'מזהה ריצה', maxLength: 40 }),
        attempts: IntegerColumn({ label: 'ניסיונות', default: '0' }),
        extraction: StringColumn({ label: 'תוצרי חילוץ (JSON)', maxLength: 1000000 }),
        analyzer_output: StringColumn({ label: 'פלט Document Analyzer (JSON)', maxLength: 1000000 }),
        generator_raw: StringColumn({ label: 'פלט גולמי Project Generator', maxLength: 1000000 }),
        generator_output: StringColumn({ label: 'פלט Project Generator מאומת (JSON)', maxLength: 1000000 }),
        draft: StringColumn({ label: 'טיוטת הפרויקט (JSON)', maxLength: 1000000 }),
        draft_version: IntegerColumn({ label: 'גרסת טיוטה', default: '0' }),
        warnings: StringColumn({ label: 'אזהרות (JSON)', maxLength: 65000 }),
        error: StringColumn({ label: 'שגיאה', maxLength: 4000 }),
        timeline: StringColumn({ label: 'יומן עיבוד (JSON)', maxLength: 65000 }),
        engine_meta: StringColumn({ label: 'נתוני מנועים (JSON)', maxLength: 8000 }),
        assignment_group: ReferenceColumn({ label: 'קבוצת ביצוע', referenceTable: 'sys_user_group' }),
        planned_start: DateColumn({ label: 'תאריך התחלה מתוכנן' }),
        planned_end: DateColumn({ label: 'תאריך סיום מתוכנן' }),
        project_task: ReferenceColumn({ label: 'הפרויקט שנוצר', referenceTable: 'x_2326042_contin_project_task' }),
        create_attempt: IntegerColumn({ label: 'ניסיון יצירה', default: '0' }),
    },
})

/* ---------- ACLs: an import (document, extraction, LLM outputs, draft, attachments) is visible to its owner only ---------- */
const PB_OWNER = "answer = current.getValue('owner') == gs.getUserID();"
Acl({ $id: Now.ID['acl_pb_r'], type: 'record', operation: 'read', table: 'x_2326042_contin_pb_import', roles: [continuityUser], adminOverrides: true, active: true, script: PB_OWNER })
Acl({ $id: Now.ID['acl_pb_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_pb_import', roles: [continuityUser], adminOverrides: true, active: true, script: PB_OWNER })
Acl({ $id: Now.ID['acl_pb_c'], type: 'record', operation: 'create', table: 'x_2326042_contin_pb_import', roles: [continuityUser], adminOverrides: true, active: true, script: 'answer = new x_2326042_contin.ContinuityAccess().isWorkManager();' })
Acl({ $id: Now.ID['acl_pb_d'], type: 'record', operation: 'delete', table: 'x_2326042_contin_pb_import', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })

/* ---------- Engine settings (spec §14) — scoped application properties, admin-managed. No credentials here. ---------- */
// engine 1 — Document Analyzer (vision)
Property({ $id: Now.ID['pb_prop_an_alias'], name: 'x_2326042_contin.pb.analyzer.alias', type: 'string', value: 'Continuity PB – Document Analyzer', description: 'Connection & Credential alias (name, sys_alias.id or sys_id) of the Document Analyzer engine.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_an_path'], name: 'x_2326042_contin.pb.analyzer.endpoint', type: 'string', value: '/chat/completions', description: 'Path appended to the connection URL (OpenAI-compatible chat completions).', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_an_model'], name: 'x_2326042_contin.pb.analyzer.model', type: 'string', value: '', description: 'Model ID of the Document Analyzer (vision model, e.g. a Qwen VL model). Not hard-coded.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_an_timeout'], name: 'x_2326042_contin.pb.analyzer.timeout_ms', type: 'integer', value: '120000', description: 'HTTP timeout per call (ms).', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_an_tokens'], name: 'x_2326042_contin.pb.analyzer.max_tokens', type: 'integer', value: '3000', description: 'Max output tokens per call.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_an_temp'], name: 'x_2326042_contin.pb.analyzer.temperature', type: 'string', value: '0.1', description: 'Temperature.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_an_retry'], name: 'x_2326042_contin.pb.analyzer.retry_limit', type: 'integer', value: '2', description: 'Retries per visual item after a failed call.', roles: { read: ['admin'], write: ['admin'] } })
// engine 2 — Project Generator
Property({ $id: Now.ID['pb_prop_gen_alias'], name: 'x_2326042_contin.pb.generator.alias', type: 'string', value: 'Continuity PB – Project Generator', description: 'Connection & Credential alias (name, sys_alias.id or sys_id) of the Project Generator engine.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_gen_path'], name: 'x_2326042_contin.pb.generator.endpoint', type: 'string', value: '/chat/completions', description: 'Path appended to the connection URL (OpenAI-compatible chat completions).', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_gen_model'], name: 'x_2326042_contin.pb.generator.model', type: 'string', value: '', description: 'Model ID of the Project Generator (e.g. an OSS 120B model). Not hard-coded.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_gen_timeout'], name: 'x_2326042_contin.pb.generator.timeout_ms', type: 'integer', value: '240000', description: 'HTTP timeout per call (ms).', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_gen_tokens'], name: 'x_2326042_contin.pb.generator.max_tokens', type: 'integer', value: '16000', description: 'Max output tokens per call.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_gen_temp'], name: 'x_2326042_contin.pb.generator.temperature', type: 'string', value: '0.2', description: 'Temperature.', roles: { read: ['admin'], write: ['admin'] } })
Property({ $id: Now.ID['pb_prop_gen_retry'], name: 'x_2326042_contin.pb.generator.retry_limit', type: 'integer', value: '2', description: 'Retries after a failed / invalid generator answer (invalid JSON, timeout, HTTP error).', roles: { read: ['admin'], write: ['admin'] } })

/* ---------- Connection & Credential aliases (spec §14): the admin attaches the HTTP connection + API key credential ---------- */
Alias({ $id: Now.ID['pb_alias_analyzer'], name: 'Continuity PB – Document Analyzer', type: 'connection', connectionType: 'httpConnection', description: 'AI Project Builder engine 1 (vision). Add an HTTP Connection (base URL, e.g. https://host/v1) and an API Key credential.' })
Alias({ $id: Now.ID['pb_alias_generator'], name: 'Continuity PB – Project Generator', type: 'connection', connectionType: 'httpConnection', description: 'AI Project Builder engine 2. Add an HTTP Connection (base URL, e.g. https://host/v1) and an API Key credential.' })

/* ---------- Script Includes ---------- */
ScriptInclude({ $id: Now.ID['si_pb_schema'], name: 'ContinuityPBSchema', apiName: 'x_2326042_contin.ContinuityPBSchema', active: true, accessibleFrom: 'package_private', description: 'AI Project Builder: JSON contract validation / normalisation and record text rendering.', script: Now.include('../../server/script-includes/ContinuityPBSchema.server.js') })
ScriptInclude({ $id: Now.ID['si_pb_prompts'], name: 'ContinuityPBPrompts', apiName: 'x_2326042_contin.ContinuityPBPrompts', active: true, accessibleFrom: 'package_private', description: 'AI Project Builder: prompts of the two engines.', script: Now.include('../../server/script-includes/ContinuityPBPrompts.server.js') })
ScriptInclude({ $id: Now.ID['si_pb_llm'], name: 'ContinuityLLM', apiName: 'x_2326042_contin.ContinuityLLM', active: true, accessibleFrom: 'package_private', description: 'AI Project Builder: engine settings, connection test and OpenAI-compatible chat calls (keys never logged).', script: Now.include('../../server/script-includes/ContinuityLLM.server.js') })
ScriptInclude({ $id: Now.ID['si_pb'], name: 'ContinuityProjectBuilder', apiName: 'x_2326042_contin.ContinuityProjectBuilder', active: true, accessibleFrom: 'package_private', description: 'AI Project Builder: REST handlers, processing queue, project creation.', script: Now.include('../../server/script-includes/ContinuityProjectBuilder.server.js') })

/* ---------- Processing queue: one event = one unit of work (one visual item, or the generator), then the next is queued ---------- */
Record({
    $id: Now.ID['pb_event'],
    table: 'sysevent_register',
    data: { event_name: 'x_2326042_contin.pb.process', table: 'x_2326042_contin_pb_import', description: 'AI Project Builder: process the next unit of an import (parm1 = import sys_id, parm2 = run token).', fired_by: 'ContinuityProjectBuilder' } as any,
})
ScriptAction({
    $id: Now.ID['pb_script_action'],
    name: 'AI Project Builder – process import step',
    eventName: 'x_2326042_contin.pb.process',
    active: true,
    order: 100,
    description: 'Runs one processing unit of an AI Project Builder import and queues the next one.',
    script: "new x_2326042_contin.ContinuityProjectBuilder().processStep(String(event.parm1), String(event.parm2));",
})

/* ---------- REST API (base /api/x_2326042_contin/project_builder/v1) ---------- */
RestApi({
    $id: Now.ID['api_project_builder'],
    name: 'Continuity Project Builder',
    serviceId: 'project_builder',
    consumes: 'application/json',
    produces: 'application/json',
    routes: [
        { $id: Now.ID['pb01'], name: 'PB-01 context', method: 'GET', path: '/v1/context', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('context', request, response); })(request, response);" },
        { $id: Now.ID['pb02'], name: 'PB-02 my imports', method: 'GET', path: '/v1/imports', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('list', request, response); })(request, response);" },
        { $id: Now.ID['pb03'], name: 'PB-03 upload', method: 'POST', path: '/v1/imports', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('upload', request, response); })(request, response);" },
        { $id: Now.ID['pb04'], name: 'PB-04 import', method: 'GET', path: '/v1/imports/{id}', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('get', request, response); })(request, response);" },
        { $id: Now.ID['pb05'], name: 'PB-05 extraction save', method: 'POST', path: '/v1/imports/{id}/extraction', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('saveExtraction', request, response); })(request, response);" },
        { $id: Now.ID['pb06'], name: 'PB-06 extraction read', method: 'GET', path: '/v1/imports/{id}/extraction', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('getExtraction', request, response); })(request, response);" },
        { $id: Now.ID['pb07'], name: 'PB-07 visual upload', method: 'POST', path: '/v1/imports/{id}/visuals', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('uploadVisual', request, response); })(request, response);" },
        { $id: Now.ID['pb08'], name: 'PB-08 start', method: 'POST', path: '/v1/imports/{id}/start', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('start', request, response); })(request, response);" },
        { $id: Now.ID['pb09'], name: 'PB-09 retry', method: 'POST', path: '/v1/imports/{id}/retry', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('retry', request, response); })(request, response);" },
        { $id: Now.ID['pb10'], name: 'PB-10 draft save', method: 'POST', path: '/v1/imports/{id}/draft', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('saveDraft', request, response); })(request, response);" },
        { $id: Now.ID['pb11'], name: 'PB-11 preview', method: 'POST', path: '/v1/imports/{id}/preview', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('preview', request, response); })(request, response);" },
        { $id: Now.ID['pb12'], name: 'PB-12 create project', method: 'POST', path: '/v1/imports/{id}/create', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('create', request, response); })(request, response);" },
        { $id: Now.ID['pb13'], name: 'PB-13 admin settings read', method: 'GET', path: '/v1/admin/settings', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('settings', request, response); })(request, response);" },
        { $id: Now.ID['pb14'], name: 'PB-14 admin settings save', method: 'POST', path: '/v1/admin/settings', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('saveSettings', request, response); })(request, response);" },
        { $id: Now.ID['pb15'], name: 'PB-15 admin connection test', method: 'POST', path: '/v1/admin/test/{engine}', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('testEngine', request, response); })(request, response);" },
        { $id: Now.ID['pb16'], name: 'PB-16 source preview', method: 'GET', path: '/v1/imports/{id}/source', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityProjectBuilder().run('source', request, response); })(request, response);" },
    ],
})

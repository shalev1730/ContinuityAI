// AI Project Builder REST client (base /api/x_2326042_contin/project_builder/v1). Same envelope / errors as the Contract.
import { ContractError } from '../contract/client'

const BASE = '/api/x_2326042_contin/project_builder/v1'

export type Basis = 'document' | 'inferred' | 'recommendation' | 'user'
export type Item = { text: string; basis: Basis; source_refs: string[] }
export type Req = Item & { id: string; title?: string; priority: 'must' | 'should' | 'could' | 'unknown' }
export type WorkItem = { id: string; area: string; title: string; description: string; actions: string[]; subtasks: string[]; deliverables: string[]; acceptance_criteria: string[]; depends_on: string[]; skills: string[]; basis: Basis; source_refs: string[] }
export type Component = { name: string; description: string; basis: Basis; source_refs: string[] }
export type Integration = Component & { direction: string; protocol: string }
export type Draft = {
    project_name: string; executive_summary: string; business_background: string; project_goal: string
    business_goals: Item[]; technical_goals: Item[]; scope: { in_scope: Item[]; out_of_scope: Item[] }
    functional_requirements: Req[]; non_functional_requirements: Req[]; technical_requirements: Req[]
    architecture: { summary: string; components: Component[] }; integrations: Integration[]
    business_processes: Item[]; security_and_permissions: Item[]; data_model: Item[]; ui_requirements: Item[]; infrastructure: Item[]
    work_items: WorkItem[]; required_skills: string[]; deliverables: Item[]; acceptance_criteria: Item[]; dependencies: Item[]
    risks: Item[]; blockers: Item[]; open_questions: Item[]; missing_decisions: Item[]; missing_information: Item[]; schedule_mentions: Item[]
    source_references: { ref: string; description: string }[]
}
export type Group = { sys_id: string; name: string; manager?: string; manager_name: string }
export type State = 'uploaded' | 'extracted' | 'queued' | 'analyzing' | 'generating' | 'ready' | 'failed' | 'creating' | 'created'
export type VisualStatus = { id: string; label: string; ref: string; kind: string; uploaded: boolean; image_sys_id: string; status: string; attempts: number; error: string; warning: string; ms: number; model: string; result: any }
export type ImportView = {
    sys_id: string; file_name: string; file_type: string; file_size: number; state: State; stage: string; legacy: boolean; stage_detail: string
    progress: { done: number; total: number }; attempts: number; error: string; warnings: string[]; timeline: { at: number; kind: string; msg: string }[]
    created: number; updated: number
    extraction: { stats: Record<string, any>; blocks: number; chars: number; visuals: number; refs: Record<string, string>; router: { ref: string; route: string; reason: string }[] } | null
    visuals: VisualStatus[]
    generator: { model: string; attempts: number; ms: number; usage: any; partial: boolean; warnings: string[]; unknown_refs: string[]; stats: any; prompt_version: string } | null
    engine_meta: any; draft: Draft | null; draft_version: number
    fields: { assignment_group: Group | null; planned_start: string; planned_end: string }
    project: { sys_id: string; number: string } | null
    generator_raw?: string
}
export type PbContext = {
    user: { sys_id: string; name: string }; can_use: boolean; is_admin: boolean
    engines: Record<'analyzer' | 'generator', EngineState>
    groups: Group[]; limits: { max_file_mb: number; max_visuals: number; types: string[] }
}
export type ListRow = { sys_id: string; file_name: string; file_type: string; state: State; legacy: boolean; updated: number; project_number: string; project_sys_id: string }
export type Preview = {
    record: { table: string; short_description: string; description: string; description_length: number; assignment_group: Group | null; project_manager: string; project_manager_rule: string; planned_start: string; planned_end: string; state: string }
    attachments: string[]; markdown: string; issues: string[]; existing_behaviour: string
}
export type Created = { replay: boolean; sys_id: string; number: string; short_description: string; assignment_group: string; project_manager: string; planned_start: string; planned_end: string; state: string; url: string; classic_url: string; attachments?: string[]; mismatches?: string[] }
export type EngineSettings = { config: { alias: string; endpoint: string; model: string; timeout_ms: number; max_tokens: number; temperature: number; retry_limit: number }; connection: { alias: string; alias_found: boolean; alias_name: string; alias_sys_id: string; has_connection: boolean; host: string; has_credential: boolean }; readiness: string }
export type Settings = { engines: Record<'analyzer' | 'generator', EngineSettings> }
export type EngineState = { name: string; model: string; ready: boolean; reason: string }
export type ExtractionDoc = { refs: Record<string, string>; blocks: { id: string; type: string; level: number; ref: string; text: string; rows?: string[][] }[]; visuals: { id: string; ref: string; label: string; kind: string; after_block: number }[]; router: { ref: string; route: string; reason: string }[]; stats: Record<string, any>; chars: number }

function headers(): Record<string, string> {
    return { Accept: 'application/json', 'Content-Type': 'application/json', 'X-UserToken': (window as any).g_ck || '' }
}

async function call<R>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<R> {
    let res: Response
    try {
        res = await fetch(BASE + path, { method, headers: headers(), credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
    } catch (e) {
        throw new ContractError(0, 'אין חיבור לשרת')
    }
    let json: any = null
    try { json = await res.json() } catch (e) { /* empty */ }
    if (!res.ok) throw new ContractError(res.status, json?.error?.message || json?.result?.error?.message || 'שגיאה ' + res.status)
    return (json?.result ?? json) as R
}

const e = encodeURIComponent
export const pb = {
    context: () => call<PbContext>('GET', '/context'),
    list: () => call<ListRow[]>('GET', '/imports'),
    upload: (b: { file_name: string; size: number; data_base64: string; has_macros: boolean }) => call<ImportView>('POST', '/imports', b),
    get: (id: string) => call<ImportView>('GET', `/imports/${e(id)}`),
    source: (id: string) => call<{ file_name: string; file_type: string; content_type: string; data_base64: string }>('GET', `/imports/${e(id)}/source`),
    saveExtraction: (id: string, extraction: unknown) => call<ImportView>('POST', `/imports/${e(id)}/extraction`, { extraction }),
    failExtraction: (id: string, error: string) => call<ImportView>('POST', `/imports/${e(id)}/extraction`, { error }),
    extraction: (id: string) => call<ExtractionDoc>('GET', `/imports/${e(id)}/extraction`),
    uploadVisual: (id: string, visual_id: string, content_type: string, data_base64: string) => call<{ stored: boolean }>('POST', `/imports/${e(id)}/visuals`, { visual_id, content_type, data_base64 }),
    start: (id: string) => call<ImportView>('POST', `/imports/${e(id)}/start`, {}),
    retry: (id: string, skip_failed = false) => call<ImportView>('POST', `/imports/${e(id)}/retry`, { skip_failed }),
    saveDraft: (id: string, version: number, draft: Draft | null, fields?: { assignment_group?: string; planned_start?: string; planned_end?: string }) => call<ImportView>('POST', `/imports/${e(id)}/draft`, { version, draft, fields }),
    preview: (id: string) => call<Preview>('POST', `/imports/${e(id)}/preview`, {}),
    create: (id: string, version: number, request_id: string) => call<Created>('POST', `/imports/${e(id)}/create`, { version, request_id }),
    settings: () => call<Settings>('GET', '/admin/settings'),
    saveSettings: (b: unknown) => call<Settings>('POST', '/admin/settings', b),
    test: (engine: 'analyzer' | 'generator') => call<{ ok: boolean; message: string; http_status: number; ms: number; model: string; reply: string }>('POST', `/admin/test/${engine}`, {}),
}

export function toBase64(bytes: Uint8Array): string {
    let s = ''
    const CH = 0x8000
    for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes.subarray(i, i + CH)) as any)
    return btoa(s)
}
export function fromBase64(b64: string): Uint8Array {
    const s = atob(b64)
    const out = new Uint8Array(s.length)
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
    return out
}

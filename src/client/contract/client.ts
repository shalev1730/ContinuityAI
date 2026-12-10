// Data Contract client. The ONLY place that issues POST calls; the UI never writes through the Table API.
import type * as T from './types'

// Phase 05 §5 base path, exactly: /api/<scope>/continuity/v1
const BASE = '/api/x_2326042_contin/continuity/v1'

export class ContractError extends Error {
    status: number
    constructor(status: number, message: string) {
        super(message)
        this.status = status
    }
}

function headers(): Record<string, string> {
    return { Accept: 'application/json', 'Content-Type': 'application/json', 'X-UserToken': (window as any).g_ck || '' }
}

async function call<R>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<R> {
    let res: Response
    try {
        res = await fetch(BASE + path, { method, headers: headers(), credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
    } catch (e) {
        throw new ContractError(0, 'network')
    }
    let json: any = null
    try { json = await res.json() } catch (e) { /* empty body */ }
    if (!res.ok) throw new ContractError(res.status, json?.error?.message || json?.result?.error?.message || String(res.status))
    return (json?.result ?? json) as R
}

export function requestId(): string {
    const c = (window as any).crypto
    if (c?.randomUUID) return c.randomUUID()
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
        const r = (Math.random() * 16) | 0
        return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16)
    })
}

const e = encodeURIComponent

export const contract = {
    context: () => call<T.Context>('GET', '/context'),
    homeCards: () => call<T.HomeCards>('GET', '/home/cards'),
    absences: (filter: 'all' | 'pending_replacements') => call<T.AbsenceRow[]>('GET', `/absences?filter=${filter}`),
    absentEmployees: () => call<T.AbsentEmployee[]>('GET', '/absent-employees'),
    capacity: (month: string) => call<T.Capacity>('GET', `/capacity?month=${e(month)}`),
    employeeStatus: () => call<T.EmployeeStatus[]>('GET', '/employee-status'),
    alerts: () => call<T.Alert[]>('GET', '/alerts'),
    ritm: (id: string) => call<T.RitmView>('GET', `/ritm/${e(id)}`),
    decide: (id: string, decision: T.Decision) => call<T.OkResult>('POST', `/ritm/${e(id)}/approval`, { request_id: requestId(), decision }),
    candidates: (itemId: string) => call<T.Candidates>('GET', `/items/${e(itemId)}/candidates`),
    validate: (itemId: string, allocation: T.AllocationRow[]) =>
        call<T.Validation>('POST', `/items/${e(itemId)}/allocation/validate`, { request_id: requestId(), allocation }),
    approve: (itemId: string, allocation: T.AllocationRow[], rid: string) =>
        call<T.OkResult>('POST', `/items/${e(itemId)}/allocation`, { request_id: rid, allocation }),
    handover: (taskId: string) => call<T.Handover>('GET', `/handover/${e(taskId)}`),
    profileActions: (userId: string) => call<T.ProfileActions>('GET', `/profile/${e(userId)}/actions`),
    scan: (userId: string) => call<T.Scan>('GET', `/scan/${e(userId)}`),
    manualItems: (userId: string) => call<T.ManualItems>('GET', `/manual/${e(userId)}/items`),
    analyze: (userId: string, itemId: string) => call<T.Analyze>('POST', `/manual/${e(userId)}/items/${e(itemId)}/analyze`, { request_id: requestId() }),
}

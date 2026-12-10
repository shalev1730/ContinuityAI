// Read-only Table API access for the app's own tables (ACLs scope the rows). No write calls exist here.
export type Field = { value: string; display_value: string }
export type Row = Record<string, Field>

export async function tableQuery(table: string, query: string, fields: string[], limit = 200): Promise<Row[]> {
    const p = new URLSearchParams({
        sysparm_query: query,
        sysparm_fields: fields.join(','),
        sysparm_display_value: 'all',
        sysparm_exclude_reference_link: 'true',
        sysparm_limit: String(limit),
    })
    const res = await fetch(`/api/now/table/${table}?${p.toString()}`, {
        headers: { Accept: 'application/json', 'X-UserToken': (window as any).g_ck || '' },
        credentials: 'same-origin',
    })
    if (res.status === 403) throw Object.assign(new Error('forbidden'), { status: 403 })
    if (!res.ok) throw Object.assign(new Error(String(res.status)), { status: res.status })
    const json = await res.json()
    return (json.result || []) as Row[]
}

export const dv = (r: Row | undefined, f: string) => (r && r[f] ? r[f].display_value ?? '' : '')
export const val = (r: Row | undefined, f: string) => (r && r[f] ? r[f].value ?? '' : '')

export const P = 'x_2326042_contin_'

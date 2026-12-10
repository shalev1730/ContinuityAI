import React, { useMemo, useState } from 'react'
import { contract } from '../contract/client'
import type { Context, EmployeeStatus } from '../contract/types'
import { tableQuery, dv, val, P } from '../services/tableApi'
import { Page, StateBlock, useLoad, openProfile, period, Chips, Pill, Avatar } from '../components/common'

export function StatusBadge({ s }: { s?: EmployeeStatus }) {
    if (!s) return <span>—</span>
    if (s.status === 'absent_now') return <Pill tone="amber">נעדר/ת כעת ({period(s.from, s.to)})</Pill>
    if (s.status === 'absent_future') return <Pill tone="blue">היעדרות עתידית ({period(s.from, s.to)})</Pill>
    return <Pill tone="green">זמין</Pill>
}

/* Phase 05 §6.5 — Table API rows (ACL-scoped: dept head = department, team lead / member = team) + C-06 badges */
export default function Employees({ ctx }: { ctx: Context | null }) {
    const [q, setQ] = useState('')
    const rows = useLoad(() => tableQuery(P + 'employee_profile', 'ORDERBYemployee.first_name', ['employee', 'team', 'professional_role', 'skills']), [])
    const status = useLoad(() => contract.employeeStatus(), [])
    const byUser = useMemo(() => {
        const m: Record<string, EmployeeStatus> = {}
        ;(status.data || []).forEach((s) => (m[s.user_sys_id] = s))
        return m
    }, [status.data])
    const subtitle = !ctx ? '' : ctx.isDeptHead ? 'הצגת עובדי המחלקה' : ctx.isTeamLead ? 'הצגת עובדי הצוות' : 'חברי הצוות שלך'
    return (
        <Page kicker="Continuity AI" title="עובדים" subtitle={subtitle}>
            <div className="cai-toolbar">
                <span className="cai-muted">{rows.data ? `${rows.data.length} עובדים` : ''}</span>
                <input type="search" className="cai-input" placeholder="חיפוש לפי שם או כישור" aria-label="חיפוש לפי שם או כישור" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <StateBlock load={rows} empty={(d) => !d.length}>
                {(data) => {
                    const f = q.trim().toLowerCase()
                    const list = data.filter((r) => !f || dv(r, 'employee').toLowerCase().includes(f) || dv(r, 'skills').toLowerCase().includes(f))
                    return (
                        <div className="cai-table-card">
                            <table className="cai-table">
                                <thead><tr><th scope="col">עובד</th><th scope="col">צוות</th><th scope="col">תפקיד</th><th scope="col">כישורים</th><th scope="col">זמינות / היעדרות</th></tr></thead>
                                <tbody>
                                    {list.map((r) => {
                                        const u = val(r, 'employee')
                                        return (
                                            <tr key={u} className="cai-row" tabIndex={0} onClick={() => openProfile(u)} onKeyDown={(e) => e.key === 'Enter' && openProfile(u)}>
                                                <td><span className="cai-person"><Avatar name={dv(r, 'employee')} /><span className="cai-link-text">{dv(r, 'employee')}</span></span></td>
                                                <td>{dv(r, 'team')}</td>
                                                <td>{dv(r, 'professional_role')}</td>
                                                <td><Chips items={dv(r, 'skills').split(',').map((s) => s.trim()).filter(Boolean)} /></td>
                                                <td>{status.error !== null ? '—' : <StatusBadge s={byUser[u]} />}</td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )
                }}
            </StateBlock>
        </Page>
    )
}

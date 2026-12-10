import React, { useState } from 'react'
import { contract } from '../contract/client'
import { Page, StateBlock, useLoad, period, openRitm, openProfile, Pill, Avatar } from '../components/common'

export const STATUS_TONE: Record<string, string> = { pending_approval: 'amber', replacement_review: 'blue', completed: 'green', rejected: 'red', other: 'grey' }

/* Phase 05 §6.2 / §6.3 — C-03 rows (server-scoped by role). Row click opens the RITM in a Workspace tab. */
export default function AbsenceList({ filter }: { filter: 'all' | 'pending_replacements' }) {
    const [q, setQ] = useState('')
    const load = useLoad(() => contract.absences(filter), [filter])
    const pending = filter === 'pending_replacements'
    return (
        <Page kicker="Continuity AI" title={pending ? 'היעדרויות שמחכות להחלפה' : 'רשימת היעדרויות'}
            subtitle={pending ? 'בקשות שאושרו וממתינות לבחירת מחליף' : 'בקשות ההיעדרות שבאחריותך'}>
            <div className="cai-toolbar">
                <span className="cai-muted">{load.data ? `${load.data.length} בקשות` : ''}</span>
                <input type="search" className="cai-input" placeholder="חיפוש ברשימה" aria-label="חיפוש ברשימה" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <StateBlock load={load} empty={(d) => !d.length}>
                {(rows) => {
                    const f = q.trim()
                    const list = rows.filter((r) => !f || r.number.includes(f) || r.employee.name.includes(f) || r.reason.label.includes(f) || r.status.label.includes(f))
                    return (
                        <div className="cai-table-card">
                            <table className="cai-table">
                                <thead><tr><th scope="col">מספר</th><th scope="col">עובד</th><th scope="col">תקופה</th><th scope="col">סיבה</th><th scope="col">מצב</th></tr></thead>
                                <tbody>
                                    {list.map((r) => (
                                        <tr key={r.sys_id} className="cai-row" tabIndex={0} onClick={() => openRitm(r.sys_id)} onKeyDown={(e) => e.key === 'Enter' && openRitm(r.sys_id)}>
                                            <td><span className="cai-link-text">{r.number}</span></td>
                                            <td onClick={(e) => e.stopPropagation()}><span className="cai-person"><Avatar name={r.employee.name} /><button type="button" className="cai-link" onClick={() => openProfile(r.employee.sys_id)}>{r.employee.name}</button></span></td>
                                            <td>{period(r.start_date, r.end_date)}</td>
                                            <td>{r.reason.label}</td>
                                            <td><Pill tone={STATUS_TONE[r.status.value] || 'grey'}>{r.status.label}</Pill></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {!list.length && <div className="cai-state">אין תוצאות לחיפוש</div>}
                        </div>
                    )
                }}
            </StateBlock>
        </Page>
    )
}

import React, { useState } from 'react'
import { contract } from '../contract/client'
import type { Context } from '../contract/types'
import { Page, StateBlock, useLoad, fmtDate, openProfile, openHandover, Pill, Btn } from '../components/common'
import QuickPreview from './QuickPreview'

const TONE: Record<string, string> = { new_task_absent: 'amber', future_involvement: 'amber', assigned_replacement: 'green' }
const LABEL: Record<string, string> = { new_task_absent: 'משימה חדשה לעובד שנעדר', future_involvement: 'מעורבות עתידית בתקופת היעדרות', assigned_replacement: 'שובצת כמחליף' }

/* Phase 05 §6.4 + Phase 06 §9 — C-07 alerts are derived from the real records at read time (Phase 10 §7.1):
 * managers: active / future work of absent employees; replacements: successful transfer_hours rows targeting them. */
export default function Alerts({ ctx }: { ctx: Context | null }) {
    const load = useLoad(() => contract.alerts(), [])
    const [q, setQ] = useState('')
    const [preview, setPreview] = useState('')
    const scope = !ctx ? '' : ctx.isDeptHead ? 'הצגת עובדי המחלקה' : ctx.isTeamLead ? 'הצגת עובדי הצוות' : 'התראות שמיועדות לך'
    return (
        <Page kicker="Continuity AI" title="התראות" subtitle="התראות שדורשות את תשומת לבך">
            <div className="cai-toolbar">
                <span className="cai-muted">{scope}</span>
                <input type="search" className="cai-input" placeholder="חיפוש ברשימה" aria-label="חיפוש ברשימה" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <StateBlock load={load} empty={(d) => !d.length} emptyText="אין התראות פתוחות">
                {(rows) => {
                    const f = q.trim()
                    const list = rows.filter((a) => !f || a.title.includes(f) || (a.task?.number || '').includes(f) || (a.task?.short_description || '').includes(f) || (a.employee?.name || '').includes(f))
                    return (
                        <div className="cai-table-card">
                            <table className="cai-table">
                                <thead><tr><th scope="col">התראה</th><th scope="col">פרטים</th><th scope="col">נושא</th><th scope="col">תאריך</th><th scope="col">פתיחה</th></tr></thead>
                                <tbody>
                                    {list.map((a) => (
                                        <tr key={a.id}>
                                            <td>
                                                <Pill tone={a.status === 'decided' || a.status === 'executing' ? 'blue' : TONE[a.type] || 'grey'}>{LABEL[a.type] || a.title}</Pill>
                                                {a.note && <div className="cai-muted cai-alert-note">{a.note}</div>}
                                            </td>
                                            <td>{a.task ? <button type="button" className="cai-link" onClick={() => setPreview(a.task!.sys_id)}>{a.task.number} · {a.task.short_description}</button> : '—'}</td>
                                            <td>{a.employee?.sys_id ? <button type="button" className="cai-link" onClick={() => openProfile(a.employee!.sys_id)}>{a.employee.name}</button> : '—'}</td>
                                            <td>{fmtDate(a.date)}</td>
                                            <td>
                                                {a.action === 'open_profile' && a.employee && <Btn onClick={() => openProfile(a.employee!.sys_id)}>פתיחת פרופיל</Btn>}
                                                {a.action === 'open_handover' && a.task && <Btn kind="primary" onClick={() => openHandover(a.task!.sys_id)}>סיכום העברת אחריות</Btn>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <div className="cai-table-foot"><span>ההתראות מתעדכנות באופן שוטף</span></div>
                        </div>
                    )
                }}
            </StateBlock>
            {preview && <QuickPreview taskId={preview} onClose={() => setPreview('')} />}
        </Page>
    )
}

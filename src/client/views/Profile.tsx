import React, { useMemo, useState } from 'react'
import { contract } from '../contract/client'
import type { Context } from '../contract/types'
import { tableQuery, dv, val, P } from '../services/tableApi'
import { PageHead, StateBlock, useLoad, Chips, Field, Avatar, Btn, navigate, openHandover } from '../components/common'
import { StatusBadge } from './Employees'
import QuickPreview from './QuickPreview'
import ScanModal from './ScanModal'
import ManualWizard from './ManualWizard'

const CARD_TYPE: Record<string, string> = { work: 'עבודה', absence: 'היעדרות', freeze: 'שמור להיעדרות' }
const DAYS: [string, string][] = [['work_sunday', 'ראשון'], ['work_monday', 'שני'], ['work_tuesday', 'שלישי'], ['work_wednesday', 'רביעי'], ['work_thursday', 'חמישי'], ['work_friday', 'שישי'], ['work_saturday', 'שבת']]

async function loadProfile(userId: string) {
    const fields = ['employee', 'team', 'department', 'department.dept_head', 'max_daily_hours', 'available', 'skills', 'professional_role'].concat(DAYS.map((d) => d[0]))
    const [p] = await tableQuery(P + 'employee_profile', `employee=${userId}`, fields, 1)
    const ewt = await tableQuery(P + 'employee_work_time', `employee=${userId}`, ['planned_hours', 'resource_plan.project_task', 'resource_plan.project_task.number', 'resource_plan.project_task.short_description', 'resource_plan.project_task.state', 'resource_plan.start_date', 'resource_plan.end_date', 'is_replacement'])
    const cards = await tableQuery(P + 'time_card', `user=${userId}`, ['report_type'], 500)
    return { p, ewt, cards }
}

/* Phase 05 §6.7 + Phase 06 §6 / reference 12 — profile, KPI cards, linked work; Scan / Manual Continuty only per C-14 */
export default function Profile({ userId, ctx }: { userId: string; ctx: Context | null }) {
    const load = useLoad(() => loadProfile(userId), [userId])
    const status = useLoad(() => contract.employeeStatus(), [userId])
    const absences = useLoad(() => contract.absentEmployees(), [userId])
    const actions = useLoad(() => contract.profileActions(userId), [userId])
    const [preview, setPreview] = useState('')
    const [scan, setScan] = useState(false)
    const [manual, setManual] = useState(false)
    const me = ctx?.user.sys_id
    const subtitle = userId === me ? 'הפרופיל שלי' : ctx && !ctx.isDeptHead && !ctx.isTeamLead ? 'פרטי עמית בצוות · קריאה בלבד' : 'פרטי העובד'
    const st = useMemo(() => (status.data || []).find((s) => s.user_sys_id === userId), [status.data, userId])
    const a = actions.data
    const buttons = a && (
        <>
            {a.canManualContinuty && <Btn onClick={() => setManual(true)}>החלפה יזומה</Btn>}
            {a.canScan && <Btn kind="primary" onClick={() => setScan(true)}>סריקת משימות</Btn>}
        </>
    )
    return (
        <section className="cai-page" aria-label="פרופיל עובד">
            <StateBlock load={load}>
                {({ p, ewt, cards }) => {
                    if (!p) return <><PageHead title="פרופיל עובד" /><div className="cai-state cai-state-denied">אין הרשאה לצפות בנתונים אלה</div></>
                    const days = DAYS.filter((d) => val(p, d[0]) === 'true').map((d) => d[1])
                    const byType: Record<string, number> = {}
                    cards.forEach((c) => (byType[val(c, 'report_type')] = (byType[val(c, 'report_type')] || 0) + 1))
                    const tasks = new Map<string, any>()
                    ewt.forEach((e) => tasks.set(val(e, 'resource_plan.project_task'), e))
                    // HF-04: work whose hours were all moved to a replacement is listed as moved and not counted as active work
                    const activeCount = Array.from(tasks.values()).filter((e) => parseFloat(val(e, 'planned_hours')) > 0).length
                    const absCount = absences.error !== null ? '—' : String((absences.data || []).filter((x) => x.employee.sys_id === userId).length)
                    const name = dv(p, 'employee')
                    return (
                        <>
                            <PageHead crumbs={[{ label: 'עובדים', onClick: () => navigate('employees') }, { label: 'פרופיל עובד' }]} kicker="פרופיל עובד"
                                title={name} subtitle={subtitle} actions={buttons} />
                            <article className="cai-card-panel">
                                <header className="cai-profile-head">
                                    <span className="cai-avatar lg"><Avatar name={name} /></span>
                                    <div className="cai-grow"><h2>{name}</h2><div className="cai-muted">{dv(p, 'professional_role')} · {dv(p, 'team')} · {dv(p, 'department')}</div></div>
                                    <StatusBadge s={status.error !== null ? undefined : st} />
                                </header>
                                <div className="cai-field-grid">
                                    <Field label="עובד">{name}</Field>
                                    <Field label="צוות">{dv(p, 'team')}</Field>
                                    <Field label="מחלקה">{dv(p, 'department')}</Field>
                                    <Field label="מנהל מחלקה">{dv(p, 'department.dept_head')}</Field>
                                    <Field label="מקסימום שעות יומיות">{dv(p, 'max_daily_hours')} שעות</Field>
                                    <Field label="ימי עבודה">{days.length ? days.join(', ') : '—'}</Field>
                                    <Field label="זמינות כללית">{val(p, 'available') === 'true' ? 'כן' : 'לא'}</Field>
                                    <Field label="כישורים"><Chips items={dv(p, 'skills').split(',').map((s) => s.trim()).filter(Boolean)} /></Field>
                                </div>
                            </article>
                            <div className="cai-kpis">
                                <div className="cai-kpi"><h3>עבודה מקושרת</h3><strong>{activeCount}</strong><span className="cai-muted">משימות שהעובד משובץ בהן</span></div>
                                <div className="cai-kpi"><h3>דיווחי שעות</h3><strong>{cards.length}</strong><span className="cai-muted">{Object.keys(byType).length ? Object.keys(byType).map((k) => `${CARD_TYPE[k] || k}: ${byType[k]}`).join(' · ') : 'דיווחים שבועיים'}</span></div>
                                <div className="cai-kpi"><h3>היעדרויות</h3><strong>{absCount}</strong><span className="cai-muted">נוכחיות ועתידיות</span></div>
                            </div>
                            <article className="cai-card-panel">
                                <h2>משימות ודיווחי שעות</h2>
                                {!tasks.size && <div className="cai-state">אין עבודה מקושרת</div>}
                                <div className="cai-box-list">
                                    {Array.from(tasks.entries()).map(([tid, e]) => (
                                        <div key={tid} className="cai-work-row">
                                            <button type="button" className="cai-link" onClick={() => setPreview(tid)}>{dv(e, 'resource_plan.project_task.number')} · {dv(e, 'resource_plan.project_task.short_description')}</button>
                                            <span className="cai-muted"> · {dv(e, 'resource_plan.project_task.state')} · {parseFloat(val(e, 'planned_hours')) > 0 ? `${dv(e, 'planned_hours')} שעות · ${val(e, 'is_replacement') === 'true' ? 'מחליף' : 'שיבוץ רגיל'}` : 'השעות הועברו למחליף'}</span>
                                            {val(e, 'is_replacement') === 'true' && userId === me && <Btn kind="ghost" onClick={() => openHandover(tid)}>סיכום העברת אחריות</Btn>}
                                        </div>
                                    ))}
                                </div>
                            </article>
                            {preview && <QuickPreview taskId={preview} onClose={() => setPreview('')} />}
                            {scan && <ScanModal userId={userId} name={name} onClose={() => setScan(false)} />}
                            {manual && <ManualWizard userId={userId} name={name} onClose={() => { setManual(false); load.reload(); actions.reload() }} />}
                        </>
                    )
                }}
            </StateBlock>
        </section>
    )
}

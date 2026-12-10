import React from 'react'
import { tableQuery, dv, val, P, Row } from '../services/tableApi'
import { StateBlock, useLoad, fmtDate, period, Modal, Field, AiBox, Btn, openProfile } from '../components/common'

/* Read-only task data (Table API, ACL-scoped) + the latest Agent 1 analysis of the task from the Action Log
 * (scan_items after_snapshot; rows are ACL-scoped — no access or no analysis → "לא נמצא תיעוד מאומת"). */
export async function loadTask(taskId: string) {
    const [t] = await tableQuery(P + 'project_task', `sys_id=${taskId}`, ['number', 'short_description', 'state', 'assignment_group', 'project_manager', 'planned_start', 'planned_end', 'description', 'sys_class_name'], 1)
    const [rp] = await tableQuery(P + 'resource_plan', `project_task=${taskId}`, ['sys_id', 'planned_hours', 'start_date', 'end_date', 'assignment_group', 'project_task'], 1)
    const ewt = rp ? await tableQuery(P + 'employee_work_time', `resource_plan=${rp.sys_id.value}^ORDERBYDESCplanned_hours`, ['sys_id', 'employee', 'is_replacement', 'planned_hours']) : []
    let analysis: { summary: string; skills: string[] } = { summary: '', skills: [] }
    try {
        const [log] = await tableQuery(P + 'action_log', `action_type=scan_items^outcome=success^after_snapshotLIKE${taskId}^ORDERBYDESCsys_created_on`, ['after_snapshot'], 1)
        const after = log ? JSON.parse(val(log, 'after_snapshot') || '{}') : {}
        const it = (after.items || []).find((x: any) => String(x.item_id || '').indexOf(taskId) > -1 || x.task_sys_id === taskId)
        if (it) analysis = { summary: it.llm_summary || '', skills: it.required_skills || [] }
    } catch (e) { /* no access to the Action Log for this user, or no analysis yet */ }
    return { t, rp, ewt, analysis }
}

export function TaskFields({ t, rp, ewt }: { t?: Row; rp?: Row; ewt: Row[] }) {
    if (!t) return <div className="cai-state">המשימה לא נמצאה או שאין הרשאה לצפות בה</div>
    const assigned = ewt.filter((e) => parseFloat(val(e, 'planned_hours')) > 0)
    return (
        <div className="cai-field-grid">
            <Field label="מספר">{dv(t, 'number')}</Field>
            <Field label="סוג">משימת פרויקט</Field>
            <Field label="תיאור קצר">{dv(t, 'short_description')}</Field>
            <Field label="מצב">{dv(t, 'state')}</Field>
            <Field label="צוות אחראי">{dv(t, 'assignment_group')}</Field>
            <Field label="עובדים משויכים">
                {assigned.length ? assigned.map((e, i) => <span key={i}>{i > 0 && ', '}<button type="button" className="cai-link" onClick={() => openProfile(val(e, 'employee'))}>{dv(e, 'employee')}</button></span>) : '—'}
            </Field>
            <Field label="תאריך התחלה">{fmtDate(val(t, 'planned_start'))}</Field>
            <Field label="תאריך סיום">{fmtDate(val(t, 'planned_end'))}</Field>
            <Field label="שעות מתוכננות">{rp ? `${dv(rp, 'planned_hours')} שעות` : '—'}</Field>
            <Field label="תוכנית משאבים">{rp ? dv(t, 'number') : '—'}</Field>
            <Field label="תקופת התוכנית">{rp ? period(val(rp, 'start_date'), val(rp, 'end_date')) : '—'}</Field>
            <Field label="צוות התוכנית">{rp ? dv(rp, 'assignment_group') : '—'}</Field>
        </div>
    )
}

export function EwtList({ ewt }: { ewt: Row[] }) {
    return (
        <>
            <h3 className="cai-section-title">שיבוצים במשימה</h3>
            {ewt.length ? (
                <div className="cai-box-list">
                    {/* HF-04: a record whose hours were all moved to a replacement stays (history, rollback) but is not an active assignment */}
                    {[...ewt].sort((a, b) => (parseFloat(val(b, 'planned_hours')) > 0 ? 1 : 0) - (parseFloat(val(a, 'planned_hours')) > 0 ? 1 : 0)).map((e, i) => (
                        <div key={i} className={parseFloat(val(e, 'planned_hours')) > 0 ? '' : 'cai-muted'}><button type="button" className="cai-link" onClick={() => openProfile(val(e, 'employee'))}>{dv(e, 'employee')}</button>
                            {' · '}{parseFloat(val(e, 'planned_hours')) > 0 ? `${val(e, 'is_replacement') === 'true' ? 'מחליף' : 'שיבוץ רגיל'} · ${dv(e, 'planned_hours')} שעות` : 'השעות הועברו למחליף'}</div>
                    ))}
                </div>
            ) : <div className="cai-muted">אין שיבוצים</div>}
        </>
    )
}

/* Phase 05 §6.8 / reference 06 — read-only modal over the current page */
export default function QuickPreview({ taskId, onClose }: { taskId: string; onClose: () => void }) {
    const load = useLoad(() => loadTask(taskId), [taskId])
    const d = load.data
    return (
        <Modal kicker="משימת פרויקט" title={d?.t ? `${dv(d.t, 'number')} · ${dv(d.t, 'short_description')}` : 'תצוגה מקדימה של משימה'}
            onClose={onClose} footer={<Btn onClick={onClose}>סגירה</Btn>}>
            <StateBlock load={load}>
                {(x) => (
                    <>
                        <TaskFields t={x.t} rp={x.rp} ewt={x.ewt} />
                        {x.t && (
                            <>
                                <h3 className="cai-section-title">תיאור מלא</h3>
                                <p>{dv(x.t, 'description') || '—'}</p>
                                <AiBox summary={x.analysis.summary} skills={x.analysis.skills} />
                                <EwtList ewt={x.ewt} />
                            </>
                        )}
                    </>
                )}
            </StateBlock>
        </Modal>
    )
}

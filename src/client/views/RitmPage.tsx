import React, { useEffect, useState } from 'react'
import { Loader } from '@servicenow/react-components/Loader'
import { contract } from '../contract/client'
import type { Decision, RitmView, UiPhase } from '../contract/types'
import { PageHead, StateBlock, useLoad, period, fmtDate, ai, openProfile, navigate, Modal, Btn, Pill, TabBar, notifyChanged } from '../components/common'
import CoveragePicker from './CoveragePicker'
import QuickPreview from './QuickPreview'
import { STATUS_TONE } from './AbsenceList'

/* Phase 06 §3.2 — approval and replacement decisions are NEVER shown together. Branch only on uiPhase. */
const TABS: Record<UiPhase, { id: string; label: string }[]> = {
    pending_approval: [{ id: 'details', label: 'פרטי בקשה' }, { id: 'approval', label: 'אישור מנהל' }, { id: 'activity', label: 'פעילות' }],
    replacement_review: [{ id: 'details', label: 'פרטי בקשה' }, { id: 'decisions', label: 'החלטות החלפה' }, { id: 'activity', label: 'פעילות' }],
    completed: [{ id: 'details', label: 'פרטי בקשה' }, { id: 'summary', label: 'סיכום החלפות' }, { id: 'activity', label: 'פעילות' }],
    rejected: [{ id: 'details', label: 'פרטי בקשה' }, { id: 'activity', label: 'פעילות' }],
    other: [{ id: 'details', label: 'פרטי בקשה' }, { id: 'activity', label: 'פעילות' }],
}
const DEFAULT_TAB: Record<UiPhase, string> = { pending_approval: 'approval', replacement_review: 'decisions', completed: 'summary', rejected: 'details', other: 'details' }
const ITEM_TONE: Record<string, string> = { pending: 'amber', decided: 'amber', executing: 'blue', executed: 'green', blocked: 'red', failed: 'red' }
/* R4-10: what the department head can do next, by the real state of the item's latest decision */
const ITEM_HINT: Record<string, string> = {
    decided: 'ההחלטה נשמרה אך טרם בוצעה. ניתן לאשר את ההחלפה מחדש.',
    failed: 'ניתן לבחור מחליף אחר או לאשר את ההחלפה מחדש.',
    blocked: 'ניתן לבחור מחליף אחר או לעדכן את חלוקת השעות.',
}

export default function RitmPage({ id }: { id: string }) {
    const load = useLoad(() => contract.ritm(id), [id])
    const me = useLoad(() => contract.context(), [])
    const canAllocate = !!me.data?.isDeptHead // D-6: decisions belong to the department head; the server enforces it (C-10 / C-12)
    const [tab, setTab] = useState('')
    const [confirm, setConfirm] = useState<Decision | null>(null)
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
    const [busy, setBusy] = useState(false)
    const [picker, setPicker] = useState('')
    const [preview, setPreview] = useState('')
    const phase = load.data?.uiPhase
    // R4-10: only the request analysis runs in the background; a replacement decision returns its real result at once
    const processing = !!load.data && (phase === 'other' || (phase === 'replacement_review' && (load.data.items || []).some((i) => i.status.value === 'executing')))
    useEffect(() => { if (phase && !TABS[phase].some((t) => t.id === tab)) setTab(DEFAULT_TAB[phase]) }, [phase])
    // refresh while the request is open, so changes made elsewhere appear without a manual reload
    useEffect(() => {
        if (!phase || phase === 'completed' || phase === 'rejected') return
        const t = setInterval(load.reload, processing ? 5000 : 10000)
        return () => clearInterval(t)
    }, [processing, phase])

    const decide = async (d: Decision) => {
        setBusy(true); setMsg(null)
        try { const r = await contract.decide(id, d); setMsg({ ok: r.ok, text: r.message }); notifyChanged() } catch (e: any) { setMsg({ ok: false, text: e?.message || 'שגיאה' }) }
        finally { setBusy(false); setConfirm(null) }
    }

    return (
        <section className="cai-page" aria-label="בקשת היעדרות">
            <StateBlock load={load}>
                {(r: RitmView) => {
                    const pickItem = (r.items || []).find((i) => i.item_id === picker)
                    return (
                        <>
                            <PageHead crumbs={[{ label: 'רשימת היעדרויות', onClick: () => navigate('absences') }, { label: r.details.number }]} kicker="בקשת היעדרות"
                                title={`${r.details.number} · בקשת היעדרות`}
                                subtitle={<><button type="button" className="cai-link" onClick={() => openProfile(r.details.employee.sys_id)}>{r.details.employee.name}</button> · {r.details.reason.label}</>}
                                badge={<Pill tone={STATUS_TONE[r.uiPhase] || 'grey'}>{r.details.status.label}</Pill>} />
                            <div className="cai-strip">
                                <div><span className="cai-muted">עובד</span><button type="button" className="cai-link" onClick={() => openProfile(r.details.employee.sys_id)}>{r.details.employee.name}</button></div>
                                <div><span className="cai-muted">מנהל מחלקה</span><strong>{r.details.dept_head.name}</strong></div>
                                <div><span className="cai-muted">תקופת היעדרות</span><strong>{period(r.details.start_date, r.details.end_date)}</strong></div>
                                <div><span className="cai-muted">סיבת היעדרות</span><strong>{r.details.reason.label || '—'}</strong></div>
                            </div>
                            {processing && (
                                <div className="cai-processing" role="status"><Loader size="md" label="" />
                                    {phase === 'other' ? 'הבקשה בעיבוד. המסך יתעדכן אוטומטית.' : 'ההחלפה אושרה ונמצאת בביצוע. המסך יתעדכן אוטומטית.'}</div>
                            )}
                            {msg && <div className={msg.ok ? 'cai-success' : 'cai-errors'} role="status">{msg.text}</div>}
                            <TabBar label="לשוניות הבקשה" items={TABS[r.uiPhase]} value={tab} onChange={setTab} />
                            <div className="cai-card-panel">
                                {tab === 'details' && (
                                    <div className="cai-field-grid">
                                        <Info label="מספר בקשה" value={r.details.number} />
                                        <Info label="שם העובד" value={<button type="button" className="cai-link" onClick={() => openProfile(r.details.employee.sys_id)}>{r.details.employee.name}</button>} />
                                        <Info label="מנהל מחלקה" value={r.details.dept_head.name} />
                                        <Info label="סיבת היעדרות" value={r.details.reason.label} />
                                        <div className="cai-info-cell cai-span"><div className="cai-muted">תיאור ההיעדרות</div><div className="cai-pre">{r.details.description && r.details.description.trim() ? r.details.description : <span className="cai-muted">לא הוזן תיאור</span>}</div></div>
                                        <Info label="תאריך התחלה" value={fmtDate(r.details.start_date)} />
                                        <Info label="תאריך סיום" value={fmtDate(r.details.end_date)} />
                                        <Info label="סטטוס" value={r.details.status.label} />
                                        <Info label="מקור ההגשה" value={r.details.source_label} />
                                    </div>
                                )}
                                {tab === 'approval' && r.approval && (
                                    <div>
                                        <h2>אישור מנהל</h2>
                                        <div className="cai-muted">מאשר/ת: {r.approval.approver_role_label} · {r.approval.approver.name}</div>
                                        {r.approval.canDecide ? (
                                            <div className="cai-modal-actions start">
                                                <Btn kind="primary" disabled={busy} onClick={() => setConfirm('approve')}>אישור הבקשה</Btn>
                                                <Btn kind="danger" disabled={busy} onClick={() => setConfirm('reject')}>דחייה</Btn>
                                            </div>
                                        ) : <div className="cai-info">ממתין לאישור {r.approval.approver.name}</div>}
                                    </div>
                                )}
                                {tab === 'decisions' && (
                                    <div>
                                        <h2>משימות הדורשות החלפה</h2>
                                        <div className="cai-muted">לחיצה על שם המשימה מציגה את פרטיה.</div>
                                        {!(r.items || []).length && <div className="cai-state">אין משימות הדורשות החלפה.</div>}
                                        {(r.items || []).map((it) => (
                                            <article key={it.item_id} className="cai-item-card col">
                                                <header>
                                                    <div className="cai-grow">
                                                        <button type="button" className="cai-link cai-item-title" onClick={() => setPreview(it.task.sys_id)}>{it.task.short_description}</button>
                                                        <div className="cai-muted">{it.task.number} · {it.required_hours} שעות נדרשות</div>
                                                    </div>
                                                    <Pill tone={ITEM_TONE[it.status.value] || 'grey'}>{it.status.label}</Pill>
                                                </header>
                                                <div className="cai-ai compact">{ai(it.llm_summary)}{it.required_skills.length > 0 && <div><strong>כישורים נדרשים: </strong>{it.required_skills.join(' · ')}</div>}</div>
                                                {it.allocation.length > 0 && <div>חלוקת שעות: {it.allocation.map((a) => `${a.user.name} ${a.hours} ש׳`).join(' + ')}</div>}
                                                {(it.status.value === 'failed' || it.status.value === 'blocked') && it.status.reason && <div className="cai-errors" role="alert">{it.status.reason}</div>}
                                                {canAllocate && ITEM_HINT[it.status.value] && <div className="cai-muted">{ITEM_HINT[it.status.value]}</div>}
                                                {it.status.value !== 'executed' && it.status.value !== 'executing' && canAllocate && (
                                                    <div><Btn kind="primary" onClick={() => setPicker(it.item_id)}>{it.status.value === 'pending' ? 'בחירת מחליף' : 'עדכון ההחלפה'}</Btn></div>
                                                )}
                                            </article>
                                        ))}
                                    </div>
                                )}
                                {tab === 'summary' && (
                                    r.summary ? (
                                        <div>
                                            <h2>סיכום ההחלפות</h2>
                                            {r.summary.length ? (
                                                <table className="cai-table">
                                                    <thead><tr><th scope="col">משימה</th><th scope="col">עובד מחליף</th><th scope="col">שעות</th></tr></thead>
                                                    <tbody>{r.summary.map((s, i) => <tr key={i}><td><button type="button" className="cai-link" onClick={() => setPreview(s.task.sys_id)}>{s.task.number} · {s.task.short_description}</button></td><td><button type="button" className="cai-link" onClick={() => openProfile(s.replacement.sys_id)}>{s.replacement.name}</button></td><td>{s.hours}</td></tr>)}</tbody>
                                                </table>
                                            ) : <div className="cai-state">לא היו משימות הדורשות החלפה.</div>}
                                        </div>
                                    ) : <div className="cai-state">הנתונים אינם זמינים כרגע.</div>
                                )}
                                {tab === 'activity' && (
                                    <ol className="cai-activity">{r.activity.map((a, i) => <li key={i}><div className="cai-muted">{a.at}{a.actor ? ` · ${a.actor}` : ''}</div><div>{a.text}</div></li>)}</ol>
                                )}
                            </div>
                            {confirm && (
                                <Modal size="md" title={confirm === 'approve' ? 'אישור הבקשה' : 'דחיית הבקשה'} onClose={() => setConfirm(null)}
                                    footer={<><Btn onClick={() => setConfirm(null)}>ביטול</Btn><Btn kind={confirm === 'approve' ? 'primary' : 'danger'} disabled={busy} onClick={() => decide(confirm)}>{confirm === 'approve' ? 'אישור' : 'דחייה'}</Btn></>}>
                                    <p>{confirm === 'approve' ? 'לאשר את בקשת ההיעדרות? לאחר האישור יסומנו ימי ההיעדרות ותיבדק העבודה הדורשת החלפה.' : 'לדחות את בקשת ההיעדרות? הבקשה תיסגר ללא שינוי בשעות.'}</p>
                                </Modal>
                            )}
                            {picker && pickItem && (
                                <Modal title={`בחירת מחליף · ${pickItem.task.short_description}`} subtitle={`${pickItem.task.number} · ${pickItem.required_hours} שעות נדרשות`} onClose={() => setPicker('')}>
                                    <CoveragePicker itemId={picker} mode="ritm" onCancel={() => setPicker('')}
                                        onDone={(ok, text) => { setPicker(''); setMsg({ ok, text: text || (ok ? 'ההחלפה אושרה ובוצעה' : 'ההחלפה לא בוצעה') }); load.reload() }} />
                                </Modal>
                            )}
                            {preview && <QuickPreview taskId={preview} onClose={() => setPreview('')} />}
                        </>
                    )
                }}
            </StateBlock>
        </section>
    )
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
    return <div className="cai-info-cell"><div className="cai-muted">{label}</div><div>{value || '—'}</div></div>
}

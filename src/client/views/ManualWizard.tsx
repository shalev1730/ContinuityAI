import React, { useRef, useState } from 'react'
import { contract, requestId } from '../contract/client'
import type { AllocationRow, Candidates, OkResult } from '../contract/types'
import { StateBlock, useLoad, ai, Modal, Btn, Pill, notifyChanged } from '../components/common'
import CoveragePicker from './CoveragePicker'

/* Phase 06 §8 / reference 15: 1 select work item → (C-17 Agent 1 + Agent 2) → 2 coverage → 3 manager review "אשר ובצע"
 * (C-12, executes at once: transfer + Action Log + handover) → 4 result. No REQ / RITM. Closing before approval writes nothing. */
export default function ManualWizard({ userId, name, onClose }: { userId: string; name: string; onClose: () => void }) {
    const items = useLoad(() => contract.manualItems(userId), [userId])
    const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
    const [itemId, setItemId] = useState('')
    const [info, setInfo] = useState('')
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')
    const [plan, setPlan] = useState<{ rows: AllocationRow[]; names: Record<string, string>; data: Candidates } | null>(null)
    const [result, setResult] = useState<OkResult | null>(null)
    const rid = useRef(requestId())

    const choose = async (id: string) => {
        setBusy(true); setErr('')
        try {
            const a = await contract.analyze(userId, id)
            setInfo(a.degraded ? 'ההמלצות אינן זמינות כרגע. המחליפים מוצגים לפי שעות פנויות.' : '')
            setItemId(id); setStep(2)
        } catch (e: any) { setErr(e?.message || 'שגיאה') } finally { setBusy(false) }
    }
    const execute = async () => {
        if (!plan) return
        setBusy(true)
        try { const r = await contract.approve(itemId, plan.rows, rid.current); setResult(r); if (r.ok) notifyChanged() }
        catch (e: any) { setResult({ ok: false, message: e?.message || 'שגיאה', errors: [] }) }
        finally { setBusy(false); setStep(4) }
    }
    const current = plan?.data.item
    const title = step === 1 ? `החלפה יזומה · ${name}` : `החלפה יזומה · ${current?.task.short_description || name}`
    const sub = current ? `${current.task.number} · ${current.required_hours} שעות נדרשות` : 'משימות הדורשות החלפה'

    return (
        <Modal title={title} subtitle={sub} onClose={onClose} footer={step === 1 ? <Btn onClick={onClose}>סגירה</Btn> : undefined}>
            <ol className="cai-steps" aria-label="שלבים">{['בחירת משימה', 'בחירת מחליף', 'אישור', 'תוצאה'].map((s, i) => <li key={s} className={step === i + 1 ? 'active' : step > i + 1 ? 'done' : ''}>{s}</li>)}</ol>
            {step === 1 && (
                <StateBlock load={items} empty={(d) => !d.items.length} emptyText="אין משימות הדורשות החלפה.">
                    {(d) => (
                        <div className="cai-box-list">
                            {d.items.map((it) => (
                                <article key={it.item_id} className="cai-item-card">
                                    <div className="cai-grow">
                                        <h4>{it.task.number} · {it.task.short_description}</h4>
                                        <div className="cai-muted">{it.required_hours} שעות נדרשות</div>
                                        <div className="cai-muted">{ai(it.llm_summary)}</div>
                                    </div>
                                    <Pill tone={it.status.value === 'executed' ? 'green' : it.status.value === 'decided' ? 'blue' : 'amber'}>{it.status.label}</Pill>
                                    <Btn kind="primary" disabled={busy || it.status.value === 'executed'} onClick={() => choose(it.item_id)}>{busy ? 'טוען…' : 'בחירה'}</Btn>
                                </article>
                            ))}
                            {err && <div className="cai-errors" role="alert">{err}</div>}
                        </div>
                    )}
                </StateBlock>
            )}
            {step === 2 && (
                <CoveragePicker itemId={itemId} mode="manual" infoLine={info} onCancel={onClose} onDone={() => setStep(4)}
                    onProceed={(rows, names, data) => { setPlan({ rows, names, data }); setStep(3) }} />
            )}
            {step === 3 && plan && (
                <div className="cai-box-list">
                    <div className="cai-info">
                        <div><strong>{plan.data.item.task.number} · {plan.data.item.task.short_description}</strong></div>
                        <div>עובד נעדר: {name}</div>
                        <div className="cai-muted">חלוקת שעות</div>
                        <ul>{plan.rows.map((r) => <li key={r.user_sys_id}>{plan.names[r.user_sys_id]} · {r.hours} שעות</li>)}</ul>
                    </div>
                    <div className="cai-muted">השעות יועברו מהעובד הנעדר למחליפים בתקופת ההחלפה. הזמינות נבדקת שוב לפני הביצוע.</div>
                    <div className="cai-modal-actions">
                        <Btn disabled={busy} onClick={() => setStep(2)}>חזרה</Btn>
                        <Btn kind="primary" disabled={busy} onClick={execute}>{busy ? 'מבצע…' : 'אישור וביצוע'}</Btn>
                    </div>
                </div>
            )}
            {step === 4 && (
                <div className="cai-box-list" role="status">
                    <div className={result?.ok ? 'cai-success' : 'cai-errors'}><strong>{result?.ok ? 'ההחלפה בוצעה' : 'ההחלפה לא בוצעה'}</strong> · {result?.message}</div>
                    {result?.errors && result.errors.length > 0 && <ul className="cai-errors">{result.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
                    <div className="cai-modal-actions">
                        <Btn kind="primary" onClick={onClose}>סגירה</Btn>
                    </div>
                </div>
            )}
        </Modal>
    )
}

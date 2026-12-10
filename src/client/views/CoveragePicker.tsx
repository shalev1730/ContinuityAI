import React, { useEffect, useRef, useState } from 'react'
import { contract, requestId } from '../contract/client'
import type { AllocationRow, Candidates, Validation } from '../contract/types'
import { StateBlock, useLoad, Chips, AiBox, Btn, notifyChanged } from '../components/common'

type Row = { user_sys_id: string; name: string; hours: string }

/* Phase 06 §4 / reference 07 — shared Coverage Picker. No percentages (U decision), max 2 rows, approve only after a
 * valid C-11 from the server, cancel = no call. mode 'ritm': approve calls C-12. mode 'manual': the wizard reviews first. */
export default function CoveragePicker(props: {
    itemId: string; mode: 'ritm' | 'manual'; onDone: (ok: boolean, message?: string) => void; onCancel: () => void
    onProceed?: (rows: AllocationRow[], names: Record<string, string>, data: Candidates) => void; infoLine?: string
}) {
    const load = useLoad(() => contract.candidates(props.itemId), [props.itemId])
    const [rows, setRows] = useState<Row[]>([])
    const [manualPick, setManualPick] = useState('')
    const [v, setV] = useState<Validation | null>(null)
    const [checking, setChecking] = useState(false)
    const [busy, setBusy] = useState(false)
    const [errors, setErrors] = useState<string[]>([])
    const rid = useRef(requestId())
    const alloc = (): AllocationRow[] => rows.map((r) => ({ user_sys_id: r.user_sys_id, hours: parseFloat(r.hours) || 0 }))

    useEffect(() => {
        setV(null)
        if (!rows.length) return
        setChecking(true)
        const t = setTimeout(() => { contract.validate(props.itemId, alloc()).then(setV, () => setV(null)).finally(() => setChecking(false)) }, 300)
        return () => clearTimeout(t)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(rows)])

    // functional update: two quick clicks never read a stale list (max 2 rows, no duplicates)
    const add = (id: string, name: string, free?: number) => setRows((prev) => {
        if (!id || prev.length >= 2 || prev.some((r) => r.user_sys_id === id)) return prev
        // prefill only (the server's C-11 answer stays the source of truth for coverage): required minus the hours already
        // entered, capped by the person's free hours (C-10) so a partial replacement leaves the rest for a second one
        const used = prev.reduce((s, r) => s + (parseFloat(r.hours) || 0), 0)
        const remaining = (load.data?.item.required_hours || 0) - used
        const hours = free !== undefined ? Math.min(remaining, free) : remaining
        return [...prev, { user_sys_id: id, name, hours: String(Math.max(0, hours)) }]
    })
    const approve = async (d: Candidates) => {
        setErrors([])
        if (props.mode === 'manual' && props.onProceed) {
            const names: Record<string, string> = {}
            rows.forEach((r) => (names[r.user_sys_id] = r.name))
            props.onProceed(alloc(), names, d)
            return
        }
        setBusy(true)
        try {
            const res = await contract.approve(props.itemId, alloc(), rid.current)
            // R4-10: a saved decision whose execution failed / was blocked returns ok=false with the real reason
            if (res.ok) { notifyChanged(); props.onDone(true, res.message) } else { notifyChanged(); setErrors([res.message, ...(res.errors || [])].filter(Boolean)); rid.current = requestId() }
        } catch (e: any) { setErrors([e?.message || 'שגיאה']) } finally { setBusy(false) }
    }
    const allErrors = Array.from(new Set([...(v?.errors || []), ...errors]))

    return (
        <StateBlock load={load}>
            {(d) => (
                <div className="cai-picker" dir="rtl" lang="he">
                    <div className="cai-muted">{d.item.task.number} · <strong>{d.item.required_hours}</strong> שעות נדרשות</div>
                    <AiBox summary={d.item.llm_summary} skills={d.item.required_skills} />
                    {props.infoLine && <div className="cai-info">{props.infoLine}</div>}
                    <h3 className="cai-section-title">מחליפים מומלצים</h3>
                    <div className="cai-cand-grid">
                        {d.candidates.map((c) => {
                            const chosen = rows.some((r) => r.user_sys_id === c.user.sys_id)
                            return (
                                <article key={c.user.sys_id} className={`cai-cand${chosen ? ' chosen' : ''}`}>
                                    <h4>{c.user.name}</h4>
                                    <div className="cai-muted">{c.team ? `${c.team} · ` : ''}{c.available_hours} שעות פנויות בתקופת ההחלפה</div>
                                    {c.matched_skills.length > 0 && <div><span className="cai-muted">כישורים מתאימים: </span><Chips items={c.matched_skills} tone="positive" /></div>}
                                    {c.missing_skills.length > 0 && <div><span className="cai-muted">כישורים חסרים: </span><Chips items={c.missing_skills} tone="warning" /></div>}
                                    {c.explanation && <div className="cai-cand-why">{c.explanation}</div>}
                                    <Btn disabled={rows.length >= 2 || chosen} onClick={() => add(c.user.sys_id, c.user.name, c.available_hours)}>{chosen ? 'נבחר' : 'בחירת מחליף'}</Btn>
                                </article>
                            )
                        })}
                        {!d.candidates.length && <div className="cai-state">לא נמצאו מחליפים מתאימים וזמינים בתקופה שנבחרה.</div>}
                    </div>
                    <div className="cai-two">
                        <section>
                            <h3 className="cai-section-title">בחירה ידנית</h3>
                            <div className="cai-muted">עובדים נוספים במחלקה. עובד ללא שעות פנויות אינו ניתן לבחירה.</div>
                            <div className="cai-manual">
                                <select className="cai-input" aria-label="בחירת עובד" value={manualPick} onChange={(e) => setManualPick(e.target.value)}>
                                    <option value="">בחירת עובד</option>
                                    {d.manualOptions.map((o) => <option key={o.sys_id} value={o.sys_id} disabled={o.selectable === false}>{o.name}{o.team ? ' · ' + o.team : ''}{o.available_hours !== undefined ? (o.available_hours > 0 ? ` · ${o.available_hours} שעות פנויות` : ' · אין שעות פנויות') : ''}</option>)}
                                </select>
                                <Btn disabled={!manualPick || rows.length >= 2} onClick={() => { const o = d.manualOptions.find((x) => x.sys_id === manualPick); if (o && o.selectable !== false) { add(o.sys_id, o.name, o.available_hours); setManualPick('') } }}>הוספה</Btn>
                            </div>
                        </section>
                        <section>
                            <h3 className="cai-section-title">חלוקת שעות (עד 2 מחליפים)</h3>
                            <div className="cai-box-list">
                                {!rows.length && <div className="cai-muted">טרם נבחר מחליף</div>}
                                {rows.map((r, i) => (
                                    <div key={r.user_sys_id} className="cai-alloc-row">
                                        <strong className="cai-grow">{r.name}</strong>
                                        <label>שעות <input type="number" min={0} step={0.5} value={r.hours} aria-label={`שעות עבור ${r.name}`}
                                            onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)))} /></label>
                                        <button type="button" className="cai-link" onClick={() => setRows(rows.filter((_, j) => j !== i))}>הסר</button>
                                    </div>
                                ))}
                            </div>
                            <div className="cai-meter" aria-live="polite">
                                {/* Phase 06 rule 4: covered / required / remaining come only from the last C-11 response */}
                                <strong>{v ? `${v.covered} מתוך ${v.required} שעות` : checking ? 'בודק…' : `0 מתוך ${d.item.required_hours} שעות`}</strong>
                                <div className="cai-muted">{v ? (v.remaining > 0 ? `חסרות ${v.remaining} שעות` : v.valid ? 'החלוקה תקינה' : '') : checking ? '' : `חסרות ${d.item.required_hours} שעות`}</div>
                            </div>
                        </section>
                    </div>
                    {allErrors.length > 0 && <ul className="cai-errors" role="alert">{allErrors.map((e) => <li key={e}>{e}</li>)}</ul>}
                    <div className="cai-modal-actions">
                        <Btn onClick={props.onCancel}>ביטול</Btn>
                        <Btn kind="primary" disabled={!v?.valid || busy || checking} onClick={() => approve(d)}>{busy ? 'מאשר…' : props.mode === 'ritm' ? 'אישור ההחלפה' : 'המשך'}</Btn>
                    </div>
                </div>
            )}
        </StateBlock>
    )
}

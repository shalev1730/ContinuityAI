import React, { useEffect, useRef, useState } from 'react'
import { Basis, Item, Req, ExtractionDoc, ImportView, pb } from './api'
import { Modal, Btn } from '../components/common'

export const BASIS_LABEL: Record<string, string> = { document: 'מופיע במסמך', inferred: 'הסקה מהמסמך', recommendation: 'המלצת המודל', user: 'נוסף בסקירה' }
export const BASIS_TONE: Record<string, string> = { document: 'green', inferred: 'blue', recommendation: 'purple', user: 'amber' }
export const PRIORITY_LABEL: Record<string, string> = { must: 'חובה', should: 'רצוי', could: 'אפשרי', unknown: 'לא צוין' }

export function BasisBadge({ basis }: { basis: string }) {
    return <span className={`cai-pb-basis ${BASIS_TONE[basis] || 'blue'}`} title="סיווג מקור המידע">{BASIS_LABEL[basis] || basis}</span>
}

export const fmtSize = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB')
export const fmtTime = (ms: number) => (ms ? new Date(ms).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : '')
export const fmtSecs = (ms: number) => (ms ? (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' שנ׳' : '')

/* auto-growing textarea */
export function AutoText({ value, onChange, placeholder, ariaLabel, rows = 1, className }: { value: string; onChange: (v: string) => void; placeholder?: string; ariaLabel: string; rows?: number; className?: string }) {
    const ref = useRef<HTMLTextAreaElement>(null)
    useEffect(() => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px' } }, [value])
    return <textarea ref={ref} className={`cai-input cai-pb-text ${className || ''}`} rows={rows} value={value} placeholder={placeholder} aria-label={ariaLabel} onChange={(e) => onChange(e.target.value)} />
}

/* source reference chips → open the source viewer */
export function Refs({ refs, onOpen, labels }: { refs: string[]; onOpen: (ref: string) => void; labels?: Record<string, string> }) {
    if (!refs || !refs.length) return null
    return (
        <span className="cai-pb-refs">
            {refs.map((r) => (
                <button key={r} type="button" className="cai-pb-ref" onClick={() => onOpen(r)} title={labels?.[r] ? labels[r] : 'הפניה שאינה קיימת במסמך'} aria-label={'מקור: ' + (labels?.[r] || r)}>
                    {labels?.[r] ? shortRef(labels[r]) : '⚠ ' + r}
                </button>
            ))}
        </span>
    )
}
const shortRef = (l: string) => (l.length > 34 ? l.substring(0, 32) + '…' : l)

/* editable list of Items / Requirements */
export function ItemList<T extends Item>({ title, items, onChange, req, onRef, labels, empty, hint }: {
    title: string; items: T[]; onChange: (v: T[]) => void; req?: string; onRef: (r: string) => void; labels: Record<string, string>; empty?: string; hint?: string
}) {
    const set = (i: number, patch: Partial<T>) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x)))
    const add = () => {
        const n: any = { text: '', basis: 'user' as Basis, source_refs: [] }
        if (req) { n.id = `${req}-${items.length + 1}`; n.priority = 'unknown'; n.title = '' }
        onChange([...items, n])
    }
    return (
        <section className="cai-pb-list" aria-label={title}>
            <div className="cai-pb-list-head">
                <h3>{title} <span className="cai-count">{items.length}</span></h3>
                <Btn kind="ghost" onClick={add} ariaLabel={'הוספת פריט ל' + title}>+ הוספה</Btn>
            </div>
            {hint && <div className="cai-muted">{hint}</div>}
            {!items.length && <div className="cai-muted cai-pb-empty">{empty || 'לא זוהה תוכן לסעיף זה במסמך.'}</div>}
            {items.map((it, i) => (
                <div key={i} className={`cai-pb-item basis-${it.basis}`}>
                    <div className="cai-pb-item-meta">
                        {req && <span className="cai-pb-id">{(it as any as Req).id}</span>}
                        <select className="cai-pb-mini" value={it.basis} aria-label="סיווג מקור" onChange={(e) => set(i, { basis: e.target.value as Basis } as any)}>
                            {Object.keys(BASIS_LABEL).map((b) => <option key={b} value={b}>{BASIS_LABEL[b]}</option>)}
                        </select>
                        {req && (
                            <select className="cai-pb-mini" value={(it as any as Req).priority} aria-label="עדיפות" onChange={(e) => set(i, { priority: e.target.value } as any)}>
                                {Object.keys(PRIORITY_LABEL).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
                            </select>
                        )}
                        <Refs refs={it.source_refs} onOpen={onRef} labels={labels} />
                        <button type="button" className="cai-pb-remove" aria-label="הסרת הפריט מהטיוטה" title="הסרה מהטיוטה" onClick={() => onChange(items.filter((_, k) => k !== i))}>×</button>
                    </div>
                    <AutoText value={it.text} ariaLabel={title + ' — פריט ' + (i + 1)} onChange={(v) => set(i, { text: v } as any)} />
                </div>
            ))}
        </section>
    )
}

/* list of plain strings, one per line */
export function LinesField({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
    const [txt, setTxt] = useState(value.join('\n'))
    useEffect(() => { if (txt.split('\n').map((s) => s.trim()).filter(Boolean).join('\n') !== value.join('\n')) setTxt(value.join('\n')) }, [value.join('\n')])
    return (
        <label className="cai-pb-lines">
            <span className="cai-field-label">{label} <span className="cai-muted">(שורה לכל פריט)</span></span>
            <AutoText value={txt} ariaLabel={label} onChange={(v) => { setTxt(v); onChange(v.split('\n').map((s) => s.trim()).filter(Boolean)) }} />
        </label>
    )
}

/* where a reference points to in the original document: the extracted blocks / the visual item and its analysis */
export function SourceModal({ imp, refId, onClose }: { imp: ImportView; refId: string; onClose: () => void }) {
    const [doc, setDoc] = useState<ExtractionDoc | null>(null)
    const [err, setErr] = useState('')
    useEffect(() => { pb.extraction(imp.sys_id).then(setDoc, (e) => setErr(e.message || 'שגיאה')) }, [imp.sys_id])
    const label = imp.extraction?.refs?.[refId]
    const vis = imp.visuals.find((v) => v.id === refId)
    const blocks = doc ? doc.blocks.filter((b) => b.ref === refId) : []
    const related = doc ? doc.visuals.filter((v) => v.ref === refId) : []
    return (
        <Modal title={label || refId} kicker="הפניה למסמך המקור" subtitle={label ? `${imp.file_name} · ${refId}` : 'הפניה זו אינה קיימת במסמך — ייתכן שהמודל המציא אותה'} onClose={onClose} footer={<Btn onClick={onClose}>סגירה</Btn>}>
            {err && <div className="cai-errors">{err}</div>}
            {!doc && !err && <div className="cai-muted">טוען…</div>}
            {vis && <VisualResult v={vis} />}
            {blocks.length > 0 && <div className="cai-pb-source">{blocks.map((b) => <SourceBlock key={b.id} b={b} />)}</div>}
            {related.length > 0 && !vis && <div className="cai-muted">רכיבים חזותיים במיקום זה: {related.map((v) => v.id + ' ' + v.label).join(' · ')}</div>}
            {doc && !blocks.length && !vis && label && <div className="cai-muted">אין טקסט ישיר במיקום זה.</div>}
        </Modal>
    )
}

export function SourceBlock({ b }: { b: { type: string; level?: number; text: string; rows?: string[][]; ref?: string } }) {
    if (b.type === 'heading') return <div className={`cai-pb-src-h l${b.level || 1}`}>{b.text}</div>
    if (b.type === 'table' && b.rows) return (
        <div className="cai-pb-src-table"><table className="cai-table"><tbody>{b.rows.slice(0, 60).map((r, i) => <tr key={i}>{r.map((c, j) => (i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody></table></div>
    )
    return <div className={`cai-pb-src-p ${b.type}`}>{b.type === 'list_item' ? '• ' : ''}{b.text}</div>
}

export function VisualResult({ v }: { v: { id: string; label: string; image_sys_id: string; status: string; error: string; warning: string; model: string; ms: number; result: any } }) {
    const r = v.result
    return (
        <div className="cai-pb-visual">
            {v.image_sys_id && <img src={`/sys_attachment.do?sys_id=${v.image_sys_id}`} alt={'תמונה מהמסמך: ' + v.label} loading="lazy" />}
            <div className="cai-pb-visual-body">
                <div><strong>{v.id} · {v.label}</strong> {v.model && <span className="cai-muted">· {v.model} · {fmtSecs(v.ms)}</span>}</div>
                {v.error && <div className="cai-errors">{v.error}</div>}
                {v.warning && <div className="cai-muted">⚠ {v.warning}</div>}
                {!r && !v.error && <div className="cai-muted">טרם נותח</div>}
                {r && <>
                    {r.title && <div className="cai-pb-src-h l3">{r.title}</div>}
                    {r.description && <p>{r.description}</p>}
                    {r.extracted_text?.length > 0 && <div><strong>טקסט שזוהה בתמונה:</strong> {r.extracted_text.join(' · ')}</div>}
                    {r.components?.length > 0 && <div><strong>רכיבים:</strong> {r.components.map((c: any) => c.name + (c.description ? ' (' + c.description + ')' : '')).join(' · ')}</div>}
                    {r.relations?.length > 0 && <div><strong>קשרים:</strong><ul>{r.relations.map((x: any, i: number) => <li key={i}>מ-<bdi>{x.from}</bdi> אל <bdi>{x.to}</bdi>{x.label ? ' — ' : ''}{x.label ? <bdi>{x.label}</bdi> : null}</li>)}</ul></div>}
                    {r.process_steps?.length > 0 && <div><strong>שלבי תהליך:</strong><ol>{r.process_steps.map((s: string, i: number) => <li key={i}>{s}</li>)}</ol></div>}
                    {r.table && <SourceBlock b={{ type: 'table', text: '', rows: [r.table.columns, ...(r.table.rows || [])] }} />}
                    {r.key_facts?.length > 0 && <div><strong>עובדות מהותיות מהתמונה:</strong><ul>{r.key_facts.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul></div>}
                    {r.unclear?.length > 0 && <div className="cai-muted"><strong>לא ברור:</strong> {r.unclear.join(' · ')}</div>}
                </>}
            </div>
        </div>
    )
}

/* full extracted content (step 2: "view extracted content") */
export function ExtractionModal({ imp, onClose }: { imp: ImportView; onClose: () => void }) {
    const [doc, setDoc] = useState<ExtractionDoc | null>(null)
    const [err, setErr] = useState('')
    useEffect(() => { pb.extraction(imp.sys_id).then(setDoc, (e) => setErr(e.message || 'שגיאה')) }, [imp.sys_id])
    let lastRef = ''
    return (
        <Modal title="התוכן שחולץ מהמסמך" kicker={imp.file_name} subtitle="בסדר המסמך, עם הפניה למקור לכל קטע" onClose={onClose} footer={<Btn onClick={onClose}>סגירה</Btn>}>
            {err && <div className="cai-errors">{err}</div>}
            {!doc && !err && <div className="cai-muted">טוען…</div>}
            {doc && (
                <div className="cai-pb-source">
                    {doc.router?.length > 0 && (
                        <details className="cai-pb-router"><summary>Format Router — ניתוב התוכן ({doc.router.length})</summary>
                            <ul>{doc.router.map((r, i) => <li key={i}><span className={`cai-pill ${r.route === 'vision' ? 'blue' : ''}`}>{r.route === 'vision' ? 'Vision' : 'טקסט'}</span> {r.reason}</li>)}</ul>
                        </details>
                    )}
                    {doc.visuals.filter((v) => !(v.after_block >= 0)).map((v) => <div key={v.id} className="cai-pb-src-visual">🖼 {v.id} — {v.label} (נשלח ל-Document Analyzer)</div>)}
                    {doc.blocks.map((b, i) => {
                        const head = b.ref !== lastRef ? doc.refs[b.ref] || b.ref : ''
                        lastRef = b.ref
                        const vs = doc.visuals.filter((v) => v.after_block === i)
                        return (
                            <React.Fragment key={b.id}>
                                {head && <div className="cai-pb-src-ref">{head}</div>}
                                <SourceBlock b={b} />
                                {vs.map((v) => <div key={v.id} className="cai-pb-src-visual">🖼 {v.id} — {v.label} (נשלח ל-Document Analyzer)</div>)}
                            </React.Fragment>
                        )
                    })}
                </div>
            )}
        </Modal>
    )
}

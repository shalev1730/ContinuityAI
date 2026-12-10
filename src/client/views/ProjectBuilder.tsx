import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Loader } from '@servicenow/react-components/Loader'
import { PageHead, Btn, Pill, StateBlock, useLoad } from '../components/common'
import { requestId } from '../contract/client'
import { pb, ImportView, PbContext, Preview, Created, toBase64, fromBase64, ListRow } from '../pb/api'
import { check, extract, extOf, pdfThumb, Extraction, SUPPORTED } from '../pb/extract'
import { ExtractionModal, VisualResult, fmtSize, fmtTime, fmtSecs } from '../pb/ui'
import Review from '../pb/Review'
import Settings from '../pb/Settings'

/* AI Project Builder ("יצירת פרויקט חכמה") — Upload → Extract → Analyze → Generate → Review → Create.
 * Progress shown is always real: local extraction counts pages / slides / sheets, uploads count visual items, the server
 * reports analysed items (n of m) and the generator attempt. No invented percentages. */
const KEY = 'cai.pb.current'
const ACTIVE = ['queued', 'analyzing', 'generating', 'creating']
const STATE_LABEL: Record<string, string> = { uploaded: 'הועלה', extracted: 'חולץ', queued: 'בתור', analyzing: 'ניתוח חזותי', generating: 'הפקת פרויקט', ready: 'טיוטה לסקירה', failed: 'נכשל', creating: 'יוצר פרויקט', created: 'הפרויקט נוצר' }
const STATE_TONE: Record<string, string> = { ready: 'blue', failed: 'red', created: 'green', analyzing: 'amber', generating: 'amber', queued: 'amber', creating: 'amber' }

type Local = { file: File; ext: string; thumb: string; text: string; status: 'checking' | 'extracting' | 'ready' | 'error'; error: string; progress: string; extraction: Extraction | null; hasMacros: boolean; bytes: Uint8Array | null }
type Phase = { key: string; label: string; done: number; total: number; state: 'run' | 'ok' | 'err' }

export default function ProjectBuilder() {
    const ctxLoad = useLoad(() => pb.context(), [])
    return (
        <section className="cai-page cai-pb" aria-label="יצירת פרויקט חכמה">
            <StateBlock load={ctxLoad}>{(ctx) => <Builder ctx={ctx} reloadCtx={ctxLoad.reload} />}</StateBlock>
        </section>
    )
}

function Builder({ ctx, reloadCtx }: { ctx: PbContext; reloadCtx: () => void }) {
    const [imp, setImp] = useState<ImportView | null>(null)
    const [local, setLocal] = useState<Local | null>(null)
    const [phases, setPhases] = useState<Phase[]>([])
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')
    const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
    const [showExtract, setShowExtract] = useState(false)
    const [showSettings, setShowSettings] = useState(false)
    const [recent, setRecent] = useState<ListRow[] | null>(null)

    const loadRecent = useCallback(() => { pb.list().then(setRecent, () => setRecent([])) }, [])
    useEffect(() => {
        if (!ctx.can_use) return
        loadRecent()
        const saved = window.localStorage.getItem(KEY)
        if (saved) pb.get(saved).then((v) => { setImp(v); setStep(stepOf(v)) }, () => window.localStorage.removeItem(KEY))
    }, [])

    // polling while the server works
    useEffect(() => {
        if (!imp || ACTIVE.indexOf(imp.state) < 0) return
        const t = window.setInterval(() => { pb.get(imp.sys_id).then((v) => { setImp(v); if (v.state === 'ready' && step === 2) setStep(3) }, () => undefined) }, 2000)
        return () => window.clearInterval(t)
    }, [imp?.sys_id, imp?.state, step])

    // resume after a refresh: an upload whose browser-side extraction / image upload was interrupted
    useEffect(() => {
        if (!imp || busy || local) return
        const missing = imp.state === 'extracted' && imp.visuals.some((v) => !v.uploaded)
        if (imp.state === 'uploaded' || missing) void resume(imp)
    }, [imp?.sys_id, imp?.state])

    if (!ctx.can_use) {
        return (
            <>
                <PageHead kicker="Continuity AI" title="יצירת פרויקט חכמה" subtitle="הפיכת מסמך אפיון לפרויקט מובנה באמצעות שני מנועי AI" />
                <div className="cai-state cai-state-denied" role="alert">יצירת פרויקט חכמה זמינה למנהלי מחלקה ולראשי צוותים בלבד. אין לך הרשאה ליצור פרויקטים.</div>
            </>
        )
    }

    const setPhase = (key: string, label: string, done: number, total: number, state: Phase['state'] = 'run') =>
        setPhases((ps) => { const o = ps.filter((p) => p.key !== key); return [...o, { key, label, done, total, state }] })

    /* ---------- step 1: choose a file → check + local extraction (preview) ---------- */
    async function choose(file: File) {
        setErr('')
        setImp(null)
        setPhases([])
        window.localStorage.removeItem(KEY)
        const l: Local = { file, ext: extOf(file.name), thumb: '', text: '', status: 'checking', error: '', progress: '', extraction: null, hasMacros: false, bytes: null }
        setLocal({ ...l })
        try {
            const c = await check(file)
            l.bytes = c.bytes
            l.hasMacros = c.hasMacros
            if (c.ext === 'png' || c.ext === 'jpg' || c.ext === 'jpeg') l.thumb = URL.createObjectURL(file)
            else if (c.ext === 'pdf') l.thumb = await pdfThumb(c.bytes).catch(() => '')
            l.status = 'extracting'
            setLocal({ ...l })
            l.extraction = await extract(file, c, (d, t, label) => setLocal((x) => (x ? { ...x, progress: t > 1 ? `${label} (${d}/${t})` : label } : x)))
            l.text = l.extraction.blocks.slice(0, 14).map((b) => (b.type === 'heading' ? '■ ' : '') + (b.type === 'table' && b.rows ? b.rows.slice(0, 3).map((r) => r.join(' | ')).join('\n') : b.text)).join('\n').substring(0, 1400)
            l.status = 'ready'
            setLocal({ ...l })
        } catch (e: any) {
            l.status = 'error'
            l.error = e?.message || 'הקובץ אינו ניתן לקריאה'
            setLocal({ ...l })
        }
    }

    /* ---------- start: upload original + extraction + visual items, then the server queue ---------- */
    async function start() {
        if (!local || !local.extraction || !local.bytes) return
        setBusy(true)
        setErr('')
        setStep(2)
        setPhases([])
        try {
            setPhase('upload', 'שמירת מסמך המקור', 0, 1)
            const v = await pb.upload({ file_name: local.file.name, size: local.file.size, data_base64: toBase64(local.bytes), has_macros: local.hasMacros })
            window.localStorage.setItem(KEY, v.sys_id)
            setImp(v)
            setPhase('upload', 'שמירת מסמך המקור', 1, 1, 'ok')
            await pushExtraction(v.sys_id, local.extraction)
        } catch (e: any) {
            setErr(e?.message || 'הפעולה נכשלה')
            setPhases((ps) => ps.map((p) => (p.state === 'run' ? { ...p, state: 'err' } : p)))
        } finally {
            setBusy(false)
            loadRecent()
        }
    }

    async function pushExtraction(id: string, ex: Extraction) {
        setPhase('save', 'שמירת תוצרי החילוץ', 0, 1)
        const meta = { ...ex, visuals: ex.visuals.map(({ data_base64, ...rest }) => rest) }
        let v = await pb.saveExtraction(id, meta)
        setPhase('save', 'שמירת תוצרי החילוץ', 1, 1, 'ok')
        const todo = ex.visuals.filter((x) => !v.visuals.find((s) => s.id === x.id && s.uploaded))
        if (ex.visuals.length) {
            let n = ex.visuals.length - todo.length
            setPhase('visuals', 'העלאת רכיבים חזותיים לניתוח', n, ex.visuals.length)
            for (const x of todo) {
                await pb.uploadVisual(id, x.id, x.content_type, x.data_base64)
                setPhase('visuals', 'העלאת רכיבים חזותיים לניתוח', ++n, ex.visuals.length)
            }
            setPhase('visuals', 'העלאת רכיבים חזותיים לניתוח', n, ex.visuals.length, 'ok')
        }
        setPhase('start', 'שליחה לתור העיבוד', 0, 1)
        v = await pb.start(id)
        setPhase('start', 'שליחה לתור העיבוד', 1, 1, 'ok')
        setImp(v)
    }

    /* the browser-side part was interrupted (refresh / disconnect): re-extract from the stored original (deterministic) */
    async function resume(v: ImportView) {
        setBusy(true)
        setStep(2)
        try {
            setPhase('source', 'טעינת מסמך המקור מהשרת', 0, 1)
            const src = await pb.source(v.sys_id)
            const bytes = fromBase64(src.data_base64)
            const file = new File([bytes], v.file_name)
            setPhase('source', 'טעינת מסמך המקור מהשרת', 1, 1, 'ok')
            setPhase('extract', 'חילוץ מחדש בדפדפן', 0, 1)
            const c = await check(file)
            const ex = await extract(file, c, (d, t) => setPhase('extract', 'חילוץ מחדש בדפדפן', d, t))
            setPhase('extract', 'חילוץ מחדש בדפדפן', 1, 1, 'ok')
            await pushExtraction(v.sys_id, ex)
        } catch (e: any) {
            setErr(e?.message || 'החילוץ נכשל')
            if (v.state === 'uploaded') pb.failExtraction(v.sys_id, e?.message || 'החילוץ נכשל').then(setImp, () => undefined)
        } finally {
            setBusy(false)
        }
    }

    function reset() {
        window.localStorage.removeItem(KEY)
        setImp(null); setLocal(null); setPhases([]); setErr(''); setStep(1)
        loadRecent()
    }

    function open(id: string) {
        setErr('')
        setLocal(null)
        setPhases([])
        pb.get(id).then((v) => { window.localStorage.setItem(KEY, id); setImp(v); setStep(stepOf(v)) }, (e) => setErr(e.message))
    }

    const reachable = (s: number) => (s === 1 ? true : s === 2 ? !!imp : imp?.legacy ? false : s === 3 ? !!imp?.draft && (imp.state === 'ready' || imp.state === 'created' || imp.state === 'creating') : !!imp?.draft && imp.state !== 'failed')

    return (
        <>
            <PageHead
                kicker="Continuity AI · AI Project Builder"
                title="יצירת פרויקט חכמה"
                subtitle="העלאת מסמך אפיון → חילוץ → ניתוח (Document Analyzer) → הפקה (Project Generator) → סקירה → יצירת Continuity Project Task"
                actions={<>
                    {ctx.is_admin && <Btn onClick={() => setShowSettings(true)}>הגדרות מנועים</Btn>}
                    {(imp || local) && <Btn onClick={reset}>יבוא חדש</Btn>}
                </>}
            />
            <EngineStatus ctx={ctx} onSettings={ctx.is_admin ? () => setShowSettings(true) : undefined} />
            {imp?.legacy && <div className="cai-errors" role="alert">יבוא זה עובד במנגנון בדיקה שהוסר מהמערכת ואינו ניתן להמשך. יש להעלות את המסמך מחדש.</div>}

            <ol className="cai-pb-steps" aria-label="שלבי התהליך">
                {[['1', 'העלאת מסמך'], ['2', 'ניתוח המסמך'], ['3', 'סקירת הפרויקט'], ['4', 'יצירת הפרויקט']].map(([n, l]) => {
                    const s = +n as 1 | 2 | 3 | 4
                    return (
                        <li key={n} className={step === s ? 'active' : s < step ? 'done' : ''}>
                            <button type="button" disabled={!reachable(s) || busy} onClick={() => setStep(s)} aria-current={step === s ? 'step' : undefined}><span className="n">{n}</span>{l}</button>
                        </li>
                    )
                })}
            </ol>
            {err && <div className="cai-errors" role="alert">{err}</div>}

            {step === 1 && <UploadStep ctx={ctx} local={local} onChoose={choose} onStart={start} busy={busy} recent={recent} onOpen={open} />}
            {step === 2 && imp && <ProgressStep imp={imp} ctx={ctx} phases={phases} busy={busy} onImp={setImp} onExtract={() => setShowExtract(true)} onReview={() => setStep(3)} onRestart={reset} />}
            {step === 2 && !imp && <ProgressStep imp={null} ctx={ctx} phases={phases} busy={busy} onImp={setImp} onExtract={() => undefined} onReview={() => undefined} onRestart={reset} />}
            {step === 3 && imp && imp.draft && <Review imp={imp} ctx={ctx} onImp={setImp} onNext={() => setStep(4)} />}
            {step === 4 && imp && <CreateStep imp={imp} onImp={setImp} onBack={() => setStep(3)} />}

            {showExtract && imp && <ExtractionModal imp={imp} onClose={() => setShowExtract(false)} />}
            {showSettings && <Settings onClose={() => { setShowSettings(false); reloadCtx() }} />}
        </>
    )
}

function stepOf(v: ImportView): 1 | 2 | 3 | 4 {
    if (v.legacy) return 2
    if (v.state === 'created' || v.state === 'creating') return 4
    if (v.state === 'ready') return 3
    return 2
}

/* ---------- Step 1 ---------- */
function UploadStep({ ctx, local, onChoose, onStart, busy, recent, onOpen }: { ctx: PbContext; local: Local | null; onChoose: (f: File) => void; onStart: () => void; busy: boolean; recent: ListRow[] | null; onOpen: (id: string) => void }) {
    const input = useRef<HTMLInputElement>(null)
    const [over, setOver] = useState(false)
    const ex = local?.extraction
    const blocked = ex ? engineBlock(ctx, ex.visuals.length > 0) : ''
    return (
        <div className="cai-pb-upload">
            <div
                className={`cai-pb-drop${over ? ' over' : ''}`}
                role="button"
                tabIndex={0}
                aria-label="בחירת מסמך אפיון או גרירה לכאן"
                onClick={() => input.current?.click()}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click() } }}
                onDragOver={(e) => { e.preventDefault(); setOver(true) }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onChoose(f) }}
            >
                <div className="cai-pb-drop-icon" aria-hidden="true">⇪</div>
                <strong>גררו לכאן מסמך אפיון או לחצו לבחירת קובץ</strong>
                <span className="cai-muted">DOCX · PDF · PPTX · XLSX · TXT · Markdown · PNG · JPG — עד {ctx.limits.max_file_mb} MB. קבצים עם Macros אינם מתקבלים.</span>
                <input ref={input} type="file" hidden accept={SUPPORTED.map((s) => '.' + s).join(',')} onChange={(e) => { const f = e.target.files?.[0]; if (f) onChoose(f); e.target.value = '' }} />
            </div>

            {local && (
                <div className="cai-card-panel cai-pb-file" aria-live="polite">
                    <div className="cai-pb-file-head">
                        <div className="cai-pb-file-type">{local.ext.toUpperCase()}</div>
                        <div className="cai-grow">
                            <strong className="cai-pb-fname">{local.file.name}</strong>
                            <span className="cai-muted">סוג: {local.ext.toUpperCase()} · גודל: {fmtSize(local.file.size)}</span>
                        </div>
                        <Btn kind="primary" disabled={local.status !== 'ready' || busy || !!blocked} onClick={onStart}>התחלת ניתוח</Btn>
                    </div>
                    {local.status === 'checking' && <div className="cai-muted"><span className="cai-pb-inline"><span className="cai-pb-spin" /> בודק את הקובץ…</span></div>}
                    {local.status === 'extracting' && <div className="cai-processing"><span className="cai-pb-inline"><span className="cai-pb-spin" /> מחלץ</span> מחלץ את תוכן המסמך בדפדפן… {local.progress}</div>}
                    {local.status === 'error' && <div className="cai-errors" role="alert">{local.error}</div>}
                    {local.status === 'ready' && blocked && <div className="cai-errors" role="alert">{blocked}</div>}
                    {local.status === 'ready' && ex && (
                        <>
                            <div className="cai-pb-stats">
                                {statChips(ex.stats).map(([k, v]) => <span key={k} className="cai-chip">{k}: <strong>{v}</strong></span>)}
                            </div>
                            <div className="cai-pb-preview">
                                {local.thumb && <img src={local.thumb} alt="תצוגה מקדימה של המסמך" />}
                                <div className="cai-grow">
                                    <div className="cai-field-label">תצוגה מקדימה של התוכן שחולץ</div>
                                    <pre className="cai-pre cai-pb-pre">{local.text || '(אין טקסט — התוכן חזותי ויפוענח על ידי Document Analyzer)'}</pre>
                                    {ex.visuals.length > 0 && (
                                        <div className="cai-pb-thumbs" aria-label="רכיבים חזותיים שיישלחו ל-Document Analyzer">
                                            {ex.visuals.slice(0, 8).map((v) => <figure key={v.id}><img src={'data:image/jpeg;base64,' + v.data_base64} alt={v.label} /><figcaption>{v.label}</figcaption></figure>)}
                                        </div>
                                    )}
                                </div>
                            </div>
                            {ex.warnings.length > 0 && <ul className="cai-pb-warn">{ex.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
                        </>
                    )}
                </div>
            )}

            <div className="cai-table-card cai-pb-recent">
                <div className="cai-pb-recent-head"><h2>יבואים אחרונים שלי</h2><span className="cai-muted">ניתן להמשיך יבוא קיים גם לאחר רענון הדף</span></div>
                {!recent && <div className="cai-state"><span className="cai-pb-inline"><span className="cai-pb-spin" /> טוען…</span></div>}
                {recent && !recent.length && <div className="cai-state">אין יבואים קודמים</div>}
                {recent && recent.length > 0 && (
                    <table className="cai-table">
                        <thead><tr><th>מסמך</th><th>מצב</th><th>עודכן</th><th>פרויקט</th><th /></tr></thead>
                        <tbody>
                            {recent.map((r) => (
                                <tr key={r.sys_id}>
                                    <td><bdi>{r.file_name}</bdi></td>
                                    <td><Pill tone={STATE_TONE[r.state] || ''}>{STATE_LABEL[r.state] || r.state}</Pill>{r.legacy && <span className="cai-muted"> · מנגנון בדיקה שהוסר</span>}</td>
                                    <td>{fmtTime(r.updated)}</td>
                                    <td>{r.project_number || '—'}</td>
                                    <td><Btn kind="ghost" onClick={() => onOpen(r.sys_id)}>פתיחה</Btn></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    )
}

function statChips(s: Record<string, any>): [string, string][] {
    const L: Record<string, string> = { pages: 'עמודים', slides: 'שקופיות', sheets: 'גיליונות', sections: 'סעיפים', blocks: 'קטעי טקסט', tables: 'טבלאות', visuals: 'רכיבים חזותיים לניתוח', chars: 'תווים', scanned_pages: 'עמודים סרוקים', rendered_pages: 'עמודים שרונדרו', images: 'תמונות במסמך' }
    return Object.keys(L).filter((k) => s[k] !== undefined && s[k] !== '').map((k) => [L[k], String(s[k])])
}

/* ---------- Step 2 ---------- */
function ProgressStep({ imp, ctx, phases, busy, onImp, onExtract, onReview, onRestart }: { imp: ImportView | null; ctx: PbContext; phases: Phase[]; busy: boolean; onImp: (v: ImportView) => void; onExtract: () => void; onReview: () => void; onRestart: () => void }) {
    const [err, setErr] = useState('')
    const [open, setOpen] = useState<string>('')
    const [now, setNow] = useState(Date.now())
    useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t) }, [])
    const retry = async (skip: boolean) => { setErr(''); try { onImp(await pb.retry(imp!.sys_id, skip)) } catch (e: any) { setErr(e.message) } }
    const st = imp?.state || 'uploaded'
    const stage = imp?.stage || 'extract'
    const failedAt = st === 'failed' ? stage : ''
    const visuals = imp?.visuals || []
    const vDone = visuals.filter((v) => v.status === 'done').length
    const extractDone = !!imp?.extraction
    const genStarted = imp?.timeline.filter((t) => /Project Generator|Document Analyzer הסתיים|אין תוכן חזותי/.test(t.msg)).pop()
    const anState = !extractDone ? 'wait' : !visuals.length ? 'skip' : failedAt === 'analyze' ? 'err' : st === 'analyzing' || st === 'queued' ? 'run' : ['generating', 'ready', 'creating', 'created'].indexOf(st) > -1 || failedAt === 'generate' ? 'ok' : 'wait'
    const genState = failedAt === 'generate' ? 'err' : st === 'generating' ? 'run' : ['ready', 'creating', 'created'].indexOf(st) > -1 ? 'ok' : 'wait'
    return (
        <div className="cai-pb-progress">
            <div className="cai-card-panel">
                <div className="cai-toolbar">
                    <h2>מצב העיבוד {imp && <span className="cai-muted">· <bdi>{imp.file_name}</bdi></span>}</h2>
                </div>
                {phases.length > 0 && (
                    <ul className="cai-pb-phases" aria-label="שלבי העלאה">
                        {phases.map((p) => <li key={p.key} className={p.state}><StatusIcon s={p.state === 'ok' ? 'ok' : p.state === 'err' ? 'err' : 'run'} /> {p.label} {p.total > 1 && <span className="cai-muted">({p.done}/{p.total})</span>}</li>)}
                    </ul>
                )}
                <div className="cai-pb-stage">
                    <StatusIcon s={failedAt === 'extract' ? 'err' : extractDone ? 'ok' : 'run'} />
                    <div className="cai-grow">
                        <strong>1 · חילוץ המסמך (Format Router)</strong>
                        {imp?.extraction ? <span className="cai-muted">{statChips({ ...imp.extraction.stats, blocks: imp.extraction.blocks, chars: imp.extraction.chars, visuals: imp.extraction.visuals }).map(([k, v]) => `${k}: ${v}`).join(' · ')}</span> : <span className="cai-muted">{failedAt === 'extract' ? imp?.error : 'מחלץ…'}</span>}
                    </div>
                    {imp?.extraction && <Btn kind="ghost" onClick={onExtract}>צפייה בתוכן שחולץ</Btn>}
                </div>
                <div className="cai-pb-stage">
                    <StatusIcon s={anState} />
                    <div className="cai-grow">
                        <strong>2 · Document Analyzer — ניתוח תוכן חזותי (מנוע 1)</strong>
                        <span className="cai-muted">
                            {anState === 'skip' ? 'אין תוכן חזותי במסמך — המנוע לא נדרש (טקסט אינו נשלח למודל Vision)' : `${vDone} מתוך ${visuals.length} רכיבים חזותיים נותחו`}
                            {anState === 'run' && imp?.stage_detail ? ' · ' + imp.stage_detail : ''}
                        </span>
                    </div>
                </div>
                {visuals.length > 0 && (
                    <ul className="cai-pb-visuals">
                        {visuals.map((v) => (
                            <li key={v.id}>
                                <button type="button" className="cai-pb-vrow" aria-expanded={open === v.id} onClick={() => setOpen(open === v.id ? '' : v.id)}>
                                    <StatusIcon s={v.status === 'done' ? 'ok' : v.status === 'failed' ? 'err' : v.status === 'skipped' ? 'skip' : st === 'analyzing' && (imp?.stage_detail || '').indexOf(v.label) > -1 ? 'run' : 'wait'} />
                                    <span className="cai-grow">{v.id} · {v.label}</span>
                                    <span className="cai-muted">{v.status === 'done' ? `${fmtSecs(v.ms)}${v.attempts > 1 ? ' · ' + v.attempts + ' ניסיונות' : ''}` : v.status === 'failed' ? 'נכשל' : v.status === 'skipped' ? 'דולג' : 'ממתין'}</span>
                                </button>
                                {open === v.id && <VisualResult v={v} />}
                            </li>
                        ))}
                    </ul>
                )}
                <div className="cai-pb-stage">
                    <StatusIcon s={genState} />
                    <div className="cai-grow">
                        <strong>3 · Project Generator — הפקת הפרויקט (מנוע 2)</strong>
                        <span className="cai-muted">
                            {genState === 'run' && (imp?.stage_detail || 'ממתין') + (genStarted ? ` · ${Math.max(0, Math.round((now - genStarted.at) / 1000))} שנ׳` : '')}
                            {genState === 'ok' && imp?.generator && `הופק${imp.generator.attempts > 1 ? ' לאחר ' + imp.generator.attempts + ' ניסיונות' : ''} · ${imp.generator.model || ''} · ${fmtSecs(imp.generator.ms)}${imp.generator.usage?.total ? ' · ' + imp.generator.usage.total + ' tokens' : ''}`}
                            {genState === 'wait' && 'ממתין לסיום השלבים הקודמים'}
                            {genState === 'err' && 'נכשל'}
                        </span>
                    </div>
                </div>
                {imp?.state === 'failed' && (
                    <div className="cai-errors" role="alert">
                        <div>{imp.error}</div>
                        <div className="cai-actions" style={{ marginTop: 8 }}>
                            {stage !== 'extract' && <Btn kind="primary" onClick={() => retry(false)}>ניסיון חוזר</Btn>}
                            {stage === 'analyze' && <Btn onClick={() => retry(true)}>המשך ללא הרכיבים שנכשלו</Btn>}
                            {stage === 'extract' && <Btn onClick={onRestart}>העלאת קובץ אחר</Btn>}
                        </div>
                    </div>
                )}
                {imp?.state === 'extracted' && !busy && !imp.legacy && imp.visuals.every((v) => v.uploaded) && (
                    <div className="cai-info">
                        <div>המסמך חולץ ונשמר, אך העיבוד טרם החל.{engineBlock(ctx, imp.visuals.length > 0) ? ' ' + engineBlock(ctx, imp.visuals.length > 0) : ''}</div>
                        <div className="cai-actions" style={{ marginTop: 8 }}><Btn kind="primary" onClick={async () => { setErr(''); try { onImp(await pb.start(imp.sys_id)) } catch (e: any) { setErr(e.message) } }}>התחלת העיבוד</Btn></div>
                    </div>
                )}
                {err && <div className="cai-errors" role="alert">{err}</div>}
                {busy && <div className="cai-muted"><span className="cai-pb-inline"><span className="cai-pb-spin" /> מעבד…</span></div>}
                {imp?.state === 'ready' && <div className="cai-success">הטיוטה מוכנה. <Btn kind="primary" onClick={onReview}>מעבר לסקירת הפרויקט</Btn></div>}
            </div>
            {imp && imp.warnings.length > 0 && (
                <div className="cai-card-panel"><h3>אזהרות ({imp.warnings.length})</h3><ul className="cai-pb-warn">{imp.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
            )}
            {imp && imp.timeline.length > 0 && (
                <details className="cai-card-panel cai-pb-timeline"><summary>יומן עיבוד ({imp.timeline.length})</summary>
                    <ul>{imp.timeline.slice().reverse().map((t, i) => <li key={i} className={t.kind}><span className="cai-muted">{new Date(t.at).toLocaleTimeString('he-IL')}</span> {t.msg}</li>)}</ul>
                </details>
            )}
        </div>
    )
}

export function StatusIcon({ s }: { s: string }) {
    const m: Record<string, [string, string]> = { ok: ['✓', 'הושלם'], err: ['!', 'נכשל'], run: ['', 'בתהליך'], wait: ['·', 'ממתין'], skip: ['–', 'לא נדרש'] }
    const [c, l] = m[s] || m.wait
    return <span className={`cai-pb-si ${s}`} role="img" aria-label={l}>{s === 'run' ? <span className="cai-pb-spin" /> : c}</span>
}

/* ---------- Step 4 ---------- */
function CreateStep({ imp, onImp, onBack }: { imp: ImportView; onImp: (v: ImportView) => void; onBack: () => void }) {
    const [pv, setPv] = useState<Preview | null>(null)
    const [err, setErr] = useState('')
    const [busy, setBusy] = useState(false)
    const [done, setDone] = useState<Created | null>(null)
    const rid = useRef(requestId())
    useEffect(() => {
        if (imp.state === 'created') { pb.create(imp.sys_id, imp.draft_version, rid.current).then(setDone, (e) => setErr(e.message)); return }
        pb.preview(imp.sys_id).then(setPv, (e) => setErr(e.message))
    }, [imp.sys_id, imp.draft_version, imp.state])
    const create = async () => {
        setBusy(true)
        setErr('')
        try {
            const r = await pb.create(imp.sys_id, imp.draft_version, rid.current)
            setDone(r)
            onImp(await pb.get(imp.sys_id))
        } catch (e: any) {
            setErr(e.message)
            pb.get(imp.sys_id).then(onImp, () => undefined)
        } finally { setBusy(false) }
    }
    const openRecord = (r: Created) => {
        window.history.pushState({}, '', r.url)
        window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
    }
    if (done) {
        return (
            <div className="cai-card-panel cai-pb-created" role="status">
                <div className="cai-pb-created-head"><span className="cai-pb-si ok big">✓</span><div><div className="cai-kicker">Continuity Project Task</div><h2>הפרויקט נוצר: {done.number}</h2><div className="cai-muted">{done.short_description}</div></div></div>
                <div className="cai-field-grid">
                    <div className="cai-field"><div className="cai-field-label">קבוצת ביצוע</div><div className="cai-field-box">{done.assignment_group}</div></div>
                    <div className="cai-field"><div className="cai-field-label">מנהל פרויקט</div><div className="cai-field-box">{done.project_manager || '— (לקבוצה אין מנהל)'}</div></div>
                    <div className="cai-field"><div className="cai-field-label">תאריכים מתוכננים</div><div className="cai-field-box">{done.planned_start} – {done.planned_end}</div></div>
                    <div className="cai-field"><div className="cai-field-label">מצב</div><div className="cai-field-box">{done.state}</div></div>
                </div>
                {done.attachments && <div className="cai-muted">צורפו לרשומה: {done.attachments.join(' · ')}</div>}
                {done.mismatches && done.mismatches.length > 0 && <div className="cai-muted">שדות שעודכנו על ידי כללי המערכת: {done.mismatches.join(', ')}</div>}
                <div className="cai-actions">
                    <Btn kind="primary" onClick={() => openRecord(done)}>פתיחת הרשומה</Btn>
                    <a className="cai-link" href={done.classic_url} target="_blank" rel="noopener noreferrer">פתיחה בטופס הקלאסי</a>
                </div>
            </div>
        )
    }
    if (!pv) return <div className="cai-state">{err ? <span className="cai-errors">{err}</span> : <Loader size="md" label="מכין תצוגה מקדימה…" />}</div>
    const r = pv.record
    return (
        <div className="cai-pb-create">
            <div className="cai-card-panel">
                <div className="cai-toolbar"><h2>תצוגה מקדימה של הרשומה שתיווצר</h2><span className="cai-muted">טבלה: Continuity Project Task ({r.table})</span></div>
                <div className="cai-field-grid">
                    <div className="cai-field wide"><div className="cai-field-label">Short description — שם הפרויקט</div><div className="cai-field-box">{r.short_description}</div></div>
                    <div className="cai-field"><div className="cai-field-label">Assignment group</div><div className="cai-field-box">{r.assignment_group?.name || '—'}</div></div>
                    <div className="cai-field"><div className="cai-field-label">Project manager</div><div className="cai-field-box">{r.project_manager || '— (לקבוצה אין מנהל)'}<div className="cai-muted">{r.project_manager_rule}</div></div></div>
                    <div className="cai-field"><div className="cai-field-label">Planned start</div><div className="cai-field-box">{r.planned_start || '—'}</div></div>
                    <div className="cai-field"><div className="cai-field-label">Planned end</div><div className="cai-field-box">{r.planned_end || '—'}</div></div>
                    <div className="cai-field"><div className="cai-field-label">State</div><div className="cai-field-box">{r.state}</div></div>
                    <div className="cai-field"><div className="cai-field-label">קבצים מצורפים</div><div className="cai-field-box">{pv.attachments.join(' · ')}</div></div>
                    <div className="cai-field wide"><div className="cai-field-label">Description ({r.description_length} / 4000 תווים)</div><pre className="cai-field-box cai-pre cai-pb-desc">{r.description}</pre></div>
                </div>
                <div className="cai-info">{pv.existing_behaviour}</div>
                {pv.issues.length > 0 && <ul className="cai-errors" role="alert">{pv.issues.map((x, i) => <li key={i}>{x}</li>)}</ul>}
                {err && <div className="cai-errors" role="alert">{err}</div>}
                <div className="cai-actions">
                    <Btn onClick={onBack}>חזרה לסקירה</Btn>
                    <Btn kind="primary" disabled={busy || pv.issues.length > 0 || imp.state !== 'ready'} onClick={create}>{busy ? 'יוצר…' : 'יצירת הפרויקט'}</Btn>
                </div>
            </div>
            <details className="cai-card-panel"><summary>המפרט המלא שיצורף לרשומה (project_spec.md)</summary><pre className="cai-pre cai-pb-pre">{pv.markdown}</pre></details>
        </div>
    )
}

/* configuration state of the two engines (Live only — there is no simulated alternative) */
function engineBlock(ctx: PbContext, hasVisuals: boolean): string {
    const why: string[] = []
    if (hasVisuals && !ctx.engines.analyzer.ready) why.push(ctx.engines.analyzer.reason)
    if (!ctx.engines.generator.ready) why.push(ctx.engines.generator.reason)
    return why.length ? 'לא ניתן להתחיל עיבוד: ' + why.join(' · ') + (ctx.is_admin ? '. יש להשלים את ההגדרה ב"הגדרות מנועים".' : '. יש לפנות למנהל המערכת.') : ''
}

function EngineStatus({ ctx, onSettings }: { ctx: PbContext; onSettings?: () => void }) {
    const a = ctx.engines.analyzer, g = ctx.engines.generator
    const chip = (e: typeof a) => <span className={`cai-pill ${e.ready ? 'green' : 'red'}`} title={e.reason || e.model}>{e.name}: {e.ready ? e.model : 'לא מוגדר'}</span>
    return (
        <div className={`cai-pb-engines${g.ready && a.ready ? '' : ' warn'}`} role={g.ready ? 'status' : 'alert'} aria-label="מצב מנועי ה-AI">
            <div className="cai-pb-engines-chips"><span className="cai-field-label">מנועי AI:</span>{chip(a)}{chip(g)}{onSettings && <Btn kind="ghost" onClick={onSettings}>הגדרות מנועים</Btn>}</div>
            {!g.ready && <div>Project Generator אינו מוגדר ({g.reason}) — לא ניתן להתחיל עיבוד של מסמכים. {ctx.is_admin ? 'יש להשלים את ההגדרה ב"הגדרות מנועים".' : 'יש לפנות למנהל המערכת.'}</div>}
            {g.ready && !a.ready && <div>Document Analyzer אינו מוגדר ({a.reason}) — מסמכים עם תמונות, תרשימים או עמודים סרוקים לא יוכלו להתחיל עיבוד. מסמכי טקסט ללא תוכן חזותי ניתנים לעיבוד.</div>}
        </div>
    )
}
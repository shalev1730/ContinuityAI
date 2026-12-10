import React, { useEffect, useState } from 'react'
import { Modal, Btn } from '../components/common'
import { pb, Settings as S } from './api'

/* Admin only: engine settings (spec §14) + a separate connection test per engine. API keys are never shown or sent here:
 * they live in the Connection & Credential alias (platform credential store). */
const ENG: { id: 'analyzer' | 'generator'; title: string; hint: string }[] = [
    { id: 'analyzer', title: 'מנוע 1 — Document Analyzer (Vision)', hint: 'מודל Vision (למשל Qwen VL). מקבל תמונות / עמודים מרונדרים בלבד.' },
    { id: 'generator', title: 'מנוע 2 — Project Generator', hint: 'מודל טקסט (למשל OSS 120B). מקבל את התוכן המובנה ומחזיר JSON לפי החוזה.' },
]

export default function Settings({ onClose }: { onClose: () => void }) {
    const [s, setS] = useState<S | null>(null)
    const [form, setForm] = useState<any>(null)
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
    const [tests, setTests] = useState<Record<string, { ok: boolean; message: string; detail: string } | 'run'>>({})
    const load = (v: S) => { setS(v); setForm({ engines: { analyzer: { ...v.engines.analyzer.config }, generator: { ...v.engines.generator.config } } }) }
    useEffect(() => { pb.settings().then(load, (e) => setMsg({ ok: false, text: e.message })) }, [])
    const set = (e: string, k: string, v: string) => setForm((f: any) => ({ ...f, engines: { ...f.engines, [e]: { ...f.engines[e], [k]: v } } }))
    const save = async () => { setMsg(null); try { load(await pb.saveSettings(form)); setMsg({ ok: true, text: 'ההגדרות נשמרו' }) } catch (e: any) { setMsg({ ok: false, text: e.message }) } }
    const test = async (e: 'analyzer' | 'generator') => {
        setTests((t) => ({ ...t, [e]: 'run' }))
        try { const r = await pb.test(e); setTests((t) => ({ ...t, [e]: { ok: r.ok, message: r.message, detail: r.ok ? `HTTP ${r.http_status} · ${r.ms} ms · ${r.model} · "${r.reply}"` : r.http_status ? 'HTTP ' + r.http_status : '' } })) }
        catch (x: any) { setTests((t) => ({ ...t, [e]: { ok: false, message: x.message, detail: '' } })) }
    }
    return (
        <Modal title="הגדרות מנועי AI Project Builder" kicker="Admin" subtitle="ההגדרות נשמרות כ-System Properties של האפליקציה. מפתחות API נשמרים רק ב-Connection & Credential Alias." onClose={onClose}
            footer={<><Btn onClick={onClose}>סגירה</Btn><Btn kind="primary" disabled={!form} onClick={save}>שמירה</Btn></>}>
            {!form && !msg && <div className="cai-muted">טוען…</div>}
            {msg && <div className={msg.ok ? 'cai-success' : 'cai-errors'}>{msg.text}</div>}
            {form && s && (
                <div className="cai-pb-settings">
                    <div className="cai-info">AI Project Builder פועל מול שני מודלי LLM אמיתיים בלבד. מנוע שאינו מוגדר או אינו זמין חוסם את התחלת העיבוד עם הודעה ברורה — אין תשובות חלופיות.</div>
                    {ENG.map(({ id, title, hint }) => {
                        const c = form.engines[id], st = s.engines[id], t = tests[id]
                        return (
                            <section key={id} className="cai-pb-engine">
                                <h3>{title}</h3>
                                <div className="cai-muted">{hint}</div>
                                <div className="cai-pb-conn">
                                    <span className={`cai-pill ${st.connection.alias_found ? 'green' : 'red'}`}>Alias: {st.connection.alias_found ? st.connection.alias_name : 'לא נמצא'}</span>
                                    <span className={`cai-pill ${st.connection.has_connection ? 'green' : 'red'}`}>חיבור: {st.connection.has_connection ? st.connection.host : 'לא הוגדר'}</span>
                                    <span className={`cai-pill ${st.connection.has_credential ? 'green' : 'amber'}`}>Credential: {st.connection.has_credential ? 'מוגדר (מוסתר)' : 'לא הוגדר'}</span>
                                    {st.connection.alias_sys_id && <a className="cai-link" href={`/sys_alias.do?sys_id=${st.connection.alias_sys_id}`} target="_blank" rel="noopener noreferrer">פתיחת ה-Alias להגדרת חיבור ומפתח</a>}
                                </div>
                                {st.readiness ? <div className="cai-errors" role="status">המנוע אינו מוגדר: {st.readiness}</div> : <div className="cai-success" role="status">המנוע מוגדר. מומלץ לבצע בדיקת חיבור.</div>}
                                <div className="cai-field-grid">
                                    <label className="cai-field"><span className="cai-field-label">Connection & Credential Alias</span><input className="cai-input" value={c.alias} onChange={(e) => set(id, 'alias', e.target.value)} /></label>
                                    <label className="cai-field"><span className="cai-field-label">Endpoint (נתיב יחסי)</span><input className="cai-input" dir="ltr" value={c.endpoint} onChange={(e) => set(id, 'endpoint', e.target.value)} /></label>
                                    <label className="cai-field"><span className="cai-field-label">Model ID</span><input className="cai-input" dir="ltr" value={c.model} placeholder="לא הוגדר" onChange={(e) => set(id, 'model', e.target.value)} /></label>
                                    <label className="cai-field"><span className="cai-field-label">Timeout (ms)</span><input className="cai-input" type="number" value={c.timeout_ms} onChange={(e) => set(id, 'timeout_ms', e.target.value)} /></label>
                                    <label className="cai-field"><span className="cai-field-label">Max output tokens</span><input className="cai-input" type="number" value={c.max_tokens} onChange={(e) => set(id, 'max_tokens', e.target.value)} /></label>
                                    <label className="cai-field"><span className="cai-field-label">Temperature</span><input className="cai-input" type="number" step="0.05" value={c.temperature} onChange={(e) => set(id, 'temperature', e.target.value)} /></label>
                                    <label className="cai-field"><span className="cai-field-label">Retry limit</span><input className="cai-input" type="number" value={c.retry_limit} onChange={(e) => set(id, 'retry_limit', e.target.value)} /></label>
                                </div>
                                <div className="cai-actions">
                                    <Btn onClick={() => test(id)} disabled={t === 'run'}>{t === 'run' ? 'בודק…' : 'בדיקת חיבור'}</Btn>
                                    {t && t !== 'run' && <span className={t.ok ? 'cai-success' : 'cai-errors'}>{t.message}{t.detail ? ' · ' + t.detail : ''}</span>}
                                </div>
                                <div className="cai-muted">בדיקת החיבור משתמשת בהגדרות השמורות — יש לשמור שינויים לפני הבדיקה.</div>
                            </section>
                        )
                    })}
                </div>
            )}
        </Modal>
    )
}

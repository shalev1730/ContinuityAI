import React, { useEffect, useMemo, useState } from 'react'
import { Btn, TabBar } from '../components/common'
import { pb, Draft, ImportView, PbContext, WorkItem, Item } from './api'
import { AutoText, BasisBadge, ItemList, LinesField, Refs, SourceModal, BASIS_LABEL } from './ui'

/* Step 3 — review & edit the generated project. Every change stays in the draft (server-validated on save); nothing is
 * written to the Project Task table here. Project fields (group, dates) use real instance values and the user's scope. */
const TABS = [
    { id: 'overview', label: 'סקירה' },
    { id: 'requirements', label: 'דרישות' },
    { id: 'architecture', label: 'ארכיטקטורה ואינטגרציות' },
    { id: 'work', label: 'פירוק העבודה' },
    { id: 'quality', label: 'קבלה, תוצרים וסיכונים' },
    { id: 'gaps', label: 'מידע חסר ושאלות' },
    { id: 'sources', label: 'מקורות' },
]

export default function Review({ imp, ctx, onImp, onNext }: { imp: ImportView; ctx: PbContext; onImp: (v: ImportView) => void; onNext: () => void }) {
    const [d, setD] = useState<Draft>(imp.draft as Draft)
    const [fields, setFields] = useState({ assignment_group: imp.fields.assignment_group?.sys_id || '', planned_start: imp.fields.planned_start, planned_end: imp.fields.planned_end })
    const [dirty, setDirty] = useState(false)
    const [tab, setTab] = useState('overview')
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
    const [saving, setSaving] = useState(false)
    const [ref, setRef] = useState('')
    const labels = imp.extraction?.refs || {}
    const locked = imp.state !== 'ready'
    useEffect(() => { setD(imp.draft as Draft) }, [imp.draft_version])

    const upd = (patch: Partial<Draft>) => { setD((x) => ({ ...x, ...patch })); setDirty(true); setMsg(null) }
    const updF = (patch: Partial<typeof fields>) => { setFields((x) => ({ ...x, ...patch })); setDirty(true); setMsg(null) }
    const group = ctx.groups.find((g) => g.sys_id === fields.assignment_group)

    const save = async (): Promise<boolean> => {
        setSaving(true)
        try {
            const v = await pb.saveDraft(imp.sys_id, imp.draft_version, d, fields)
            onImp(v)
            setDirty(false)
            setMsg({ ok: true, text: 'הטיוטה נשמרה' })
            return true
        } catch (e: any) {
            setMsg({ ok: false, text: e.message })
            return false
        } finally { setSaving(false) }
    }
    const next = async () => { if (!dirty || (await save())) onNext() }

    const counts = useMemo(() => {
        const all: Item[] = [...d.business_goals, ...d.technical_goals, ...d.scope.in_scope, ...d.functional_requirements, ...d.non_functional_requirements, ...d.technical_requirements, ...d.acceptance_criteria, ...d.risks]
        const c: Record<string, number> = { document: 0, inferred: 0, recommendation: 0, user: 0 }
        for (const i of all) c[i.basis] = (c[i.basis] || 0) + 1
        return c
    }, [d])
    const L = { onRef: setRef, labels }

    return (
        <div className="cai-pb-review">
            <div className="cai-card-panel cai-pb-hero">
                <label className="cai-field wide">
                    <span className="cai-field-label">שם הפרויקט (Short description, עד 160 תווים)</span>
                    <input className="cai-input cai-pb-name" value={d.project_name} maxLength={160} disabled={locked} aria-label="שם הפרויקט" onChange={(e) => upd({ project_name: e.target.value })} />
                </label>
                <div className="cai-pb-kpis">
                    <div><strong>{d.functional_requirements.length}</strong><span>דרישות פונקציונליות</span></div>
                    <div><strong>{d.technical_requirements.length + d.non_functional_requirements.length}</strong><span>דרישות טכניות ולא פונקציונליות</span></div>
                    <div><strong>{d.work_items.length}</strong><span>פריטי עבודה</span></div>
                    <div><strong>{d.acceptance_criteria.length}</strong><span>קריטריוני קבלה</span></div>
                    <div><strong>{d.missing_information.length + d.open_questions.length + d.missing_decisions.length}</strong><span>פערים ושאלות</span></div>
                </div>
                <div className="cai-pb-legend" aria-label="מקרא סיווג מקור">
                    {Object.keys(BASIS_LABEL).map((b) => <span key={b}><BasisBadge basis={b} /> {counts[b] || 0}</span>)}
                    <span className="cai-muted">· לחיצה על הפניה מציגה את הקטע במסמך המקורי</span>
                </div>
                {imp.generator?.partial && <div className="cai-errors">התוצר חלקי — יש להשלים את החסר לפני היצירה.</div>}
                {(imp.generator?.unknown_refs?.length || 0) > 0 && <div className="cai-pb-notice">המודל ציין הפניות שאינן קיימות במסמך ({imp.generator!.unknown_refs.join(', ')}) — הן מסומנות ב-⚠ ואינן נחשבות מקור.</div>}
            </div>

            <div className="cai-pb-review-grid">
                <div className="cai-card-panel cai-pb-editor">
                    <TabBar items={TABS} value={tab} onChange={setTab} label="חלקי הפרויקט" />
                    <fieldset disabled={locked} className="cai-pb-fieldset">
                        {tab === 'overview' && (
                            <>
                                <TextBlock label="תקציר מנהלים" value={d.executive_summary} onChange={(v) => upd({ executive_summary: v })} />
                                <TextBlock label="מטרת הפרויקט" value={d.project_goal} onChange={(v) => upd({ project_goal: v })} />
                                <TextBlock label="רקע עסקי" value={d.business_background} onChange={(v) => upd({ business_background: v })} />
                                <ItemList title="מטרות עסקיות" items={d.business_goals} onChange={(v) => upd({ business_goals: v })} {...L} />
                                <ItemList title="מטרות טכניות" items={d.technical_goals} onChange={(v) => upd({ technical_goals: v })} {...L} />
                                <ItemList title="תכולת הפרויקט" items={d.scope.in_scope} onChange={(v) => upd({ scope: { ...d.scope, in_scope: v } })} {...L} />
                                <ItemList title="מחוץ לתכולה" items={d.scope.out_of_scope} onChange={(v) => upd({ scope: { ...d.scope, out_of_scope: v } })} {...L} empty="המסמך אינו מגדיר נושאים מחוץ לתכולה." />
                            </>
                        )}
                        {tab === 'requirements' && (
                            <>
                                <ItemList title="דרישות פונקציונליות" req="FR" items={d.functional_requirements} onChange={(v) => upd({ functional_requirements: v })} {...L} />
                                <ItemList title="דרישות לא פונקציונליות" req="NFR" items={d.non_functional_requirements} onChange={(v) => upd({ non_functional_requirements: v })} {...L} />
                                <ItemList title="דרישות טכניות" req="TR" items={d.technical_requirements} onChange={(v) => upd({ technical_requirements: v })} {...L} />
                                <ItemList title="תהליכים עסקיים" items={d.business_processes} onChange={(v) => upd({ business_processes: v })} {...L} />
                                <ItemList title="הרשאות ואבטחת מידע" items={d.security_and_permissions} onChange={(v) => upd({ security_and_permissions: v })} {...L} />
                                <ItemList title="מבנה נתונים" items={d.data_model} onChange={(v) => upd({ data_model: v })} {...L} />
                                <ItemList title="דרישות ממשק משתמש" items={d.ui_requirements} onChange={(v) => upd({ ui_requirements: v })} {...L} />
                            </>
                        )}
                        {tab === 'architecture' && (
                            <>
                                <TextBlock label="סקירת ארכיטקטורה" value={d.architecture.summary} onChange={(v) => upd({ architecture: { ...d.architecture, summary: v } })} />
                                <NamedList title="מערכות ורכיבים" items={d.architecture.components} onChange={(v) => upd({ architecture: { ...d.architecture, components: v } })} {...L} />
                                <NamedList title="אינטגרציות" items={d.integrations} integration onChange={(v) => upd({ integrations: v as any })} {...L} />
                                <ItemList title="תשתיות נדרשות" items={d.infrastructure} onChange={(v) => upd({ infrastructure: v })} {...L} />
                            </>
                        )}
                        {tab === 'work' && <WorkItems items={d.work_items} onChange={(v) => upd({ work_items: v })} skills={d.required_skills} onSkills={(v) => upd({ required_skills: v })} {...L} />}
                        {tab === 'quality' && (
                            <>
                                <ItemList title="קריטריוני קבלה" items={d.acceptance_criteria} onChange={(v) => upd({ acceptance_criteria: v })} {...L} />
                                <ItemList title="תוצרים צפויים" items={d.deliverables} onChange={(v) => upd({ deliverables: v })} {...L} />
                                <ItemList title="תלויות" items={d.dependencies} onChange={(v) => upd({ dependencies: v })} {...L} />
                                <ItemList title="סיכונים" items={d.risks} onChange={(v) => upd({ risks: v })} {...L} />
                                <ItemList title="חסמים" items={d.blockers} onChange={(v) => upd({ blockers: v })} {...L} />
                            </>
                        )}
                        {tab === 'gaps' && (
                            <>
                                <div className="cai-info">פריטים אלה מציגים מה <strong>לא</strong> הופיע במסמך או לא הוגדר בו. המערכת אינה משלימה אותם בעצמה.</div>
                                <ItemList title="מידע חסר / שלא ניתן להסיק מהאפיון" items={d.missing_information} onChange={(v) => upd({ missing_information: v })} {...L} />
                                <ItemList title="שאלות פתוחות" items={d.open_questions} onChange={(v) => upd({ open_questions: v })} {...L} />
                                <ItemList title="החלטות חסרות" items={d.missing_decisions} onChange={(v) => upd({ missing_decisions: v })} {...L} />
                                <ItemList title="מועדים שצוינו במסמך" items={d.schedule_mentions} onChange={(v) => upd({ schedule_mentions: v })} {...L} empty="המסמך אינו מציין מועדים." />
                            </>
                        )}
                        {tab === 'sources' && (
                            <div className="cai-pb-sources">
                                <h3>הפניות מרכזיות שציין המנוע</h3>
                                {!d.source_references.length && <div className="cai-muted">אין</div>}
                                <ul>{d.source_references.map((s, i) => <li key={i}><Refs refs={[s.ref]} onOpen={setRef} labels={labels} /> {s.description}</li>)}</ul>
                                <h3>כל מקטעי המסמך</h3>
                                <div className="cai-pb-refgrid">{Object.keys(labels).map((r) => <button key={r} type="button" className="cai-pb-ref" onClick={() => setRef(r)}>{labels[r]}</button>)}</div>
                            </div>
                        )}
                    </fieldset>
                </div>

                <aside className="cai-card-panel cai-pb-side" aria-label="פרטי הפרויקט">
                    <h3>פרטי הרשומה</h3>
                    <label className="cai-field">
                        <span className="cai-field-label">קבוצת ביצוע (Assignment group) *</span>
                        <select className="cai-input" value={fields.assignment_group} disabled={locked} onChange={(e) => updF({ assignment_group: e.target.value })} aria-label="קבוצת ביצוע">
                            <option value="">— בחירה —</option>
                            {ctx.groups.map((g) => <option key={g.sys_id} value={g.sys_id}>{g.name}</option>)}
                        </select>
                        <span className="cai-muted">רק קבוצות שבתחום האחריות שלך</span>
                    </label>
                    <div className="cai-field">
                        <span className="cai-field-label">מנהל פרויקט (Project manager)</span>
                        <div className="cai-field-box">{group ? group.manager_name || '— לקבוצה אין מנהל' : '—'}</div>
                        <span className="cai-muted">נקבע אוטומטית לפי מנהל קבוצת הביצוע (כלל VAL-4 הקיים)</span>
                    </div>
                    <label className="cai-field">
                        <span className="cai-field-label">תאריך התחלה מתוכנן *</span>
                        <input type="date" className="cai-input" value={fields.planned_start} disabled={locked} onChange={(e) => updF({ planned_start: e.target.value })} aria-label="תאריך התחלה מתוכנן" />
                    </label>
                    <label className="cai-field">
                        <span className="cai-field-label">תאריך סיום מתוכנן *</span>
                        <input type="date" className="cai-input" value={fields.planned_end} min={fields.planned_start || undefined} disabled={locked} onChange={(e) => updF({ planned_end: e.target.value })} aria-label="תאריך סיום מתוכנן" />
                    </label>
                    {d.schedule_mentions.length > 0 && <div className="cai-muted">מועדים שצוינו במסמך: {d.schedule_mentions.map((s) => s.text).join(' · ')}</div>}
                    <div className="cai-muted">התאריכים מוזנים על ידך. המערכת אינה ממציאה מועדים שלא הופיעו באפיון.</div>
                    {msg && <div className={msg.ok ? 'cai-success' : 'cai-errors'} role="status">{msg.text}</div>}
                    <div className="cai-actions">
                        <Btn disabled={!dirty || saving || locked} onClick={() => void save()}>{saving ? 'שומר…' : dirty ? 'שמירת טיוטה' : 'הטיוטה שמורה'}</Btn>
                        <Btn kind="primary" disabled={saving} onClick={() => void next()}>המשך ליצירת הפרויקט</Btn>
                    </div>
                </aside>
            </div>
            {ref && <SourceModal imp={imp} refId={ref} onClose={() => setRef('')} />}
        </div>
    )
}

function TextBlock({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return (
        <label className="cai-pb-textblock">
            <span className="cai-field-label">{label}</span>
            <AutoText value={value} ariaLabel={label} rows={2} onChange={onChange} placeholder="לא זוהה במסמך" />
        </label>
    )
}

function NamedList({ title, items, onChange, onRef, labels, integration }: { title: string; items: any[]; onChange: (v: any[]) => void; onRef: (r: string) => void; labels: Record<string, string>; integration?: boolean }) {
    const set = (i: number, patch: any) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x)))
    return (
        <section className="cai-pb-list" aria-label={title}>
            <div className="cai-pb-list-head"><h3>{title} <span className="cai-count">{items.length}</span></h3><Btn kind="ghost" onClick={() => onChange([...items, { name: '', description: '', basis: 'user', source_refs: [], ...(integration ? { direction: '', protocol: '' } : {}) }])}>+ הוספה</Btn></div>
            {!items.length && <div className="cai-muted cai-pb-empty">לא זוהה תוכן לסעיף זה במסמך.</div>}
            {items.map((it, i) => (
                <div key={i} className={`cai-pb-item basis-${it.basis}`}>
                    <div className="cai-pb-item-meta">
                        <input className="cai-input cai-pb-iname" value={it.name} aria-label="שם" placeholder="שם" onChange={(e) => set(i, { name: e.target.value })} />
                        {integration && <input className="cai-input cai-pb-mini-in" value={it.protocol} aria-label="פרוטוקול" placeholder="פרוטוקול" onChange={(e) => set(i, { protocol: e.target.value })} />}
                        {integration && <input className="cai-input cai-pb-mini-in" value={it.direction} aria-label="כיוון" placeholder="כיוון" onChange={(e) => set(i, { direction: e.target.value })} />}
                        <BasisBadge basis={it.basis} />
                        <Refs refs={it.source_refs} onOpen={onRef} labels={labels} />
                        <button type="button" className="cai-pb-remove" aria-label="הסרה מהטיוטה" onClick={() => onChange(items.filter((_, k) => k !== i))}>×</button>
                    </div>
                    <AutoText value={it.description} ariaLabel={'תיאור ' + (it.name || '')} onChange={(v) => set(i, { description: v })} />
                </div>
            ))}
        </section>
    )
}

function WorkItems({ items, onChange, skills, onSkills, onRef, labels }: { items: WorkItem[]; onChange: (v: WorkItem[]) => void; skills: string[]; onSkills: (v: string[]) => void; onRef: (r: string) => void; labels: Record<string, string> }) {
    const [open, setOpen] = useState<number>(-1)
    const set = (i: number, patch: Partial<WorkItem>) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x)))
    const areas: string[] = []
    for (const w of items) if (areas.indexOf(w.area || 'כללי') < 0) areas.push(w.area || 'כללי')
    const add = () => { onChange([...items, { id: 'WI-' + (items.length + 1), area: '', title: 'פריט עבודה חדש', description: '', actions: [], subtasks: [], deliverables: [], acceptance_criteria: [], depends_on: [], skills: [], basis: 'user', source_refs: [] }]); setOpen(items.length) }
    return (
        <section aria-label="פירוק העבודה">
            <div className="cai-pb-list-head"><h3>פירוק העבודה <span className="cai-count">{items.length}</span> <span className="cai-muted">· {areas.length} תחומי עבודה</span></h3><Btn kind="ghost" onClick={add}>+ פריט עבודה</Btn></div>
            <div className="cai-info">פירוק העבודה נשמר כתוכן מובנה של הפרויקט (project_builder.json) — לא נוצרות משימות נפרדות, הקצאות עובדים או שעות.</div>
            {areas.map((a) => (
                <div key={a} className="cai-pb-area">
                    <div className="cai-pb-area-title">{a}</div>
                    {items.map((w, i) => (w.area || 'כללי') !== a ? null : (
                        <div key={i} className={`cai-pb-wi basis-${w.basis}`}>
                            <button type="button" className="cai-pb-wi-head" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                                <span className="cai-pb-id">{w.id}</span>
                                <span className="cai-grow">{w.title}</span>
                                <span className="cai-muted">{w.actions.length} פעולות · {w.deliverables.length} תוצרים · {w.acceptance_criteria.length} קריטריונים{w.depends_on.length ? ' · תלוי ב-' + w.depends_on.join(', ') : ''}</span>
                                <BasisBadge basis={w.basis} />
                                <span aria-hidden="true">{open === i ? '▴' : '▾'}</span>
                            </button>
                            {open === i && (
                                <div className="cai-pb-wi-body">
                                    <div className="cai-pb-two">
                                        <label className="cai-field"><span className="cai-field-label">כותרת</span><input className="cai-input" value={w.title} onChange={(e) => set(i, { title: e.target.value })} /></label>
                                        <label className="cai-field"><span className="cai-field-label">תחום עבודה</span><input className="cai-input" value={w.area} onChange={(e) => set(i, { area: e.target.value })} /></label>
                                    </div>
                                    <label className="cai-field"><span className="cai-field-label">תיאור</span><AutoText value={w.description} ariaLabel="תיאור פריט העבודה" onChange={(v) => set(i, { description: v })} /></label>
                                    <div className="cai-pb-two">
                                        <LinesField label="פעולות לביצוע" value={w.actions} onChange={(v) => set(i, { actions: v })} />
                                        <LinesField label="תתי-משימות" value={w.subtasks} onChange={(v) => set(i, { subtasks: v })} />
                                        <LinesField label="תוצרים" value={w.deliverables} onChange={(v) => set(i, { deliverables: v })} />
                                        <LinesField label="קריטריוני קבלה" value={w.acceptance_criteria} onChange={(v) => set(i, { acceptance_criteria: v })} />
                                        <LinesField label="כישורים טכניים" value={w.skills} onChange={(v) => set(i, { skills: v })} />
                                        <LinesField label="תלוי בפריטים (מזהים)" value={w.depends_on} onChange={(v) => set(i, { depends_on: v })} />
                                    </div>
                                    <div className="cai-actions"><Refs refs={w.source_refs} onOpen={onRef} labels={labels} /><Btn kind="ghost" onClick={() => onChange(items.filter((_, k) => k !== i))}>הסרת פריט העבודה</Btn></div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            ))}
            <LinesField label="כישורים טכניים נדרשים לפרויקט" value={skills} onChange={onSkills} />
        </section>
    )
}

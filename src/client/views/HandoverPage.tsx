import React, { useState } from 'react'
import { contract } from '../contract/client'
import type { Handover, HandoverV2, HoAction, HoAnalysis } from '../contract/types'
import { PageHead, StateBlock, useLoad, fmtDate, navigate, Pill, Btn, Chips, Avatar, NO_EVIDENCE } from '../components/common'

/* HF-09 — handover page for the replacement (C-13 v2). Everything shown comes from the task record, its work notes /
 * comments (original author and date), the hours moved by the decision(s) and the caller's work cards. The simulated
 * Handover agent only classifies and arranges that documentation; it adds no facts, percentages or per-action hours. */

const DAYS_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const STATUS: Record<string, { label: string; tone: string }> = {
    done: { label: 'בוצע', tone: 'green' }, progress: { label: 'בתהליך', tone: 'blue' }, open: { label: 'פתוח', tone: 'amber' },
    issue: { label: 'תקלה', tone: 'red' }, blocker: { label: 'חסם / תלות', tone: 'red' }, constraint: { label: 'דגש', tone: 'blue' }, info: { label: 'מידע', tone: 'grey' },
}
const TABS = [
    { id: 'overview', label: 'סקירה' }, { id: 'next', label: 'המשך עבודה' }, { id: 'docs', label: 'תיעוד' }, { id: 'hours', label: 'שעות' },
]

/* server date-times are UTC 'YYYY-MM-DD HH:MM:SS' */
function fmtDateTime(s?: string) {
    if (!s) return ''
    const d = new Date(s.replace(' ', 'T') + 'Z')
    if (isNaN(d.getTime())) return fmtDate(s)
    const p = (n: number) => (n < 10 ? '0' : '') + n
    return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const dayName = (iso: string) => DAYS_HE[new Date(iso + 'T12:00:00Z').getUTCDay()]
const hrs = (n: number) => `${Math.round(n * 100) / 100} שעות`

function ActionRow({ a, showOwner = true }: { a: HoAction; showOwner?: boolean }) {
    const st = STATUS[a.status] || STATUS.info
    return (
        <li className="cai-ho-action">
            <div className="cai-ho-action-line"><Pill tone={st.tone}>{st.label}</Pill><span>{a.text}</span></div>
            <div className="cai-ho-meta">
                {showOwner && a.owner && <span>באחריות: <strong>{a.owner.name}</strong></span>}
                <span>תועד ע״י {a.author?.name || 'לא ידוע'}</span>
                <span>{fmtDateTime(a.at)}</span>
                <span>מקור: {a.kind}</span>
            </div>
        </li>
    )
}

function ActionList({ items, empty, showOwner }: { items: HoAction[]; empty: string; showOwner?: boolean }) {
    if (!items.length) return <div className="cai-muted">{empty}</div>
    return <ul className="cai-ho-actions">{items.map((a, i) => <ActionRow key={a.source.sys_id + i} a={a} showOwner={showOwner} />)}</ul>
}

function Section({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
    return (
        <article className="cai-card-panel">
            <h2>{title}</h2>
            {hint && <div className="cai-muted">{hint}</div>}
            {children}
        </article>
    )
}

function Overview({ ho, v, x, go }: { ho: HoAnalysis; v: HandoverV2; x: Handover; go: (t: string) => void }) {
    const o = ho.overview
    const done = ho.actions.filter((a) => a.status === 'done')
    const progress = ho.actions.filter((a) => a.status === 'progress')
    const goals = [['מטרה עסקית', o.business_goal], ['מטרה טכנית', o.technical_goal], ['הקשר בפרויקט', o.context]].filter((g) => g[1])
    const absent = v.mine.transfers.map((t) => t.absent.name).filter((n, i, a) => n && a.indexOf(n) === i).join(', ')
    const days = v.mine.transfers.reduce((acc: string[], t) => acc.concat(t.days.map((d) => d.date)), []).sort()
    return (
        <>
            <div className="cai-ai" aria-label="סיכום חפיפה">
                <div className="cai-ai-title">סיכום חפיפה</div>
                <div>
                    {v.mine.transfers.length
                        ? <>הועברו אליך <strong>{hrs(v.mine.moved_total)}</strong> במשימה {o.number}{absent ? <> במקום <strong>{absent}</strong></> : null}{days.length ? <>, בימים {days.map(fmtDate).filter((d, i, a) => a.indexOf(d) === i).join(', ')}</> : null}. </>
                        : <>שובצת כמחליף במשימה {o.number}, אך לא נמצאה רשומת העברת שעות אליך. </>}
                    לפי התיעוד: {ho.status.counts.done} פעולות שבוצעו, {ho.status.counts.progress} בתהליך, {ho.status.counts.open} פתוחות ו-{ho.status.counts.risks} תקלות, תלויות או דגשים.
                </div>
                {x.required_skills && x.required_skills.length > 0 && <div><strong>כישורים נדרשים:</strong> <Chips items={x.required_skills} /></div>}
                <div className="cai-muted">{ho.responsibility_note}</div>
                <div><Btn kind="primary" onClick={() => go('next')}>להמשך העבודה שלך</Btn></div>
            </div>
            <div className="cai-two">
                <Section title="מטרת העבודה">
                    {goals.length ? (
                        <dl className="cai-ho-dl">{goals.map((g) => <React.Fragment key={g[0]}><dt>{g[0]}</dt><dd>{g[1]}</dd></React.Fragment>)}</dl>
                    ) : <div className="cai-muted">התיעוד אינו מפריד בין מטרה עסקית לטכנית. ראו את תיאור העבודה.</div>}
                </Section>
                <Section title="מצב העבודה">
                    <dl className="cai-ho-dl">
                        <dt>סטטוס המשימה</dt><dd>{ho.status.state_label || '—'}</dd>
                        <dt>לפי התיעוד</dt>
                        <dd className="cai-ho-counts">
                            <Pill tone="green">{ho.status.counts.done} בוצעו</Pill><Pill tone="blue">{ho.status.counts.progress} בתהליך</Pill>
                            <Pill tone="amber">{ho.status.counts.open} פתוחות</Pill><Pill tone="red">{ho.status.counts.risks} תקלות, תלויות ודגשים</Pill>
                        </dd>
                        <dt>העדכון האחרון</dt>
                        <dd>{ho.status.latest ? <><div className="cai-pre">{ho.status.latest.text}</div><div className="cai-muted">{ho.status.latest.author.name} · {fmtDateTime(ho.status.latest.at)}</div></> : <span className="cai-muted">אין הערות עבודה מתועדות</span>}</dd>
                    </dl>
                </Section>
            </div>
            <Section title="תיאור העבודה">
                {o.description_rest ? <div className="cai-pre">{o.description_rest}</div> : <div className="cai-muted">{NO_EVIDENCE}</div>}
                {o.scope && <><h3 className="cai-section-title">תכולה</h3><div className="cai-pre">{o.scope}</div></>}
                {o.technical && <><h3 className="cai-section-title">פרטים טכניים</h3><div className="cai-pre">{o.technical}</div></>}
                {o.notes && <><h3 className="cai-section-title">דגשים</h3><div className="cai-pre">{o.notes}</div></>}
            </Section>
            <div className="cai-two">
                <Section title="מה בוצע עד כה" hint="פעולות שתועדו כמושלמות, עם מי שתיעד ומתי">
                    <ActionList items={done} empty="לא תועדו פעולות שהושלמו" />
                </Section>
                <Section title="בתהליך">
                    <ActionList items={progress} empty="לא תועדו פעולות בתהליך" />
                </Section>
            </div>
        </>
    )
}

function Next({ ho, v }: { ho: HoAnalysis; v: HandoverV2 }) {
    const mineOpen = ho.absent_responsibility.filter((a) => a.status !== 'done')
    const mineDone = ho.absent_responsibility.filter((a) => a.status === 'done')
    return (
        <>
            <Section title="האחריות שהועברה אליך">
                {v.mine.transfers.length ? v.mine.transfers.map((t) => (
                    <div key={t.decision_id} className="cai-ho-transfer">
                        <div className="cai-ho-transfer-head">
                            <Avatar name={t.absent.name} />
                            <div className="cai-grow">
                                <strong>את/ה מחליף/ה את {t.absent.name || 'העובד הנעדר'}</strong>
                                <span className="cai-muted">{t.via === 'request' ? 'במסגרת בקשת היעדרות' : 'החלפה יזומה'} · אושר ע״י {t.approved_by || '—'} · {fmtDateTime(t.approved_at)}</span>
                            </div>
                            <Pill tone="green">{hrs(t.hours)}</Pill>
                        </div>
                        <div className="cai-muted">ימים: {t.days.map((d) => `${dayName(d.date)} ${fmtDate(d.date)} (${d.hours} ש׳)`).join(' · ')}</div>
                        {t.co_replacements.length > 0 && (
                            <div className="cai-info">בהחלטה זו הועברה עבודה גם ל{t.co_replacements.join(', ')}. מוצגות כאן רק השעות שהועברו אליך; התיעוד אינו מחלק את הפעולות בין המחליפים.</div>
                        )}
                    </div>
                )) : <div className="cai-muted">לא נמצאה רשומת העברת שעות אליך במשימה זו.</div>}
                <h3 className="cai-section-title">פעולות פתוחות שבאחריות {ho.absent_user?.name || 'העובד הנעדר'} לפי התיעוד</h3>
                <ActionList items={mineOpen} empty={ho.responsibility_note} showOwner={false} />
                {mineDone.length > 0 && <><h3 className="cai-section-title">מה {ho.absent_user?.name} כבר השלים/ה</h3><ActionList items={mineDone} empty="" showOwner={false} /></>}
            </Section>
            <Section title="פעולות פתוחות ללא אחראי מתועד" hint="פעולות שנותרו לביצוע, אך התיעוד אינו מציין מי אחראי להן. יש לתאם לפני שמתחילים.">
                <ActionList items={ho.unowned_open} empty="אין פעולות פתוחות ללא שיוך" />
            </Section>
            <Section title="עבודה פתוחה של עובדים אחרים" hint="לידיעה בלבד — פעולות אלה אינן חלק מההחלפה שלך">
                <ActionList items={ho.others_open} empty="לא תועדה עבודה פתוחה של עובדים אחרים" />
            </Section>
            <div className="cai-two">
                <Section title="סדר עבודה מומלץ">
                    <div className="cai-muted">{ho.order.note}</div>
                    {ho.order.documented && <ol className="cai-ho-order">{mineOpen.concat(ho.unowned_open).map((a, i) => <li key={i}>{a.text}</li>)}</ol>}
                </Section>
                <Section title="סיכונים, תקלות, תלויות ודגשים">
                    <ActionList items={ho.risks} empty="לא תועדו תקלות, חסמים, תלויות או דגשים להמשך" />
                </Section>
            </div>
            <Section title="מקורות המידע">
                <ul className="cai-ho-sources">
                    <li>רשומת המשימה {ho.overview.number}: כותרת, תיאור, קבוצת ביצוע, תאריכים וסטטוס</li>
                    <li>{ho.sources.notes} רשומות תיעוד (הערות עבודה ותגובות){ho.sources.authors.length ? ` מאת: ${ho.sources.authors.join(', ')}` : ''}</li>
                    <li>יומן הפעולות: {v.mine.transfers.length} החלטות החלפה ושורות העברת השעות אליך</li>
                    <li>כרטיסי השעות שלך במשימה</li>
                </ul>
                <div className="cai-muted">{v.generated_live ? 'הניתוח חושב עכשיו מהתיעוד הנוכחי.' : `נוצר ע״י סוכן החפיפה (מדומה) ב-${fmtDateTime(v.generated_at)}. תיעוד שנוסף אחר כך מופיע בלשונית "תיעוד".`}</div>
            </Section>
        </>
    )
}

function Docs({ v }: { v: HandoverV2 }) {
    const [open, setOpen] = useState<Record<string, boolean>>({})
    const all = v.timeline.length > 0 && v.timeline.every((n) => open[n.sys_id])
    const setAll = (b: boolean) => { const m: Record<string, boolean> = {}; v.timeline.forEach((n) => { m[n.sys_id] = b }); setOpen(m) }
    if (!v.timeline.length) return <div className="cai-state">אין הערות עבודה או תגובות במשימה זו</div>
    return (
        <Section title="ציר הזמן של התיעוד" hint="הערות העבודה והתגובות במשימה, מהחדשה לישנה, עם המחבר והמועד המקוריים">
            <div className="cai-actions"><Btn kind="ghost" onClick={() => setAll(!all)}>{all ? 'סגירת הכל' : 'פתיחת הכל'}</Btn></div>
            <ol className="cai-ho-tl">
                {v.timeline.map((n) => {
                    const isOpen = !!open[n.sys_id]
                    const first = n.text.split(/\r?\n/)[0]
                    return (
                        <li key={n.sys_id} className={isOpen ? 'open' : ''}>
                            <button type="button" className="cai-ho-tl-head" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [n.sys_id]: !isOpen })}>
                                <Avatar name={n.author.name} />
                                <span className="cai-grow">
                                    <strong>{n.author.name}</strong>
                                    <span className="cai-muted">{n.kind} · {fmtDateTime(n.at)}</span>
                                </span>
                                <span className="cai-ho-chev" aria-hidden="true">{isOpen ? '▾' : '◂'}</span>
                            </button>
                            {isOpen ? <div className="cai-pre cai-ho-tl-body">{n.text}</div> : <div className="cai-ho-tl-preview">{first}</div>}
                        </li>
                    )
                })}
            </ol>
        </Section>
    )
}

function Hours({ v }: { v: HandoverV2 }) {
    const m = v.mine
    return (
        <>
            <div className="cai-kpis">
                <div className="cai-kpi"><span className="cai-muted">שעות שהועברו אליך בהחלפה</span><strong>{hrs(m.moved_total)}</strong></div>
                <div className="cai-kpi"><span className="cai-muted">שעות שהיו לך במשימה לפני ההחלפה</span><strong>{m.before_hours === null ? '—' : hrs(m.before_hours)}</strong></div>
                <div className="cai-kpi"><span className="cai-muted">סך השעות שלך במשימה כעת</span><strong>{hrs(m.current_hours)}</strong></div>
            </div>
            <Section title="העברות השעות אליך">
                {m.transfers.length ? (
                    <div className="cai-table-card">
                        <table className="cai-table">
                            <thead><tr><th scope="col">אושר</th><th scope="col">במקום</th><th scope="col">שעות</th><th scope="col">ימים</th></tr></thead>
                            <tbody>{m.transfers.map((t) => (
                                <tr key={t.decision_id}><td>{fmtDateTime(t.approved_at)}</td><td>{t.absent.name}</td><td>{t.hours}</td><td>{t.days.map((d) => `${fmtDate(d.date)} (${d.hours})`).join(' · ')}</td></tr>
                            ))}</tbody>
                        </table>
                    </div>
                ) : <div className="cai-muted">לא נמצאה העברת שעות אליך</div>}
            </Section>
            <Section title="השעות שלך לפי שבוע ויום" hint="לפי כרטיסי העבודה שלך במשימה. החלק המסומן הועבר אליך בהחלפה; השאר הוא הקצאה קודמת או שעות שנוספו בנפרד.">
                {m.cards.length ? m.cards.map((c) => {
                    const tot = c.days.reduce((s, d) => s + d.hours, 0), mv = c.days.reduce((s, d) => s + d.moved, 0)
                    return (
                        <div key={c.week_start} className="cai-week">
                            <strong>שבוע שמתחיל ב־{fmtDate(c.week_start)}</strong>
                            <div className="cai-ho-days">
                                {c.days.length ? c.days.map((d) => (
                                    <div key={d.date} className={`cai-ho-day${d.moved > 0 ? ' moved' : ''}`}>
                                        <span>{dayName(d.date)} {fmtDate(d.date)}</span>
                                        <strong>{d.hours} ש׳</strong>
                                        {d.moved > 0 && <span className="cai-ho-moved">{d.moved === d.hours ? 'הועבר אליך' : `${d.moved} הועברו · ${Math.round((d.hours - d.moved) * 100) / 100} קודמות`}</span>}
                                    </div>
                                )) : <span className="cai-muted">אין שעות בשבוע זה</span>}
                            </div>
                            <div className="cai-muted">סה״כ בשבוע: {tot} · מתוכן הועברו בהחלפה: {mv}</div>
                        </div>
                    )
                }) : <div className="cai-muted">אין לך שעות מתוכננות במשימה זו</div>}
            </Section>
        </>
    )
}

export default function HandoverPage({ taskId, meName }: { taskId: string; me?: string; meName?: string }) {
    const h = useLoad(() => contract.handover(taskId), [taskId])
    const [tab, setTab] = useState('overview')
    const ho = h.data?.v2?.handover
    const o = ho?.overview
    return (
        <section className="cai-page" aria-label="חפיפת משימה">
            <PageHead crumbs={[{ label: 'התראות', onClick: () => navigate('alerts') }, { label: 'משימה שהועברה אליי' }]} kicker="סיכום העברת אחריות"
                title={o ? o.short_description : 'חפיפת משימה'} subtitle={o ? `${o.number} · ${o.group}` : undefined}
                badge={h.data?.isReplacement ? <Pill tone="green">שובצת כמחליף</Pill> : undefined} />
            <StateBlock load={h}>
                {(x) => {
                    const v = x.v2
                    if (!v || !v.handover) return <div className="cai-ai"><div className="cai-ai-title">סיכום העברת אחריות</div><div>{x.llm_summary || NO_EVIDENCE}</div></div>
                    const absent = v.mine.transfers.map((t) => t.absent.name).filter((n, i, a) => n && a.indexOf(n) === i).join(', ') || v.handover.absent_user?.name || '—'
                    return (
                        <>
                            <div className="cai-ho-hero" aria-label="פרטי ההחלפה">
                                <div><span className="cai-muted">משימה</span><strong>{v.handover.overview.number}</strong></div>
                                <div><span className="cai-muted">עובד נעדר</span><strong>{absent}</strong></div>
                                <div><span className="cai-muted">מחליף</span><strong>{meName || 'את/ה'}</strong></div>
                                <div><span className="cai-muted">קבוצת ביצוע</span><strong>{v.handover.overview.group || '—'}</strong></div>
                                <div><span className="cai-muted">תאריכי העבודה</span><strong>{fmtDate(v.handover.overview.start)} – {fmtDate(v.handover.overview.end)}</strong></div>
                                <div><span className="cai-muted">שעות שהועברו אליך</span><strong>{hrs(v.mine.moved_total)}</strong></div>
                                <div><span className="cai-muted">מועד יעד</span><strong>{v.handover.overview.end ? fmtDate(v.handover.overview.end) : 'לא הוגדר'}</strong></div>
                            </div>
                            <div role="tablist" aria-label="חלקי החפיפה" className="cai-tabs">
                                {TABS.map((t) => <button key={t.id} type="button" role="tab" id={`ho-tab-${t.id}`} aria-controls={`ho-panel-${t.id}`} aria-selected={t.id === tab} className={t.id === tab ? 'active' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
                            </div>
                            <div role="tabpanel" id={`ho-panel-${tab}`} aria-labelledby={`ho-tab-${tab}`} className="cai-page">
                                {tab === 'overview' && <Overview ho={v.handover} v={v} x={x} go={setTab} />}
                                {tab === 'next' && <Next ho={v.handover} v={v} />}
                                {tab === 'docs' && <Docs v={v} />}
                                {tab === 'hours' && <Hours v={v} />}
                            </div>
                        </>
                    )
                }}
            </StateBlock>
        </section>
    )
}

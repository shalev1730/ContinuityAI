import React, { useMemo, useState } from 'react'
import { contract } from '../contract/client'
import type { Context, Capacity, AbsenceRow, AbsentEmployee, BoardTask, BoardMark } from '../contract/types'
import { PageHead, StateBlock, useLoad, navigate, fmtDate, period, openProfile, openRitm, Avatar, Pill, Btn, Load } from '../components/common'
import QuickPreview from './QuickPreview'

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
const WD = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש']

function shift(month: string, n: number) {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(Date.UTC(y, m - 1 + n, 1))
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
function monthDates(month: string) {
    const [y, m] = month.split('-').map(Number)
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
}
function band(pct: number, available: number) {
    if (available <= 0) return 'none'
    if (pct === 0) return 'zero'
    if (pct < 80) return 'low'
    if (pct < 100) return 'medium'
    return 'high'
}

/* Home (Phase 05 §6.1 + references 01 / 23): 3 cards with real records (C-02 counts, C-03 / C-04 rows) + team board (C-05) */
export default function Home({ ctx, ctxError }: { ctx: Context | null; ctxError: number | null }) {
    const cards = useLoad(() => contract.homeCards(), [])
    const all = useLoad(() => contract.absences('all'), [])
    const pend = useLoad(() => contract.absences('pending_replacements'), [])
    const absent = useLoad(() => contract.absentEmployees(), [])
    const title = !ctx ? 'דף הבית' : ctx.isDeptHead ? 'סקירת המחלקה' : ctx.isTeamLead ? 'סקירת הצוות' : 'סקירת הצוות שלי'
    return (
        <section className="cai-page" aria-label="דף הבית">
            <PageHead kicker="Continuity AI" title={title} subtitle={ctx ? `היום ${fmtDate(ctx.today)}` : undefined}
                actions={ctx && <Btn onClick={() => openProfile(ctx.user.sys_id)}>◉ הפרופיל שלי</Btn>} />
            <StateBlock load={cards}>
                {(c) => (
                    <div className="cai-home-cards">
                        {c.pendingApproval !== null && (
                            <HomeCard icon="▤" title="היעדרויות מחכות לאישורך" sub="בקשות שממתינות לאישור מנהל מחלקה" count={c.pendingApproval} more={() => navigate('absences')}
                                load={all} rows={(d: AbsenceRow[]) => d.filter((r) => r.status.value === 'pending_approval').map((r) => ({ key: r.sys_id, name: r.employee.name, meta: `${r.number} · ${period(r.start_date, r.end_date)}`, pill: <Pill tone="amber">{r.status.label}</Pill>, open: () => openRitm(r.sys_id) }))} />
                        )}
                        {c.pendingReplacements !== null && (
                            <HomeCard icon="⇄" title="החלפות לבדיקתך" sub="משימות הדורשות בחירת מחליף" count={c.pendingReplacements} more={() => navigate('pending')}
                                load={pend} rows={(d: AbsenceRow[]) => d.map((r) => ({ key: r.sys_id, name: r.employee.name, meta: `${r.number} · ${period(r.start_date, r.end_date)}`, pill: <Pill tone="blue">{r.status.label}</Pill>, open: () => openRitm(r.sys_id) }))} />
                        )}
                        <HomeCard icon="♙" title="עובדים נעדרים" sub="עובדים בהיעדרות נוכחית או עתידית" count={c.absentEmployees} more={() => navigate('absent')}
                            load={absent} rows={(d: AbsentEmployee[]) => d.map((r) => ({ key: r.employee.sys_id + r.from, name: r.employee.name, meta: period(r.from, r.to), pill: <Pill tone={r.when === 'now' ? 'amber' : 'blue'}>{r.when === 'now' ? 'נעדר/ת כעת' : 'עתידית'}</Pill>, open: () => openProfile(r.employee.sys_id) }))} />
                    </div>
                )}
            </StateBlock>
            <Board ctx={ctx} ctxError={ctxError} />
        </section>
    )
}

type CardRow = { key: string; name: string; meta: string; pill: React.ReactNode; open: () => void }
function HomeCard<T>({ icon, title, sub, count, more, load, rows }: { icon: string; title: string; sub: string; count: number; more: () => void; load: Load<T>; rows: (d: T) => CardRow[] }) {
    return (
        <article className="cai-home-card">
            <header>
                <span className="cai-home-icon" aria-hidden="true">{icon}</span>
                <div className="cai-grow"><h2>{title}</h2><div className="cai-muted">{sub}</div></div>
                <span className="cai-count" aria-label={`${count} רשומות`}>{count}</span>
            </header>
            <div className="cai-home-rows">
                <StateBlock load={load} empty={(d) => !rows(d).length} emptyText="אין רשומות">
                    {(d) => rows(d).slice(0, 4).map((r) => (
                        <button key={r.key} type="button" className="cai-home-row" onClick={r.open}>
                            <Avatar name={r.name} />
                            <span className="cai-grow"><strong>{r.name}</strong><span className="cai-muted">{r.meta}</span></span>
                            {r.pill}
                        </button>
                    ))}
                </StateBlock>
            </div>
            <footer><button type="button" className="cai-link" onClick={more}>לרשימה המלאה ←</button></footer>
        </article>
    )
}

function Board({ ctx, ctxError }: { ctx: Context | null; ctxError: number | null }) {
    const [month, setMonth] = useState('')
    const [team, setTeam] = useState('')
    const [preview, setPreview] = useState('')
    const m = month || (ctx ? ctx.today.substring(0, 7) : '')
    const cap = useLoad(() => (m ? contract.capacity(m) : Promise.reject({ status: ctxError || 0 })), [m])
    const [y, mm] = m ? m.split('-').map(Number) : [0, 0]
    return (
        <section className="cai-board-card" aria-label="לוח תכנון עומסי צוותים">
            <header className="cai-board-head">
                <div>
                    <h2>לוח תכנון עומסי צוותים</h2>
                    <div className="cai-muted">שעות מתוכננות מול שעות זמינות, בניכוי היעדרויות</div>
                </div>
                {m && (
                    <div className="cai-board-controls">
                        <label className="cai-inline">צוות
                            <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label="בחירת צוות">
                                <option value="">כל הצוותים</option>
                                {(cap.data?.teams || []).map((t) => <option key={t.group.sys_id} value={t.group.sys_id}>{t.group.name}</option>)}
                            </select>
                        </label>
                        <Btn ariaLabel="חודש קודם" onClick={() => setMonth(shift(m, -1))}>›</Btn>
                        <strong className="cai-month">{MONTHS[mm - 1]} {y}</strong>
                        <Btn ariaLabel="חודש הבא" onClick={() => setMonth(shift(m, 1))}>‹</Btn>
                        <input type="month" value={m} aria-label="בחירת חודש ושנה" onChange={(e) => e.target.value && setMonth(e.target.value)} />
                    </div>
                )}
            </header>
            <div className="cai-legend" aria-label="מקרא">
                <span><i className="sw zero" /> 0% כשאין עבודה</span><span><i className="sw low" /> 1%–79%</span><span><i className="sw medium" /> 80%–99%</span>
                <span><i className="sw high" /> 100% ומעלה</span><span><i className="sw task" /> משימה עם שעות מתוכננות</span>
                <span><i className="sw absence" /> היעדרות</span><span><i className="sw freeze" /> ימים שמורים להיעדרות</span><span><i className="sw off" /> אין ימי עבודה</span>
            </div>
            <StateBlock load={cap} empty={(d) => !d.teams.length}>
                {(d) => <BoardGrid cap={d} month={m} team={team} today={ctx?.today || ''} onTask={setPreview} />}
            </StateBlock>
            <footer className="cai-board-foot">
                <span>ניצולת = שעות מתוכננות מתוך השעות הזמינות בימי העבודה</span>
                <span>אין שעות מתוכננות → 0% בימים שיש בהם קיבולת</span>
            </footer>
            {preview && <QuickPreview taskId={preview} onClose={() => setPreview('')} />}
        </section>
    )
}

function lanes<T extends { from: string; to: string }>(items: T[]) {
    const out: T[][] = []
    items.forEach((it) => {
        const lane = out.find((l) => l.every((x) => x.to < it.from || x.from > it.to))
        if (lane) lane.push(it)
        else out.push([it])
    })
    return out
}

function BoardGrid({ cap, month, team, today, onTask }: { cap: Capacity; month: string; team: string; today: string; onTask: (id: string) => void }) {
    const dates = useMemo(() => monthDates(month), [month])
    const first = dates[0], last = dates[dates.length - 1]
    const teams = cap.teams.filter((t) => !team || t.group.sys_id === team)
    const col = (d: string) => dates.indexOf(d < first ? first : d > last ? last : d) + 2
    const style = { gridTemplateColumns: `minmax(150px, 1.4fr) repeat(${dates.length}, minmax(40px, 1fr))` }
    let row = 2 // row 1 = day headers; every element below gets an explicit row / column
    const cells: React.ReactNode[] = []
    teams.forEach((t) => {
        const byDate: Record<string, (typeof t.days)[number]> = {}
        t.days.forEach((x) => (byDate[x.date] = x))
        const taskLanes = lanes<BoardTask & { from: string; to: string }>((t.tasks || []).map((k) => ({ ...k, from: k.start, to: k.end })))
        const markLanes = lanes<BoardMark>((t.marks || []).slice())
        const laneCount = taskLanes.length + markLanes.length
        const r0 = row
        cells.push(
            <div key={t.group.sys_id + ':team'} className="cai-gteam" style={{ gridColumn: '1', gridRow: `${r0} / ${r0 + laneCount + 1}` }}>
                <strong>צוות {t.group.name}</strong>
                <span className="cai-muted">{t.totals.work} / {t.totals.available} שעות חודשיות · {t.totals.pct}%</span>
            </div>
        )
        for (let li = 0; li <= laneCount; li++) {
            dates.forEach((d, di) => cells.push(<div key={`${t.group.sys_id}:bg:${li}:${d}`} className={`cai-gbg${byDate[d] ? '' : ' off'}${li === laneCount ? ' last' : ''}`} style={{ gridColumn: String(di + 2), gridRow: String(r0 + li) }} />))
        }
        taskLanes.forEach((lane, li) => lane.forEach((k) => cells.push(
            <button key={`${t.group.sys_id}:task:${k.sys_id}`} type="button" className="cai-bar task" style={{ gridColumn: `${col(k.from)} / ${col(k.to) + 1}`, gridRow: String(r0 + li) }}
                title={`${k.number} · ${k.short_description} · ${k.planned_hours} שעות · ${period(k.start, k.end)}`} onClick={() => onTask(k.sys_id)}>
                {k.short_description} · {k.number}
            </button>
        )))
        markLanes.forEach((lane, li) => lane.forEach((k, i) => cells.push(
            <div key={`${t.group.sys_id}:mark:${li}:${i}`} className={`cai-bar ${k.type}`} style={{ gridColumn: `${col(k.from)} / ${col(k.to) + 1}`, gridRow: String(r0 + taskLanes.length + li) }}
                title={`${k.user.name} · ${k.type === 'absence' ? 'היעדרות' : 'שמור להיעדרות'} · ${period(k.from, k.to)}`}>
                {k.type === 'absence' ? 'היעדרות' : 'שמור להיעדרות'} · {k.user.name}
            </div>
        )))
        dates.forEach((d, di) => {
            const x = byDate[d]
            const pos = { gridColumn: String(di + 2), gridRow: String(r0 + laneCount) }
            if (!x) { cells.push(<div key={`${t.group.sys_id}:c:${d}`} className="cai-gcell off" style={pos} aria-label={`${fmtDate(d)} אין ימי עבודה`}>—</div>); return }
            const b = band(x.pct, x.available)
            cells.push(
                <div key={`${t.group.sys_id}:c:${d}`} className={`cai-gcell ${b}`} style={pos} title={`${fmtDate(d)} · ${x.work}/${x.available} שעות`}>
                    <span className="cai-ghours">{x.work}/{x.available} ש׳</span>
                    <span className={`cai-gpct ${b}`}>{b === 'none' ? '—' : `${x.pct}%`}</span>
                </div>
            )
        })
        row = r0 + laneCount + 1
    })
    return (
        <div className="cai-board-scroll" role="region" aria-label="ציר זמן חודשי" tabIndex={0}>
            <div className="cai-grid" style={style}>
                <div className="cai-gh cai-gh-first" style={{ gridColumn: '1', gridRow: '1' }}>צוות · ניצולת שעות</div>
                {dates.map((d, di) => {
                    const wd = new Date(d + 'T12:00:00Z').getUTCDay()
                    return <div key={d} style={{ gridColumn: String(di + 2), gridRow: '1' }} className={`cai-gh${d === today ? ' today' : ''}${wd >= 5 ? ' weekend' : ''}`}><span>{WD[wd]}</span><strong>{+d.substring(8)}</strong></div>
                })}
                {cells}
            </div>
        </div>
    )
}

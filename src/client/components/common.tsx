import React, { useEffect, useState, useCallback, useRef } from 'react'
import { Loader } from '@servicenow/react-components/Loader'
import { ContractError } from '../contract/client'

/* ---------- Routing ----------
 * Shell A (native Workspace): the route IS the Workspace route (/x/2326042/continuity-ai/<route>[/<sysId>]).
 * The left-rail entries are native chrome_toolbar items; ritm / profile / handover are tabbed record routes.
 * Navigation goes through the shell: history.pushState + popstate makes the Workspace router switch the main tab
 * or open a Workspace tab (verified on the instance). Shell B (UI page) keeps ?view=…&id=… query routing. */
export type View = 'home' | 'absences' | 'pending' | 'alerts' | 'employees' | 'absent' | 'ritm' | 'profile' | 'handover' | 'builder'
export type Route = { view: View; id: string }
const VIEWS: View[] = ['home', 'absences', 'pending', 'alerts', 'employees', 'absent', 'ritm', 'profile', 'handover', 'builder']
export const RECORD_VIEWS: View[] = ['ritm', 'profile', 'handover']
const PATH_RE = /\/continuity-ai\/([^/?#]+)(?:\/([^/?#]+))?/

export const inWorkspace = () => PATH_RE.test(window.location.pathname)

export function currentRoute(): Route {
    const m = window.location.pathname.match(PATH_RE)
    if (m) {
        const seg = m[1] === 'app' ? 'home' : m[1]
        return VIEWS.indexOf(seg as View) > -1 ? { view: seg as View, id: m[2] || '' } : { view: 'home', id: '' }
    }
    const p = new URLSearchParams(window.location.search)
    const v = (p.get('view') || 'home') as View
    return { view: VIEWS.indexOf(v) > -1 ? v : 'home', id: p.get('id') || '' }
}

export function navigate(view: View, id = '') {
    if (inWorkspace()) {
        const base = window.location.pathname.replace(/\/continuity-ai\/.*$/, '/continuity-ai/')
        window.history.pushState({}, '', base + (view === 'home' ? 'app' : view) + (id ? '/' + id : ''))
        window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
    } else {
        const p = new URLSearchParams()
        p.set('view', view)
        if (id) p.set('id', id)
        window.history.pushState({}, '', `${window.location.pathname}?${p.toString()}`)
        window.dispatchEvent(new Event('cai:navigate'))
    }
}
export const openProfile = (userId: string) => navigate('profile', userId)
export const openRitm = (ritmId: string) => navigate('ritm', ritmId)
export const openHandover = (taskId: string) => navigate('handover', taskId)

/* After every successful business action: every loaded region in every open tab refetches from the server */
export function notifyChanged() { window.dispatchEvent(new Event('cai:changed')) }

/* ---------- async loader with the shared states (Phase 05 §3.2) ---------- */
export type Load<T> = { data: T | null; error: number | null; loading: boolean; reload: () => void }
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): Load<T> {
    const [state, setState] = useState<{ data: T | null; error: number | null; loading: boolean }>({ data: null, error: null, loading: true })
    const [tick, setTick] = useState(0)
    useEffect(() => {
        let alive = true
        setState((s) => ({ ...s, loading: true }))
        fn().then(
            (data) => alive && setState({ data, error: null, loading: false }),
            (e: any) => alive && setState({ data: null, error: e instanceof ContractError ? e.status || 0 : e?.status || 0, loading: false })
        )
        return () => { alive = false }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...deps, tick])
    const reload = useCallback(() => setTick((t) => t + 1), [])
    useEffect(() => {
        window.addEventListener('cai:changed', reload)
        return () => window.removeEventListener('cai:changed', reload)
    }, [reload])
    return { ...state, reload }
}

export function StateBlock<T>({ load, empty, emptyText, children }: { load: Load<T>; empty?: (d: T) => boolean; emptyText?: string; children: (d: T) => React.ReactNode }) {
    if (load.loading && !load.data) return <div className="cai-state" role="status"><Loader label="טוען…" size="md" /></div>
    if (load.error === 403) return <div className="cai-state cai-state-denied" role="alert">אין הרשאה לצפות בנתונים אלה</div>
    if (load.error !== null || !load.data) {
        return (
            <div className="cai-state" role="alert">
                <strong>הנתונים אינם זמינים כרגע</strong>
                <div className="cai-muted">נסו לרענן את הדף בעוד מספר רגעים.</div>
            </div>
        )
    }
    if (empty && empty(load.data)) return <div className="cai-state">{emptyText || 'אין נתונים להצגה'}</div>
    return <>{children(load.data)}</>
}

export const NO_EVIDENCE = 'לא נמצא תיעוד מאומת'
export const ai = (s?: string) => (s && s.trim() ? s : NO_EVIDENCE)

export function fmtDate(d?: string) {
    if (!d) return ''
    const p = d.substring(0, 10).split('-')
    return p.length === 3 ? `${+p[2]}.${+p[1]}.${p[0]}` : d
}
export const period = (a?: string, b?: string) => `${fmtDate(a)} – ${fmtDate(b)}`
export const initials = (name: string) => (name || '').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join('')

/* ---------- small UI kit (own components, themed for light + dark inside the shadow root) ---------- */
export function Chips({ items, tone }: { items: string[]; tone?: 'positive' | 'warning' | 'neutral' }) {
    if (!items || !items.length) return null
    return <span className="cai-chips">{items.map((s) => <span key={s} className={`cai-chip ${tone || 'neutral'}`}>{s}</span>)}</span>
}

export function Pill({ tone, children }: { tone: string; children: React.ReactNode }) {
    return <span className={`cai-pill ${tone}`}>{children}</span>
}

export function LinkButton({ label, onClick, ariaLabel }: { label: string; onClick: () => void; ariaLabel?: string }) {
    return <button type="button" className="cai-link" aria-label={ariaLabel || label} onClick={onClick}>{label}</button>
}

export function Btn({ kind = 'secondary', disabled, onClick, children, ariaLabel }: { kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean; onClick: () => void; children: React.ReactNode; ariaLabel?: string }) {
    return <button type="button" className={`cai-btn ${kind}`} disabled={disabled} aria-label={ariaLabel} onClick={onClick}>{children}</button>
}

export function Avatar({ name }: { name: string }) {
    return <span className="cai-avatar" aria-hidden="true">{initials(name)}</span>
}

export function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
    return (
        <div className={`cai-field${wide ? ' wide' : ''}`}>
            <div className="cai-field-label">{label}</div>
            <div className="cai-field-box">{children === '' || children === null || children === undefined ? '—' : children}</div>
        </div>
    )
}

export function PageHead({ crumbs, kicker, title, subtitle, actions, badge }: {
    crumbs?: { label: string; onClick?: () => void }[]; kicker?: string; title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; badge?: React.ReactNode
}) {
    return (
        <header className="cai-page-head">
            <div className="cai-page-titles">
                {crumbs && crumbs.length > 0 && (
                    <nav className="cai-crumbs" aria-label="פירורי לחם">
                        {crumbs.map((c, i) => (
                            <span key={i}>{i > 0 && <span className="cai-crumb-sep"> › </span>}{c.onClick ? <button type="button" className="cai-crumb" onClick={c.onClick}>{c.label}</button> : <span className="cai-muted">{c.label}</span>}</span>
                        ))}
                    </nav>
                )}
                {kicker && <div className="cai-kicker">{kicker}</div>}
                <h1>{title}</h1>
                {subtitle && <div className="cai-muted">{subtitle}</div>}
            </div>
            <div className="cai-actions">{badge}{actions}</div>
        </header>
    )
}

/* Page = header + body (kept for the simple list pages) */
export function Page({ title, subtitle, children, actions, kicker, crumbs }: { title: string; subtitle?: string; children: React.ReactNode; actions?: React.ReactNode; kicker?: string; crumbs?: { label: string; onClick?: () => void }[] }) {
    return (
        <section className="cai-page" aria-label={title}>
            <PageHead title={title} subtitle={subtitle} actions={actions} kicker={kicker} crumbs={crumbs} />
            {children}
        </section>
    )
}

export function TabBar({ items, value, onChange, label }: { items: { id: string; label: string }[]; value: string; onChange: (id: string) => void; label: string }) {
    return (
        <div role="tablist" aria-label={label} className="cai-tabs">
            {items.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className={t.id === value ? 'active' : ''} onClick={() => onChange(t.id)}>{t.label}</button>
            ))}
        </div>
    )
}

/* Own modal (no platform now-modal): consistent theming, Esc / backdrop close, focus moves in and returns */
export function Modal({ title, kicker, subtitle, onClose, children, footer, size }: {
    title: string; kicker?: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; size?: 'md' | 'lg'
}) {
    const ref = useRef<HTMLDivElement>(null)
    const closeRef = useRef(onClose)
    closeRef.current = onClose
    useEffect(() => {
        const prev = document.activeElement as HTMLElement | null
        ref.current?.focus()
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
        window.addEventListener('keydown', k)
        return () => { window.removeEventListener('keydown', k); try { prev?.focus() } catch (x) { /* ignore */ } }
    }, [])
    return (
        <div className="cai-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
            <div className={`cai-modal ${size || 'lg'}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} dir="rtl" lang="he">
                <header className="cai-modal-head">
                    <div>
                        {kicker && <div className="cai-kicker">{kicker}</div>}
                        <h2>{title}</h2>
                        {subtitle && <div className="cai-muted">{subtitle}</div>}
                    </div>
                    <button type="button" className="cai-icon-btn" aria-label="סגירה" onClick={onClose}>×</button>
                </header>
                <div className="cai-modal-body">{children}</div>
                {footer && <footer className="cai-modal-foot">{footer}</footer>}
            </div>
        </div>
    )
}

export function AiBox({ title, summary, skills, note }: { title?: string; summary?: string; skills?: string[]; note?: string }) {
    return (
        <div className="cai-ai" aria-label="סיכום מקצועי">
            <div className="cai-ai-title">{title || 'תקציר המשימה'}</div>
            <div>{ai(summary)}</div>
            {skills && skills.length > 0 && <div><strong>כישורים נדרשים:</strong> {skills.join(' · ')}</div>}
            {note && <div className="cai-muted">{note}</div>}
        </div>
    )
}

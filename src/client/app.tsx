import React, { useEffect, useRef, useState } from 'react'
import { contract } from './contract/client'
import { currentRoute, inWorkspace, useLoad, Route, RECORD_VIEWS } from './components/common'
import Home from './views/Home'
import AbsenceList from './views/AbsenceList'
import Alerts from './views/Alerts'
import Employees from './views/Employees'
import AbsentEmployees from './views/AbsentEmployees'
import Profile from './views/Profile'
import RitmPage from './views/RitmPage'
import HandoverPage from './views/HandoverPage'
import ProjectBuilder from './views/ProjectBuilder'

/* Navigation is the Workspace's own left rail (chrome_toolbar) — this component renders page content only.
 * One instance per Workspace tab: the main tab follows the main routes; a record tab (ritm / profile / handover)
 * keeps the record it was opened with. When a tab becomes active again its content is re-fetched from the server. */
export default function App() {
    const first = useRef<Route>(currentRoute())
    const fixed = inWorkspace() && RECORD_VIEWS.indexOf(first.current.view) > -1
    const [route, setRoute] = useState<Route>(first.current)
    const [gen, setGen] = useState(0)
    const ctx = useLoad(() => contract.context(), [])

    useEffect(() => {
        let last = window.location.pathname + window.location.search
        const check = () => {
            const now = window.location.pathname + window.location.search
            if (now === last) return
            last = now
            const r = currentRoute()
            if (fixed) {
                if (r.view === first.current.view && r.id === first.current.id) setGen((g) => g + 1)
                return
            }
            if (!inWorkspace() || RECORD_VIEWS.indexOf(r.view) < 0) {
                setRoute(r)
                setGen((g) => g + 1)
                window.scrollTo(0, 0)
            }
        }
        window.addEventListener('popstate', check)
        window.addEventListener('cai:navigate', check)
        const t = window.setInterval(check, 300)
        return () => { window.removeEventListener('popstate', check); window.removeEventListener('cai:navigate', check); window.clearInterval(t) }
    }, [fixed])

    useEffect(() => { if (!inWorkspace()) document.title = 'Continuity AI' }, [])
    const c = ctx.data
    const { view, id } = route
    let body: React.ReactNode
    if (view === 'absences') body = <AbsenceList filter="all" />
    else if (view === 'pending') body = <AbsenceList filter="pending_replacements" />
    else if (view === 'alerts') body = <Alerts ctx={c} />
    else if (view === 'employees') body = <Employees ctx={c} />
    else if (view === 'absent') body = <AbsentEmployees />
    else if (view === 'profile') body = <Profile userId={id} ctx={c} />
    else if (view === 'ritm') body = <RitmPage id={id} />
    else if (view === 'builder') body = <ProjectBuilder />
    else if (view === 'handover') body = <HandoverPage taskId={id} me={c?.user.sys_id || ''} meName={c?.user.name || ''} />
    else body = <Home ctx={c} ctxError={ctx.error} />

    return (
        <div className="cai-shell" dir="rtl" lang="he">
            <main className="cai-main" key={view + ':' + id + ':' + gen}>{body}</main>
        </div>
    )
}

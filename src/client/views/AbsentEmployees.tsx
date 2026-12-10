import React from 'react'
import { contract } from '../contract/client'
import { Page, StateBlock, useLoad, period, openProfile, Pill, Avatar, navigate } from '../components/common'

/* Phase 05 §6.6 — C-04 (absence Time Cards only, D-1); opened from the Home card */
export default function AbsentEmployees() {
    const load = useLoad(() => contract.absentEmployees(), [])
    return (
        <Page kicker="Continuity AI" title="עובדים נעדרים" subtitle="היעדרויות מאושרות, נוכחיות ועתידיות"
            crumbs={[{ label: 'דף הבית', onClick: () => navigate('home') }, { label: 'עובדים נעדרים' }]}>
            <StateBlock load={load} empty={(d) => !d.length}>
                {(rows) => (
                    <div className="cai-table-card">
                        <table className="cai-table">
                            <thead><tr><th scope="col">עובד</th><th scope="col">צוות</th><th scope="col">תקופה</th><th scope="col">מצב</th></tr></thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.employee.sys_id + r.from} className="cai-row" tabIndex={0} onClick={() => openProfile(r.employee.sys_id)} onKeyDown={(e) => e.key === 'Enter' && openProfile(r.employee.sys_id)}>
                                        <td><span className="cai-person"><Avatar name={r.employee.name} /><span className="cai-link-text">{r.employee.name}</span></span></td>
                                        <td>{r.team.name}</td>
                                        <td>{period(r.from, r.to)}</td>
                                        <td><Pill tone={r.when === 'now' ? 'amber' : 'blue'}>{r.when === 'now' ? 'נעדר/ת כעת' : 'היעדרות עתידית'}</Pill></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </StateBlock>
        </Page>
    )
}

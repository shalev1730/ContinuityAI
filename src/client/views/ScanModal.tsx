import React, { useState } from 'react'
import { contract } from '../contract/client'
import type { ScanTask } from '../contract/types'
import { StateBlock, useLoad, Chips, ai, fmtDate, Modal, TabBar, Btn, NO_EVIDENCE } from '../components/common'

function TaskCards({ rows, empty }: { rows: ScanTask[]; empty: string }) {
    if (!rows.length) return <div className="cai-state">{empty}</div>
    return (
        <div className="cai-box-list">
            {rows.map((r) => (
                <article key={r.task.sys_id} className="cai-scan-card">
                    <h4>{r.task.number} · {r.task.short_description}</h4>
                    <div className="cai-muted">מצב: {r.task.state_label}{r.task.start ? ` · התחלה: ${fmtDate(r.task.start)}` : ''}</div>
                    <div className="cai-ai compact">{ai(r.explanation)}</div>
                    {r.required_skills.length > 0 && <div><span className="cai-muted">כישורים נדרשים: </span><Chips items={r.required_skills} /></div>}
                </article>
            ))}
        </div>
    )
}

/* Phase 06 §7 / references 13–14 — read-only: Agent 1 (scan_only, server side, writes nothing); 3 tabs; only "סגור" */
export default function ScanModal({ userId, name, onClose }: { userId: string; name: string; onClose: () => void }) {
    const [tab, setTab] = useState('current')
    const load = useLoad(() => contract.scan(userId), [userId])
    return (
        <Modal title={`סריקת משימות · ${name}`} subtitle="הסריקה אינה משנה נתונים" onClose={onClose} footer={<Btn onClick={onClose}>סגירה</Btn>}>
            <TabBar label="תוצאות הסריקה" value={tab} onChange={setTab} items={[{ id: 'current', label: 'עבודה נוכחית' }, { id: 'future', label: 'מעורבות עתידית' }, { id: 'deps', label: 'תלויות' }]} />
            <StateBlock load={load}>
                {(d) => tab === 'current' ? <TaskCards rows={d.current} empty="אין משימות נוכחיות." /> : tab === 'future' ? <TaskCards rows={d.future} empty="אין משימות עתידיות." /> : (
                    <div className="cai-box-list">
                        <div className="cai-info">{ai(d.dependencies.note)}</div>
                        {d.dependencies.rows.map((r, i) => <div key={i} className="cai-scan-card">{r.text}{r.related ? ` · ${r.related.label}` : ''}</div>)}
                    </div>
                )}
            </StateBlock>
        </Modal>
    )
}

// Data Contract types — Phase 05 §5 (C-01…C-07), Phase 06 §2 (C-08…C-16), Phase 14 §4.1 (C-17).
export type Ref = { sys_id: string; name: string }
export type Choice = { value: string; label: string }

// C-01
export type Context = { user: Ref; isDeptHead: boolean; isTeamLead: boolean; managedGroupIds: string[]; myTeamId: string; today: string }
// C-02
export type HomeCards = { pendingApproval: number | null; pendingReplacements: number | null; absentEmployees: number }
// C-03
export type AbsenceRow = { sys_id: string; number: string; employee: Ref; start_date: string; end_date: string; reason: Choice; status: Choice }
// C-04
export type AbsentEmployee = { employee: Ref; team: Ref; from: string; to: string; when: 'now' | 'future' }
// C-05
export type CapacityDay = { date: string; work: number; available: number; pct: number; hasAbsence: boolean }
// C-05 additive fields (board timeline): team tasks from Resource Plans, members' freeze / absence periods
export type BoardTask = { sys_id: string; number: string; short_description: string; state_label: string; start: string; end: string; planned_hours: number }
export type BoardMark = { user: Ref; type: 'absence' | 'freeze'; from: string; to: string }
export type Capacity = { month: string; teams: Array<{ group: Ref; totals: { work: number; available: number; pct: number }; days: CapacityDay[]; tasks?: BoardTask[]; marks?: BoardMark[] }> }
// C-06
export type EmployeeStatus = { user_sys_id: string; status: 'available' | 'absent_now' | 'absent_future'; from?: string; to?: string }
// C-07
export type Alert = {
    id: string; type: string; title: string; date: string
    task?: { sys_id: string; number: string; short_description: string }
    employee?: Ref; action: 'open_profile' | 'open_handover'
    /** HF-10: state of the latest approved decision for the work (new_task_absent only) */
    status?: string; note?: string
}

// Shared (Phase 06 §2)
export type TaskRef = { sys_id: string; number: string; short_description: string }
export type RitmItem = {
    item_id: string; task: TaskRef; required_hours: number; llm_summary: string; required_skills: string[]
    status: Choice & { reason?: string }; allocation: { user: Ref; hours: number }[]
}
export type Candidate = { user: Ref; available_hours: number; matched_skills: string[]; missing_skills: string[]; explanation: string; team?: string }
export type SummaryRow = { task: TaskRef; replacement: Ref; hours: number }
export type ActivityRow = { at: string; actor?: string; text: string }
export type ScanTask = { task: { sys_id: string; number: string; short_description: string; state_label: string; start?: string }; explanation: string; required_skills: string[] }
export type ScanDependency = { text: string; related?: { sys_id: string; label: string } }

// C-08
export type UiPhase = 'pending_approval' | 'replacement_review' | 'completed' | 'rejected' | 'other'
export type RitmView = {
    details: { number: string; employee: Ref; dept_head: Ref; reason: Choice; description?: string; start_date: string; end_date: string; status: Choice; source_label: string }
    uiPhase: UiPhase
    approval?: { approver: Ref; approver_role_label: string; canDecide: boolean }
    items?: RitmItem[]
    summary?: SummaryRow[]
    activity: ActivityRow[]
}
// C-09 / C-12
export type Decision = 'approve' | 'reject'
export type OkResult = { ok: boolean; message: string; errors?: string[] }
// C-10
export type ManualOption = Ref & { team?: string; in_team?: boolean; selectable?: boolean; available_hours?: number; matched_skills?: string[]; missing_skills?: string[] }
export type Candidates = { item: RitmItem; candidates: Candidate[]; manualOptions: ManualOption[] }
// C-11
export type AllocationRow = { user_sys_id: string; hours: number }
export type Validation = { valid: boolean; covered: number; required: number; remaining: number; errors: string[] }
// C-13
export type Handover = { isReplacement: boolean; llm_summary: string; done: string[]; todo: string[]; required_skills?: string[]; ewt: { hours: number; is_replacement: boolean }; v2?: HandoverV2 }

/* HF-09 — structured handover (C-13 v2) */
export type HoPerson = { sys_id: string; name: string }
export type HoAction = { text: string; status: 'done' | 'progress' | 'open' | 'issue' | 'blocker' | 'constraint' | 'info'; owner: HoPerson | null; author: HoPerson; at: string; kind: string; source: { table: string; sys_id: string } }
export type HoAnalysis = {
    v: number; generated_at: string; task_sys_id: string; absent_user: HoPerson | null
    overview: { number: string; short_description: string; group: string; start: string; end: string; state_label: string; business_goal: string; technical_goal: string; context: string; scope: string; technical: string; notes: string; description_rest: string }
    status: { state_label: string; latest: { text: string; author: HoPerson; at: string; kind: string } | null; counts: { done: number; progress: number; open: number; risks: number; notes: number } }
    actions: HoAction[]; absent_responsibility: HoAction[]; others_open: HoAction[]; unowned_open: HoAction[]; risks: HoAction[]
    order: { documented: boolean; note: string }; responsibility_note: string
    sources: { task: string[]; notes: number; authors: string[] }
}
export type HoTransfer = { decision_id: string; approved_by: string; approved_at: string; absent: HoPerson; hours: number; days: { date: string; hours: number }[]; co_replacements: string[]; via: 'request' | 'manual' }
export type HandoverV2 = {
    generated_at: string; generated_live: boolean; handover: HoAnalysis
    mine: { transfers: HoTransfer[]; moved_total: number; before_hours: number | null; current_hours: number; is_replacement_flag: boolean; cards: { week_start: string; days: { date: string; hours: number; moved: number }[] }[] }
    timeline: { sys_id: string; kind: string; text: string; at: string; author: HoPerson }[]
}
// C-14
export type ProfileActions = { canScan: boolean; canManualContinuty: boolean }
// C-15
export type Scan = { current: ScanTask[]; future: ScanTask[]; dependencies: { note: string; rows: ScanDependency[] } }
// C-16
export type ManualItems = { items: RitmItem[] }
// C-17
export type Analyze = { ok: boolean; degraded: boolean; message: string }

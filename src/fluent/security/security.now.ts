/**
 * Phase 02 — Role, ContinuityAccess, 9 ACLs, 4 Related Lists
 * Scope mapping (user decision, POC instance): x_2316178_contin_0 -> x_2326042_contin
 */
import { Role, Acl, ScriptInclude, Record, default_view } from '@servicenow/sdk/core'

/* ---------- §2 Role (exactly one) ---------- */
export const continuityUser = Role({
    name: 'x_2326042_contin.user',
    description:
        'Continuity AI user. Grants access to the application. The scope of the data the user sees is derived from department, team and profile data.',
    containsRoles: ['canvas_user'],
    elevatedPrivilege: false,
})

/* ---------- §3 Script Include ContinuityAccess ---------- */
ScriptInclude({
    $id: Now.ID['si_continuity_access'],
    name: 'ContinuityAccess',
    apiName: 'x_2326042_contin.ContinuityAccess',
    active: true,
    clientCallable: false,
    accessibleFrom: 'package_private',
    description: 'Access-scope answers for ACL scripts only (Phase 02).',
    script: Now.include('../../server/script-includes/ContinuityAccess.server.js'),
})

/* ---------- §4.1 Read ACLs (role + script) ---------- */
Acl({
    $id: Now.ID['acl_sk_r'],
    type: 'record',
    operation: 'read',
    table: 'x_2326042_contin_skill',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
    script: "answer = true;",
})
Acl({
    $id: Now.ID['acl_ep_r'],
    type: 'record',
    operation: 'read',
    table: 'x_2326042_contin_employee_profile',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
    script: "answer = new x_2326042_contin.ContinuityAccess().canSeeUser(current.getValue('employee'));",
})
Acl({
    $id: Now.ID['acl_pt_r'],
    type: 'record',
    operation: 'read',
    table: 'x_2326042_contin_project_task',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
    // HF-08: a NEW record has no group yet — a work manager must see the empty form to fill it (SEC-1 checks the saved values)
    script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canSeeGroup(current.getValue('assignment_group'));",
})
Acl({
    $id: Now.ID['acl_rp_r'],
    type: 'record',
    operation: 'read',
    table: 'x_2326042_contin_resource_plan',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
    script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canSeeGroup(current.getValue('assignment_group'));",
})
Acl({
    $id: Now.ID['acl_ewt_r'],
    type: 'record',
    operation: 'read',
    table: 'x_2326042_contin_employee_work_time',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
    script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canSeeGroup(current.resource_plan.assignment_group + '');",
})
Acl({
    $id: Now.ID['acl_tc_r'],
    type: 'record',
    operation: 'read',
    table: 'x_2326042_contin_time_card',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
    script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canSeeUser(current.getValue('user'));",
})
Acl({
    $id: Now.ID['acl_al_r'],
    type: 'record',
    operation: 'read',
    table: 'x_2326042_contin_action_log',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
    script: "answer = new x_2326042_contin.ContinuityAccess().canManageUser(current.getValue('target_user'));",
})

/* ---------- §4.2 Append-only protection (Action Log) ---------- */
Acl({
    $id: Now.ID['acl_al_w'],
    type: 'record',
    operation: 'write',
    table: 'x_2326042_contin_action_log',
    roles: [],
    adminOverrides: false,
    active: true,
    script: 'answer = false;',
})
Acl({
    $id: Now.ID['acl_al_d'],
    type: 'record',
    operation: 'delete',
    table: 'x_2326042_contin_action_log',
    roles: [],
    adminOverrides: false,
    active: true,
    script: 'answer = false;',
})

/* ---------- HF-08 (pre-freeze, approved spec update to §4.3) — business work management ----------
 * Department head: tasks / plans / EWT / work cards in the department's teams. Team lead: his team only.
 * Team member: read only (unchanged). Admin: unchanged. No delete rights are added; Action Log stays append-only.
 * ACLs decide on the STORED record; SEC-1 (ContinuityWorkGuard) checks the values being SAVED (create, re-assignment). */
ScriptInclude({
    $id: Now.ID['si_work_guard'],
    name: 'ContinuityWorkGuard',
    apiName: 'x_2326042_contin.ContinuityWorkGuard',
    active: true,
    clientCallable: false,
    accessibleFrom: 'package_private',
    description: 'HF-08: server-side scope guard for direct work management (SEC-1) and the engine marker.',
    script: Now.include('../../server/script-includes/ContinuityWorkGuard.server.js'),
})
const WM_CREATE = 'answer = new x_2326042_contin.ContinuityAccess().isWorkManager();'
Acl({ $id: Now.ID['acl_pt_c'], type: 'record', operation: 'create', table: 'x_2326042_contin_project_task', roles: [continuityUser], adminOverrides: true, active: true, script: WM_CREATE })
Acl({ $id: Now.ID['acl_rp_c'], type: 'record', operation: 'create', table: 'x_2326042_contin_resource_plan', roles: [continuityUser], adminOverrides: true, active: true, script: WM_CREATE })
Acl({ $id: Now.ID['acl_ewt_c'], type: 'record', operation: 'create', table: 'x_2326042_contin_employee_work_time', roles: [continuityUser], adminOverrides: true, active: true, script: WM_CREATE })
Acl({ $id: Now.ID['acl_tc_c'], type: 'record', operation: 'create', table: 'x_2326042_contin_time_card', roles: [continuityUser], adminOverrides: true, active: true, script: WM_CREATE })
Acl({ $id: Now.ID['acl_pt_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_project_task', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canManageGroup(current.getValue('assignment_group'));" })
Acl({ $id: Now.ID['acl_rp_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_resource_plan', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canManageGroup(current.getValue('assignment_group'));" })
Acl({ $id: Now.ID['acl_ewt_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_employee_work_time', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : (A.canManageGroup(current.resource_plan.assignment_group + '') && A.canManageUser(current.getValue('employee')));" })
Acl({ $id: Now.ID['acl_tc_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_time_card', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : (current.getValue('report_type') == 'work' && A.canManageUser(current.getValue('user')) && A.canManageGroup(current.employee_work_time.resource_plan.assignment_group + ''));" })
// The table extends task: the base task.short_description / description / state / work_notes / comments write ACLs require
// itil / task_editor. Table-specific field ACLs give the same rule as the record write ACL above (managers in scope only).
Acl({ $id: Now.ID['acl_pt_sd_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_project_task', field: 'short_description', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canManageGroup(current.getValue('assignment_group'));" })
Acl({ $id: Now.ID['acl_pt_desc_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_project_task', field: 'description', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canManageGroup(current.getValue('assignment_group'));" })
Acl({ $id: Now.ID['acl_pt_state_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_project_task', field: 'state', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canManageGroup(current.getValue('assignment_group'));" })
Acl({ $id: Now.ID['acl_pt_wn_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_project_task', field: 'work_notes', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canManageGroup(current.getValue('assignment_group'));" })
Acl({ $id: Now.ID['acl_pt_cm_w'], type: 'record', operation: 'write', table: 'x_2326042_contin_project_task', field: 'comments', roles: [continuityUser], adminOverrides: true, active: true, script: "var A = new x_2326042_contin.ContinuityAccess(); answer = current.isNewRecord() ? A.isWorkManager() : A.canManageGroup(current.getValue('assignment_group'));" })
// The replacement flag is written only by the approved execution engine (GlideRecord, no ACL) — read-only for business users
Acl({ $id: Now.ID['acl_ewt_isrep_write'], type: 'record', operation: 'write', table: 'x_2326042_contin_employee_work_time', field: 'is_replacement', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })
Acl({ $id: Now.ID['acl_ewt_isrep_create'], type: 'record', operation: 'create', table: 'x_2326042_contin_employee_work_time', field: 'is_replacement', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })
// computed fields (ROL-1 / ROL-2) stay read-only for business users on every channel, incl. the Table API
Acl({ $id: Now.ID['acl_ewt_planned_write'], type: 'record', operation: 'write', table: 'x_2326042_contin_employee_work_time', field: 'planned_hours', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })
Acl({ $id: Now.ID['acl_ewt_planned_create'], type: 'record', operation: 'create', table: 'x_2326042_contin_employee_work_time', field: 'planned_hours', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })
Acl({ $id: Now.ID['acl_rp_planned_write'], type: 'record', operation: 'write', table: 'x_2326042_contin_resource_plan', field: 'planned_hours', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })
Acl({ $id: Now.ID['acl_rp_planned_create'], type: 'record', operation: 'create', table: 'x_2326042_contin_resource_plan', field: 'planned_hours', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })
Acl({ $id: Now.ID['acl_rp_actual_write'], type: 'record', operation: 'write', table: 'x_2326042_contin_resource_plan', field: 'actual_hours', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })
Acl({ $id: Now.ID['acl_rp_actual_create'], type: 'record', operation: 'create', table: 'x_2326042_contin_resource_plan', field: 'actual_hours', roles: [], adminOverrides: true, active: true, script: 'answer = false;' })

/* ---------- §5 Related Lists (exactly 4) ---------- */

// RL-1: sys_user (Default view) -> Employee Profile. Entry added to the EXISTING global
// sys_user container; the sys_user form layout is otherwise untouched.
Record({
    $id: Now.ID['rl1_sys_user_profile_entry'],
    table: 'sys_ui_related_list_entry',
    data: {
        list_id: 'b243cbb9e7000300b16f20c343f6a958',
        related_list: 'x_2326042_contin_employee_profile.employee',
        position: 99,
    },
})

// RL-2: Employee Profile -> Time Card (defined relationship by field values)
export const relProfileTimeCards = Record({
    $id: Now.ID['rel_profile_time_cards'],
    table: 'sys_relationship',
    data: {
        name: 'Continuity – Profile Time Cards',
        basic_apply_to: 'x_2326042_contin_employee_profile',
        basic_query_from: 'x_2326042_contin_time_card',
        query_with: "current.addQuery('user', parent.getValue('employee'));",
    },
})
const rlProfile = Record({
    $id: Now.ID['rl_container_employee_profile'],
    table: 'sys_ui_related_list',
    data: { name: 'x_2326042_contin_employee_profile', view: default_view },
})
Record({
    $id: Now.ID['rl2_profile_time_cards_entry'],
    table: 'sys_ui_related_list_entry',
    data: { list_id: rlProfile, related_list: `REL:${relProfileTimeCards.$id}`, position: 0 },
})

// RL-3: Continuity Project Task -> Resource Plan
const rlTask = Record({
    $id: Now.ID['rl_container_project_task'],
    table: 'sys_ui_related_list',
    data: { name: 'x_2326042_contin_project_task', view: default_view },
})
Record({
    $id: Now.ID['rl3_task_resource_plan_entry'],
    table: 'sys_ui_related_list_entry',
    data: { list_id: rlTask, related_list: 'x_2326042_contin_resource_plan.project_task', position: 0 },
})

// RL-4: Resource Plan -> Employee Work Time
const rlPlan = Record({
    $id: Now.ID['rl_container_resource_plan'],
    table: 'sys_ui_related_list',
    data: { name: 'x_2326042_contin_resource_plan', view: default_view },
})
Record({
    $id: Now.ID['rl4_plan_ewt_entry'],
    table: 'sys_ui_related_list_entry',
    data: { list_id: rlPlan, related_list: 'x_2326042_contin_employee_work_time.resource_plan', position: 0 },
})

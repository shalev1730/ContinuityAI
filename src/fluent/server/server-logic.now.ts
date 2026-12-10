/**
 * Phase 10 — Script Includes, Business Rules (VAL-1…7, SYNC-1, ROL-1, ROL-2) and the Data Contract REST API.
 * Business Rules here only validate or recalculate fields. They never start, advance or close the absence process.
 */
import { ScriptInclude, BusinessRule, RestApi, Record } from '@servicenow/sdk/core'

/* ---------- Script Includes ---------- */
ScriptInclude({ $id: Now.ID['si_dates'], name: 'ContinuityDates', apiName: 'x_2326042_contin.ContinuityDates', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityDates.server.js') })
ScriptInclude({ $id: Now.ID['si_capacity'], name: 'ContinuityCapacity', apiName: 'x_2326042_contin.ContinuityCapacity', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityCapacity.server.js') })
ScriptInclude({ $id: Now.ID['si_status'], name: 'ContinuityStatus', apiName: 'x_2326042_contin.ContinuityStatus', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityStatus.server.js') })
ScriptInclude({ $id: Now.ID['si_store'], name: 'ContinuityStore', apiName: 'x_2326042_contin.ContinuityStore', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityStore.server.js') })
ScriptInclude({ $id: Now.ID['si_coverage'], name: 'ContinuityCoverage', apiName: 'x_2326042_contin.ContinuityCoverage', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityCoverage.server.js') })
ScriptInclude({ $id: Now.ID['si_execution'], name: 'ContinuityExecution', apiName: 'x_2326042_contin.ContinuityExecution', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityExecution.server.js') })
ScriptInclude({ $id: Now.ID['si_agent_tools'], name: 'ContinuityAgentTools', apiName: 'x_2326042_contin.ContinuityAgentTools', active: true, accessibleFrom: 'package_private', description: 'Phase 12 (simulated on the POC instance): deterministic Agents 1-3 with validators.', script: Now.include('../../server/script-includes/ContinuityAgentTools.server.js') })
ScriptInclude({ $id: Now.ID['si_agent_runner'], name: 'ContinuityAgentRunner', apiName: 'x_2326042_contin.ContinuityAgentRunner', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityAgentRunner.server.js') })
ScriptInclude({ $id: Now.ID['si_flow_support'], name: 'ContinuityFlowSupport', apiName: 'x_2326042_contin.ContinuityFlowSupport', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityFlowSupport.server.js') })
// TEST-ONLY (POC): fault injection switch for the Phase 11 §4.4 rollback test. Empty = off. Not needed for the hackathon build.
Record({
    $id: Now.ID['prop_test_fail_transfer'],
    table: 'sys_properties',
    data: {
        name: 'x_2326042_contin.test.fail_transfer',
        type: 'string',
        value: '',
        description: 'TEST ONLY — rollback test. "<item_id>#<replacement user sys_id>" makes only that transfer row fail after partial writes. Keep empty.',
    } as any,
})

// Phase 04 (updated) §5.1 — the ONLY client-callable Script Include; read-only lookup for the catalog form (Global)
ScriptInclude({
    $id: Now.ID['si_catalog_ajax'],
    name: 'ContinuityCatalogAjax',
    apiName: 'x_2326042_contin.ContinuityCatalogAjax',
    active: true,
    clientCallable: true,
    accessibleFrom: 'public',
    description: 'Phase 04: getDeptHead for the catalog item "בקשת היעדרות" (read-only).',
    script: `var ContinuityCatalogAjax = Class.create();
ContinuityCatalogAjax.prototype = Object.extendsObject(global.AbstractAjaxProcessor, {
    /* Returns {sys_id, name} of Employee Profile.department.dept_head of the given user, or {} */
    getDeptHead: function () {
        var userId = this.getParameter('sysparm_user');
        var out = {};
        if (!userId) return JSON.stringify(out);
        var p = new GlideRecord('x_2326042_contin_employee_profile');
        p.addQuery('employee', userId);
        p.setLimit(1);
        p.query();
        if (p.next() && p.department && p.department.dept_head) {
            out.sys_id = p.department.dept_head + '';
            out.name = p.department.dept_head.getDisplayValue();
        }
        return JSON.stringify(out);
    },
    type: 'ContinuityCatalogAjax'
});`,
})
ScriptInclude({ $id: Now.ID['si_contract'], name: 'ContinuityContract', apiName: 'x_2326042_contin.ContinuityContract', active: true, accessibleFrom: 'package_private', script: Now.include('../../server/script-includes/ContinuityContract.server.js') })

/* ---------- Business Rules ---------- */
BusinessRule({
    $id: Now.ID['br_val_1'], name: 'VAL-1 Time Card week start and hours', table: 'x_2326042_contin_time_card',
    when: 'before', action: ['insert', 'update'], order: 100, active: true,
    script: `(function executeRule(current, previous) {
    var D = new ContinuityDates();
    var ws = current.getValue('week_start');
    if (!ws || !D.isSunday(ws)) { gs.addErrorMessage('תחילת השבוע חייבת להיות יום ראשון'); current.setAbortAction(true); return; }
    for (var i = 0; i < 7; i++) {
        var v = current.getValue(D.DAYS[i]);
        if (v !== null && v !== '' && parseFloat(v) < 0) { gs.addErrorMessage('שעות ביום אינן יכולות להיות שליליות'); current.setAbortAction(true); return; }
    }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_val_2'], name: 'VAL-2 Work card requires matching EWT', table: 'x_2326042_contin_time_card',
    when: 'before', action: ['insert', 'update'], order: 110, active: true,
    script: `(function executeRule(current, previous) {
    if (current.getValue('report_type') != 'work') return;
    var ewtId = current.getValue('employee_work_time');
    var e = new GlideRecord('x_2326042_contin_employee_work_time');
    if (!ewtId || !e.get(ewtId)) { gs.addErrorMessage('כרטיס עבודה מחייב זמן עבודת עובד'); current.setAbortAction(true); return; }
    if (e.getValue('employee') != current.getValue('user')) { gs.addErrorMessage('העובד בכרטיס אינו תואם לזמן העבודה'); current.setAbortAction(true); return; }
    if (current.getValue('task') != String(e.resource_plan.project_task)) { gs.addErrorMessage('המשימה בכרטיס אינה תואמת לתוכנית המשאבים'); current.setAbortAction(true); return; }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_val_3'], name: 'VAL-3 Max daily hours 0-8', table: 'x_2326042_contin_employee_profile',
    when: 'before', action: ['insert', 'update'], order: 100, active: true,
    script: `(function executeRule(current, previous) {
    var v = current.getValue('max_daily_hours');
    if (v === null || v === '') return;
    var n = parseFloat(v);
    if (isNaN(n) || n < 0 || n > 8) { gs.addErrorMessage('יש להזין ערך בין 0 ל-8 שעות'); current.setAbortAction(true); }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_val_4'], name: 'VAL-4 Project task dates and project manager', table: 'x_2326042_contin_project_task',
    when: 'before', action: ['insert', 'update'], order: 100, active: true,
    script: `(function executeRule(current, previous) {
    var s = current.getValue('planned_start'), e = current.getValue('planned_end');
    if (s && e && e < s) { gs.addErrorMessage('תאריך הסיום אינו יכול להיות לפני תאריך ההתחלה'); current.setAbortAction(true); return; }
    var g = current.getValue('assignment_group');
    current.setValue('project_manager', g ? (String(current.assignment_group.manager) || '') : '');
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_val_5'], name: 'VAL-5 Resource plan copies task fields', table: 'x_2326042_contin_resource_plan',
    when: 'before', action: ['insert', 'update'], order: 100, active: true,
    script: `(function executeRule(current, previous) {
    var t = current.project_task.getRefRecord();
    if (!t || !t.isValidRecord()) return;
    current.setValue('assignment_group', t.getValue('assignment_group'));
    current.setValue('start_date', t.getValue('planned_start'));
    current.setValue('end_date', t.getValue('planned_end'));
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_val_6'], name: 'VAL-6 EWT employee must be a team member', table: 'x_2326042_contin_employee_work_time',
    when: 'before', action: ['insert', 'update'], order: 100, active: true,
    script: `(function executeRule(current, previous) {
    if (current.getValue('is_replacement') == '1') return;
    var u = current.getValue('employee'), grp = String(current.resource_plan.assignment_group);
    if (!u) return;
    var m = new GlideRecord('sys_user_grmember');
    m.addQuery('group', grp);
    m.addQuery('user', u);
    m.addQuery('user.active', true);
    m.setLimit(1);
    m.query();
    if (!m.hasNext()) { gs.addErrorMessage('ללא סימון "מחליף" ניתן לבחור רק עובד פעיל מצוות המשימה'); current.setAbortAction(true); }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_val_7'], name: 'VAL-7 Action Log is append-only', table: 'x_2326042_contin_action_log',
    when: 'before', action: ['update', 'delete'], order: 100, active: true,
    script: `(function executeRule(current, previous) {
    gs.addErrorMessage('יומן הפעולות אינו ניתן לשינוי');
    current.setAbortAction(true);
})(current, previous);`,
})

/* Pre-freeze (Codex finding on _transferRow setLimit(1)): the engine finds "the" EWT of an employee on a plan and "the" work
 * card of an EWT in a week. With direct business editing (HF-08) a duplicate could be created by hand, so the logical keys
 * are enforced here — checked only when the key is set or changed; existing records are never touched. */
BusinessRule({
    $id: Now.ID['br_val_8'], name: 'VAL-8 One EWT per employee per resource plan', table: 'x_2326042_contin_employee_work_time',
    when: 'before', action: ['insert', 'update'], order: 120, active: true,
    condition: "current.operation() == 'insert' || current.resource_plan.changes() || current.employee.changes()",
    script: `(function executeRule(current, previous) {
    var g = new GlideRecord('x_2326042_contin_employee_work_time');
    g.addQuery('resource_plan', current.getValue('resource_plan'));
    g.addQuery('employee', current.getValue('employee'));
    g.addQuery('sys_id', '!=', current.getUniqueValue());
    g.setLimit(1);
    g.query();
    if (g.hasNext()) { gs.addErrorMessage('לעובד כבר קיים זמן עבודה בתוכנית המשאבים הזו. יש לעדכן את הרשומה הקיימת'); current.setAbortAction(true); }
})(current, previous);`,
})

/* VAL-10 — an EWT's employee / resource plan are fixed once Time Cards point to it: VAL-2 ties every work card to the EWT's
 * employee and task, so re-pointing the EWT would leave cards of another person / task under it (ROL-1 would credit them to
 * the new employee). Applies to everyone (admin included); move the cards (VAL-2 checked) or create a new EWT instead. */
BusinessRule({
    $id: Now.ID['br_val_10'], name: 'VAL-10 EWT employee and plan are fixed once time cards exist', table: 'x_2326042_contin_employee_work_time',
    when: 'before', action: ['update'], order: 115, active: true,
    condition: "current.employee.changes() || current.resource_plan.changes()",
    script: `(function executeRule(current, previous) {
    var c = new GlideRecord('x_2326042_contin_time_card');
    c.addQuery('employee_work_time', current.getUniqueValue());
    c.setLimit(1);
    c.query();
    if (c.hasNext()) { gs.addErrorMessage('לא ניתן להחליף עובד או תוכנית משאבים בזמן עבודה שיש לו כרטיסי שעות. יש ליצור זמן עבודה חדש ולהעביר אליו את הכרטיסים'); current.setAbortAction(true); }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_val_9'], name: 'VAL-9 One work card per EWT per week', table: 'x_2326042_contin_time_card',
    when: 'before', action: ['insert', 'update'], order: 120, active: true,
    condition: "current.report_type == 'work' && (current.operation() == 'insert' || current.employee_work_time.changes() || current.week_start.changes() || current.report_type.changes())",
    script: `(function executeRule(current, previous) {
    var g = new GlideRecord('x_2326042_contin_time_card');
    g.addQuery('employee_work_time', current.getValue('employee_work_time'));
    g.addQuery('week_start', current.getValue('week_start'));
    g.addQuery('report_type', 'work');
    g.addQuery('sys_id', '!=', current.getUniqueValue());
    g.setLimit(1);
    g.query();
    if (g.hasNext()) { gs.addErrorMessage('כבר קיים כרטיס עבודה לזמן העבודה הזה בשבוע זה. יש לעדכן את הכרטיס הקיים'); current.setAbortAction(true); }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_sync_1'], name: 'SYNC-1 Project task to resource plan', table: 'x_2326042_contin_project_task',
    when: 'after', action: ['update'], order: 200, active: true,
    condition: "current.assignment_group.changes() || current.planned_start.changes() || current.planned_end.changes()",
    script: `(function executeRule(current, previous) {
    var rp = new GlideRecord('x_2326042_contin_resource_plan');
    rp.addQuery('project_task', current.getUniqueValue());
    rp.query();
    while (rp.next()) {
        rp.setValue('assignment_group', current.getValue('assignment_group'));
        rp.setValue('start_date', current.getValue('planned_start'));
        rp.setValue('end_date', current.getValue('planned_end'));
        rp.update();
    }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_rol_1'], name: 'ROL-1 EWT planned hours from work cards', table: 'x_2326042_contin_time_card',
    when: 'after', action: ['insert', 'update', 'delete'], order: 200, active: true,
    script: `(function executeRule(current, previous) {
    var days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    var ids = {};
    if (current.getValue('employee_work_time')) ids[current.getValue('employee_work_time')] = true;
    if (previous && previous.getValue('employee_work_time')) ids[previous.getValue('employee_work_time')] = true;
    for (var id in ids) {
        var sum = 0, ga = new GlideAggregate('x_2326042_contin_time_card');
        ga.addQuery('employee_work_time', id);
        ga.addQuery('report_type', 'work');
        for (var i = 0; i < 7; i++) ga.addAggregate('SUM', days[i]);
        ga.setGroup(false);
        ga.query();
        if (ga.next()) for (var j = 0; j < 7; j++) sum += parseFloat(ga.getAggregate('SUM', days[j]) || '0');
        var e = new GlideRecord('x_2326042_contin_employee_work_time');
        if (e.get(id) && parseFloat(e.getValue('planned_hours') || '0') != sum) { e.setValue('planned_hours', sum); e.update(); }
    }
})(current, previous);`,
})

BusinessRule({
    $id: Now.ID['br_rol_2'], name: 'ROL-2 Resource plan hours from EWTs', table: 'x_2326042_contin_employee_work_time',
    when: 'after', action: ['insert', 'update', 'delete'], order: 200, active: true,
    script: `(function executeRule(current, previous) {
    var ids = {};
    if (current.getValue('resource_plan')) ids[current.getValue('resource_plan')] = true;
    if (previous && previous.getValue('resource_plan')) ids[previous.getValue('resource_plan')] = true;
    for (var id in ids) {
        var p = 0, a = 0, n = 0, e = new GlideRecord('x_2326042_contin_employee_work_time');
        e.addQuery('resource_plan', id);
        e.query();
        while (e.next()) { n++; p += parseFloat(e.getValue('planned_hours') || '0'); a += parseFloat(e.getValue('actual_hours') || '0'); }
        var rp = new GlideRecord('x_2326042_contin_resource_plan');
        if (!rp.get(id)) continue;
        rp.setValue('planned_hours', n ? p : '');
        rp.setValue('actual_hours', n ? a : '');
        rp.setWorkflow(false);
        rp.update();
    }
})(current, previous);`,
})

/* ---------- HF-07 — automatic Resource Plan (one per Project Task; VAL-5 copies group and dates; unique index = 1:1) ---------- */
BusinessRule({
    $id: Now.ID['br_auto_rp'], name: 'AUTO-RP Create resource plan for a new project task', table: 'x_2326042_contin_project_task',
    when: 'after', action: ['insert'], order: 300, active: true,
    script: `(function executeRule(current, previous) {
    var rp = new GlideRecord('x_2326042_contin_resource_plan');
    rp.addQuery('project_task', current.getUniqueValue());
    rp.setLimit(1);
    rp.query();
    if (rp.hasNext()) return; // already created (e.g. by a script that creates its own plan) - never a second one
    rp = new GlideRecord('x_2326042_contin_resource_plan');
    rp.initialize();
    rp.setValue('project_task', current.getUniqueValue());
    if (!rp.insert()) {
        gs.addErrorMessage('המשימה נשמרה, אך תוכנית המשאבים לא נוצרה. יש ליצור אותה ידנית מהרשימה "תוכנית משאבים" או לפנות למנהל המערכת.');
        gs.error('Continuity HF-07: resource plan was NOT created for ' + current.getValue('number') + ' (' + current.getUniqueValue() + ')');
    }
})(current, previous);`,
})

/* ---------- HF-08 — SEC-1 server-side scope guard for direct work management (after the VAL rules) ---------- */
const SEC1 = `(function executeRule(current, previous) {
    var msg = new ContinuityWorkGuard().check(current.getTableName(), current, previous);
    if (msg) { gs.addErrorMessage(msg); current.setAbortAction(true); }
})(current, previous);`
BusinessRule({ $id: Now.ID['br_sec1_pt'], name: 'SEC-1 Work management scope guard (project task)', table: 'x_2326042_contin_project_task', when: 'before', action: ['insert', 'update'], order: 150, active: true, script: SEC1 })
BusinessRule({ $id: Now.ID['br_sec1_rp'], name: 'SEC-1 Work management scope guard (resource plan)', table: 'x_2326042_contin_resource_plan', when: 'before', action: ['insert', 'update'], order: 150, active: true, script: SEC1 })
BusinessRule({ $id: Now.ID['br_sec1_ewt'], name: 'SEC-1 Work management scope guard (employee work time)', table: 'x_2326042_contin_employee_work_time', when: 'before', action: ['insert', 'update'], order: 150, active: true, script: SEC1 })
BusinessRule({ $id: Now.ID['br_sec1_tc'], name: 'SEC-1 Work management scope guard (time card)', table: 'x_2326042_contin_time_card', when: 'before', action: ['insert', 'update'], order: 150, active: true, script: SEC1 })

/* ---------- Data Contract (Scripted REST API) ---------- */
RestApi({
    $id: Now.ID['api_contract'],
    name: 'Continuity Contract',
    serviceId: 'continuity',
    consumes: 'application/json',
    produces: 'application/json',
    routes: [
        { $id: Now.ID['c01'], name: 'C-01 context', method: 'GET', path: '/v1/context', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c01', request, response); })(request, response);" },
        { $id: Now.ID['c02'], name: 'C-02 home cards', method: 'GET', path: '/v1/home/cards', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c02', request, response); })(request, response);" },
        { $id: Now.ID['c03'], name: 'C-03 absences', method: 'GET', path: '/v1/absences', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c03', request, response); })(request, response);" },
        { $id: Now.ID['c04'], name: 'C-04 absent employees', method: 'GET', path: '/v1/absent-employees', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c04', request, response); })(request, response);" },
        { $id: Now.ID['c05'], name: 'C-05 capacity', method: 'GET', path: '/v1/capacity', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c05', request, response); })(request, response);" },
        { $id: Now.ID['c06'], name: 'C-06 employee status', method: 'GET', path: '/v1/employee-status', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c06', request, response); })(request, response);" },
        { $id: Now.ID['c07'], name: 'C-07 alerts', method: 'GET', path: '/v1/alerts', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c07', request, response); })(request, response);" },
        { $id: Now.ID['c08'], name: 'C-08 ritm', method: 'GET', path: '/v1/ritm/{sys_id}', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c08', request, response); })(request, response);" },
        { $id: Now.ID['c09'], name: 'C-09 ritm approval', method: 'POST', path: '/v1/ritm/{sys_id}/approval', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c09', request, response); })(request, response);" },
        { $id: Now.ID['c10'], name: 'C-10 item candidates', method: 'GET', path: '/v1/items/{item_id}/candidates', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c10', request, response); })(request, response);" },
        { $id: Now.ID['c11'], name: 'C-11 allocation validate', method: 'POST', path: '/v1/items/{item_id}/allocation/validate', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c11', request, response); })(request, response);" },
        { $id: Now.ID['c12'], name: 'C-12 allocation approve', method: 'POST', path: '/v1/items/{item_id}/allocation', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c12', request, response); })(request, response);" },
        { $id: Now.ID['c13'], name: 'C-13 handover', method: 'GET', path: '/v1/handover/{task_sys_id}', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c13', request, response); })(request, response);" },
        { $id: Now.ID['c14'], name: 'C-14 profile actions', method: 'GET', path: '/v1/profile/{user_sys_id}/actions', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c14', request, response); })(request, response);" },
        { $id: Now.ID['c15'], name: 'C-15 scan', method: 'GET', path: '/v1/scan/{user_sys_id}', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c15', request, response); })(request, response);" },
        { $id: Now.ID['c16'], name: 'C-16 manual items', method: 'GET', path: '/v1/manual/{user_sys_id}/items', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c16', request, response); })(request, response);" },
        { $id: Now.ID['c17'], name: 'C-17 manual analyze', method: 'POST', path: '/v1/manual/{user_sys_id}/items/{item_id}/analyze', authentication: true, script: "(function process(request, response) { new x_2326042_contin.ContinuityContract().run('c17', request, response); })(request, response);" },
    ],
})

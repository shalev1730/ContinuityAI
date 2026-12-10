/**
 * Phase 04 Part B — form client scripts (UX only, never security; server validation is Phase 10).
 * All UI Type = All.
 */
import { ClientScript } from '@servicenow/sdk/core'

/* CS-PT-1 — Project Manager from Assignment Group */
ClientScript({
    $id: Now.ID['cs_pt_1'],
    name: 'CS-PT-1 Project manager from assignment group',
    table: 'x_2326042_contin_project_task',
    type: 'onChange',
    field: 'assignment_group',
    uiType: 'all',
    global: true,
    active: true,
    script: `function onChange(control, oldValue, newValue, isLoading) {
    if (isLoading) return;
    if (!newValue) {
        g_form.clearValue('project_manager');
        return;
    }
    g_form.getReference('assignment_group', function (grp) {
        if (grp && grp.manager) {
            g_form.setValue('project_manager', grp.manager);
        } else {
            g_form.clearValue('project_manager');
        }
    });
}`,
})

/* CS-EP-1 — Daily Hours Ceiling (UX only; does not block saving) */
ClientScript({
    $id: Now.ID['cs_ep_1'],
    name: 'CS-EP-1 Daily hours ceiling message',
    table: 'x_2326042_contin_employee_profile',
    type: 'onChange',
    field: 'max_daily_hours',
    uiType: 'all',
    global: true,
    active: true,
    script: `function onChange(control, oldValue, newValue, isLoading) {
    g_form.hideFieldMsg('max_daily_hours', true);
    if (isLoading || newValue === '') return;
    var v = parseFloat(newValue);
    if (isNaN(v) || v < 0 || v > 8) {
        g_form.showFieldMsg('max_daily_hours', 'יש להזין ערך בין 0 ל-8 שעות', 'error');
    }
}`,
})

/* CS-EP-2 — Daily Hours Ceiling, block save (Phase 04 updated §5.3) */
ClientScript({
    $id: Now.ID['cs_ep_2'],
    name: 'CS-EP-2 Daily hours ceiling block save',
    table: 'x_2326042_contin_employee_profile',
    type: 'onSubmit',
    uiType: 'all',
    global: true,
    active: true,
    script: `function onSubmit() {
    var raw = g_form.getValue('max_daily_hours');
    if (raw === '') return true;
    var v = parseFloat(raw);
    if (isNaN(v) || v < 0 || v > 8) {
        g_form.showFieldMsg('max_daily_hours', 'יש להזין ערך בין 0 ל-8 שעות', 'error');
        return false;
    }
    return true;
}`,
})

/* CS-EWT-2 — Clear Employee when the Resource Plan changes (Phase 04 updated §5.4) */
ClientScript({
    $id: Now.ID['cs_ewt_2'],
    name: 'CS-EWT-2 Clear employee when resource plan changes',
    table: 'x_2326042_contin_employee_work_time',
    type: 'onChange',
    field: 'resource_plan',
    uiType: 'all',
    global: true,
    active: true,
    script: `function onChange(control, oldValue, newValue, isLoading) {
    if (isLoading) return;
    if (g_form.getValue('is_replacement') !== 'true' && g_form.getValue('employee')) {
        g_form.clearValue('employee');
        g_form.showFieldMsg('employee', 'תוכנית המשאבים השתנתה; יש לבחור עובד מצוות המשימה', 'info');
    }
}`,
})

/* CS-EWT-1 — Clear Employee When Replacement Is Unchecked */
ClientScript({
    $id: Now.ID['cs_ewt_1'],
    name: 'CS-EWT-1 Clear employee when replacement unchecked',
    table: 'x_2326042_contin_employee_work_time',
    type: 'onChange',
    field: 'is_replacement',
    uiType: 'all',
    global: true,
    active: true,
    script: `function onChange(control, oldValue, newValue, isLoading) {
    if (isLoading) return;
    if (newValue === 'false' && g_form.getValue('employee')) {
        g_form.clearValue('employee');
        g_form.showFieldMsg('employee', 'ללא סימון "מחליף" ניתן לבחור רק עובד מצוות המשימה', 'info');
    }
}`,
})

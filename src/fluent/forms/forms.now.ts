/**
 * Default form views for the 7 tables (needed so the Phase 04 form client scripts can run and be tested).
 * Layout only — no business logic.
 */
import { Form, default_view } from '@servicenow/sdk/core'


Form({
    table: 'x_2326042_contin_skill',
    view: default_view,
    sections: [{ caption: 'מיומנות', content: [{ layout: 'one-column', elements: [{ field: 'name', type: 'table_field' }, { field: 'active', type: 'table_field' }] }] }],
})

Form({
    table: 'x_2326042_contin_employee_profile',
    view: default_view,
    sections: [
        {
            caption: 'פרופיל עובד',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'employee', type: 'table_field' }, { field: 'department', type: 'table_field' }, { field: 'team', type: 'table_field' }, { field: 'professional_role', type: 'table_field' }],
                    rightElements: [{ field: 'available', type: 'table_field' }, { field: 'max_daily_hours', type: 'table_field' }, { field: 'skills', type: 'table_field' }],
                },
            ],
        },
        {
            caption: 'ימי עבודה',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'work_sunday', type: 'table_field' }, { field: 'work_monday', type: 'table_field' }, { field: 'work_tuesday', type: 'table_field' }, { field: 'work_wednesday', type: 'table_field' }],
                    rightElements: [{ field: 'work_thursday', type: 'table_field' }, { field: 'work_friday', type: 'table_field' }, { field: 'work_saturday', type: 'table_field' }],
                },
            ],
        },
    ],
})

Form({
    table: 'x_2326042_contin_project_task',
    view: default_view,
    sections: [
        {
            caption: 'משימת פרויקט',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'number', type: 'table_field' }, { field: 'short_description', type: 'table_field' }, { field: 'state', type: 'table_field' }],
                    rightElements: [{ field: 'assignment_group', type: 'table_field' }, { field: 'project_manager', type: 'table_field' }, { field: 'planned_start', type: 'table_field' }, { field: 'planned_end', type: 'table_field' }],
                },
                { layout: 'one-column', elements: [{ field: 'description', type: 'table_field' }] },
            ],
        },
    ],
})

Form({
    table: 'x_2326042_contin_resource_plan',
    view: default_view,
    sections: [
        {
            caption: 'תוכנית משאבים',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'project_task', type: 'table_field' }, { field: 'assignment_group', type: 'table_field' }, { field: 'start_date', type: 'table_field' }, { field: 'end_date', type: 'table_field' }],
                    rightElements: [{ field: 'planned_hours', type: 'table_field' }, { field: 'actual_hours', type: 'table_field' }],
                },
            ],
        },
    ],
})

Form({
    table: 'x_2326042_contin_employee_work_time',
    view: default_view,
    sections: [
        {
            caption: 'זמן עבודת עובד',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'resource_plan', type: 'table_field' }, { field: 'is_replacement', type: 'table_field' }, { field: 'employee', type: 'table_field' }],
                    rightElements: [{ field: 'planned_hours', type: 'table_field' }, { field: 'actual_hours', type: 'table_field' }],
                },
            ],
        },
    ],
})

Form({
    table: 'x_2326042_contin_time_card',
    view: default_view,
    sections: [
        {
            caption: 'כרטיס שעות שבועי',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'user', type: 'table_field' }, { field: 'report_type', type: 'table_field' }, { field: 'task', type: 'table_field' }, { field: 'employee_work_time', type: 'table_field' }, { field: 'week_start', type: 'table_field' }],
                    rightElements: [{ field: 'sunday', type: 'table_field' }, { field: 'monday', type: 'table_field' }, { field: 'tuesday', type: 'table_field' }, { field: 'wednesday', type: 'table_field' }, { field: 'thursday', type: 'table_field' }, { field: 'friday', type: 'table_field' }, { field: 'saturday', type: 'table_field' }],
                },
            ],
        },
    ],
})

Form({
    table: 'x_2326042_contin_action_log',
    view: default_view,
    sections: [
        {
            caption: 'יומן פעולות',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'run_id', type: 'table_field' }, { field: 'absence_ritm', type: 'table_field' }, { field: 'action_type', type: 'table_field' }, { field: 'outcome', type: 'table_field' }, { field: 'source_table', type: 'table_field' }, { field: 'source_sys_id', type: 'table_field' }, { field: 'target_user', type: 'table_field' }],
                    rightElements: [{ field: 'approved_by', type: 'table_field' }, { field: 'approved_at', type: 'table_field' }, { field: 'approved_selection_signature', type: 'table_field' }, { field: 'executed_by', type: 'table_field' }, { field: 'executed_at', type: 'table_field' }, { field: 'idempotency_key', type: 'table_field' }],
                },
                { layout: 'one-column', elements: [{ field: 'error', type: 'table_field' }, { field: 'before_snapshot', type: 'table_field' }, { field: 'after_snapshot', type: 'table_field' }] },
            ],
        },
    ],
})

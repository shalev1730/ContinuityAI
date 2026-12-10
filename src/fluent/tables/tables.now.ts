/**
 * Phase 01 — Custom Tables & Field Dictionary
 * Source of truth: context/data_model_tables.docx (T) + phases/phase_01_custom_tables.md
 * Exactly 7 tables, 58 custom fields (2 + 14 + 3 + 6 + 5 + 12 + 16).
 */
import {
    Table,
    StringColumn,
    BooleanColumn,
    ReferenceColumn,
    ListColumn,
    DecimalColumn,
    DateColumn,
    DateTimeColumn,
    ChoiceColumn,
} from '@servicenow/sdk/core'

/* ---------- 2. Skill (2 fields) ---------- */
export const x_2326042_contin_skill = Table({
    name: 'x_2326042_contin_skill',
    label: [{ label: 'Skill', language: 'en' }, { label: 'מיומנות', language: 'he' }],
    display: 'name',
    allowWebServiceAccess: true,
    schema: {
        name: StringColumn({ label: 'שם מיומנות', maxLength: 100, mandatory: true, unique: true }),
        active: BooleanColumn({ label: 'פעיל', default: 'true' }),
    },
})

/* ---------- 3. Employee Profile (14 fields) ---------- */
export const x_2326042_contin_employee_profile = Table({
    name: 'x_2326042_contin_employee_profile',
    label: [{ label: 'Employee Profile', language: 'en' }, { label: 'פרופיל עובד', language: 'he' }],
    display: 'employee',
    allowWebServiceAccess: true,
    schema: {
        employee: ReferenceColumn({ label: 'עובד', referenceTable: 'sys_user', mandatory: true, unique: true }),
        department: ReferenceColumn({ label: 'מחלקה', referenceTable: 'cmn_department' }),
        team: ReferenceColumn({ label: 'צוות', referenceTable: 'sys_user_group' }),
        professional_role: StringColumn({ label: 'תפקיד מקצועי', maxLength: 100 }),
        skills: ListColumn({ label: 'מיומנויות', referenceTable: 'x_2326042_contin_skill' }),
        available: BooleanColumn({ label: 'זמינות כללית', default: 'true' }),
        max_daily_hours: DecimalColumn({ label: 'מקסימום שעות יומיות', default: '8' }),
        work_sunday: BooleanColumn({ label: 'עובד ביום ראשון', default: 'true' }),
        work_monday: BooleanColumn({ label: 'עובד ביום שני', default: 'true' }),
        work_tuesday: BooleanColumn({ label: 'עובד ביום שלישי', default: 'true' }),
        work_wednesday: BooleanColumn({ label: 'עובד ביום רביעי', default: 'true' }),
        work_thursday: BooleanColumn({ label: 'עובד ביום חמישי', default: 'true' }),
        work_friday: BooleanColumn({ label: 'עובד ביום שישי', default: 'false' }),
        work_saturday: BooleanColumn({ label: 'עובד ביום שבת', default: 'false' }),
    },
    // Phase 01 §3: explicit unique index on employee (the dictionary flag alone did not create the DB constraint)
    index: [{ name: 'x_2326042_contin_employee_profile_employee_u', element: 'employee', unique: true }],
})

/* ---------- 4. Continuity Project Task (3 fields, extends task) ---------- */
export const x_2326042_contin_project_task = Table({
    name: 'x_2326042_contin_project_task',
    label: [{ label: 'Continuity Project Task', language: 'en' }, { label: 'משימת פרויקט המשכיות', language: 'he' }],
    extends: 'task',
    allowWebServiceAccess: true,
    // Counter starts above the seed numbers (PRJTASK001245–001251) so new tasks never collide with them
    autoNumber: { prefix: 'PRJTASK', number: 2000, numberOfDigits: 6 },
    schema: {
        project_manager: ReferenceColumn({ label: 'מנהל פרויקט', referenceTable: 'sys_user' }),
        planned_start: DateColumn({ label: 'תאריך התחלה מתוכנן' }),
        planned_end: DateColumn({ label: 'תאריך סיום מתוכנן' }),
    },
})

/* ---------- 5. Resource Plan (6 fields) ---------- */
export const x_2326042_contin_resource_plan = Table({
    name: 'x_2326042_contin_resource_plan',
    label: [{ label: 'Resource Plan', language: 'en' }, { label: 'תוכנית משאבים', language: 'he' }],
    display: 'project_task',
    allowWebServiceAccess: true,
    schema: {
        project_task: ReferenceColumn({
            label: 'משימת פרויקט',
            referenceTable: 'x_2326042_contin_project_task',
            mandatory: true,
            unique: true,
        }),
        assignment_group: ReferenceColumn({ label: 'קבוצת ביצוע', referenceTable: 'sys_user_group' }),
        start_date: DateColumn({ label: 'תאריך התחלה' }),
        end_date: DateColumn({ label: 'תאריך סיום' }),
        planned_hours: DecimalColumn({ label: 'שעות מתוכננות', readOnly: true }),
        actual_hours: DecimalColumn({ label: 'שעות בפועל', readOnly: true }),
    },
    // Phase 01 AC 7: the dictionary unique flag alone did not reject duplicates (same issue as employee_profile.employee)
    index: [{ name: 'x_2326042_contin_resource_plan_project_task_u', element: 'project_task', unique: true }],
})

/* ---------- 6. Employee Work Time (5 fields) ---------- */
export const x_2326042_contin_employee_work_time = Table({
    name: 'x_2326042_contin_employee_work_time',
    label: [{ label: 'Employee Work Time', language: 'en' }, { label: 'זמן עבודת עובד', language: 'he' }],
    display: 'employee',
    allowWebServiceAccess: true,
    schema: {
        resource_plan: ReferenceColumn({
            label: 'תוכנית משאבים',
            referenceTable: 'x_2326042_contin_resource_plan',
            mandatory: true,
        }),
        // Phase 04 RQ-EWT-1 (UX only; server enforcement is Phase 10 VAL-6).
        // ',m2m' added to the spec expression: without it this instance ignores the group sub-condition
        // (121 users instead of the 6 plan-group members — evidence/16_p04_ref_qualifier.txt).
        employee: ReferenceColumn({
            label: 'עובד',
            referenceTable: 'sys_user',
            useReferenceQualifier: 'advanced',
            referenceQual:
                "javascript: String(current.is_replacement) == 'true' ? 'active=true' : 'active=true^RLQUERYsys_user_grmember.user,>=1,m2m^group=' + current.resource_plan.assignment_group + '^ENDRLQUERY'",
            attributes: { ref_qual_elements: 'is_replacement;resource_plan' },
        }),
        is_replacement: BooleanColumn({ label: 'האם מחליף', default: 'false' }),
        planned_hours: DecimalColumn({ label: 'שעות מתוכננות', readOnly: true }),
        actual_hours: DecimalColumn({ label: 'שעות בפועל' }),
    },
})

/* ---------- 7. Time Card (12 fields) ---------- */
export const x_2326042_contin_time_card = Table({
    name: 'x_2326042_contin_time_card',
    label: [{ label: 'Time Card', language: 'en' }, { label: 'כרטיס שעות שבועי', language: 'he' }],
    allowWebServiceAccess: true,
    schema: {
        user: ReferenceColumn({ label: 'עובד', referenceTable: 'sys_user', mandatory: true }),
        task: ReferenceColumn({ label: 'משימה', referenceTable: 'task' }),
        employee_work_time: ReferenceColumn({
            label: 'זמן עבודת עובד',
            referenceTable: 'x_2326042_contin_employee_work_time',
        }),
        week_start: DateColumn({ label: 'תחילת שבוע', mandatory: true }),
        sunday: DecimalColumn({ label: 'ראשון', default: '0' }),
        monday: DecimalColumn({ label: 'שני', default: '0' }),
        tuesday: DecimalColumn({ label: 'שלישי', default: '0' }),
        wednesday: DecimalColumn({ label: 'רביעי', default: '0' }),
        thursday: DecimalColumn({ label: 'חמישי', default: '0' }),
        friday: DecimalColumn({ label: 'שישי', default: '0' }),
        saturday: DecimalColumn({ label: 'שבת', default: '0' }),
        report_type: ChoiceColumn({
            label: 'סוג דיווח',
            maxLength: 40,
            mandatory: true,
            dropdown: 'dropdown_without_none',
            choices: {
                work: { label: 'עבודה', sequence: 10 },
                freeze: { label: 'הקפאה', sequence: 20 },
                absence: { label: 'היעדרות', sequence: 30 },
            },
        }),
    },
})

/* ---------- 8. Action Log (16 fields) ---------- */
export const x_2326042_contin_action_log = Table({
    name: 'x_2326042_contin_action_log',
    label: [{ label: 'Action Log', language: 'en' }, { label: 'יומן פעולות', language: 'he' }],
    display: 'run_id',
    allowWebServiceAccess: true,
    schema: {
        run_id: StringColumn({ label: 'מזהה ריצה', maxLength: 100, mandatory: true }),
        absence_ritm: ReferenceColumn({ label: 'בקשת היעדרות', referenceTable: 'sc_req_item' }),
        source_table: StringColumn({ label: 'טבלת מקור', maxLength: 80 }),
        source_sys_id: StringColumn({ label: 'מזהה רשומת מקור', maxLength: 32 }),
        action_type: StringColumn({ label: 'סוג פעולה', maxLength: 80 }),
        target_user: ReferenceColumn({ label: 'עובד יעד', referenceTable: 'sys_user' }),
        approved_by: ReferenceColumn({ label: 'אושר על ידי', referenceTable: 'sys_user' }),
        approved_at: DateTimeColumn({ label: 'זמן אישור' }),
        approved_selection_signature: StringColumn({ label: 'חתימת בחירה', maxLength: 500 }),
        executed_by: ReferenceColumn({ label: 'בוצע על ידי', referenceTable: 'sys_user' }),
        executed_at: DateTimeColumn({ label: 'זמן ביצוע' }),
        outcome: ChoiceColumn({
            label: 'תוצאה',
            maxLength: 40,
            choices: {
                success: { label: 'הצלחה', sequence: 10 },
                blocked: { label: 'חסום', sequence: 20 },
                failed: { label: 'נכשל', sequence: 30 },
            },
        }),
        error: StringColumn({ label: 'שגיאה', maxLength: 65000 }),
        before_snapshot: StringColumn({ label: 'מצב לפני', maxLength: 65000 }),
        after_snapshot: StringColumn({ label: 'מצב אחרי', maxLength: 65000 }),
        idempotency_key: StringColumn({ label: 'מפתח אידמפוטנטיות', maxLength: 200, unique: true }),
    },
})

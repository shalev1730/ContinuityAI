var TARGET_DATE = ''; // '' = run date. Competition: '2026-12-16' (set in Phase 09 / Phase 15)
/* Continuity AI – SEED-02 App Data (scoped background script: Scripts - Background, scope x_2326042_contin)
 * Source: docs/seed_data_bundle.md (copied value by value). Rules: docs/phase_03_seed_and_reset.md
 * Embedded CSV row counts (header excluded):
 *   01_skills.csv = 9 | 02_profiles.csv = 11 | 03_project_tasks.csv = 6
 *   04_resource_plans.csv = 6 | 05_work_assignments.csv = 7 | 06_weekly_cards.csv = 16
 * Idempotent (find-or-create / update). All writes use setWorkflow(false). Run after SEED-01.
 * NOT a Fix Script (rule 16). Edit ONLY the first line.
 */
var SKILLS = [
  { skill_name: 'API', fixture_basis: 'employee profile' },
  { skill_name: 'CSS', fixture_basis: 'employee profile' },
  { skill_name: 'HTML', fixture_basis: 'employee profile' },
  { skill_name: 'JavaScript', fixture_basis: 'employee profile' },
  { skill_name: 'Management', fixture_basis: 'employee profile' },
  { skill_name: 'Python', fixture_basis: 'employee profile' },
  { skill_name: 'SQL', fixture_basis: 'employee profile' },
  { skill_name: 'Security', fixture_basis: 'task requirement only; verify catalog identity' },
  { skill_name: 'Selenium', fixture_basis: 'employee profile' }
];
/* Round 4 (R4-15, approved 2026-12-09): skills added to or, daniel, lior, itzik, shira, omri, sivan — the same values applied on
 * the instance by R4-SKILLS-01 (add-only). Source update only; SEED-02 was NOT re-run. */
var PROFILES = [
  { employee_alias: 'maya', employee_display: 'מאיה לוי', team_alias: 'DEV', professional_role: 'מנהלת מחלקה', skill_names: 'Management; API', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'or', employee_display: 'אור שלו', team_alias: 'DEV', professional_role: 'ראש צוות', skill_names: 'JavaScript; Python; Management', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'daniel', employee_display: 'דניאל אלון', team_alias: 'DEV', professional_role: 'מפתח', skill_names: 'JavaScript; Python; HTML; CSS; Security', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'lior', employee_display: 'ליאור כהן', team_alias: 'DEV', professional_role: 'מפתח', skill_names: 'JavaScript; HTML; API; CSS; Security', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'itzik', employee_display: 'איציק מור', team_alias: 'DEV', professional_role: 'מפתח', skill_names: 'JavaScript; CSS; SQL; HTML', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'shira', employee_display: 'שירה בן דוד', team_alias: 'DEV', professional_role: 'מפתחת', skill_names: 'Python; HTML; API; Security', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'noa', employee_display: 'נועה בר', team_alias: 'QA', professional_role: 'בודקת', skill_names: 'SQL; Selenium; API', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'omri', employee_display: 'עמרי כהן', team_alias: 'QA', professional_role: 'בודק', skill_names: 'API; SQL; Selenium', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'tamar', employee_display: 'תמר גפן', team_alias: 'QA', professional_role: 'בודקת', skill_names: 'Selenium; HTML', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'yair', employee_display: 'יאיר רון', team_alias: 'Integration', professional_role: 'מהנדס שילוב', skill_names: 'API; Python; SQL', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' },
  { employee_alias: 'sivan', employee_display: 'סיוון ברק', team_alias: 'Integration', professional_role: 'מהנדסת', skill_names: 'Python; JavaScript; API', department_display: 'SOW', available: 'true', max_daily_hours: '8', work_sunday: 'true', work_monday: 'true', work_tuesday: 'true', work_wednesday: 'true', work_thursday: 'true', work_friday: 'false', work_saturday: 'false' }
];
var TASKS = [
  { task_alias: 'PRJTASK001247', short_description: 'פיתוח ממשק משתמש', description: 'פיתוח מסך ניהול משתמשים וקליטת הרשאות במערכת הפנימית.', state_display: 'In Progress', assignment_group_alias: 'DEV', planned_start: '2026-11-22', planned_end: '2026-12-02' },
  { task_alias: 'PRJTASK001245', short_description: 'בדיקות API', description: 'בדיקות קריאות REST API למנגנון האימות ולתיעוד חריגות.', state_display: 'In Progress', assignment_group_alias: 'DEV', planned_start: '2026-11-23', planned_end: '2026-12-04' },
  { task_alias: 'PRJTASK001248', short_description: 'השלמת חיבור API', description: 'להשלים את החיבור בין שירות הממשק וה־API ולוודא תגובות תקינות.', state_display: 'Open', assignment_group_alias: 'DEV', planned_start: '2026-11-29', planned_end: '2026-12-03' },
  { task_alias: 'PRJTASK001249', short_description: 'בדיקת הרשאות עתידית', description: 'שלב עתידי בתהליך פיתוח המסך שדורש אישור בדיקות והרשאות.', state_display: 'Open', assignment_group_alias: 'DEV', planned_start: '2026-12-01', planned_end: '2026-12-05' },
  { task_alias: 'PRJTASK001250', short_description: 'בדיקות מערכת QA', description: 'ביצוע בדיקות מערכת לשחרור גרסה והכנת דוח כיסוי.', state_display: 'In Progress', assignment_group_alias: 'QA', planned_start: '2026-11-23', planned_end: '2026-12-03' },
  { task_alias: 'PRJTASK001251', short_description: 'ממשק אינטגרציה', description: 'הכנת שירות ממשקי לאינטגרציה ארגונית.', state_display: 'In Progress', assignment_group_alias: 'Integration', planned_start: '2026-11-29', planned_end: '2026-12-08' }
];
var PLANS = [
  { plan_alias: 'RP001247', project_task_alias: 'PRJTASK001247', assignment_group_alias: 'DEV', start_date: '2026-11-22', end_date: '2026-12-02' },
  { plan_alias: 'RP001245', project_task_alias: 'PRJTASK001245', assignment_group_alias: 'DEV', start_date: '2026-11-23', end_date: '2026-12-04' },
  { plan_alias: 'RP001248', project_task_alias: 'PRJTASK001248', assignment_group_alias: 'DEV', start_date: '2026-11-29', end_date: '2026-12-03' },
  { plan_alias: 'RP001249', project_task_alias: 'PRJTASK001249', assignment_group_alias: 'DEV', start_date: '2026-12-01', end_date: '2026-12-05' },
  { plan_alias: 'RP001250', project_task_alias: 'PRJTASK001250', assignment_group_alias: 'QA', start_date: '2026-11-23', end_date: '2026-12-03' },
  { plan_alias: 'RP001251', project_task_alias: 'PRJTASK001251', assignment_group_alias: 'Integration', start_date: '2026-11-29', end_date: '2026-12-08' }
];
var ASSIGNMENTS = [
  { resource_plan_alias: 'RP001247', project_task_alias: 'PRJTASK001247', employee_alias: 'lior', is_replacement: 'false' },
  { resource_plan_alias: 'RP001247', project_task_alias: 'PRJTASK001247', employee_alias: 'daniel', is_replacement: 'false' },
  { resource_plan_alias: 'RP001248', project_task_alias: 'PRJTASK001248', employee_alias: 'itzik', is_replacement: 'true' },
  { resource_plan_alias: 'RP001245', project_task_alias: 'PRJTASK001245', employee_alias: 'daniel', is_replacement: 'false' },
  { resource_plan_alias: 'RP001250', project_task_alias: 'PRJTASK001250', employee_alias: 'noa', is_replacement: 'false' },
  { resource_plan_alias: 'RP001250', project_task_alias: 'PRJTASK001250', employee_alias: 'omri', is_replacement: 'false' },
  { resource_plan_alias: 'RP001251', project_task_alias: 'PRJTASK001251', employee_alias: 'yair', is_replacement: 'false' }
];
var CARDS = [
  { user_alias: 'lior', task_or_request_alias: 'PRJTASK001247', report_type: 'work', week_start: '2026-11-22', sunday: '4', monday: '4', tuesday: '4', wednesday: '4', thursday: '4', friday: '', saturday: '', reconciliation_note: 'requires verified target user, task and EWT' },
  { user_alias: 'daniel', task_or_request_alias: 'PRJTASK001247', report_type: 'work', week_start: '2026-11-22', sunday: '1', monday: '3', tuesday: '', wednesday: '', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified target user, task and EWT' },
  { user_alias: 'daniel', task_or_request_alias: 'PRJTASK001245', report_type: 'work', week_start: '2026-11-22', sunday: '2', monday: '2', tuesday: '2', wednesday: '2', thursday: '', friday: '', saturday: '', reconciliation_note: 'HOLD: date before task/plan start' },
  { user_alias: 'itzik', task_or_request_alias: 'PRJTASK001248', report_type: 'work', week_start: '2026-11-29', sunday: '2', monday: '2', tuesday: '', wednesday: '', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified target user, task and EWT' },
  { user_alias: 'noa', task_or_request_alias: 'PRJTASK001250', report_type: 'work', week_start: '2026-11-22', sunday: '3', monday: '3', tuesday: '3', wednesday: '3', thursday: '', friday: '', saturday: '', reconciliation_note: 'HOLD: date before task/plan start' },
  { user_alias: 'omri', task_or_request_alias: 'PRJTASK001250', report_type: 'work', week_start: '2026-11-22', sunday: '2', monday: '2', tuesday: '2', wednesday: '2', thursday: '', friday: '', saturday: '', reconciliation_note: 'HOLD: date before task/plan start' },
  { user_alias: 'yair', task_or_request_alias: 'PRJTASK001251', report_type: 'work', week_start: '2026-11-29', sunday: '6', monday: '6', tuesday: '3', wednesday: '3', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified target user, task and EWT' },
  { user_alias: 'yair', task_or_request_alias: 'PRJTASK001251', report_type: 'work', week_start: '2026-12-06', sunday: '6', monday: '', tuesday: '', wednesday: '', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified target user, task and EWT' },
  { user_alias: 'daniel', task_or_request_alias: 'RITM001028', report_type: 'freeze', week_start: '2026-11-22', sunday: '', monday: '', tuesday: '', wednesday: '', thursday: '8', friday: '', saturday: '', reconciliation_note: 'requires verified approved RITM and comparison to Flow-generated cards' },
  { user_alias: 'daniel', task_or_request_alias: 'RITM001028', report_type: 'freeze', week_start: '2026-11-29', sunday: '8', monday: '8', tuesday: '8', wednesday: '8', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified approved RITM and comparison to Flow-generated cards' },
  { user_alias: 'noa', task_or_request_alias: 'RITM001025', report_type: 'freeze', week_start: '2026-11-22', sunday: '', monday: '', tuesday: '', wednesday: '', thursday: '8', friday: '', saturday: '', reconciliation_note: 'requires verified approved RITM and comparison to Flow-generated cards' },
  { user_alias: 'noa', task_or_request_alias: 'RITM001025', report_type: 'freeze', week_start: '2026-11-29', sunday: '8', monday: '8', tuesday: '', wednesday: '', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified approved RITM and comparison to Flow-generated cards' },
  { user_alias: 'shira', task_or_request_alias: 'RITM001019', report_type: 'absence', week_start: '2026-11-22', sunday: '', monday: '', tuesday: '', wednesday: '8', thursday: '8', friday: '', saturday: '', reconciliation_note: 'requires verified approved RITM and comparison to Flow-generated cards' },
  { user_alias: 'shira', task_or_request_alias: 'RITM001019', report_type: 'absence', week_start: '2026-11-29', sunday: '8', monday: '', tuesday: '', wednesday: '', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified approved RITM and comparison to Flow-generated cards' },
  { user_alias: 'tamar', task_or_request_alias: 'RITM001021', report_type: 'absence', week_start: '2026-11-29', sunday: '8', monday: '8', tuesday: '8', wednesday: '', thursday: '', friday: '', saturday: '', reconciliation_note: 'requires verified approved RITM and comparison to Flow-generated cards' },
  { user_alias: 'yair', task_or_request_alias: 'RITM001022', report_type: 'absence', week_start: '2026-12-06', sunday: '', monday: '8', tuesday: '8', wednesday: '', thursday: '', friday: '', saturday: '', reconciliation_note: 'HOLD: RITM missing from requests fixture' }
];
// Section 4.5 scenario table (base periods from docs/phase_03_seed_and_reset.md)
var SCENARIO = [
  ['1', 'cai.shira', '2026-11-25', '2026-11-29', 'completed'],
  ['2', 'cai.tamar', '2026-11-29', '2026-12-01', 'completed'],
  ['3', 'cai.omri', '2026-12-07', '2026-12-09', 'pending approval'],
  ['4', 'cai.noa', '2026-11-26', '2026-11-30', 'replacement review'],
  ['5', 'cai.daniel', '2026-11-26', '2026-12-02', 'replacement review'],
  ['L', 'cai.yair', '2026-12-07', '2026-12-08', 'live demo (Phase 16)']
];

var P = 'x_2326042_contin_';
var BASE = '2026-11-26';
var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
var STATE = { 'Open': '1', 'In Progress': '2' };
var CNT = {};
var OUT = [];

function out(s) { OUT.push(s); }
function ms(d) { var p = d.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
function z(n) { return (n < 10 ? '0' : '') + n; }
function iso(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + z(d.getUTCMonth() + 1) + '-' + z(d.getUTCDate()); }
function addDays(d, n) { return iso(ms(d) + n * 86400000); }
function dmy(d) { var p = d.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(ms(s)) === s; }
function isSunday(d) { return new Date(ms(d)).getUTCDay() === 0; }
function norm(v) {
  if (v === null || v === undefined) return '';
  v = String(v);
  if (v === 'true') return '1';
  if (v === 'false') return '0';
  if (v !== '' && !isNaN(v)) return String(parseFloat(v));
  return v;
}
function rowText(r) { var a = []; for (var k in r) a.push(k + '=' + r[k]); return a.join(', '); }

// find-or-create / update by natural key; counts per counter name
function upsert(cntName, table, key, vals) {
  var c = CNT[cntName] || (CNT[cntName] = { created: 0, updated: 0, unchanged: 0 });
  var gr = new GlideRecord(P + table);
  for (var k in key) gr.addQuery(k, key[k]);
  gr.query();
  if (gr.next()) {
    if (gr.hasNext()) out('WARN duplicate natural key in ' + table + ': ' + JSON.stringify(key));
    var changed = false;
    for (var f in vals) {
      if (norm(gr.getValue(f)) !== norm(vals[f])) { gr.setValue(f, vals[f]); changed = true; }
    }
    if (changed) { gr.setWorkflow(false); gr.update(); c.updated++; } else { c.unchanged++; }
    return gr.getUniqueValue();
  }
  gr.initialize();
  for (var k2 in key) gr.setValue(k2, key[k2]);
  for (var f2 in vals) gr.setValue(f2, vals[f2]);
  gr.setWorkflow(false);
  var id = gr.insert();
  c.created++;
  return id;
}

function main() {
  var i, j, r, err = [];
  // ---- Preconditions (no writes before this block passes) ----
  if (TARGET_DATE !== '' && !validDate(TARGET_DATE)) err.push('TARGET_DATE is not a valid YYYY-MM-DD date: ' + TARGET_DATE);
  var U = {}, G = {}, DEP = '', skillNames = {}, profileByAlias = {}, taskByAlias = {}, planByTask = {}, planByAlias = {};
  for (i = 0; i < SKILLS.length; i++) skillNames[SKILLS[i].skill_name] = true;
  for (i = 0; i < PROFILES.length; i++) {
    r = PROFILES[i]; profileByAlias[r.employee_alias] = r;
    var u = new GlideRecord('sys_user');
    if (u.get('user_name', 'cai.' + r.employee_alias)) U[r.employee_alias] = u.getUniqueValue();
    else err.push('missing user cai.' + r.employee_alias);
    var sn = r.skill_names.split(';');
    for (j = 0; j < sn.length; j++) if (!skillNames[sn[j].trim()]) err.push('unknown skill "' + sn[j].trim() + '" for ' + r.employee_alias);
    G[r.team_alias] = null;
  }
  for (i = 0; i < TASKS.length; i++) {
    r = TASKS[i]; taskByAlias[r.task_alias] = r; G[r.assignment_group_alias] = null;
    if (!STATE[r.state_display]) err.push('unknown state "' + r.state_display + '" for ' + r.task_alias);
  }
  for (i = 0; i < PLANS.length; i++) {
    r = PLANS[i]; planByAlias[r.plan_alias] = r; planByTask[r.project_task_alias] = r.plan_alias;
    if (!taskByAlias[r.project_task_alias]) err.push('plan ' + r.plan_alias + ' references unknown task ' + r.project_task_alias);
  }
  for (i = 0; i < ASSIGNMENTS.length; i++) {
    r = ASSIGNMENTS[i];
    if (!planByAlias[r.resource_plan_alias]) err.push('assignment references unknown plan ' + r.resource_plan_alias);
    if (!profileByAlias[r.employee_alias]) err.push('assignment references unknown employee ' + r.employee_alias);
  }
  for (var t in G) {
    var g = new GlideRecord('sys_user_group');
    if (g.get('name', t)) G[t] = { id: g.getUniqueValue(), manager: g.getValue('manager') || '' };
    else err.push('missing team ' + t);
  }
  var depName = PROFILES[0].department_display;
  for (i = 1; i < PROFILES.length; i++) if (PROFILES[i].department_display !== depName) err.push('more than one department value in 02_profiles.csv');
  var dg = new GlideRecord('cmn_department');
  if (dg.get('name', depName)) DEP = dg.getUniqueValue(); else err.push('missing department ' + depName);
  if (err.length) { gs.error('SEED-02 ABORT (no records written): ' + err.join(' | ')); return; }

  // ---- Step 0: shift D (section 4.4) ----
  var T = TARGET_DATE || new GlideDate().getValue();
  var D = 7 * Math.round((ms(T) - ms(BASE)) / 86400000 / 7);
  D = D || 0;
  out('T=' + T + (TARGET_DATE ? ' (TARGET_DATE)' : ' (run date)') + ' | B=' + BASE + ' | D=' + D + ' days | anchor day B+D=' + addDays(BASE, D));

  // ---- Step 1: Skill (active not written: no CSV column) ----
  var SK = {};
  for (i = 0; i < SKILLS.length; i++) SK[SKILLS[i].skill_name] = upsert('skill', 'skill', { name: SKILLS[i].skill_name }, {});

  // ---- Step 2: Employee Profile ----
  for (i = 0; i < PROFILES.length; i++) {
    r = PROFILES[i];
    var ids = [], names = r.skill_names.split(';');
    for (j = 0; j < names.length; j++) ids.push(SK[names[j].trim()]);
    var pv = { department: DEP, team: G[r.team_alias].id, professional_role: r.professional_role, skills: ids.join(','), available: r.available, max_daily_hours: r.max_daily_hours };
    for (j = 0; j < DAYS.length; j++) pv['work_' + DAYS[j]] = r['work_' + DAYS[j]];
    upsert('employee_profile', 'employee_profile', { employee: U[r.employee_alias] }, pv);
  }

  // ---- Step 3: Project Task ----
  var TK = {}, noManager = [];
  for (i = 0; i < TASKS.length; i++) {
    r = TASKS[i];
    var grp = G[r.assignment_group_alias];
    if (!grp.manager) noManager.push(r.task_alias + ' (' + r.assignment_group_alias + ')');
    TK[r.task_alias] = {
      group: grp.id, start: addDays(r.planned_start, D), end: addDays(r.planned_end, D),
      id: upsert('project_task', 'project_task', { number: r.task_alias }, {
        short_description: r.short_description, description: r.description, assignment_group: grp.id,
        planned_start: addDays(r.planned_start, D), planned_end: addDays(r.planned_end, D),
        project_manager: grp.manager, state: STATE[r.state_display]
      })
    };
  }

  // ---- Step 4: Resource Plan ----
  var RP = {};
  for (i = 0; i < PLANS.length; i++) {
    r = PLANS[i];
    var tk = TK[r.project_task_alias], src = taskByAlias[r.project_task_alias];
    if (r.start_date !== src.planned_start || r.end_date !== src.planned_end) out('WARN ' + r.plan_alias + ': CSV plan dates differ from task dates; task dates used (section 4.2)');
    RP[r.plan_alias] = { id: upsert('resource_plan', 'resource_plan', { project_task: tk.id }, { assignment_group: tk.group, start_date: tk.start, end_date: tk.end }), task: r.project_task_alias, ewts: [] };
  }

  // ---- Step 5: Employee Work Time (actual_hours not written: no CSV column) ----
  var EW = {}, EWL = [];
  for (i = 0; i < ASSIGNMENTS.length; i++) {
    r = ASSIGNMENTS[i];
    var ewId = upsert('employee_work_time', 'employee_work_time', { resource_plan: RP[r.resource_plan_alias].id, employee: U[r.employee_alias] }, { is_replacement: r.is_replacement });
    var e = { id: ewId, plan: r.resource_plan_alias, task: r.project_task_alias, alias: r.employee_alias, sum: 0 };
    EW[r.resource_plan_alias + '|' + r.employee_alias] = e; EWL.push(e); RP[r.resource_plan_alias].ewts.push(e);
  }

  // ---- Step 6: Time Card (work only, rule 4 applied) ----
  var skipped = [], zeroed = [], loaded = 0, rawByTask = {};
  for (i = 0; i < CARDS.length; i++) {
    r = CARDS[i];
    var hold = r.reconciliation_note.indexOf('HOLD') === 0;
    if (r.report_type !== 'work') { skipped.push('06_weekly_cards.csv row ' + (i + 1) + ' [' + rowText(r) + '] reason: freeze/absence deferred to portal scenario' + (hold ? ' (also HOLD)' : '')); continue; }
    if (!isSunday(r.week_start)) { skipped.push('06_weekly_cards.csv row ' + (i + 1) + ' [' + rowText(r) + '] reason: not Sunday'); continue; }
    var ew = EW[planByTask[r.task_or_request_alias] + '|' + r.user_alias];
    if (!ew || !TK[r.task_or_request_alias]) { skipped.push('06_weekly_cards.csv row ' + (i + 1) + ' [' + rowText(r) + '] reason: no EWT'); continue; }
    var src2 = taskByAlias[r.task_or_request_alias];
    var cv = { task: TK[r.task_or_request_alias].id }, sum = 0, raw = 0;
    for (j = 0; j < DAYS.length; j++) {
      var h = r[DAYS[j]] === '' ? 0 : parseFloat(r[DAYS[j]]);
      raw += h;
      var dayDate = addDays(r.week_start, j);
      if (hold && dayDate < src2.planned_start && h !== 0) {
        zeroed.push('06_weekly_cards.csv row ' + (i + 1) + ' ' + r.user_alias + ' / ' + r.task_or_request_alias + ' / ' + DAYS[j] + ' ' + dayDate + ' (shifted ' + addDays(dayDate, D) + '): ' + h + ' -> 0, reason: before planned_start ' + src2.planned_start + ' (shifted ' + addDays(src2.planned_start, D) + ')');
        h = 0;
      }
      cv[DAYS[j]] = h; sum += h;
    }
    rawByTask[r.task_or_request_alias] = (rawByTask[r.task_or_request_alias] || 0) + raw;
    upsert('time_card', 'time_card', { user: U[r.user_alias], employee_work_time: ew.id, week_start: addDays(r.week_start, D), report_type: 'work' }, cv);
    ew.sum += sum; loaded++;
  }

  // ---- Step 7: Calculated hours (section 4.3) ----
  var ewLines = [];
  for (i = 0; i < EWL.length; i++) {
    upsert('hours EWT (step 7)', 'employee_work_time', { sys_id: EWL[i].id }, { planned_hours: EWL[i].sum });
    ewLines.push(EWL[i].plan + ' / ' + EWL[i].task + ' / cai.' + EWL[i].alias + ': planned_hours=' + EWL[i].sum);
  }
  var rpLines = [];
  for (var pa in RP) {
    var rp = RP[pa], tot = '', parts = [];
    if (rp.ewts.length) { tot = 0; for (j = 0; j < rp.ewts.length; j++) { tot += rp.ewts[j].sum; parts.push(rp.ewts[j].alias + ' ' + rp.ewts[j].sum); } }
    upsert('hours RP (step 7)', 'resource_plan', { sys_id: rp.id }, { planned_hours: tot, actual_hours: '' });
    rpLines.push(pa + ' / ' + rp.task + ': planned_hours=' + (tot === '' ? 'empty (no EWT)' : tot + ' (' + parts.join(' + ') + ')') +
      (rawByTask[rp.task] !== undefined && rawByTask[rp.task] !== tot ? ' | CSV raw total ' + rawByTask[rp.task] + ' -> lower because of HOLD rule 4 (OI-03-2)' : ''));
  }

  // stale-card check (records from an earlier run with another D)
  var ewIds = []; for (i = 0; i < EWL.length; i++) ewIds.push(EWL[i].id);
  var ga = new GlideAggregate(P + 'time_card');
  ga.addQuery('employee_work_time', 'IN', ewIds.join(',')); ga.addQuery('report_type', 'work'); ga.addAggregate('COUNT'); ga.query();
  var inDb = ga.next() ? parseInt(ga.getAggregate('COUNT'), 10) : 0;
  if (inDb !== loaded) out('WARN ' + inDb + ' work Time Cards exist on seed EWTs, ' + loaded + ' expected. Run RESET-02 and SEED-02 again.');

  // ---- Load report (section 7) ----
  out('--- Counts (created / updated / unchanged) ---');
  for (var cn in CNT) out(cn + ': ' + CNT[cn].created + ' / ' + CNT[cn].updated + ' / ' + CNT[cn].unchanged);
  out('Time Cards loaded: ' + loaded + ' (CSV work rows 8; HOLD work rows are loaded with zeroed days per rule 4)');
  out('--- Skipped CSV rows (' + skipped.length + ') ---');
  for (i = 0; i < skipped.length; i++) out(skipped[i]);
  out('--- Zeroed days, HOLD work rows (' + zeroed.length + ') ---');
  for (i = 0; i < zeroed.length; i++) out(zeroed[i]);
  out('--- Fields not written (no CSV column) ---');
  out('skill.active: no column in 01_skills.csv; not written (dictionary default applies)');
  out('employee_work_time.actual_hours: no column in 05_work_assignments.csv; not written (OI-03-3)');
  out('--- Fields left empty ---');
  out('resource_plan.actual_hours: no EWT actual_hours exist; empty (OI-03-3)');
  out('project_task.project_manager empty (assignment_group has no manager): ' + (noManager.join(', ') || 'none'));
  out('--- planned_hours per EWT ---');
  for (i = 0; i < ewLines.length; i++) out(ewLines[i]);
  out('--- planned_hours per Resource Plan ---');
  for (i = 0; i < rpLines.length; i++) out(rpLines[i]);
  out('--- Shifted scenario table (section 4.5), D=' + D + ' ---');
  out('# | Employee | Base period | Shifted period | Purpose');
  var t51 = TK['PRJTASK001251'];
  for (i = 0; i < SCENARIO.length; i++) {
    var s = SCENARIO[i], ss = addDays(s[2], D), se = addDays(s[3], D);
    var line = s[0] + ' | ' + s[1] + ' | ' + dmy(s[2]) + ' – ' + dmy(s[3]) + ' | ' + dmy(ss) + ' – ' + dmy(se) + ' | ' + s[4];
    if (s[0] === 'L') line += ' | overlap with PRJTASK001251 window ' + dmy(t51.start) + ' – ' + dmy(t51.end) + ': ' + ((ss <= t51.end && se >= t51.start) ? 'YES' : 'NO – FLAG');
    out(line);
  }
  for (i = 0; i < OUT.length; i++) gs.info('SEED-02 ' + OUT[i]);
}
main();
/* END SEED-02 */
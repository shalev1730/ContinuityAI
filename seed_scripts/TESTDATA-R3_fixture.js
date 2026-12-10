/* Continuity AI – TESTDATA-R3 (scoped x_2326042_contin). Round-3 acceptance FIXTURE DATA ONLY: project tasks, resource plans,
 * EWTs and work Time Cards in January 2027 — outside every demo date — so the demo requests / yair case are not touched.
 * No RITM, approval, decision, transfer or Action Log row is created here (those happen through the portal / Workspace).
 * Set WHICH before running: 'T1' (E2E RITM task, lior 16 h), 'T2' (Manual Continuty task, lior 6 h),
 * 'T3' (rollback task, lior 8 h), 'T4' (concurrency task, shira 8 h). Idempotent by short_description. */
var WHICH = 'T1';
var P = 'x_2326042_contin_';
var DEV = '26e0965593815b10be68f925b503d634', OR = '76e0965593815b10be68f925b503d689', LIOR = 'f2e0965593815b10be68f925b503d68f', SHIRA = '3ae0965593815b10be68f925b503d6a1';
var DEF = {
  T1: { sd: 'CAI-TEST R3 · ממשק API לדוחות', desc: 'פיתוח ממשק API לדוחות החודשיים: שאילתות SQL, שכבת JavaScript ובדיקות אבטחה (Security). הערת עבודה: נבנה מודל הנתונים; נותר לחבר את ה-API ולבדוק.', start: '2027-01-03', end: '2027-01-21', who: LIOR, week: '2027-01-03', days: { sunday: 4, monday: 4, tuesday: 4, wednesday: 4 } },
  T2: { sd: 'CAI-TEST R3 · מסמך אפיון HTML', desc: 'עדכון מסמך האפיון ותבניות HTML/CSS לדוחות. הערת עבודה: הוכנה טיוטה ראשונה.', start: '2027-01-10', end: '2027-01-14', who: LIOR, week: '2027-01-10', days: { sunday: 3, monday: 3 } },
  T3: { sd: 'CAI-TEST R3 · בדיקת שחזור', desc: 'משימת בדיקה לשחזור (Rollback) של מנוע הביצוע: בדיקות API ו-JavaScript.', start: '2027-01-10', end: '2027-01-14', who: LIOR, week: '2027-01-10', days: { sunday: 4, monday: 4 } },
  T4: { sd: 'CAI-TEST R3 · בדיקת מקביליות', desc: 'משימת בדיקה למקביליות של מנוע הביצוע: Python ו-SQL.', start: '2027-01-17', end: '2027-01-21', who: SHIRA, week: '2027-01-17', days: { sunday: 4, monday: 4 } }
};
(function () {
  if (gs.getCurrentScopeName() != 'x_2326042_contin') { gs.error('TESTDATA-R3 ABORT: run in scope x_2326042_contin'); return; }
  var d = DEF[WHICH];
  var t = new GlideRecord(P + 'project_task'); t.addQuery('short_description', d.sd); t.query();
  if (!t.next()) {
    t.initialize(); t.setValue('short_description', d.sd); t.setValue('description', d.desc); t.setValue('assignment_group', DEV);
    t.setValue('project_manager', OR); t.setValue('planned_start', d.start); t.setValue('planned_end', d.end); t.setValue('state', 2); t.insert();
  }
  var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query();
  if (!rp.next()) { rp.initialize(); rp.setValue('project_task', t.getUniqueValue()); rp.setValue('assignment_group', DEV); rp.setValue('start_date', d.start); rp.setValue('end_date', d.end); rp.insert(); }
  var e = new GlideRecord(P + 'employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.addQuery('employee', d.who); e.query();
  if (!e.next()) { e.initialize(); e.setValue('resource_plan', rp.getUniqueValue()); e.setValue('employee', d.who); e.setValue('is_replacement', false); e.insert(); }
  var c = new GlideRecord(P + 'time_card'); c.addQuery('employee_work_time', e.getUniqueValue()); c.addQuery('week_start', d.week); c.addQuery('report_type', 'work'); c.query();
  if (!c.next()) {
    c.initialize(); c.setValue('user', d.who); c.setValue('task', t.getUniqueValue()); c.setValue('employee_work_time', e.getUniqueValue());
    c.setValue('week_start', d.week); c.setValue('report_type', 'work');
    var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    for (var i = 0; i < 7; i++) c.setValue(DAYS[i], d.days[DAYS[i]] || 0);
    c.insert();
  }
  e.get(e.getUniqueValue()); rp.get(rp.getUniqueValue()); t.get(t.getUniqueValue());
  gs.info('TESTDATA-R3 ' + WHICH + ' task=' + t.getValue('number') + ' ' + t.getUniqueValue() + ' rp=' + rp.getUniqueValue() + ' (planned ' + rp.getValue('planned_hours') + ') ewt=' + e.getUniqueValue() + ' (planned ' + e.getValue('planned_hours') + ') card=' + c.getUniqueValue());
})();

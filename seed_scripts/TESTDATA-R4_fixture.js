/* Continuity AI – TESTDATA-R4 (scoped x_2326042_contin). Round-4 acceptance FIXTURE DATA ONLY, in the week of 2027-03-07
 * (outside every demo date, the R3 fixture weeks of January 2027 and the Codex QA task of February 2027).
 * Tag: every task short_description starts with "CAI-TEST R4". Idempotent by short_description; cards only added, never removed.
 *   F1  E2E task (RITM path): lior 16 h (Sun–Wed 4 h), text names JavaScript / HTML / CSS / Security → Agent 1 derives 4 skills
 *   F2  full-load task: or 8 h × Sun–Thu → or has ZERO free hours that week (R4-03 rule 2)
 *   F3  extra load for R4-01: daniel 8 h Sun–Wed (run LATER, after the recommendations were saved) → daniel, the only
 *       full match, keeps 8 free hours that week → the saved Agent 2 text is no longer current
 *   F4  Manual-path task (R4-17 / R4-03 manual): tamar (QA) 6 h Sun–Mon 3 h, text names Selenium / SQL
 *   F5  R4-13 partial-failure task: omri (QA) 12 h Sun–Tue 4 h, week of 2027-03-14
 *   F6  standing ATF T15 fixture: shira (DEV) 8 h Sun–Mon, week of 2027-03-21 — its request stays in replacement_review
 *   F7  pre-freeze checks (R4-01 / R4-12 same item): lior (DEV) 16 h Sun–Wed 4 h, week of 2027-03-28
 * No RITM, approval, decision, transfer or Action Log row is created here. Set WHICH, run once per fixture. */
var WHICH = 'F1';
var P = 'x_2326042_contin_';
var DEV = '26e0965593815b10be68f925b503d634', QA = '26e0965593815b10be68f925b503d63c', OR = '76e0965593815b10be68f925b503d689';
var SHIRA = '3ae0965593815b10be68f925b503d6a1', OMRI = 'b6e0965593815b10be68f925b503d6a7', DANIEL = '36e0965593815b10be68f925b503d68c', LIOR = 'f2e0965593815b10be68f925b503d68f', ITZIK = 'b2e0965593815b10be68f925b503d692', TAMAR = '76e0965593815b10be68f925b503d6aa';
var DEF = {
  F1: { sd: 'CAI-TEST R4 · מסך ניהול הרשאות', desc: 'פיתוח מסך ניהול הרשאות: ממשק משתמש ב-JavaScript, HTML ו-CSS, ובדיקות Security להרשאות המשתמשים. הערת עבודה: הושלם עיצוב המסך; נותר לחבר את בדיקות ההרשאות.', group: DEV, start: '2027-03-07', end: '2027-03-11', who: LIOR, week: '2027-03-07', days: { sunday: 4, monday: 4, tuesday: 4, wednesday: 4 } },
  F2: { sd: 'CAI-TEST R4 · עומס מלא לבדיקה', desc: 'משימת עומס לבדיקת קיבולת: שירות Python.', group: DEV, start: '2027-03-07', end: '2027-03-11', who: OR, week: '2027-03-07', days: { sunday: 8, monday: 8, tuesday: 8, wednesday: 8, thursday: 8 } },
  F3: { sd: 'CAI-TEST R4 · עומס נוסף לבדיקה', desc: 'משימת עומס נוספת לבדיקת עדכניות ההמלצות: דוח SQL.', group: DEV, start: '2027-03-07', end: '2027-03-11', who: DANIEL, week: '2027-03-07', days: { sunday: 8, monday: 8, tuesday: 8, wednesday: 8 } },
  F5: { sd: 'CAI-TEST R4 · בדיקת שחזור מכשל', desc: 'משימת בדיקה לשחזור מכשל חלקי: בדיקות Selenium ונתוני SQL.', group: QA, start: '2027-03-14', end: '2027-03-18', who: OMRI, week: '2027-03-14', days: { sunday: 4, monday: 4, tuesday: 4 } },
  F6: { sd: 'CAI-TEST R4 · תחזוקת ממשק API (ATF T15)', desc: 'תחזוקת ממשק API ובדיקות Python לשירות הנתונים.', group: DEV, start: '2027-03-21', end: '2027-03-25', who: SHIRA, week: '2027-03-21', days: { sunday: 4, monday: 4 } },
  F7: { sd: 'CAI-TEST R4 · בדיקת החלטות מקבילות', desc: 'פיתוח מסך דוחות: ממשק משתמש ב-JavaScript ו-HTML.', group: DEV, start: '2027-03-28', end: '2027-04-01', who: LIOR, week: '2027-03-28', days: { sunday: 4, monday: 4, tuesday: 4, wednesday: 4 } },
  F4: { sd: 'CAI-TEST R4 · בדיקות רגרסיה אוטומטיות', desc: 'הרצת בדיקות רגרסיה אוטומטיות ב-Selenium ובדיקת נתונים ב-SQL.', group: QA, start: '2027-03-07', end: '2027-03-11', who: TAMAR, week: '2027-03-07', days: { sunday: 3, monday: 3 } }
};
(function () {
  if (gs.getCurrentScopeName() != 'x_2326042_contin') { gs.error('TESTDATA-R4 ABORT: run in scope x_2326042_contin'); return; }
  var d = DEF[WHICH];
  var t = new GlideRecord(P + 'project_task'); t.addQuery('short_description', d.sd); t.query();
  if (!t.next()) {
    t.initialize(); t.setValue('short_description', d.sd); t.setValue('description', d.desc); t.setValue('assignment_group', d.group);
    t.setValue('project_manager', OR); t.setValue('planned_start', d.start); t.setValue('planned_end', d.end); t.setValue('state', 2); t.insert();
  }
  var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query();
  if (!rp.next()) { rp.initialize(); rp.setValue('project_task', t.getUniqueValue()); rp.setValue('assignment_group', d.group); rp.setValue('start_date', d.start); rp.setValue('end_date', d.end); rp.insert(); }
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
  gs.info('TESTDATA-R4 ' + WHICH + ' task=' + t.getValue('number') + ' ' + t.getUniqueValue() + ' rp=' + rp.getUniqueValue() + ' (planned ' + rp.getValue('planned_hours') + ') ewt=' + e.getUniqueValue() + ' (planned ' + e.getValue('planned_hours') + ') card=' + c.getUniqueValue());
})();

/* Continuity AI – TESTDATA-HF (scoped x_2326042_contin). Pre-freeze hotfix FIXTURE DATA ONLY (created as admin), week of
 * 2027-05-02 (Sun) .. 2027-05-06 (Thu) — outside every demo date and every earlier test week. Tag "CAI-TEST HF".
 * Several employees per task are supported (needed for HF-03: a replacement that already has an EWT + cards on the task).
 * Idempotent by short_description + employee + week. No RITM, approval, decision, transfer or Action Log row is created.
 *   SET 'base': T1 itzik 8 h (Sun/Mon 4) + daniel 8 h (Sun/Mon 4) on the SAME task · T2 shira 8 h (Tue/Wed 4) on another task
 *               · T4 itzik 8 h in the week of 2027-05-16 (NOT overlapping the absence → must raise no alert)
 *   SET 'new' : T3 itzik 8 h (Tue/Wed 4) — NEW work created AFTER the absence was approved (HF-06)
 *   SET 'freeze' / 'freeze_new': or 4 h (week of 2027-05-09) before his request, then a NEW task while he is in FREEZE
 *   SET 'new2': T5 itzik 6 h (Wed 3, Thu 3) — another new task after all earlier work was moved (HF-06) */
var SET = 'base';
var P = 'x_2326042_contin_', DEV = '26e0965593815b10be68f925b503d634', OR = '76e0965593815b10be68f925b503d689';
var U = { or: '76e0965593815b10be68f925b503d689', itzik: 'b2e0965593815b10be68f925b503d692', daniel: '36e0965593815b10be68f925b503d68c', shira: '3ae0965593815b10be68f925b503d6a1' };
var SETS = {
  base: [
    { sd: 'CAI-TEST HF · מסך הגדרות משתמש', desc: 'פיתוח מסך הגדרות משתמש בממשק JavaScript ו-HTML. הערת עבודה: הושלם אפיון המסך.', start: '2027-05-02', end: '2027-05-06',
      people: [{ who: 'itzik', week: '2027-05-02', days: { sunday: 4, monday: 4 } }, { who: 'daniel', week: '2027-05-02', days: { sunday: 4, monday: 4 } }] },
    { sd: 'CAI-TEST HF · שירות נתונים', desc: 'שירות נתונים ב-Python ודוח SQL.', start: '2027-05-02', end: '2027-05-06',
      people: [{ who: 'shira', week: '2027-05-02', days: { tuesday: 4, wednesday: 4 } }] },
    { sd: 'CAI-TEST HF · משימה מחוץ לתקופה', desc: 'משימה עתידית שאינה חופפת להיעדרות: ממשק API.', start: '2027-05-16', end: '2027-05-20',
      people: [{ who: 'itzik', week: '2027-05-16', days: { sunday: 4, monday: 4 } }] }
  ],
  new: [
    { sd: 'CAI-TEST HF · דוח הרשאות חדש', desc: 'משימה חדשה: דוח הרשאות בממשק HTML ו-CSS עם בדיקות Security. הערת עבודה: נותר לבנות את הדוח.', start: '2027-05-02', end: '2027-05-06',
      people: [{ who: 'itzik', week: '2027-05-02', days: { tuesday: 4, wednesday: 4 } }] }
  ],
  freeze: [
    { sd: 'CAI-TEST HF · תחזוקת שירות (freeze)', desc: 'תחזוקת שירות Python.', start: '2027-05-09', end: '2027-05-13',
      people: [{ who: 'or', week: '2027-05-09', days: { sunday: 4 } }] }
  ],
  freeze_new: [
    { sd: 'CAI-TEST HF · משימה חדשה בזמן הקפאה', desc: 'משימה חדשה שנוספה בזמן הקפאה: ממשק JavaScript.', start: '2027-05-09', end: '2027-05-13',
      people: [{ who: 'or', week: '2027-05-09', days: { monday: 4 } }] }
  ],
  new2: [
    { sd: 'CAI-TEST HF · תיקון ממשק נוסף', desc: 'משימה חדשה נוספת: תיקוני ממשק JavaScript.', start: '2027-05-02', end: '2027-05-06',
      people: [{ who: 'itzik', week: '2027-05-02', days: { wednesday: 3, thursday: 3 } }] }
  ]
};
(function () {
  if (gs.getCurrentScopeName() != 'x_2326042_contin') { gs.error('TESTDATA-HF ABORT: scope'); return; }
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], out = [];
  SETS[SET].forEach(function (d) {
    var t = new GlideRecord(P + 'project_task'); t.addQuery('short_description', d.sd); t.query();
    if (!t.next()) { t.initialize(); t.setValue('short_description', d.sd); t.setValue('description', d.desc); t.setValue('assignment_group', DEV); t.setValue('project_manager', OR); t.setValue('planned_start', d.start); t.setValue('planned_end', d.end); t.setValue('state', 2); t.insert(); }
    var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query();
    if (!rp.next()) { rp.initialize(); rp.setValue('project_task', t.getUniqueValue()); rp.setValue('assignment_group', DEV); rp.setValue('start_date', d.start); rp.setValue('end_date', d.end); rp.insert(); }
    d.people.forEach(function (p) {
      var e = new GlideRecord(P + 'employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.addQuery('employee', U[p.who]); e.query();
      if (!e.next()) { e.initialize(); e.setValue('resource_plan', rp.getUniqueValue()); e.setValue('employee', U[p.who]); e.setValue('is_replacement', false); e.insert(); }
      var c = new GlideRecord(P + 'time_card'); c.addQuery('employee_work_time', e.getUniqueValue()); c.addQuery('week_start', p.week); c.addQuery('report_type', 'work'); c.query();
      if (!c.next()) { c.initialize(); c.setValue('user', U[p.who]); c.setValue('task', t.getUniqueValue()); c.setValue('employee_work_time', e.getUniqueValue()); c.setValue('week_start', p.week); c.setValue('report_type', 'work'); for (var i = 0; i < 7; i++) c.setValue(DAYS[i], p.days[DAYS[i]] || 0); c.insert(); }
    });
    t.get(t.getUniqueValue()); rp.get(rp.getUniqueValue());
    out.push(t.getValue('number') + ' ' + t.getUniqueValue() + ' "' + d.sd + '" rp=' + rp.getValue('planned_hours'));
  });
  gs.info('TESTDATA-HF ' + SET + ' | ' + out.join(' | '));
})();

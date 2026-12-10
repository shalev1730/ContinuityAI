/* Continuity AI – DEMO-HF09 (scoped x_2326042_contin, admin). DEMO DATA for screenshots / video (Final Pre-Freeze HF-09).
 * One NEW isolated Project Task ("CAI-DEMO-HF09" in the description), never touching existing tasks. Idempotent by
 * short_description. The Resource Plan is created automatically (HF-07 AUTO-RP) and only looked up here.
 * Allocations (work cards) in the week of 2027-02-07 (Sun) — free for every person involved (read-only check 2026-12-09):
 *   daniel (will be absent 7–11.2.2027): Sun 4, Mon 4, Tue 3, Wed 3 = 14 h  → the work to hand over
 *   or (field mapping, NOT part of the hand-over): Sun 3, Mon 3
 *   shira (testing support, already on the task): week 2027-01-31 Thu 4, week 2027-02-07 Thu 2
 * Work notes / comments are written by DEMO-HF09_notes_global.js (journal, original authors and dates). */
var SD = 'פיתוח אינטגרציה בין ServiceNow למערכת ניהול משאבים ארגונית';
var DESC = [
  'מטרה עסקית: לאפשר למנהלי הפרויקטים לראות בזמן אמת את זמינות העובדים מהמערכת הארגונית לניהול משאבים ולהקצות עובדים למשימות בלי הקלדה כפולה.',
  'מטרה טכנית: אינטגרציה דו-כיוונית בין ServiceNow לבין מערכת ניהול המשאבים הארגונית באמצעות REST API ו-OAuth 2.0, כולל סנכרון מתוזמן של עובדים, מחלקות והקצאות.',
  'הקשר בפרויקט: חלק מפרויקט "מרכז משאבים אחוד". דוחות הקיבולת של הרבעון הבא יתבססו על הנתונים שהאינטגרציה תספק.',
  'תכולה: חיבור ל-API ואימות; מיפוי שדות; סנכרון מתוזמן; טיפול בשגיאות וניסיון חוזר; בדיקות אינטגרציה; תיעוד טכני ומסירה.',
  'פרטים טכניים: ממשק REST בפורמט JSON, OAuth 2.0 (Client Credentials), Scripted REST ו-Flow מתוזמן בצד ServiceNow, קוד JavaScript בצד השרת.',
  'המשימה מבוצעת בצוות DEV. סביבת הבדיקות של מערכת המשאבים זמינה לצוות; סביבת הייצור תיפתח לאחר אישור אבטחת מידע.',
  'נתוני דמו: CAI-DEMO-HF09'
].join('\n');
var P = 'x_2326042_contin_', DEV = '26e0965593815b10be68f925b503d634';
var U = { daniel: '36e0965593815b10be68f925b503d68c', or: '76e0965593815b10be68f925b503d689', shira: '3ae0965593815b10be68f925b503d6a1' };
var CARDS = [
  { who: 'daniel', week: '2027-02-07', days: { sunday: 4, monday: 4, tuesday: 3, wednesday: 3 } },
  { who: 'or', week: '2027-02-07', days: { sunday: 3, monday: 3 } },
  { who: 'shira', week: '2027-01-31', days: { thursday: 4 } },
  { who: 'shira', week: '2027-02-07', days: { thursday: 2 } }
];
(function () {
  if (gs.getCurrentScopeName() != 'x_2326042_contin') { gs.error('DEMO-HF09 ABORT: scope'); return; }
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  var t = new GlideRecord(P + 'project_task'); t.addQuery('short_description', SD); t.query();
  if (!t.next()) {
    t.initialize(); t.setValue('short_description', SD); t.setValue('description', DESC); t.setValue('assignment_group', DEV);
    t.setValue('planned_start', '2026-11-15'); t.setValue('planned_end', '2027-02-25'); t.setValue('state', 2); t.insert();
  }
  var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query();
  if (!rp.next()) { gs.error('DEMO-HF09: the automatic resource plan is missing (HF-07)'); return; }
  CARDS.forEach(function (c) {
    var e = new GlideRecord(P + 'employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.addQuery('employee', U[c.who]); e.query();
    if (!e.next()) { e.initialize(); e.setValue('resource_plan', rp.getUniqueValue()); e.setValue('employee', U[c.who]); e.setValue('is_replacement', false); e.insert(); }
    var k = new GlideRecord(P + 'time_card'); k.addQuery('employee_work_time', e.getUniqueValue()); k.addQuery('week_start', c.week); k.addQuery('report_type', 'work'); k.query();
    if (!k.next()) { k.initialize(); k.setValue('user', U[c.who]); k.setValue('task', t.getUniqueValue()); k.setValue('employee_work_time', e.getUniqueValue()); k.setValue('week_start', c.week); k.setValue('report_type', 'work'); for (var i = 0; i < 7; i++) k.setValue(DAYS[i], c.days[DAYS[i]] || 0); k.insert(); }
  });
  rp.get(rp.getUniqueValue());
  var ew = [], g = new GlideRecord(P + 'employee_work_time'); g.addQuery('resource_plan', rp.getUniqueValue()); g.query();
  while (g.next()) ew.push(g.employee.user_name + '=' + g.getValue('planned_hours'));
  gs.info('DEMO-HF09 ' + JSON.stringify({ task: t.getValue('number'), task_sys_id: t.getUniqueValue(), rp: rp.getUniqueValue(), rp_planned: rp.getValue('planned_hours'), ewt: ew }));
})();

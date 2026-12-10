/* Continuity AI – DEMO-HF09 notes (GLOBAL scope, admin). DEMO DATA for the HF-09 handover (PRJTASK002052).
 * Writes the task's documentation into the platform journal (sys_journal_field — the store of every work note and
 * comment) with the ORIGINAL author (sys_created_by) and the date the entry describes. A journal entry posted through
 * the form today would carry today's date and — for team members, who have no write right on the task (HF-08) — could
 * not be posted at all; this keeps the real author identity and a realistic timeline. Idempotent (task + author + text).
 * Times below are UTC (Israel = UTC+2 in Nov–Dec). Nothing else is changed. */
var TASK = 'f95defed93c51f10be68f925b503d6f4', TABLE = 'x_2326042_contin_project_task';
var NOTES = [
  { by: 'cai.or', at: '2026-11-16 07:10:00', el: 'work_notes', text: 'פתיחת המשימה ותכנון השלבים:\nשלב 1 – חיבור ל-API של מערכת המשאבים ואימות OAuth.\nשלב 2 – מיפוי שדות וסנכרון נתוני עובדים ומחלקות.\nשלב 3 – טיפול בתשובות שרת חריגות, ניסיון חוזר ובדיקות אינטגרציה.\nשלב 4 – תיעוד טכני ומסירה לתפעול.' },
  { by: 'cai.lior', at: '2026-11-18 12:25:00', el: 'work_notes', text: 'הושלם אפיון ממשק ה-API של מערכת המשאבים: נקודות קצה לעובדים, למחלקות ולהקצאות, ומבנה התשובות ב-JSON. קובץ האפיון נשמר בתיקיית הפרויקט.' },
  { by: 'cai.daniel', at: '2026-11-22 09:40:00', el: 'work_notes', text: 'הושלם פיתוח ממשק REST לשליפת עובדים ומשאבים (GET /employees, GET /resources), כולל דפדוף בתוצאות.' },
  { by: 'cai.daniel', at: '2026-11-26 14:05:00', el: 'work_notes', text: 'הושלם מנגנון הזדהות OAuth 2.0 (Client Credentials) מול מערכת המשאבים, כולל רענון טוקן אוטומטי לפני פקיעה.' },
  { by: 'cai.shira', at: '2026-11-30 08:20:00', el: 'work_notes', text: 'בוצעו בדיקות שליפה ועדכון בסביבת DEV: 40 רשומות עובדים נשלפו ועודכנו בהצלחה, וזמני התגובה תקינים.' },
  { by: 'cai.daniel', at: '2026-12-02 13:30:00', el: 'work_notes', text: 'זוהתה תקלה: כאשר מערכת המשאבים מחזירה HTTP 500 הסנכרון נעצר, אין ניסיון חוזר, ונרשמת ביומן שגיאה כללית בלבד. התקלה טרם נפתרה.' },
  { by: 'cai.or', at: '2026-12-03 07:00:00', el: 'work_notes', text: 'חלוקת אחריות להמשך העבודה:\nנותר להשלים טיפול בתשובות שרת חריגות ומנגנון ניסיון חוזר – באחריות דניאל אלון.\nנותרו בדיקות אינטגרציה מקצה לקצה מול סביבת הבדיקות של מערכת המשאבים – באחריות דניאל אלון.\nנותר להשלים תיעוד טכני של ממשקי ה-API ושל תהליך הסנכרון – באחריות דניאל אלון.\nמיפוי שדות וסנכרון נתוני מחלקות נמצא בתהליך – באחריות אור שלו.' },
  { by: 'cai.shira', at: '2026-12-06 10:00:00', el: 'comments', text: 'שימו לב: אין להריץ סנכרון מלא בשעות העבודה – מערכת המשאבים מגבילה ל-100 בקשות בדקה. הסנכרון המלא מתוזמן לשעה 02:00.' },
  { by: 'cai.daniel', at: '2026-12-08 15:45:00', el: 'work_notes', text: 'בתהליך – מנגנון ניסיון חוזר לתשובות שרת (שלושה ניסיונות עם המתנה הדרגתית) – באחריות דניאל אלון. הקוד נמצא בענף feature/retry-server-errors.\nנותר להריץ את מנגנון הניסיון החוזר מול סביבת הבדיקות לפני מיזוג לענף הראשי – באחריות דניאל אלון.' },
  { by: 'cai.or', at: '2026-12-08 16:10:00', el: 'comments', text: 'תלות: פריסה לסביבת הייצור דורשת אישור של צוות אבטחת מידע לפתיחת הגישה לשרת המשאבים ולשמירת פרטי ה-OAuth בכספת. הבקשה נשלחה ב-7.12.2026 וטרם התקבל אישור.' },
  { by: 'cai.maya', at: '2026-12-08 17:00:00', el: 'comments', text: 'עדכון לקראת היעדרות: דניאל ייעדר בשבוע של 7.2.2027. החפיפה צריכה לכלול את מצב ענף הניסיון החוזר ואת בדיקות האינטגרציה הפתוחות.' }
];
(function () {
  var t = new GlideRecord(TABLE);
  if (!t.get(TASK) || String(t.description).indexOf('CAI-DEMO-HF09') < 0) { gs.error('DEMO-HF09 notes ABORT: demo task not found'); return; }
  var made = 0, kept = 0;
  NOTES.forEach(function (n) {
    var j = new GlideRecord('sys_journal_field');
    j.addQuery('element_id', TASK); j.addQuery('sys_created_by', n.by); j.addQuery('value', n.text); j.query();
    if (j.next()) { kept++; return; }
    j.initialize();
    j.autoSysFields(false);
    j.setValue('name', TABLE); j.setValue('element', n.el); j.setValue('element_id', TASK); j.setValue('value', n.text);
    j.setValue('sys_created_by', n.by); j.setValue('sys_created_on', n.at);
    if (j.insert()) made++;
  });
  var c = new GlideAggregate('sys_journal_field'); c.addQuery('element_id', TASK); c.addAggregate('COUNT'); c.query();
  gs.info('DEMO-HF09 notes ' + JSON.stringify({ created: made, existing: kept, total_on_task: c.next() ? c.getAggregate('COUNT') : '?' }));
})();

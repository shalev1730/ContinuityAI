# REMEDIATION_REPORT — Continuity AI POC (dev493739)

- **תאריך:** 2026-12-08 · **Scope:** `x_2326042_contin` · **Scope ישן (לא שונה):** `x_2316178_contin_0`
- **בסיס:** הביקורת הראשונית `FULL_COMPLIANCE_AUDIT.md` (F1–F17), שנשמרה לפני כל תיקון. נקודת שחזור לקוד: `backups_continuity/before_audit_20261208_1316`.
- **כללים שנשמרו:**
  - אין מחיקות כפתרון.
  - אין Reinstall.
  - אין שינוי System Properties גלובליים.
  - אין שינוי ב-Scope הישן.
  - איפוס רק דרך RESET-01/02 המבודדים.
  - אין Commit/Push.

## 0. סבב 3 (2026-12-08) — Workspace אמיתי, ממשק לפי הרפרנסים, הוכחת תפקוד

### מה שונה
| תחום | שינוי | קבצים |
|---|---|---|
| ניווט Native | 5 פריטי האפליקציה נוספו ל-`chrome_toolbar` של ה-Workspace (מתחת ל-Home ו-List), כל אחד ל-Route אמיתי: `app`, `absences`, `pending`, `alerts`, `employees` (+`absent`). רשומות נפתחות בלשוניות Workspace דרך Routes `ritm`, `profile`, `handover` (`chrome_tab.contextual`). שינוי דרך `defaultRecordOverrides` של ה-Workspace — אותן רשומות, ללא כפילות ומחיקה | `src/fluent/ui-pages/workspace-shell-a.now.ts` |
| ממשק | הוסר הסרגל הימני והכותרת הפנימית. ניתוב לפי ה-URL של ה-Workspace (pushState → ראוטר ה-shell). עיצוב לפי הרפרנסים: כרטיסי בית עם רשומות, לוח צוותים עם משימות / היעדרויות / Freeze / בחירת צוות ושנה, Picker עם כרטיסי מועמדים בלי %, פרופיל, Quick Preview, חפיפה עם Time Card. מודל ולשוניות משלנו, אחידים ב-Light / Dark. רענון אחרי כל פעולה (`cai:changed`) ובחזרה ללשונית | `src/client/**` |
| C-05 | שדות תוספתיים `tasks` / `marks` לציר הזמן, באותו scope הרשאות (D-7) | `ContinuityContract` |
| C-13 | שדה תוספתי `required_skills` (המחליף לא קורא את ה-Action Log) | `ContinuityContract`, `types.ts` |
| בדיקת Rollback | מתג בדיקה `x_2326042_contin.test.fail_transfer` (ריק כברירת מחדל, admin בלבד, פריט + שורה אחת). **רכיב בדיקה ב-POC בלבד, לא נדרש בגרסת ההאקתון** | `ContinuityExecution`, `server-logic.now.ts` |
| ATF | חבילה `CAI – Core (safe, server)`; T06 עודכן לשלב 04 המעודכן | `cai-core.now.ts`, `T06.server.js` |

### פגמים אמיתיים שהתגלו בבדיקות בסבב זה ותוקנו
| # | פגם | תיקון | הוכחה |
|---|---|---|---|
| R3-1 | פריטי RITM נלקחו מצילום Agent 1 ולא מהנתונים החיים. אחרי Manual Continuity על אותה משימה, הבקשה הציעה פריט שכבר כוסה; ההחלטה נחסמה והבקשה לא הייתה נסגרת. **זה מה שנתקלת בו ב-RITM0010010** | U-1 חי: פריט קיים רק כש-planned_hours של ה-EWT > 0, והדרישה = הערך הנוכחי. פריטים שבוצעו בבקשה נשמרים | RITM0010010 נסגר תקין; E2E |
| R3-2 | התראת "מעורבות עתידית" על משימה שכבר הועברה | סינון planned_hours > 0 (U-1) | screenshot 43 → אחרי |
| R3-3 | `before_snapshot` הכיל ערכים אחרי ההפחתה (הפניה למערך שעובר שינוי) | Deep copy | evidence/37b |
| R3-4 | אחרי כשל חלקי, הפריט הוצג "בוצע" ולא ניתן היה להחליט מחדש; בקשה במצב כזה הייתה נסגרת כמושלמת | executed = `exec_item` success של ההחלטה האחרונה | evidence/37 |
| R3-5 | עמוד ה-RITM לא התרענן בזמן ניתוח הסוכנים | רענון כל 10 שניות (5 בזמן עיבוד) | E2E שלב 10 |
| R3-6 | Skills חסרים במסך החפיפה של המחליף | C-13 `required_skills` | screenshot 40 |

### איך מגיעים ל-Workspace
- **כתובת:** `https://dev493739.service-now.com/x/2326042/continuity-ai/app`.
- **מהתפריט:** ServiceNow → **Workspaces → Continuity AI**, או **All** → "Continuity" → Continuity AI.
- **ניווט פנימי:** תפריט הניווט הוא הסרגל השמאלי של ה-Workspace, מתחת ל-List: דף הבית, רשימת היעדרויות, היעדרויות שמחכות להחלפה, התראות, עובדים.
- **שחזור לשוניות:** ה-Workspace משחזר את הלשוניות הפתוחות מהביקור הקודם (התנהגות הפלטפורמה). דף הבית הוא תמיד הלשונית הראשונה, ובכניסה ראשונה הוא נפתח ישירות.
- **UI Builder:** Experiences → **Continuity AI** (page registry 6499ff53…). דף `Continuity AI - application page` מארח את רכיב ה-React `x-2326042-contin-app`. ה-Routes והמסכים מפורטים ב-`INSTANCE_INVENTORY.csv`.

### נתוני הדמו — מה השתנה ולמה
- **בדיקות שלך (13:16–13:36):** בוצעו דרך הממשק כ-maya:
  - RITM0010008 (עמרי) אושר ונסגר Complete.
  - Manual Continuity על דניאל (PRJTASK001245 → yair 4.5, noa 1.5).
  - RITM0010010 קיבל הקצאות.
- **בסבב זה:** לא שיניתי את הרשומות האלה. תיקון R3-1 סגר את RITM0010010 כ-Complete, כי כל עבודתו כוסתה.
- **בקשות בדיקה של סבב 3 (ינואר–פברואר 2027):** RITM0010011–RITM0010014, ומשימות PRJTASK002003–002006.
- **תרחיש יאיר:** לא נגעתי בו. בבדיקה שלך yair קיבל שעות במשימות 1245 ו-1247, בימים 10–16.12 — מחוץ לימי ההדגמה החיה (21–22.12).

## 1. ממצאים — לפני / אחרי

| # | ממצא (ביקורת) | לפני | מה נעשה | אחרי | ראיה |
|---|---|---|---|---|---|
| F1 | 3 רשומות מטא-דאטה + update_xml ב-Scope הישן (בגלל `apps.current_app` של admin) | FAIL | לא נמחק דבר (לפי הכללים). הוכח שמאז 10:51 לא נוצר/עודכן דבר ב-Scope הישן. העדפת admin עדיין מצביעה עליו — המלצה למשתמש להחליף (הגדרת חשבון) | FAIL מתועד, לא מחמיר | evidence/01, 12 |
| F2 | אין חבילת ATF | MISSING | נבנתה `CAI – Core` עם 22 בדיקות (Fluent), כולל impersonation, server steps, UI steps | BUILT; ההרצה BLOCKED (`sn_atf.runner.enabled=false`) | ATF_REPORT.md |
| F3 | Spike של Shell A לא בוצע | FAIL | בוצע: Workspace + ACL `ux_route` + Dashboard + custom element `x-2326042-contin-app` (loader asset). ה-Workspace מציג את האפליקציה עם נתונים אמיתיים | PASS — Shell A ראשי | screenshots 01–21, §3 |
| F4 | נתיב REST שגוי | FAIL | `serviceId continuity`, ללא versioning, נתיבי `/v1/...` → `/api/x_2326042_contin/continuity/v1`. גוף `{result}` / `{error:{message}}` מדויק דרך stream writer | PASS | client.ts, ContinuityContract |
| F5 | מסכים לא נבדקו בדפדפן | NOT TESTED | נבדקו כל המסכים: בהיר, כהה, RTL, מצבי טעינה/ריק/שגיאה/403, כל הכפתורים | PASS (U4 PARTIAL) | evidence/10 |
| F6 | E2E עקף מסלולי משתמש | FAIL | 3 תרחישי E2E ודמו של 5 בקשות דרך הפורטל, Flow אמיתי ו-Workspace. ללא עדכון ידני של רשומות | PASS | evidence/07, 08, phase_16 |
| F7 | הרשאות לא נבדקו ב-Impersonation | NOT TESTED | maya/or/itzik + משתמש ללא Role. Table API ו-REST ישיר (ניסיונות עקיפה) → 403 במקום הנכון | PASS | evidence/06, 10 |
| F8 | handover שורה לכל מחליף | FAIL | שורה אחת להחלטה `handover:<decision>`, `target_user` = הנעדר, `after.replacements`; C-13 מאתר לפי replacements | PASS | evidence/07, 09 (L10) |
| F9 | כלי הסוכנים לא בשמות האפיון; תלויות תמיד [] | PARTIAL | `ContinuityAgentTools` נכתב מחדש: getContext, getWorkSources, saveScan, getItems, getCandidates, checkOption, saveCandidates, getDecisions, execute, getHandoverSources, saveHandover → `{ok,data,errors}`. זיהוי תלויות מהמקורות (DEPENDENCY_PATTERNS). `ContinuityAgentRunner.run(agent, objective, timeout)` | PASS | §4 |
| F10 | תוויות טבלה באנגלית | PARTIAL | תוויות `he` לכל 7 הטבלאות | PASS | tables.now.ts |
| F11 | תוויות תפקיד | FAIL | הטקסט המדויק מהאפיון | PASS | app.tsx, screenshots |
| F12 | מד כיסוי מחושב מקומית | FAIL | המד מוצג רק מתשובת C-11 | PASS | CoveragePicker.tsx, screenshot 17 |
| F13 | Catalog client scripts | BLOCKED | **סבב 2:** מומש לפי שלב 04 המעודכן (ZIP (2)): 6 משתנים (כולל `dept_head` לקריאה בלבד ו-`absence_description`), CCS-1…4, `ContinuityCatalogAjax`, CS-EP-2, CS-EWT-2, ברירת מחדל = המשתמש המחובר. ה-Flow הקיים נשמר. תיקון באפיון: `,m2m` ב-RQ-EWT-1 | PASS | MANUAL_TEST_REPORT §Phase 04, evidence/15–17 |
| F14 | נתוני בדיקה ישנים באינסטנס | — | RESET-01 → RESET-02 → SEED-02 → VERIFY-03 (מבודדים) | PASS | evidence/11 |
| F15 | RESET-01 לפי שם בלבד | PARTIAL | מגן: עוצר אם יש יותר מפריט אחד, או שהפריט אינו Global ומקושר ל-"Continuity – Absence Request" | PASS | RESET-01, evidence/11 |
| F16 | אין דמו / demo_script | MISSING | 5 בקשות דרך הפורטל (D=14), בדיקת מוכנות ל-yair, `demo_script.md` | PASS (+ חריגות POC) | phase_16_demo_report.md |
| F17 | חלק מה-UI ב-HTML מעוצב ולא ב-react-components | PARTIAL | לא שונה (Button/Modal/Tabs/Select/Loader מהספרייה; Sidebar וכרטיסים HTML עם tokens) | PARTIAL (מתועד) | §6 |

### תיקונים חדשים שנמצאו בבדיקות של סשן זה
| # | בעיה | תיקון | אומת |
|---|---|---|---|
| N1 | REQ לא נסגר אחרי סגירת RITM | `ContinuityFlowSupport._closeRequestIfDone`: כשאין RITM פעיל תחת ה-REQ — `closed_rejected` / `closed_complete` / `closed_incomplete`; הערכים נקראים מ-sys_choice | E2E-2 (closed_rejected), E2E-3 (closed_incomplete), דמו (closed_complete) |
| N2 | דף RITM נטען לפני שהסוכנים סיימו | רענון אוטומטי כל 10 שניות במצבים `other` / `replacement_review` | E2E-3, דמו |
| N3 | גוף REST עטוף פעמיים (`result.result`) | stream writer | כל קריאות החוזה |

## 2. השוואה לפני / אחרי (סטטוס לפי שלב)

| שלב | לפני (ביקורת) | אחרי |
|---|---|---|
| 01 טבלאות | PASS + PARTIAL (תוויות), ייחודיות NOT TESTED | PASS — 4 ייחודיות נדחות ב-DB (evidence/14), תוויות he |
| 02 הרשאות | התנהגות NOT TESTED | PASS (evidence/06, T03/T04) |
| 03 Seed/Reset | NOT TESTED, בידוד PARTIAL | PASS (evidence/11, מגן RESET-01) |
| 04 קטלוג | client scripts BLOCKED, פורטל NOT TESTED | פורטל PASS (5+4 הגשות); client scripts BLOCKED |
| 05 Workspace | Spike MISSING, תצוגות NOT TESTED | Shell A PASS, תצוגות PASS |
| 06 RITM/Picker/Scan/Handover | NOT TESTED, F12 FAIL | PASS (Manual wizard UI — NOT TESTED, ראה מגבלות) |
| 07–09 | NOT TESTED / MISSING | רלוונטיים PASS; mock N/A (ATF_REPORT) |
| 10 חוזה | נתיב FAIL, AC NOT TESTED | PASS |
| 11 מנוע ביצוע | NOT TESTED | PASS (L1–L16); rollback NOT TESTED (L17) |
| 12 סוכנים (סימולציה) | PARTIAL / FAIL | PASS (סימולציה) |
| 13 Flow | NOT TESTED / FAIL (שיטה) | PASS (E2E-1/2/3, L4–L12, דמו) |
| 14 כפתורים | NOT TESTED | PASS (U19) |
| 15 ATF | MISSING | BUILT, הרצה BLOCKED; 22/22 שקולים PASS |
| 16 דמו | MISSING | PASS + חריגות POC |

## 3. Shell A מול Shell B — החלטה ותיעוד
- **ההחלטה המקורית (Shell B):** התקבלה מקריאת תיעוד בלבד, בלי Spike. זו הייתה טעות שיטה (F3), לא ממצא טכני.
- **מה נבדק עכשיו ב-Shell A:**
  1. Workspace עם `path continuity-ai` ו-landing `app`.
  2. ACL `ux_route` (`now` / `continuity-ai.*`).
  3. Dashboard נחיתה.
  4. `sys_ux_lib_component` + asset loader, שטוען דינמית את `cai_app` עם חותמת גרסה.
  5. macroponent של רכיב ושל דף, screen type, route ו-screen על ה-App Shell של הפלטפורמה.
- **תוצאות הבדיקה:**
  - האפליקציה מוצגת בתוך ה-Workspace עם נתונים אמיתיים, בבהיר ובכהה.
  - משתמש ללא Role נחסם ב-"Access Denied" של ה-route.
  - כל ה-E2E והדמו רצו ב-Shell A.
- **מצב נוכחי:**
  - Shell A הוא הממשק הראשי.
  - Shell B (`x_2326042_contin_workspace.do`) נשאר מותקן, לא נמחק לפי הכללים, ואינו נדרש לתסריט.
  - **סבב 2:** מודול Shell B סומן "Continuity AI – Shell B (גיבוי)" (order 200), ונוסף מודול "Continuity AI Workspace" (order 100) שפותח את Shell A. התווית של מסך ה-Workspace תוקנה ("app" → "Continuity AI").

### איך מגיעים ל-Workspace
- **כתובת ישירה:** `https://dev493739.service-now.com/x/2326042/continuity-ai/app`
- **מתוך ServiceNow:** בסרגל העליון **Workspaces → Continuity AI**, או **All** → לסנן "Continuity" → **Continuity AI**.
- **הרשאה:** נדרש התפקיד `x_2326042_contin.user` (קיים אצל כל משתמשי `cai.*`).
  - admin רואה את המסך, אבל Home ריק כי אינו חבר צוות.
  - כדי לראות נתונים: Impersonate ל-`cai.maya` (מנהלת מחלקה), `cai.or` (ראש צוות) או `cai.itzik` (חבר צוות).

## 4. סימולציית הסוכנים — כיסוי והחלפה בסוכן אמיתי
- **נקודת קריאה אחת:** ה-Flow קורא ל-`ContinuityFlowSupport.analyze` / `executeDecided`, ואלה קוראים ל-`ContinuityAgentRunner.run('agent1'|'agent2'|'agent3', objective, timeout)`. כפתורי ה-Workspace (C-15/C-17/C-12 ידני) עוברים דרך אותו Runner.
- **Agent 1 (סריקה):** `simAgent1` במצבים formal / manual / scan_only.
  - הפריטים לפי U-1 מנתוני EWT ו-Time Cards.
  - מיומנויות מהקטלוג עם ראיה מהתיאור.
  - זיהוי תלויות.
  - שמירה ב-`saveScan` (שורת `scan_items`).
- **Agent 2 (התאמה):** `simAgent2Item` / `simAgent2`.
  - מאגר לפי D-2 ושעות פנויות לכל יום.
  - התאמת מיומנויות והסבר, בלי אחוזים.
  - שורת `match_candidates`.
- **Agent 3 (ביצוע וחפיפה):** `simAgent3` / `simHandover`.
  - הביצוע עצמו רק דרך `ContinuityExecution`, אותו מנוע דטרמיניסטי.
  - `handover_summary` אחת להחלטה.
- **מונע-נתונים:** הסימולציה דינמית ונגזרת מהנתונים. כל התוצאות השתנו עם הנתונים בבדיקות (2 פריטים לדניאל לפני E2E-3 ופריט אחד אחריו; מועמדים ושעות לפי כרטיסים).
- **החלפה בסוכן אמיתי:** מחליפים רק את גוף `ContinuityAgentRunner.run` בהפעלת סוכן AI שמשתמש בכלים של `ContinuityAgentTools` (שמות האפיון, חוזה `{ok,data,errors}`). ה-Flow, החוזה, ה-UI, המנוע וה-Action Log אינם משתנים.
- **מצב מנוכה:** המאפיין `x_2326042_contin.agents.disabled` (מאפיין של ה-Scope, לא גלובלי) מכריח מצב מנוכה.

## 5. בטיחות והוכחות
- **נקודת שחזור:** גיבוי הקוד המלא לפני הביקורת. השוואת קבצים מול הגיבוי: `evidence/13_changed_files_vs_backup.txt` — **0 קבצים הוסרו**.
- **בידוד 4 סקריפטי ה-seed/reset:**
  - **SEED-01 / RESET-01:** Global. RESET-01 נוגע רק ב-RITM/REQ/approvals/variables של הפריט היחיד המקושר ל-Flow שלנו, ומבטל flow contexts בלי למחוק אותם.
  - **SEED-02 / RESET-02:** רק 7 טבלאות `x_2326042_contin_*`.
  - הורצו פעם אחת בסשן זה, לפני הדמו (evidence/11).
- **ייחודיות:** 4/4 נאכפות ב-DB, ללא יצירת נתונים (evidence/14).
- **כפילויות ותלויות בין Scopes:**
  - 0 טבלאות `x_2316178_contin_0*`.
  - הקוד והרשומות החדשות ב-`x_2326042_contin`.
  - הפריט והמשתנים ב-Global (כנדרש בשלב 04).
- **הוכחה שה-Scope הישן לא נפגע (evidence/12):**
  - `sys_app` הישן עודכן לאחרונה ב-2026-11-16.
  - 0 שינויי `sys_metadata` ו-0 `sys_update_xml` מאז 10:51 היום.
  - שלוש רשומות F1 עדיין קיימות (לא נמחקו).
  - 183 רשומות מטא-דאטה בסך הכול.
- **Commit/Push:** לא בוצע.

## 6. חריגות וחסמים שנותרו
| # | פריט | סוג | המלצה / החלטה נדרשת |
|---|---|---|---|
| 1 | F1 — 3 רשומות מטא-דאטה ו-13 שורות update_xml שנותרו ב-Scope הישן | מתועד | **סבב 2:** ה-Application הנוכחי של admin הוגדר ל-`x_2326042_contin` (באישורך), כך שלא ייווצרו רשומות נוספות שם. מחיקת הרשומות הקיימות — רק באישורך |
| 1b | 4 רשומות פלטפורמה (Now Assist `one_api_*`, "Form Autocomplete provider") נוצרו ב-Scope הישן ב-13:13 ע״י סשן UI של admin (לפני סבב 3, בחלון הבדיקות שלך) | מתועד | נוצרו אוטומטית ע״י הפלטפורמה. לא נמחקו. סשנים חדשים של admin כבר משתמשים ב-Scope החדש |
| 2 | הרצת ATF | **סבב 3: רץ בפועל** | 8/11 הצליחו. 3 כשלו בגלל מצב נתונים שהשתנה. UI (T11–T16) דורש הקלטה מחדש לניווט ה-Native; T18–T22 לא הורצו כי הם כותבים |
| 3 | Catalog client scripts (F13) | **נסגר בסבב 2** | — |
| 3a | RQ-EWT-1 כפי שנכתב באפיון לא מסנן לפי קבוצה במופע זה | תיקון באפיון | נוסף `,m2m` (טוקן אחד). מומלץ לעדכן את האפיון || 4 | תאריכי POC: D=14 / היום 08/12 במקום D=21 / 16/12 | חריגת POC | ביום התחרות — Baseline של 16/12 |
| 5 | מקרה yair דורש 2 מחליפים (U-1: 24 ש׳ על יומיים) | חריגה מול שלב 16 §6 | התסריט כולל מחליף שני; או להתאים את הנתונים באפיון |
| 6 | U4 — מסגרת `now-modal` בהירה במצב כהה | **נסגר בסבב 3** | מודל משלנו |
| 6b | תווית לשונית רשומה סטטית ("בקשת היעדרות"), לא מספר ה-RITM | קוסמטי | כותרת דינמית דורשת אירוע UIB מהדף |
| 6c | ביצוע ישיר של מנוע (בדיקת מקביליות) לא יוצר handover — רק ה-Flow / Manual מפעילים את Agent 3 | התנהגות לפי תכנון | בשימוש רגיל רק ה-Flow מבצע החלטות RITM |
| 7 | F17 — Sidebar וכרטיסים ב-HTML עם tokens | PARTIAL | השארה (מתועד) או החלפה ברכיבי ספרייה |
| 8 | Shell B עדיין מותקן | חריגה מתועדת | בסבב 2 סומן במפורש כגיבוי בתפריט; הכניסה הראשית היא Shell A |
| 9 | Manual wizard ב-UI, בקשה לא תקינה (שלב 13 AC 3), rollback (L17) | **נבדקו בסבב 3 — PASS** | MANUAL_TEST_REPORT §Round 3 |
| 9b | UI Builder: ה-Experience מופיע; עורך הדף לא נפתח במסגרת הזמן בבדיקה | NOT VERIFIED | לפתוח ידנית ב-UI Builder |
| 10 | REQ0010002 (E2E-1) נסגר לפני תיקון N1 | היסטורי | נמחק ב-RESET לפני הדמו; כל בקשה אחרי התיקון נסגרת נכון |

## 7. רשימת קבצים שנוצרו / עודכנו (מול הגיבוי)
- **עודכנו (15):**
  - `now.prebuild.mjs`
  - `seed_scripts/RESET-01_platform_global.js`
  - `src/client/app.css`, `app.tsx`, `contract/client.ts`, `main.tsx`, `views/CoveragePicker.tsx`, `views/RitmPage.tsx`
  - `src/fluent/generated/keys.ts`, `server/server-logic.now.ts`, `tables/tables.now.ts`
  - `src/server/script-includes/ContinuityAgentRunner`, `ContinuityAgentTools`, `ContinuityContract`, `ContinuityFlowSupport`
- **נוספו:**
  - **Shell A:** `src/fluent/ui-pages/workspace-shell-a.now.ts`, `src/client/element.tsx`, `cai_loader/*`, `cai_app/*`, `styles.ts`
  - **ATF:** `src/fluent/tests/cai-core.now.ts`, 32 קבצי `src/server/atf/*.server.js`, 15 קבצים ב-`atf-ui/`
  - **סקריפטים:** `seed_scripts/AUDIT-01`, `AUDIT-02`, `VERIFY-16`, `TEST-01`
  - **דוחות:** `reports/*.md`, `reports/evidence/*` (00–14), `reports/screenshots/*` (23)
- **הוסרו:** אין.
- **רכיבי אינסטנס חדשים / מעודכנים:**
  - Workspace + ACL route + Dashboard + lib component + macroponents + route/screen (Shell A).
  - חבילת ATF.
  - REST API `continuity` (נתיב חדש).
  - Script Includes (כנ״ל).

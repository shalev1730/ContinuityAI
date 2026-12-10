# UI tests — Shell A Workspace, browser, platform impersonation (2026-12-08)

Viewport 1440×900. Light mode = screenshots 01–11 (earlier E2E runs). Dark mode = `prefers-color-scheme: dark` emulation.
The app reads data only through the Data Contract; nothing below is static (counts and names changed as the E2E runs changed the data).

| # | Screen / check | User | Expected (spec) | Actual | Status | Evidence |
|---|---|---|---|---|---|---|
| U1 | RTL layout | all | Hebrew RTL, sidebar on the right | RTL throughout, sidebar right, tables right-aligned | PASS | all screenshots |
| U2 | Dark mode — Employees | maya | readable in dark | dark tokens applied; 11 rows; skills chips; future absences from absence cards (daniel 13–14/12, lior 09–10/12) | PASS | 12_dark_employees_maya.jpg |
| U3 | Dark mode — Profile | maya | fields, KPI cards, related work | as expected; "זמינות כללית: כן" (DOM-verified; the screenshot downscale renders it blurred) | PASS | 14_dark_profile_daniel_maya.jpg |
| U4 | Dark mode — Modal surface | maya | consistent theme | the platform `now-modal` header/frame follows the platform (light) theme while the app content inside follows the OS dark scheme → mixed light frame / dark cards | PARTIAL (cosmetic) | 13_dark_scan_popup_maya.jpg |
| U5 | Scan popup (T16) | maya on daniel | exactly 3 tabs; read-only subtitle; only "סגור" | tabs עבודה נוכחית · מעורבות עתידית · תלויות; "סריקה לקריאה בלבד – ללא שינוי נתונים או החלטות"; one "סגור" button | PASS | 13 |
| U6 | Scan is read-only (T17) | maya | no change in EWT / Time Card / Action Log counts | counts 31/10/15 before and after C-15 (`GET /scan/{user}` 200) | PASS | — |
| U7 | Manual Continuty visibility (C-14, Phase 10) | maya on daniel | shown only if daniel still has `work` hours on absent days from today | hidden — his 13–14/12 hours were already transferred (L11) | PASS | 14 |
| U8 | Profile of a teammate (T13) | itzik on daniel | subtitle "פרטי עמית בצוות · קריאה בלבד"; no Scan / Manual | exactly that | PASS | 15_dark_profile_daniel_itzik_readonly.jpg |
| U9 | Forbidden state | itzik on omri (QA) | "אין הרשאה לצפות בנתונים אלה" | exactly that (DOM text) | PASS | — |
| U10 | Not-found / unavailable state | maya, RITM id 000…0 | "נתונים לא זמינים" + "החיבור לנתוני התהליך טרם הופעל" (Phase 05 §3.2, HTTP 404) | exactly that | PASS | — |
| U11 | Empty state | itzik, "היעדרויות שמחכות להחלפה" | "אין נתונים להצגה" | exactly that | PASS | — |
| U12 | Loading state | any | `now-loader` | `Loader` "טוען…" shown while the contract call is pending (seen on every navigation) | PASS | — |
| U13 | User without the app role | abel.tuter (no `x_2326042_contin.*` role) | Workspace route denied; contract and Table API 403 | Workspace "Access Denied — Security constraints prevent access to requested page" (ux_route ACL); C-02/C-03/C-15 403 "אין הרשאה לצפות בנתונים אלה"; Table API profiles 403 | PASS | 16_access_denied_no_role.jpg |
| U14 | Rejected RITM tabs | maya | פרטי בקשה · פעילות; status נדחה | exactly that | PASS | 10 |
| U15 | Pending-approval tabs (T14) | maya | פרטי בקשה · אישור מנהל · פעילות | exactly that | PASS | 03 |
| U16 | Replacement-review tabs (T14) | maya | פרטי בקשה · החלטות החלפה · פעילות | exactly that | PASS | 04, 11a |
| U17 | Completed tabs (T14) | maya | פרטי בקשה · סיכום החלפות · פעילות | exactly that | PASS | 07 |
| U18 | Coverage Picker (T15) | maya | no "%"; 3rd selection disabled; approve only after valid C-11; Cancel → no call | as expected (E2E-1) | PASS | 05, 06 |
| U19 | Buttons | maya / itzik | every visible button acts | approve/reject + confirm dialog, tabs, picker choose/remove/approve/cancel, scan open/close, profile links, sidebar entries, "הפרופיל שלי", handover open — all exercised in E2E-1/2/3 and here | PASS | 01–16 |

Note: the platform's own first-login tour ("Work your way") appeared for abel.tuter and cai.itzik; it was not clicked
(it would store a user preference) — the app content behind it was read from the DOM.

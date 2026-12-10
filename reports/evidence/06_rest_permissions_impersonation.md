# REST permission battery under real impersonation (2026-12-08, browser, platform impersonation endpoint)

Method: as admin, `POST /api/now/ui/impersonate/<user>` (the endpoint the UI "Impersonate user" dialog uses), then direct
`fetch()` calls from the same session to the Table API and the Data Contract (`/api/x_2326042_contin/continuity/v1`).
Baseline data (no RITMs). Expected values from Phase 02 / 05 / 06 / 10 / 14.

| Check | maya (dept head) | or (team lead) | itzik (member) | Expected | Result |
|---|---|---|---|---|---|
| C-01 flags | head=true lead=false | head=false lead=true | false/false | spec | PASS |
| Table API profiles readable | 11 | 6 | 6 | 11/6/6 | PASS |
| Table API project tasks | 6 (all) | 4 (DEV) | 4 (DEV) | scoped by group | PASS |
| Table API time cards | 8 | — | — | ACL scoped | PASS |
| C-02 manager cards | 0 / 0 | 0 / 0 | null / null | null for non-managers (D-7) | PASS |
| C-05 teams | DEV,Integration,QA | DEV | DEV | D-7 | PASS |
| C-05 DEV 2026-12-06 | work 5 / available 48 / 10% | | | 6 members × 8 h (maya counted, D-2) | PASS |
| C-14 on daniel | scan ✔ manual ✘ | scan ✔ manual ✘ | scan ✘ manual ✘ | manual only with absence ahead (none yet) | PASS |
| C-14 on self | scan ✔ | scan ✔ | scan ✔ | self scan | PASS |
| C-15 scan daniel (direct REST) | 200 | 200 | **403** | member may not scan a colleague | PASS |
| C-16 manual items daniel (direct REST) | 200 | **403** | **403** | D-6 department head only | PASS |
| C-17 analyze (direct REST) | — | **403** | **403** | D-6 | PASS |
| Table API create action_log | **403** | — | — | append-only, no create ACL | PASS |
| Table API update time_card | **403** | — | — | no write ACL | PASS |
| Table API create employee_profile | **403** | — | — | no create ACL | PASS |
| Table API create time_card | — | **403** | **403** | no create ACL | PASS |
| C-15 scan daniel as maya | 2 current tasks with catalog skills + explanation from description | | | Agent 1 simulation, data-driven | PASS |

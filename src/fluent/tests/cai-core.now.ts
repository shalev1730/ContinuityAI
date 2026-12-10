/**
 * Phase 08 — ATF suite 'CAI – Core' (CAI-T01 … CAI-T22). Read-only tests first, write tests last.
 * Server steps run under ATF impersonation (ACLs apply). UI steps use uiTestScript inside the Workspace element's shadow root.
 * Async Flow waits poll up to 120 s (Phase 15 §4).
 * Round 4: RITMs are located through sc_item_option_mtom (R4-04) — never 'variables.<name>' on sc_req_item. Read-only tests use
 * explicit, stable RITM numbers / exact seed identifiers (R4-05). Write tests T18–T22 are SELF-CONTAINED: each creates its own
 * isolated fixture (week 2027-04-04, 'CAI-ATF' tasks) and orders its own request marked in absence_description
 * ('CAI-ATF-T18' …), because ATF rolls back each test's own changes when the test ends. C-12 now executes a RITM decision at
 * once and finishes the request when all items are done (R4-10), so T21 no longer waits for the Flow loop.
 * UI tests target the native Workspace rail and path routes (R4-06).
 */
import { Test, TestSuite } from '@servicenow/sdk/core'

export const CAI_T01 = Test({ $id: Now.ID['CAI_T01'], name: 'CAI-T01', description: 'Data model: 7 tables, field counts, choices', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T01_s1'], script: Now.include('../../server/atf/T01.server.js') })
})

export const CAI_T02 = Test({ $id: Now.ID['CAI_T02'], name: 'CAI-T02', description: 'Security: readable profiles maya 11 / or 6 / itzik 6', active: true, failOnServerError: true }, (atf) => {
    atf.server.impersonate({ $id: Now.ID['CAI_T02_s1'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T02_s2'], script: Now.include('../../server/atf/T02_maya.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T02_s3'], user: '76e0965593815b10be68f925b503d689' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T02_s4'], script: Now.include('../../server/atf/T02_or.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T02_s5'], user: 'b2e0965593815b10be68f925b503d692' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T02_s6'], script: Now.include('../../server/atf/T02_itzik.server.js') })
})

export const CAI_T03 = Test({ $id: Now.ID['CAI_T03'], name: 'CAI-T03', description: 'Security: Action Log of QA users hidden from itzik, visible to maya', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T03_s1'], script: Now.include('../../server/atf/T03_setup.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T03_s2'], user: 'b2e0965593815b10be68f925b503d692' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T03_s3'], script: Now.include('../../server/atf/T03_itzik.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T03_s4'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T03_s5'], script: Now.include('../../server/atf/T03_maya.server.js') })
})

export const CAI_T04 = Test({ $id: Now.ID['CAI_T04'], name: 'CAI-T04', description: 'Security: Action Log canWrite/canDelete false for admin and maya', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T04_s1'], script: Now.include('../../server/atf/T03_setup.server.js') })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T04_s2'], script: Now.include('../../server/atf/T04_admin.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T04_s3'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T04_s4'], script: Now.include('../../server/atf/T04_maya.server.js') })
})

export const CAI_T05 = Test({ $id: Now.ID['CAI_T05'], name: 'CAI-T05', description: 'Seed: exact seed population (6 seed tasks / plans by number), PRJTASK001247 = 24, D multiple of 7, Sundays', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T05_s1'], script: Now.include('../../server/atf/T05.server.js') })
})

export const CAI_T06 = Test({ $id: Now.ID['CAI_T06'], name: 'CAI-T06', description: 'Catalog: Global item, 4 mandatory variables, 6 reasons, flow bound', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T06_s1'], script: Now.include('../../server/atf/T06.server.js') })
})

export const CAI_T07 = Test({ $id: Now.ID['CAI_T07'], name: 'CAI-T07', description: 'Contract C-01: role flags and today', active: true, failOnServerError: true }, (atf) => {
    atf.server.impersonate({ $id: Now.ID['CAI_T07_s1'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T07_s2'], script: Now.include('../../server/atf/T07_maya.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T07_s3'], user: '76e0965593815b10be68f925b503d689' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T07_s4'], script: Now.include('../../server/atf/T07_or.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T07_s5'], user: 'b2e0965593815b10be68f925b503d692' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T07_s6'], script: Now.include('../../server/atf/T07_itzik.server.js') })
})

export const CAI_T08 = Test({ $id: Now.ID['CAI_T08'], name: 'CAI-T08', description: 'Contract C-03: itzik no QA, maya all demo RITMs (demo state)', active: true, failOnServerError: true }, (atf) => {
    atf.server.impersonate({ $id: Now.ID['CAI_T08_s1'], user: 'b2e0965593815b10be68f925b503d692' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T08_s2'], script: Now.include('../../server/atf/T08_itzik.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T08_s3'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T08_s4'], script: Now.include('../../server/atf/T08_maya.server.js') })
})

export const CAI_T09 = Test({ $id: Now.ID['CAI_T09'], name: 'CAI-T09', description: 'Contract C-08: RITM0010011 completed, RITM0010014 / RITM0010013 rejected; itzik 403 on a QA request (D-7)', active: true, failOnServerError: true }, (atf) => {
    atf.server.impersonate({ $id: Now.ID['CAI_T09_s1'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T09_s2'], script: Now.include('../../server/atf/T09_maya.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T09_s3'], user: 'b2e0965593815b10be68f925b503d692' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T09_s4'], script: Now.include('../../server/atf/T09_itzik.server.js') })
})

export const CAI_T10 = Test({ $id: Now.ID['CAI_T10'], name: 'CAI-T10', description: 'Contract C-14/C-16/C-17 (R4-17): head keeps the action with no work (empty C-16), member gets 403', active: true, failOnServerError: true }, (atf) => {
    atf.server.impersonate({ $id: Now.ID['CAI_T10_s1'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T10_s2'], script: Now.include('../../server/atf/T10_maya.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T10_s3'], user: 'b2e0965593815b10be68f925b503d692' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T10_s4'], script: Now.include('../../server/atf/T10_itzik.server.js') })
})

export const CAI_T11 = Test({ $id: Now.ID['CAI_T11'], name: 'CAI-T11', description: 'UI: Workspace opens on דף הבית; rail = 5 app entries in order, no generic Home; List only for admin, last', active: true, failOnServerError: true }, (atf) => {
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T11_s1'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T11.ui.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T11_s2'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T11b.ui.js') })
})

export const CAI_T12 = Test({ $id: Now.ID['CAI_T12'], name: 'CAI-T12', description: 'UI: Employees rows maya 11 / or 6 / itzik 6', active: true, failOnServerError: true }, (atf) => {
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T12_s1'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T12.ui.js') })
})

export const CAI_T13 = Test({ $id: Now.ID['CAI_T13'], name: 'CAI-T13', description: 'UI: daniel profile tab as itzik: read-only subtitle, no סריקת משימות / החלפה יזומה', active: true, failOnServerError: true }, (atf) => {
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T13_s1'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T13.ui.js') })
})

export const CAI_T14 = Test({ $id: Now.ID['CAI_T14'], name: 'CAI-T14', description: 'UI: RITM tab sets by uiPhase (RITM0010011 completed, RITM0010014 rejected, open phases if present)', active: true, failOnServerError: true }, (atf) => {
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T14_s1'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T14.ui.js') })
})

export const CAI_T15 = Test({ $id: Now.ID['CAI_T15'], name: 'CAI-T15', description: 'UI: Coverage Picker rules (needs one request in replacement_review)', active: true, failOnServerError: true }, (atf) => {
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T15_s1'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T15.ui.js') })
})

export const CAI_T16 = Test({ $id: Now.ID['CAI_T16'], name: 'CAI-T16', description: 'UI: Scan popup (סריקת משימות) 3 tabs, read-only subtitle, only סגירה', active: true, failOnServerError: true }, (atf) => {
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T16_s1'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T16.ui.js') })
})

export const CAI_T17 = Test({ $id: Now.ID['CAI_T17'], name: 'CAI-T17', description: 'Read-only proof: Scan changes no data', active: true, failOnServerError: true }, (atf) => {
    atf.server.impersonate({ $id: Now.ID['CAI_T17_s1'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T17_s2'], script: Now.include('../../server/atf/T17_maya.server.js') })
})

export const CAI_T18 = Test({ $id: Now.ID['CAI_T18'], name: 'CAI-T18', description: 'Flow: order as lior (isolated week, marker CAI-ATF-T18) -> RITM + approval for maya', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T18_s0'], script: Now.include('../../server/atf/T18_setup.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T18_s1'], user: 'f2e0965593815b10be68f925b503d68f' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T18_s2'], script: Now.include('../../server/atf/T18_order_lior.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T18_s3'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T18_wait.ui.js') })
})

export const CAI_T19 = Test({ $id: Now.ID['CAI_T19'], name: 'CAI-T19', description: 'Flow: own request (CAI-ATF-T19) approved as maya -> freeze cards on workdays, max_daily_hours', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T19_s00'], script: Now.include('../../server/atf/T18_setup.server.js') }) // same isolated lior fixture, created as the ATF runner
    atf.server.impersonate({ $id: Now.ID['CAI_T19_s0a'], user: 'f2e0965593815b10be68f925b503d68f' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T19_s0b'], script: Now.include('../../server/atf/T19_order_lior.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T19_s0c'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T19_wait_approval.ui.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T19_s1'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T19_s2'], script: Now.include('../../server/atf/T19_approve_maya.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T19_s3'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T19_wait.ui.js') })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T19_s4'], script: Now.include('../../server/atf/T19_check.server.js') })
})

export const CAI_T20 = Test({ $id: Now.ID['CAI_T20'], name: 'CAI-T20', description: 'Flow: rejection (CAI-ATF-T20) closes RITM and REQ, uiPhase rejected', active: true, failOnServerError: true }, (atf) => {
    atf.server.impersonate({ $id: Now.ID['CAI_T20_s1'], user: 'b2e0965593815b10be68f925b503d692' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T20_s2'], script: Now.include('../../server/atf/T20_order_itzik.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T20_s3'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T20_wait_approval.ui.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T20_s4'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T20_s5'], script: Now.include('../../server/atf/T20_reject_maya.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T20_s6'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T20_wait_closed.ui.js') })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T20_s7'], script: Now.include('../../server/atf/T20_check.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T20_s8'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T20_s9'], script: Now.include('../../server/atf/T20_phase_maya.server.js') })
})

export const CAI_T21 = Test({ $id: Now.ID['CAI_T21'], name: 'CAI-T21', description: 'Execution: own request (CAI-ATF-T21); C-12 valid -> immediate transfer + close, is_replacement, idempotent repeat', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T21_s00'], script: Now.include('../../server/atf/T18_setup.server.js') }) // same isolated lior fixture, created as the ATF runner
    atf.server.impersonate({ $id: Now.ID['CAI_T21_s0a'], user: 'f2e0965593815b10be68f925b503d68f' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T21_s0b'], script: Now.include('../../server/atf/T21_order_lior.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T21_s0c'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T21_wait_approval.ui.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T21_s0d'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T21_s0e'], script: Now.include('../../server/atf/T21_approve_maya.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T21_s0f'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T21_wait_agents.ui.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T21_s1'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T21_s2'], script: Now.include('../../server/atf/T21_decide_maya.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T21_s3'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T21_wait.ui.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T21_s4'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T21_s5'], script: Now.include('../../server/atf/T21_check_maya.server.js') })
})

export const CAI_T22 = Test({ $id: Now.ID['CAI_T22'], name: 'CAI-T22', description: 'Execution: own request (CAI-ATF-T22); 3 replacements -> blocked, logged, no transfer', active: true, failOnServerError: true }, (atf) => {
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T22_s0'], script: Now.include('../../server/atf/T22_setup.server.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T22_s1'], user: '36e0965593815b10be68f925b503d68c' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T22_s2'], script: Now.include('../../server/atf/T22_order_daniel.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T22_s3'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T22_wait_approval.ui.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T22_s4'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T22_s5'], script: Now.include('../../server/atf/T22_approve_maya.server.js') })
    atf.uiTestScript.runTest({ $id: Now.ID['CAI_T22_s6'], timeout: Duration({ minutes: 5 }), script: Now.include('../../../atf-ui/T22_wait_agents.ui.js') })
    atf.server.impersonate({ $id: Now.ID['CAI_T22_s7'], user: 'e6e0965593815b10be68f925b503d680' })
    atf.server.runServerSideScript({ $id: Now.ID['CAI_T22_s8'], script: Now.include('../../server/atf/T22_three_maya.server.js') })
})

export const caiCore = TestSuite({ $id: Now.ID['cai_core_suite'], name: 'CAI – Core', description: 'Continuity AI core acceptance tests (Phase 08)', tests: [CAI_T01, CAI_T02, CAI_T03, CAI_T04, CAI_T05, CAI_T06, CAI_T07, CAI_T08, CAI_T09, CAI_T10, CAI_T11, CAI_T12, CAI_T13, CAI_T14, CAI_T15, CAI_T16, CAI_T17, CAI_T18, CAI_T19, CAI_T20, CAI_T21, CAI_T22] })

/* The subset that is safe to run on the demo instance — server-side checks only (T01–T10, T17).
 * T03 inserts one probe Action Log row that ATF rolls back. T18–T22 order / approve / allocate through the real Flow in the
 * isolated ATF week and are NOT in this suite: their synchronous writes are rolled back by ATF, but what the Flow writes
 * asynchronously (approval, freeze cards, Agent 1/2 rows) is not — run them only with approval. T11–T16 (UI) need the
 * Client Test Runner. */
export const caiCoreSafe = TestSuite({
    $id: Now.ID['cai_core_safe_suite'],
    name: 'CAI – Core (safe, server)',
    description: 'Continuity AI server-side ATF checks safe for the demo instance (T01–T10, T17)',
    active: true,
    tests: [CAI_T01, CAI_T02, CAI_T03, CAI_T04, CAI_T05, CAI_T06, CAI_T07, CAI_T08, CAI_T09, CAI_T10, CAI_T17],
})

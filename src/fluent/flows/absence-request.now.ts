/**
 * Phase 13 — Flow "Continuity – Absence Request" (bound to the catalog item through sc_cat_item.flow_designer_flow).
 * portal request → validation → department-head approval → freeze → Agent 1 + Agent 2 (simulated)
 * → 30 s decision loop with Agent 3 (FL-1, FL-2) → freeze→absence (FL-3) → close.
 * The Flow orchestrates; server components validate and write. Conditions use data pills only.
 */
import { Flow, wfa, action, trigger } from '@servicenow/sdk/automation'
import {
    validateRequest,
    resolveApprover,
    createFreezeCards,
    analyzeImpact,
    runStatus,
    executeDecided,
    finalizeRequest,
    closeRequest,
} from '../actions/continuity-actions.now'

export const absenceRequestFlow = Flow(
    {
        $id: Now.ID['flow_absence_request'],
        name: 'Continuity – Absence Request',
        description: 'Absence request process for the catalog item "בקשת היעדרות"',
        runAs: 'system',
    },
    wfa.trigger(trigger.application.serviceCatalog, { $id: Now.ID['flow_trigger_catalog'] }, { run_flow_in: 'background' }),
    (params) => {
        // 1 Validate
        const v = wfa.action(validateRequest, { $id: Now.ID['f_validate'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
        wfa.flowLogic.if({ $id: Now.ID['f_if_invalid'], condition: `${wfa.dataPill(v.ok, 'boolean')}=false` }, () => {
            wfa.action(closeRequest, { $id: Now.ID['f_close_invalid'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string'), complete: 'no', note: wfa.dataPill(v.message, 'string') })
            wfa.flowLogic.endFlow({ $id: Now.ID['f_end_invalid'] })
        })

        // 2 Approver   3 Approval (decided in the Workspace through C-09)
        const approver = wfa.action(resolveApprover, { $id: Now.ID['f_approver'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
        const approval = wfa.action(
            action.core.askForApproval,
            { $id: Now.ID['f_approval'] },
            {
                record: wfa.dataPill(params.trigger.request_item, 'reference'),
                table: 'sc_req_item',
                approval_reason: 'אישור בקשת היעדרות על ידי מנהל/ת המחלקה',
                approval_conditions: wfa.approvalRules({
                    conditionType: 'OR',
                    ruleSets: [
                        {
                            action: 'ApprovesRejects',
                            conditionType: 'AND',
                            rules: [[{ ruleType: 'Any', users: [`${wfa.dataPill(approver.approver_sys_id, 'string')}`], groups: [], manual: false }]],
                        },
                    ],
                }),
            }
        )
        wfa.flowLogic.if({ $id: Now.ID['f_if_rejected'], condition: `${wfa.dataPill(approval.approval_state, 'choice')}=rejected` }, () => {
            wfa.action(closeRequest, { $id: Now.ID['f_close_rejected'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string'), complete: 'no', note: 'הבקשה נדחתה' })
            wfa.flowLogic.endFlow({ $id: Now.ID['f_end_rejected'] })
        })

        // 4 Freeze   5–6 Agent 1 + Agent 2 (simulated)
        wfa.action(createFreezeCards, { $id: Now.ID['f_freeze'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
        wfa.action(analyzeImpact, { $id: Now.ID['f_analyze'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })

        // 7 Zero items? → straight to finalize.   8 Decision loop (FL-2: execute every decided item)
        // R4-10: decisions are executed at once by C-12, which also finishes the request when all items are done.
        // This loop is the fallback executor and the period-end closer. The platform caps a loop at 1000 iterations,
        // so the wait is 4 h (≈166 days of life) instead of 30 s (≈8.6 h — that limit killed RITM0010009's Flow).
        const first = wfa.action(runStatus, { $id: Now.ID['f_status_first'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
        wfa.flowLogic.if({ $id: Now.ID['f_if_items'], condition: `${wfa.dataPill(first.items, 'integer')}>0` }, () => {
            wfa.flowLogic.doTheFollowing({ $id: Now.ID['f_loop'], label: 'Wait for manager decisions' }, () => {
                wfa.flowLogic.waitForADuration({ $id: Now.ID['f_wait'], durationType: 'explicit_duration', duration: Duration({ hours: 4 }) })
                const s1 = wfa.action(runStatus, { $id: Now.ID['f_status_loop'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
                wfa.flowLogic.if({ $id: Now.ID['f_if_decided'], condition: `${wfa.dataPill(s1.decided_pending, 'integer')}>0` }, () => {
                    wfa.action(executeDecided, { $id: Now.ID['f_execute'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
                })
                const s2 = wfa.action(runStatus, { $id: Now.ID['f_status_after'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
                wfa.flowLogic.until(`${wfa.dataPill(s2.stop, 'string')}=yes`)
            })
        })

        // 9 Finalize (FL-3)   10 Close
        const fin = wfa.action(finalizeRequest, { $id: Now.ID['f_finalize'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string') })
        wfa.action(closeRequest, { $id: Now.ID['f_close_final'] }, { ritm: wfa.dataPill(params.trigger.request_item.sys_id, 'string'), complete: wfa.dataPill(fin.complete, 'string'), note: wfa.dataPill(fin.note, 'string') })
    }
)

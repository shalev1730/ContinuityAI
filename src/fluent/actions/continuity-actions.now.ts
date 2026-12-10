/**
 * Phase 13 §4 — one custom action per ContinuityFlowSupport method (single script step each).
 * Agent steps call the simulated agents (user decision for the POC instance) through ContinuityAgentRunner.
 */
import { Action, wfa, actionStep } from '@servicenow/sdk/automation'
import { StringColumn, BooleanColumn, IntegerColumn } from '@servicenow/sdk/core'

export const validateRequest = Action(
    {
        $id: Now.ID['act_validate_request'],
        name: 'Continuity – Validate Request',
        description: 'Server validation of the absence request form',
        access: 'package_private',
        inputs: { ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }) },
        outputs: { ok: BooleanColumn({ label: 'OK' }), message: StringColumn({ label: 'Message', maxLength: 1000 }) },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_validate_request_step'], label: 'Validate' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    var r = new x_2326042_contin.ContinuityFlowSupport().validateRequest(inputs.ritm);
    outputs.ok = r.ok;
    outputs.message = r.message;
})(inputs, outputs);`,
                inputVariables: { ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') } },
                outputVariables: { ok: BooleanColumn({ label: 'OK' }), message: StringColumn({ label: 'Message', maxLength: 1000 }) },
            }
        )
        wfa.assignActionOutputs(params.outputs, { ok: wfa.dataPill(s.ok, 'boolean'), message: wfa.dataPill(s.message, 'string') })
    }
)

export const resolveApprover = Action(
    {
        $id: Now.ID['act_resolve_approver'],
        name: 'Continuity – Resolve Approver',
        description: 'absent_user -> Employee Profile -> department.dept_head',
        access: 'package_private',
        inputs: { ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }) },
        outputs: { approver_sys_id: StringColumn({ label: 'Approver sys_id', maxLength: 32 }) },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_resolve_approver_step'], label: 'Resolve approver' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    outputs.approver_sys_id = new x_2326042_contin.ContinuityFlowSupport().resolveApprover(inputs.ritm).approver_sys_id;
})(inputs, outputs);`,
                inputVariables: { ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') } },
                outputVariables: { approver_sys_id: StringColumn({ label: 'Approver sys_id', maxLength: 32 }) },
            }
        )
        wfa.assignActionOutputs(params.outputs, { approver_sys_id: wfa.dataPill(s.approver_sys_id, 'string') })
    }
)

export const createFreezeCards = Action(
    {
        $id: Now.ID['act_create_freeze'],
        name: 'Continuity – Create Freeze Cards',
        description: 'Weekly freeze Time Cards for the absence window (replay-safe)',
        access: 'package_private',
        inputs: { ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }) },
        outputs: { ok: BooleanColumn({ label: 'OK' }), cards: IntegerColumn({ label: 'Cards' }), days: IntegerColumn({ label: 'Days' }) },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_create_freeze_step'], label: 'Create freeze cards' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    var r = new x_2326042_contin.ContinuityFlowSupport().createFreezeCards(inputs.ritm);
    outputs.ok = r.ok; outputs.cards = r.cards; outputs.days = r.days;
})(inputs, outputs);`,
                inputVariables: { ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') } },
                outputVariables: { ok: BooleanColumn({ label: 'OK' }), cards: IntegerColumn({ label: 'Cards' }), days: IntegerColumn({ label: 'Days' }) },
            }
        )
        wfa.assignActionOutputs(params.outputs, { ok: wfa.dataPill(s.ok, 'boolean'), cards: wfa.dataPill(s.cards, 'integer'), days: wfa.dataPill(s.days, 'integer') })
    }
)

export const analyzeImpact = Action(
    {
        $id: Now.ID['act_analyze'],
        name: 'Continuity – Analyze Impact and Recommend',
        description: 'Agent 1 (formal) + Agent 2 for the RITM; degraded mode leaves a work note',
        access: 'package_private',
        inputs: { ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }) },
        outputs: { degraded: BooleanColumn({ label: 'Degraded' }) },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_analyze_step'], label: 'Analyze and recommend' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    outputs.degraded = new x_2326042_contin.ContinuityFlowSupport().analyze(inputs.ritm).degraded;
})(inputs, outputs);`,
                inputVariables: { ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') } },
                outputVariables: { degraded: BooleanColumn({ label: 'Degraded' }) },
            }
        )
        wfa.assignActionOutputs(params.outputs, { degraded: wfa.dataPill(s.degraded, 'boolean') })
    }
)

export const runStatus = Action(
    {
        $id: Now.ID['act_run_status'],
        name: 'Continuity – Run Status',
        description: 'Items, decided-but-not-executed items and the loop stop flag (FL-1 / FL-2)',
        access: 'package_private',
        inputs: { ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }) },
        outputs: {
            items: IntegerColumn({ label: 'Items' }),
            decided_pending: IntegerColumn({ label: 'Decided pending' }),
            stop: StringColumn({ label: 'Stop', maxLength: 10 }),
        },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_run_status_step'], label: 'Run status' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    var r = new x_2326042_contin.ContinuityFlowSupport().runStatus(inputs.ritm);
    outputs.items = r.items; outputs.decided_pending = r.decided_pending.length; outputs.stop = r.stop ? 'yes' : 'no';
})(inputs, outputs);`,
                inputVariables: { ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') } },
                outputVariables: {
                    items: IntegerColumn({ label: 'Items' }),
                    decided_pending: IntegerColumn({ label: 'Decided pending' }),
                    stop: StringColumn({ label: 'Stop', maxLength: 10 }),
                },
            }
        )
        wfa.assignActionOutputs(params.outputs, {
            items: wfa.dataPill(s.items, 'integer'),
            decided_pending: wfa.dataPill(s.decided_pending, 'integer'),
            stop: wfa.dataPill(s.stop, 'string'),
        })
    }
)

export const executeDecided = Action(
    {
        $id: Now.ID['act_execute_decided'],
        name: 'Continuity – Execute Decided Items',
        description: 'Agent 3 (approved execution + handover); falls back to the deterministic engine in degraded mode',
        access: 'package_private',
        inputs: { ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }) },
        outputs: { degraded: BooleanColumn({ label: 'Degraded' }) },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_execute_decided_step'], label: 'Execute decided items' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    outputs.degraded = new x_2326042_contin.ContinuityFlowSupport().executeDecided(inputs.ritm).degraded;
})(inputs, outputs);`,
                inputVariables: { ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') } },
                outputVariables: { degraded: BooleanColumn({ label: 'Degraded' }) },
            }
        )
        wfa.assignActionOutputs(params.outputs, { degraded: wfa.dataPill(s.degraded, 'boolean') })
    }
)

export const finalizeRequest = Action(
    {
        $id: Now.ID['act_finalize'],
        name: 'Continuity – Finalize',
        description: 'freeze -> absence (FL-3) and completion status (FL-2)',
        access: 'package_private',
        inputs: { ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }) },
        outputs: { complete: StringColumn({ label: 'Complete', maxLength: 10 }), note: StringColumn({ label: 'Note', maxLength: 2000 }) },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_finalize_step'], label: 'Finalize' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    var r = new x_2326042_contin.ContinuityFlowSupport().finalize(inputs.ritm);
    outputs.complete = r.complete ? 'yes' : 'no'; outputs.note = r.note;
})(inputs, outputs);`,
                inputVariables: { ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') } },
                outputVariables: { complete: StringColumn({ label: 'Complete', maxLength: 10 }), note: StringColumn({ label: 'Note', maxLength: 2000 }) },
            }
        )
        wfa.assignActionOutputs(params.outputs, { complete: wfa.dataPill(s.complete, 'string'), note: wfa.dataPill(s.note, 'string') })
    }
)

export const closeRequest = Action(
    {
        $id: Now.ID['act_close'],
        name: 'Continuity – Close Request',
        description: 'Closes the RITM (Closed Complete / Closed Incomplete from sys_choice) with a work note',
        access: 'package_private',
        inputs: {
            ritm: StringColumn({ label: 'RITM sys_id', mandatory: true }),
            complete: StringColumn({ label: 'Complete (yes/no)', maxLength: 10 }),
            note: StringColumn({ label: 'Work note', maxLength: 2000 }),
        },
        outputs: { ok: BooleanColumn({ label: 'OK' }) },
    },
    (params) => {
        const s = wfa.actionStep(
            actionStep.script,
            { $id: Now.ID['act_close_step'], label: 'Close request' },
            {
                required_run_time: 'instance',
                script: `(function execute(inputs, outputs) {
    outputs.ok = new x_2326042_contin.ContinuityFlowSupport().closeRitm(inputs.ritm, inputs.complete == 'yes', inputs.note).ok;
})(inputs, outputs);`,
                inputVariables: {
                    ritm: { label: 'RITM', value: wfa.dataPill(params.inputs.ritm, 'string') },
                    complete: { label: 'Complete', value: wfa.dataPill(params.inputs.complete, 'string') },
                    note: { label: 'Note', value: wfa.dataPill(params.inputs.note, 'string') },
                },
                outputVariables: { ok: BooleanColumn({ label: 'OK' }) },
            }
        )
        wfa.assignActionOutputs(params.outputs, { ok: wfa.dataPill(s.ok, 'boolean') })
    }
)

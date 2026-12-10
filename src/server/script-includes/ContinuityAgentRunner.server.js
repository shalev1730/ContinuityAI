/* Phase 14 §2 — single server entry point to invoke the agents.
 * Recorded mechanism on the POC instance: 'deterministic-simulator' (AI Agent Studio is not installed — sn_aia_* tables
 * absent — and the user decided to simulate the agents). The simulated agents use only the Phase 12 tools in
 * ContinuityAgentTools, so switching to real agents means replacing the three calls below with the platform's
 * agent-invocation API; callers (Flow, C-15, C-17, C-12) do not change.
 * Returns { ok, degraded, output, error } and never throws. Property x_2326042_contin.agents.disabled=true forces degraded. */
var ContinuityAgentRunner = Class.create();
ContinuityAgentRunner.prototype = {
    MECHANISM: 'deterministic-simulator',

    initialize: function () {
        this.T = new ContinuityAgentTools();
    },

    available: function () {
        return gs.getProperty('x_2326042_contin.agents.disabled', 'false') != 'true';
    },

    /* agentName: 'agent1' | 'agent2' | 'agent3'
     * objective: { mode, ritm_sys_id, user_sys_id, task_sys_id, item_id, key, handover_only } */
    run: function (agentName, objective, timeoutSec) {
        if (!this.available()) return { ok: false, degraded: true, output: null, error: 'agents not available' };
        var started = new Date().getTime(), r, o = objective || {};
        try {
            if (agentName == 'agent1') r = this.T.simAgent1(o.mode, o.ritm_sys_id, o.user_sys_id, o.task_sys_id, o.key);
            else if (agentName == 'agent2') r = o.item_id ? this.T.simAgent2Item(o.item_id) : this.T.simAgent2({ mode: 'formal', ritm_sys_id: o.ritm_sys_id });
            else if (agentName == 'agent3') r = o.handover_only ? this.T.simHandover(o.item_id) : this.T.simAgent3(o.item_id || o.ritm_sys_id);
            else return { ok: false, degraded: true, output: null, error: 'unknown agent' };
        } catch (e) {
            return { ok: false, degraded: true, output: null, error: String(e) };
        }
        if (timeoutSec && (new Date().getTime() - started) / 1000 > timeoutSec) return { ok: false, degraded: true, output: null, error: 'timeout' };
        return { ok: !!(r && r.ok), degraded: false, output: r ? r.data : null, error: r && r.errors ? r.errors.join('; ') : '' };
    },

    type: 'ContinuityAgentRunner'
};

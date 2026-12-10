/* Continuity AI – TEST-13b (scoped). For every undecided item of a RITM: validates the first recommended option
 * as the department head and writes the same allocation_approved row C-12 writes. Edit RITM below. */
var RITM = '__RITM__';
(function () {
    var CV = new ContinuityCoverage(), ST = new ContinuityStore(), out = [];
    var ctx = CV.ritmContext(RITM);
    out.push('uiPhase=' + ctx.phase + ' items=' + ctx.items.length);
    for (var i = 0; i < ctx.items.length; i++) {
        var it = ctx.items[i], m = ST.candidates(it.item_id);
        out.push(it.task.number + ' required=' + it.required_hours + ' days=' + it.days.join(',') + ' skills=' + it.required_skills.join(',') + ' status=' + (m ? m.status : '-'));
        if (!m || !m.options || !m.options.length || ST.decision(it.item_id)) continue;
        var alloc = m.options[0].rows, head = CV.S.deptHeadOf(it.absent_user);
        out.push('  option: ' + m.options[0].explanation);
        var v = CV.validate(it, alloc, head);
        var row = ST.append({ run_id: 'ritm:' + RITM, absence_ritm: RITM, source_table: 'x_2326042_contin_project_task', source_sys_id: it.task_sys_id, action_type: 'allocation_approved', target_user: it.absent_user, approved_by: head, approved_at: new GlideDateTime().getValue(), approved_selection_signature: CV.signature(it.item_id, alloc), outcome: v.valid ? 'success' : 'blocked', error: v.errors.join('; '), idempotency_key: 'alloc:' + it.item_id + ':test13', after_snapshot: { item_id: it.item_id, required_hours: it.required_hours, allocation: CV.normalize(alloc), days: v.days } });
        out.push('  decision valid=' + v.valid + ' ' + v.errors.join(';'));
    }
    gs.info('\nTEST-13b\n' + out.join('\n'));
})();
/* END TEST-13b */

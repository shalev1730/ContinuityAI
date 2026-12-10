(function (outputs, steps, params, stepResult, assertEqual) {
    var P = 'x_2326042_contin_', ok = true, msgs = [];
    var U = { maya: 'e6e0965593815b10be68f925b503d680', or: '76e0965593815b10be68f925b503d689', itzik: 'b2e0965593815b10be68f925b503d692', lior: 'f2e0965593815b10be68f925b503d68f', daniel: '36e0965593815b10be68f925b503d68c' };
    function check(cond, m) { msgs.push((cond ? 'OK   ' : 'FAIL ') + m); if (!cond) ok = false; }
    function cnt(t, q) { var g = new GlideAggregate(t); if (q) g.addEncodedQuery(q); g.addAggregate('COUNT'); g.query(); return g.next() ? parseInt(g.getAggregate('COUNT'), 10) : 0; }
    function call(id, path, q, body) { return new x_2326042_contin.ContinuityContract()[id]({ pathParams: path || {}, queryParams: q || {}, body: { data: body || {} } }); }
    function uid(alias) { var u = new GlideRecord('sys_user'); u.get('user_name', 'cai.' + alias); return u.getUniqueValue(); }
    /* R4-04: catalog variables are not queryable as 'variables.<name>' on sc_req_item — look them up through
     * sc_item_option_mtom (variable name + value), then order the RITMs by creation, newest first. */
    function ritmsBy(varName, value, onlyActive) { var ids = [], m = new GlideRecord('sc_item_option_mtom'); m.addQuery('sc_item_option.item_option_new.name', varName); m.addQuery('sc_item_option.value', value); m.addQuery('request_item.cat_item.name', 'בקשת היעדרות'); m.query(); while (m.next()) if (ids.indexOf(m.getValue('request_item')) < 0) ids.push(m.getValue('request_item')); if (!ids.length) return []; var out = [], r = new GlideRecord('sc_req_item'); r.addQuery('sys_id', 'IN', ids.join(',')); if (onlyActive) r.addQuery('active', true); r.orderByDesc('sys_created_on'); r.query(); while (r.next()) out.push(r.getUniqueValue()); return out; }
    function ritmOf(alias, onlyActive) { return ritmsBy('absent_user', uid(alias), onlyActive)[0] || ''; }
    function ritmByMarker(marker, onlyActive) { return ritmsBy('absence_description', marker, onlyActive)[0] || ''; }
    function ritmByNumber(num) { var r = new GlideRecord('sc_req_item'); return r.get('number', num) ? r.getUniqueValue() : ''; }
    try {
        var r = ritmByMarker('CAI-ATF-T21'), v = call('c08', { sys_id: r }).body, g = new GlideRecord('sc_req_item'); g.get(r);
        check(v.uiPhase == 'completed', 'RITM completed (' + g.state.getDisplayValue() + ')');
        var ST = new x_2326042_contin.ContinuityStore(), rows = ST.rows({ run_id: 'ritm:' + r });
        var count = function (list, type) { var n = 0; for (var q = 0; q < list.length; q++) if (list[q].action_type == type && list[q].outcome == 'success') n++; return n; };
        var items = ST.items(r), expRows = 0, reps = [], k, i;
        for (k = 0; k < items.length; k++) { var d = ST.decision(items[k].item_id); expRows += d.after.allocation.length; for (i = 0; i < d.after.allocation.length; i++) reps.push(d.after.allocation[i].user_sys_id); }
        var xfer = count(rows, 'transfer_hours'), alloc = count(rows, 'allocation_approved'), claim = count(rows, 'exec_claim');
        check(xfer == expRows, 'one transfer_hours success per replacement row (' + xfer + '/' + expRows + ')');
        // R4-07: is_replacement per transfer row (created -> true; existing -> unchanged, checked against the pre-state in T21_decide)
        for (i = 0; i < rows.length; i++) {
            if (rows[i].action_type != 'transfer_hours' || rows[i].outcome != 'success') continue;
            var e = new GlideRecord(P + 'employee_work_time'); e.get(rows[i].source_sys_id);
            if (rows[i].after && rows[i].after.replacement && rows[i].after.replacement.created === true) check(e.getValue('is_replacement') == '1', 'created replacement EWT has is_replacement=true');
            else check(!!(rows[i].before && rows[i].before.replacement && rows[i].before.replacement.ewt), 'not created -> the replacement had an EWT before (is_replacement kept, see T21_decide)');
        }
        // idempotency: the same request_id again changes nothing
        var tcQ = 'report_type=work^userIN' + reps.join(',') + '^task=' + (items[0] ? items[0].task_sys_id : '');
        var ewtQ = 'employeeIN' + reps.join(',') + '^resource_plan.project_task=' + (items[0] ? items[0].task_sys_id : '');
        var tc0 = cnt(P + 'time_card', tcQ), ew0 = cnt(P + 'employee_work_time', ewtQ);
        for (k = 0; k < items.length; k++) { var dd = ST.decision(items[k].item_id); var again = call('c12', { item_id: items[k].item_id }, {}, { request_id: 'atf-t21-' + items[k].item_id, allocation: dd.after.allocation }); check(again.body.ok === true, 'repeat C-12 with the same request_id returns the stored result (' + again.body.message + ')'); }
        var rows2 = ST.rows({ run_id: 'ritm:' + r });
        check(count(rows2, 'allocation_approved') == alloc && count(rows2, 'exec_claim') == claim && count(rows2, 'transfer_hours') == xfer, 'no new allocation_approved / exec_claim / transfer_hours rows after the repeat');
        check(cnt(P + 'time_card', tcQ) == tc0 && cnt(P + 'employee_work_time', ewtQ) == ew0, 'no extra EWT / work Time Cards for the replacements (' + ew0 + ' EWT, ' + tc0 + ' cards)');
        check(cnt(P + 'time_card', 'task=' + r + '^report_type=freeze') === 0 && cnt(P + 'time_card', 'task=' + r + '^report_type=absence') > 0, 'freeze -> absence (FL-3)');
﻿    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);


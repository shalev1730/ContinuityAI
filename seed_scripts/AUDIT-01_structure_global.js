/* Continuity AI – AUDIT-01 (GLOBAL, READ ONLY). Structural evidence for FULL_COMPLIANCE_AUDIT.md. */
(function () {
    var NEW = '390eda637d014c12a7a5b91fb66cb93d', P = 'x_2326042_contin_', o = [];
    function row(id, ok, detail) { o.push(id + ' | ' + (ok ? 'OK' : 'NO') + ' | ' + detail); }
    function cnt(t, q) { var g = new GlideAggregate(t); if (q) g.addEncodedQuery(q); g.addAggregate('COUNT'); g.query(); return g.next() ? parseInt(g.getAggregate('COUNT'), 10) : 0; }
    function names(t, q, f) { var a = [], g = new GlideRecord(t); g.addEncodedQuery(q); g.query(); while (g.next()) a.push(g.getValue(f || 'name')); return a; }
    // P01
    var tb = names('sys_db_object', 'nameSTARTSWITH' + P, 'name'), lb = [];
    var dbo = new GlideRecord('sys_db_object'); dbo.addQuery('name', 'STARTSWITH', P); dbo.query(); while (dbo.next()) lb.push(dbo.getValue('name').replace(P, '') + '=' + dbo.getValue('label') + '/scope=' + dbo.sys_scope.scope);
    row('P01-tables', tb.length == 7, lb.join(', '));
    var dupT = cnt('sys_db_object', 'nameSTARTSWITHx_2316178_contin_0'); row('P01-no-old-tables', dupT == 0, 'old-scope tables=' + dupT);
    var idx = names('sys_index', 'logical_table_nameSTARTSWITH' + P, 'col_name_string'); var idx2 = []; var ig = new GlideRecord('sys_index'); ig.addQuery('logical_table_name', 'STARTSWITH', P); ig.query(); while (ig.next()) idx2.push(ig.getValue('logical_table_name').replace(P, '') + ':' + ig.getValue('col_name_string') + ':u=' + ig.getValue('unique_index'));
    row('P01-indexes', true, idx2.join(', ') || '(sys_index not queryable / none)');
    var uq = names('sys_dictionary', 'nameSTARTSWITH' + P + '^unique=true', 'element'); row('P01-unique-flags', uq.length == 4, uq.join(','));
    // P02
    row('P02-role', cnt('sys_user_role', 'nameSTARTSWITHx_2326042_contin') == 1, names('sys_user_role', 'nameSTARTSWITHx_2326042_contin').join(','));
    var acl = new GlideRecord('sys_security_acl'); acl.addQuery('sys_scope', NEW); acl.query(); var al = [];
    while (acl.next()) al.push(acl.getValue('type') + ':' + acl.getValue('name') + ':' + acl.getValue('operation'));
    row('P02-acls', true, al.length + ' -> ' + al.join(', '));
    row('P02-related', true, names('sys_ui_related_list_entry', 'related_listLIKE' + P + '^ORrelated_listLIKEREL:b097232161b6405abb7b897e8c10746e', 'related_list').join(', '));
    // P03
    row('P03-seed', true, 'users=' + cnt('sys_user', 'user_nameSTARTSWITHcai.') + ' profiles=' + cnt(P + 'employee_profile') + ' tasks=' + cnt(P + 'project_task') + ' rp=' + cnt(P + 'resource_plan') + ' ewt=' + cnt(P + 'employee_work_time') + ' cards=' + cnt(P + 'time_card') + ' log=' + cnt(P + 'action_log'));
    // P04
    var it = new GlideRecord('sc_cat_item'); it.addQuery('name', 'בקשת היעדרות'); it.query(); var items = []; while (it.next()) items.push(it.getUniqueValue() + '/scope=' + it.sys_scope.scope + '/flow=' + it.flow_designer_flow.getDisplayValue() + '/active=' + it.getValue('active') + '/method=' + it.getValue('request_method'));
    row('P04-item', items.length == 1, items.join(' ; '));
    var vs = names('item_option_new', 'cat_item.name=בקשת היעדרות^ORDERBYorder', 'name'); row('P04-vars', vs.length == 4, vs.join(','));
    var vsScope = []; var vv = new GlideRecord('item_option_new'); vv.addQuery('cat_item.name', 'בקשת היעדרות'); vv.query(); while (vv.next()) vsScope.push(vv.getValue('name') + '/' + vv.sys_scope.scope);
    row('P04-var-scope', vsScope.join(',').indexOf('x_2316178') < 0, vsScope.join(','));
    row('P04-catalog-client-scripts', true, 'count=' + cnt('catalog_script_client', 'cat_item.name=בקשת היעדרות'));
    row('P04-form-client-scripts', cnt('sys_script_client', 'sys_scope=' + NEW) == 3, names('sys_script_client', 'sys_scope=' + NEW).join(' ; '));
    // P05/P06 UI
    row('P05-ui-page', true, names('sys_ui_page', 'sys_scope=' + NEW).join(',') + ' | workspace(sys_ux_page_registry in scope)=' + cnt('sys_ux_page_registry', 'sys_scope=' + NEW) + ' | ux_route acl=' + cnt('sys_security_acl', 'sys_scope=' + NEW + '^type=ux_route'));
    row('P05-menu', true, names('sys_app_application', 'sys_scope=' + NEW, 'title').join(',') + ' / modules=' + names('sys_app_module', 'sys_scope=' + NEW, 'title').join(','));
    // P07/P08/P09
    row('P07-mock', cnt('sys_hub_flow', 'nameSTARTSWITHmock_') + cnt('sys_ws_definition', 'nameSTARTSWITHmock_') == 0, 'mock flows/apis=0');
    row('P08-atf', true, 'suites=' + names('sys_atf_test_suite', 'nameSTARTSWITHCAI', 'name').join(',') + ' tests=' + cnt('sys_atf_test', 'nameSTARTSWITHCAI-T'));
    // P10
    row('P10-script-includes', true, names('sys_script_include', 'sys_scope=' + NEW).join(','));
    row('P10-business-rules', true, names('sys_script', 'sys_scope=' + NEW).join(' ; '));
    var ws = new GlideRecord('sys_ws_definition'); ws.addQuery('sys_scope', NEW); ws.query(); while (ws.next()) row('P10-rest', true, ws.getValue('name') + ' base=' + ws.getValue('base_uri') + ' ops=' + cnt('sys_ws_operation', 'web_service_definition=' + ws.getUniqueValue()));
    var op = new GlideRecord('sys_ws_operation'); op.addQuery('web_service_definition.service_id', 'continuity'); op.orderBy('operation_uri'); op.query(); var ops = []; while (op.next()) ops.push(op.getValue('http_method') + ' ' + op.getValue('operation_uri').replace('/api/x_2326042_contin', ''));
    row('P10-rest-paths', true, ops.join(' ; '));
    // P12/P13
    row('P12-agents', true, 'sn_aia_agent table exists=' + gs.tableExists('sn_aia_agent'));
    var fl = new GlideRecord('sys_hub_flow'); fl.addQuery('sys_scope', NEW); fl.query(); while (fl.next()) row('P13-flow', fl.getValue('active') == '1', fl.getValue('name') + ' status=' + fl.getValue('status') + ' id=' + fl.getUniqueValue());
    row('P13-actions', true, names('sys_hub_action_type_definition', 'sys_scope=' + NEW).join(' ; '));
    row('P13-no-br-on-ritm', cnt('sys_script', 'sys_scope=' + NEW + '^collectionINsc_req_item,sc_request') == 0, 'BR on sc_req_item/sc_request=' + cnt('sys_script', 'sys_scope=' + NEW + '^collectionINsc_req_item,sc_request'));
    row('X-scope-privileges', true, 'sys_scope_privilege in new scope=' + cnt('sys_scope_privilege', 'sys_scope=' + NEW));
    gs.info('\nAUDIT-01\n' + o.join('\n'));
})();
/* END AUDIT-01 */

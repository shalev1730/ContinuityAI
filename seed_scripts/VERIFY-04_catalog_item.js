/* Continuity AI – VERIFY-04 (read-only, GLOBAL). Phase 04 (updated) structural acceptance criteria. */
(function () {
  var NEW = '390eda637d014c12a7a5b91fb66cb93d', OLD = '35f8e15683a85310e1615529feaad35a', out = [];
  function ok(c, m) { out.push((c ? 'PASS ' : 'FAIL ') + m); }
  var it = new GlideRecord('sc_cat_item'); it.addQuery('name', 'בקשת היעדרות'); it.query();
  ok(it.getRowCount() == 1, 'AC1 one item named בקשת היעדרות (' + it.getRowCount() + ')'); it.next();
  ok(it.getValue('sys_scope') == 'global' && it.active == true, 'AC1 Global + active');
  var cc = new GlideRecord('sc_cat_item_catalog'); cc.addQuery('sc_cat_item', it.getUniqueValue()); cc.addQuery('sc_catalog.title', 'Service Catalog'); cc.query();
  ok(cc.hasNext(), 'AC1 in Service Catalog');
  var o = new GlideAggregate('sc_cat_item'); o.addQuery('name', 'בקשת היעדרות'); o.addQuery('sys_scope', OLD); o.addAggregate('COUNT'); o.query(); o.next();
  ok(o.getAggregate('COUNT') == 0, 'AC2 none in the old scope');
  ok(it.getValue('request_method') == 'submit' && it.no_quantity_v2 == true && it.no_delivery_time_v2 == true, 'AC3 Submit, quantity + delivery hidden');
  out.push('INFO AC4 flow_designer_flow = ' + it.flow_designer_flow.getDisplayValue() + ' (bound by Phase 13 — preserved by user decision; Phase 04 AC4 applies before Phase 13)');
  var exp = [['absent_user', 100, '8', true, 'javascript:gs.getUserID()', false], ['dept_head', 200, '8', false, '', true], ['absence_reason', 300, '5', true, '', false], ['start_date', 400, '9', true, '', false], ['end_date', 500, '9', true, '', false], ['absence_description', 600, '2', false, '', false]];
  var v = new GlideRecord('item_option_new'); v.addQuery('cat_item', it.getUniqueValue()); v.orderBy('order'); v.query();
  var got = []; while (v.next()) got.push([v.getValue('name'), parseInt(v.getValue('order'), 10), v.getValue('type'), v.mandatory == true, v.getValue('default_value') || '', v.read_only == true, v.getValue('question_text'), v.getValue('sys_scope')]);
  ok(got.length == 6, 'AC5 exactly 6 variables (' + got.length + ')');
  for (var i = 0; i < exp.length; i++) { var g = got[i] || []; ok(g[0] == exp[i][0] && g[1] == exp[i][1] && g[2] == exp[i][2] && g[3] == exp[i][3] && g[4] == exp[i][4] && g[5] == exp[i][5] && g[7] == 'global', 'AC5 ' + exp[i][0] + ' [' + g.slice(0, 7).join(' | ') + ' | scope ' + g[7] + ']'); }
  var rv = new GlideRecord('item_option_new'); rv.addQuery('cat_item', it.getUniqueValue()); rv.addQuery('name', 'absence_reason'); rv.query(); rv.next();
  var ch = new GlideRecord('question_choice'); ch.addQuery('question', rv.getUniqueValue()); ch.orderBy('order'); ch.query(); var cv = []; while (ch.next()) cv.push(ch.getValue('value'));
  ok(cv.join(',') == 'vacation,sick_leave,reserve_duty,personal_leave,training,other', 'AC6 6 choices: ' + cv.join(','));
  var cs = new GlideRecord('catalog_script_client'); cs.addQuery('cat_item', it.getUniqueValue()); cs.orderBy('name'); cs.query(); var cl = [];
  while (cs.next()) cl.push(cs.getValue('name') + ' (' + cs.getValue('type') + (cs.cat_variable ? ' ' + cs.getValue('cat_variable').replace(/^IO:/, '') : '') + ', ui_type ' + cs.getValue('ui_type') + ', ' + cs.getValue('sys_scope') + ')');
  ok(cl.length == 4, 'AC7 4 catalog client scripts: ' + cl.join('; '));
  var si = new GlideRecord('sys_script_include'); si.addQuery('api_name', 'x_2326042_contin.ContinuityCatalogAjax'); si.query(); si.next();
  ok(si.client_callable == true && si.getValue('access') == 'public' && si.getValue('sys_scope') == NEW, 'AC8 ContinuityCatalogAjax client_callable=' + si.getValue('client_callable') + ' access=' + si.getValue('access'));
  var sc = new GlideRecord('sys_script_client'); sc.addQuery('sys_scope', NEW); sc.orderBy('name'); sc.query(); var sl = []; while (sc.next()) sl.push(sc.getValue('name') + ' ui_type=' + sc.getValue('ui_type'));
  ok(sl.length == 5, 'AC14 5 form client scripts in the app scope: ' + sl.join('; '));
  var p = new GlideRecord('sys_user_preference'); p.addQuery('user.user_name', 'admin'); p.addQuery('name', 'apps.current_app'); p.query();
  out.push('INFO admin current application = ' + (p.next() ? p.getValue('value') : '(none)') + ' (new scope = ' + NEW + ')');
  for (var k = 0; k < out.length; k++) gs.info('VERIFY-04 ' + out[k]);
})();

/* Continuity AI – AUDIT-03 instance inventory (read-only, GLOBAL).
 * Prints one line per component: INV|area|table|name|sys_id|scope
 * Covers every application file of x_2326042_contin plus the Global catalog records, platform seed records and the demo RITMs. */
(function () {
  var NEW = '390eda637d014c12a7a5b91fb66cb93d';
  function line(area, table, name, id, scope) { gs.info('INV|' + area + '|' + table + '|' + String(name || '').replace(/\|/g, '/').replace(/\s+/g, ' ') + '|' + id + '|' + scope); }
  var m = new GlideRecord('sys_metadata'); m.addQuery('sys_scope', NEW); m.orderBy('sys_class_name'); m.orderBy('sys_name'); m.query();
  while (m.next()) line('app scope x_2326042_contin', m.getValue('sys_class_name'), m.getValue('sys_name'), m.getUniqueValue(), 'x_2326042_contin');
  var it = new GlideRecord('sc_cat_item'); it.addQuery('name', 'בקשת היעדרות'); it.query(); it.next(); var item = it.getUniqueValue();
  line('Global catalog', 'sc_cat_item', it.getValue('name') + ' (flow: ' + it.flow_designer_flow.getDisplayValue() + ')', item, it.getValue('sys_scope'));
  var t = [['item_option_new', 'cat_item', 'name'], ['catalog_script_client', 'cat_item', 'name'], ['sc_cat_item_catalog', 'sc_cat_item', 'sc_catalog']];
  for (var i = 0; i < t.length; i++) { var g = new GlideRecord(t[i][0]); g.addQuery(t[i][1], item); g.query(); while (g.next()) line('Global catalog', t[i][0], g.getDisplayValue(t[i][2]), g.getUniqueValue(), g.getValue('sys_scope')); }
  var v = new GlideRecord('item_option_new'); v.addQuery('cat_item', item); v.addQuery('name', 'absence_reason'); v.query(); v.next();
  var c = new GlideRecord('question_choice'); c.addQuery('question', v.getUniqueValue()); c.query(); while (c.next()) line('Global catalog', 'question_choice', c.getValue('value'), c.getUniqueValue(), c.getValue('sys_scope'));
  var u = new GlideRecord('sys_user'); u.addQuery('user_name', 'STARTSWITH', 'cai.'); u.orderBy('user_name'); u.query(); while (u.next()) line('Platform seed', 'sys_user', u.getValue('user_name'), u.getUniqueValue(), 'global');
  var gr = new GlideRecord('sys_user_group'); gr.addQuery('name', 'IN', 'DEV,QA,Integration'); gr.query(); while (gr.next()) line('Platform seed', 'sys_user_group', gr.getValue('name'), gr.getUniqueValue(), 'global');
  var d = new GlideRecord('cmn_department'); d.addQuery('name', 'SOW'); d.query(); while (d.next()) line('Platform seed', 'cmn_department', d.getValue('name'), d.getUniqueValue(), 'global');
  var r = new GlideRecord('sc_req_item'); r.addQuery('cat_item', item); r.orderBy('number'); r.query(); while (r.next()) line('Demo data', 'sc_req_item', r.getValue('number') + ' ' + r.getDisplayValue('state'), r.getUniqueValue(), 'global');
  var w = new GlideRecord('sys_ux_page_registry'); w.addQuery('path', 'continuity-ai'); w.query(); while (w.next()) line('Workspace entry', 'sys_ux_page_registry', w.getValue('title') + ' → /x/2326042/continuity-ai/app', w.getUniqueValue(), w.sys_scope.scope + '');
})();

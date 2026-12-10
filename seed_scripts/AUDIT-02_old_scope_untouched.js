/* Continuity AI – AUDIT-02 old scope untouched (read-only, GLOBAL). Proves x_2316178_contin_0 received no change after the
 * F1 records of 2026-12-08 10:50:31, and that the F1 records were left in place (not deleted). */
(function () {
  var OLD = '35f8e15683a85310e1615529feaad35a', SINCE = '2026-12-08 10:51:00', out = {};
  var app = new GlideRecord('sys_app'); app.get(OLD);
  out.app = { name: app.getValue('name'), scope: app.getValue('scope'), version: app.getValue('version'), updated: app.getValue('sys_updated_on'), updated_by: app.getValue('sys_updated_by') };
  var m = new GlideAggregate('sys_metadata'); m.addQuery('sys_scope', OLD); m.addQuery('sys_updated_on', '>=', SINCE); m.addAggregate('COUNT'); m.query();
  out.metadata_changed_since = m.next() ? m.getAggregate('COUNT') : '0';
  var mt = new GlideAggregate('sys_metadata'); mt.addQuery('sys_scope', OLD); mt.addAggregate('COUNT'); mt.query();
  out.metadata_total = mt.next() ? mt.getAggregate('COUNT') : '0';
  var u = new GlideAggregate('sys_update_xml'); u.addQuery('application', OLD); u.addQuery('sys_updated_on', '>=', SINCE); u.addAggregate('COUNT'); u.query();
  out.update_xml_since = u.next() ? u.getAggregate('COUNT') : '0';
  var ut = new GlideAggregate('sys_update_xml'); ut.addQuery('application', OLD); ut.addQuery('sys_created_on', '>=', '2026-12-08 00:00:00'); ut.addAggregate('COUNT'); ut.query();
  out.update_xml_today_total = ut.next() ? ut.getAggregate('COUNT') : '0';
  var ids = ['5b05965993815b10be68f925b503d643', 'cac9529d93c15b10be68f925b503d682', 'f9c9529d93c15b10be68f925b503d65f'];
  out.f1_records_still_present = [];
  for (var i = 0; i < ids.length; i++) { var g = new GlideRecord('sys_metadata'); out.f1_records_still_present.push(ids[i] + ':' + g.get(ids[i])); }
  var t = new GlideAggregate('sys_db_object'); t.addQuery('name', 'STARTSWITH', 'x_2316178_contin_0'); t.addAggregate('COUNT'); t.query();
  out.old_tables = t.next() ? t.getAggregate('COUNT') : '0';
  var p = new GlideRecord('sys_user_preference'); p.addQuery('user.user_name', 'admin'); p.addQuery('name', 'apps.current_app'); p.query();
  out.admin_current_app = p.next() ? p.getValue('value') : '';
  gs.info(JSON.stringify(out));
})();

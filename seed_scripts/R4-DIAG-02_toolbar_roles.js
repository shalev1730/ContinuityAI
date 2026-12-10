/* Continuity AI – R4-DIAG-02 (READ-ONLY, GLOBAL). R4-09: how do platform workspaces restrict a chrome_toolbar item by role?
 * Prints chrome_toolbar page properties whose JSON mentions roles/availability, and our own toolbar value. */
(function () {
  var out = [], g = new GlideRecord('sys_ux_page_property');
  g.addQuery('name', 'chrome_toolbar');
  g.addQuery('value', 'CONTAINS', 'roles');
  g.setLimit(8);
  g.query();
  while (g.next()) {
    var v = g.getValue('value') || '', i = v.indexOf('roles');
    out.push(g.getUniqueValue() + ' page=' + g.page.getDisplayValue() + ' :: ' + v.substring(Math.max(0, i - 250), i + 200).replace(/\s+/g, ' '));
  }
  var o = new GlideRecord('sys_ux_page_property'); o.addQuery('name', 'chrome_toolbar'); o.addQuery('page', '6499ff5389384feea36ba04d53a1d43d'); o.query();
  while (o.next()) out.push('OURS ' + o.getUniqueValue() + ' scope=' + o.getValue('sys_scope') + ' :: ' + (o.getValue('value') || '').substring(0, 400));
  gs.info('DIAG02 ' + out.join('\n'));
})();

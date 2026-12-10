/* Continuity AI – R4-SKILLS-01 (scoped, APPROVED by the user 2026-12-09). R4-15: ADD skills to 7 employee profiles
 * (add-only; existing skills are never removed; skills must exist in the catalog). Idempotent. Prints before / after.
 * Not part of SEED-02: SEED-02 / RESET were NOT re-run. */
var ADD = {
  'cai.daniel': ['Security'],
  'cai.lior': ['CSS', 'Security'],
  'cai.itzik': ['HTML'],
  'cai.shira': ['Security'],
  'cai.or': ['Management'],
  'cai.omri': ['Selenium'],
  'cai.sivan': ['API']
};
(function () {
  if (gs.getCurrentScopeName() != 'x_2326042_contin') { gs.error('R4-SKILLS-01 ABORT: scope'); return; }
  var P = 'x_2326042_contin_', cat = {}, names = {}, out = [];
  var s = new GlideRecord(P + 'skill'); s.query(); while (s.next()) { cat[s.getValue('name')] = s.getUniqueValue(); names[s.getUniqueValue()] = s.getValue('name'); }
  for (var u in ADD) {
    var p = new GlideRecord(P + 'employee_profile'); p.addQuery('employee.user_name', u); p.query();
    if (!p.next()) { out.push(u + ' ABORT no profile'); continue; }
    var cur = (p.getValue('skills') || '').split(',').filter(function (x) { return !!x; }), before = cur.map(function (x) { return names[x]; }).join('/');
    var changed = false;
    for (var i = 0; i < ADD[u].length; i++) {
      var id = cat[ADD[u][i]];
      if (!id) { out.push(u + ' unknown skill ' + ADD[u][i]); continue; }
      if (cur.indexOf(id) < 0) { cur.push(id); changed = true; }
    }
    if (changed) { p.setValue('skills', cur.join(',')); p.update(); }
    out.push(u + ': ' + before + ' -> ' + cur.map(function (x) { return names[x]; }).join('/') + (changed ? '' : ' (unchanged)'));
  }
  gs.info('R4SKILLS ' + out.join(' | '));
})();

/* Continuity AI – TEST-04 RQ-EWT-1 (Phase 04 AC 13), read-only, GLOBAL.
 * Evaluates the INSTALLED reference qualifier of employee_work_time.employee against a real DEV EWT record,
 * once with is_replacement=false and once (in memory only, never saved) with is_replacement=true. */
(function () {
  var d = new GlideRecord('sys_dictionary'); d.addQuery('name', 'x_2326042_contin_employee_work_time'); d.addQuery('element', 'employee'); d.query(); d.next();
  var expr = String(d.getValue('reference_qual')).replace(/^javascript:\s*/, '');
  var current = new GlideRecord('x_2326042_contin_employee_work_time');
  current.get('e41ca61993855b10be68f925b503d6f2'); // daniel / PRJTASK001247 (DEV plan)
  function users(q) { var u = new GlideRecord('sys_user'); u.addEncodedQuery(q); u.query(); var a = []; while (u.next()) a.push(u.getValue('user_name')); return a; }
  current.setValue('is_replacement', false);
  var qFalse = eval(expr), uFalse = users(qFalse);
  current.setValue('is_replacement', true);
  var qTrue = eval(expr), uTrue = users(qTrue);
  var act = new GlideAggregate('sys_user'); act.addQuery('active', true); act.addAggregate('COUNT'); act.query(); act.next();
  gs.info('TEST-04 use_reference_qualifier=' + d.getValue('use_reference_qualifier') + ' attributes=' + d.getValue('attributes'));
  gs.info('TEST-04 query(is_replacement=false) = ' + qFalse);
  var m = new GlideRecord('sys_user_grmember'); m.addQuery('group', String(current.resource_plan.assignment_group)); m.query(); var mm = []; while (m.next()) mm.push(m.user.user_name + '');
  gs.info('TEST-04 actual members of the plan group (' + current.resource_plan.assignment_group.getDisplayValue() + '): ' + mm.join(', '));
  gs.info('TEST-04 is_replacement=false -> ' + uFalse.length + ' users: ' + uFalse.join(', '));
  gs.info('TEST-04 is_replacement=true -> ' + uTrue.length + ' users (active sys_user total ' + act.getAggregate('COUNT') + ')');
})();

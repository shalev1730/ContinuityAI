/* Continuity AI – R4-DIAG-03 (READ-ONLY, scoped). R4-15 skills review: skill catalog, every profile (team, title, skills,
 * daily max, available), every project task (team, plan window, EWTs) and the skills Agent 1's lexicon derives for it. */
(function () {
  var P = 'x_2326042_contin_', out = { skills: [], profiles: [], tasks: [] };
  var CV = new ContinuityCoverage(), T = new ContinuityAgentTools();
  var s = new GlideRecord(P + 'skill'); s.orderBy('name'); s.query();
  while (s.next()) out.skills.push(s.getValue('name') + (s.getValue('active') == '1' ? '' : ' (inactive)'));
  var p = new GlideRecord(P + 'employee_profile'); p.orderBy('team'); p.query();
  while (p.next()) out.profiles.push([p.employee.user_name + '', p.employee.getDisplayValue(), p.team.getDisplayValue(), p.employee.title + '', CV.skillNames(p.getValue('skills')).join('/'), 'max=' + p.getValue('max_daily_hours'), 'avail=' + p.getValue('available')].join(' | '));
  var t = new GlideRecord(P + 'project_task'); t.orderBy('number'); t.query();
  while (t.next()) {
    var src = T.taskSource(t.getUniqueValue()), an = T.analyzeTask(src), ew = [];
    var e = new GlideRecord(P + 'employee_work_time'); e.addQuery('resource_plan.project_task', t.getUniqueValue()); e.query();
    while (e.next()) ew.push(e.employee.user_name + ':' + e.getValue('planned_hours') + (e.getValue('is_replacement') == '1' ? 'R' : ''));
    var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query(); rp.next();
    out.tasks.push([t.getValue('number'), t.getValue('short_description'), t.assignment_group.getDisplayValue(), rp.getValue('start_date') + '..' + rp.getValue('end_date'), 'skills=' + an.required_skills.join('/'), ew.join(' ')].join(' | '));
  }
  gs.info('DIAG03 ' + JSON.stringify(out));
})();

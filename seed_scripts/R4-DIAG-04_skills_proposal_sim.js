/* Continuity AI – R4-DIAG-04 (READ-ONLY, scoped). R4-15: simulates the recommendation rules (CV.rankCandidates) for every
 * seed demo task, once with the CURRENT profile skills and once with the PROPOSED skills below. Nothing is written —
 * the proposed skills exist only in this script's memory. Capacity = current free hours of each candidate on the task's
 * workdays inside the plan window (live data), the same input C-10 uses. */
var PROPOSED = {
  'cai.daniel': ['JavaScript', 'Python', 'HTML', 'CSS', 'Security'],
  'cai.lior': ['JavaScript', 'HTML', 'API', 'CSS', 'Security'],
  'cai.itzik': ['JavaScript', 'CSS', 'SQL', 'HTML'],
  'cai.shira': ['Python', 'HTML', 'API', 'Security'],
  'cai.or': ['JavaScript', 'Python', 'Management'],
  'cai.omri': ['API', 'SQL', 'Selenium'],
  'cai.sivan': ['Python', 'JavaScript', 'API']
};
var TASKS = ['PRJTASK001245', 'PRJTASK001247', 'PRJTASK001248', 'PRJTASK001249', 'PRJTASK001250', 'PRJTASK001251'];
(function () {
  var P = 'x_2326042_contin_', CV = new ContinuityCoverage(), T = new ContinuityAgentTools(), out = [];
  for (var i = 0; i < TASKS.length; i++) {
    var t = new GlideRecord(P + 'project_task'); if (!t.get('number', TASKS[i])) continue;
    var an = T.analyzeTask(T.taskSource(t.getUniqueValue())), skills = an.required_skills;
    var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query(); rp.next();
    var req = parseFloat(rp.getValue('planned_hours') || '0');
    var owners = [], e = new GlideRecord(P + 'employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.addQuery('is_replacement', false); e.query();
    while (e.next()) owners.push(e.getValue('employee'));
    var absent = owners[0] || '';
    var members = CV.C.members(t.getValue('assignment_group')), days = CV.D.range(rp.getValue('start_date'), rp.getValue('end_date'));
    var line = { task: TASKS[i] + ' ' + t.getValue('short_description'), group: t.assignment_group.getDisplayValue(), skills: skills, required_hours: req, owner: absent ? CV.C.profile(absent).name : '' };
    ['current', 'proposed'].forEach(function (mode) {
      var list = [];
      for (var m = 0; m < members.length; m++) {
        if (members[m] == absent) continue;
        var p = CV.C.profile(members[m]); if (!p || !p.available) continue;
        var wd = []; for (var d = 0; d < days.length; d++) if (CV.C.isWorkday(members[m], days[d])) wd.push(days[d]);
        var v = CV.candidateView(members[m], wd, skills), un = new GlideRecord('sys_user'); un.get(members[m]);
        if (mode == 'proposed' && PROPOSED[un.getValue('user_name')]) {
          var have = {}; PROPOSED[un.getValue('user_name')].forEach(function (s) { have[s.toLowerCase()] = true; });
          v.matched_skills = []; v.missing_skills = [];
          skills.forEach(function (s) { (have[s.toLowerCase()] ? v.matched_skills : v.missing_skills).push(s); });
        }
        list.push(v);
      }
      var r = CV.rankCandidates(list, req, skills);
      line[mode] = {
        recommended: r.recommended.map(function (v) { return v.user.name.trim() + ' (' + v.available_hours + 'h, ' + (v.missing_skills.length ? 'חסר ' + v.missing_skills.join('/') : 'התאמה מלאה') + ')'; }),
        not_recommended: r.others.map(function (v) { return v.user.name.trim() + ' [' + v.not_recommended + ', ' + v.available_hours + 'h]'; })
      };
    });
    out.push(line);
  }
  gs.info('DIAG04 ' + JSON.stringify(out));
})();

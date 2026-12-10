/* Continuity AI – RESET-02 App Data (scoped background script: Scripts - Background, scope x_2326042_contin)
 * NOT a Fix Script (rule 16).
 * Deletes ALL records of the 7 app tables, in this order, with setWorkflow(false):
 * Action Log -> Time Card -> Employee Work Time -> Resource Plan -> Project Task -> Employee Profile -> Skill
 * Does NOT call SEED-02. Full reset order (developer): RESET-01 -> RESET-02 -> SEED-02.
 */
var P = 'x_2326042_contin_';
var ORDER = ['action_log', 'time_card', 'employee_work_time', 'resource_plan', 'project_task', 'employee_profile', 'skill'];

function count(table) {
  var ga = new GlideAggregate(P + table);
  ga.addAggregate('COUNT');
  ga.query();
  return ga.next() ? parseInt(ga.getAggregate('COUNT'), 10) : 0;
}

function main() {
  var lines = [], total = 0;
  for (var i = 0; i < ORDER.length; i++) {
    var t = ORDER[i];
    var before = count(t);
    var gr = new GlideRecord(P + t);
    gr.setWorkflow(false);
    gr.deleteMultiple();
    var after = count(t);
    total += before - after;
    lines.push(t + ': deleted ' + (before - after) + ', remaining ' + after + (after ? ' – CHECK' : ''));
  }
  for (var j = 0; j < lines.length; j++) gs.info('RESET-02 ' + lines[j]);
  gs.info('RESET-02 done. Total deleted: ' + total + '. Next step: run SEED-02.');
}
main();
/* END RESET-02 */
/* seed_scripts/SEED-01_platform_global.js
 * Continuity AI – SEED-01 Platform Seed (GLOBAL background script)
 * Run: System Definition > Scripts - Background, scope = global. Not affected by TARGET_DATE.
 * Source: docs/seed_data_bundle.md, 02_profiles.csv = 11 rows (embedded columns:
 *   employee_alias, employee_display, team_alias, professional_role, department_display)
 * Writes in order: cmn_department -> sys_user_group -> sys_user -> sys_user_grmember
 *   -> cmn_department.dept_head -> sys_user_group.manager -> sys_user_has_role
 * No passwords, no sys_user.manager, no email/phone. Idempotent (find-or-create / update).
 * Names (user decision, option C): first_name = employee_display, last_name empty.
 */
var PROFILES = [
  { employee_alias: 'maya', employee_display: 'מאיה לוי', team_alias: 'DEV', professional_role: 'מנהלת מחלקה', department_display: 'SOW' },
  { employee_alias: 'or', employee_display: 'אור שלו', team_alias: 'DEV', professional_role: 'ראש צוות', department_display: 'SOW' },
  { employee_alias: 'daniel', employee_display: 'דניאל אלון', team_alias: 'DEV', professional_role: 'מפתח', department_display: 'SOW' },
  { employee_alias: 'lior', employee_display: 'ליאור כהן', team_alias: 'DEV', professional_role: 'מפתח', department_display: 'SOW' },
  { employee_alias: 'itzik', employee_display: 'איציק מור', team_alias: 'DEV', professional_role: 'מפתח', department_display: 'SOW' },
  { employee_alias: 'shira', employee_display: 'שירה בן דוד', team_alias: 'DEV', professional_role: 'מפתחת', department_display: 'SOW' },
  { employee_alias: 'noa', employee_display: 'נועה בר', team_alias: 'QA', professional_role: 'בודקת', department_display: 'SOW' },
  { employee_alias: 'omri', employee_display: 'עמרי כהן', team_alias: 'QA', professional_role: 'בודק', department_display: 'SOW' },
  { employee_alias: 'tamar', employee_display: 'תמר גפן', team_alias: 'QA', professional_role: 'בודקת', department_display: 'SOW' },
  { employee_alias: 'yair', employee_display: 'יאיר רון', team_alias: 'Integration', professional_role: 'מהנדס שילוב', department_display: 'SOW' },
  { employee_alias: 'sivan', employee_display: 'סיוון ברק', team_alias: 'Integration', professional_role: 'מהנדסת', department_display: 'SOW' }
];
var DEPT_HEAD_ROLE = 'מנהלת מחלקה';     // phase section 3 step 5: department head (maya)
var GROUP_MANAGERS = { 'DEV': 'or' };   // phase section 3 step 6: DEV -> or; every other team empty
var ROLE_NAME = 'x_2326042_contin.user';
var CNT = {};

function info(s) { gs.info('SEED-01 ' + s); }
function c(name) { return CNT[name] || (CNT[name] = { created: 0, updated: 0, unchanged: 0, removed: 0 }); }
function norm(v) { if (v === null || v === undefined) return ''; v = String(v); if (v === 'true') return '1'; if (v === 'false') return '0'; return v; }

function upsert(table, key, vals, cntName) {
  var k, f, cc = c(cntName || table);
  var gr = new GlideRecord(table);
  for (k in key) gr.addQuery(k, key[k]);
  gr.query();
  if (gr.next()) {
    if (gr.hasNext()) info('WARN duplicate natural key in ' + table + ': ' + JSON.stringify(key));
    var changed = false;
    for (f in vals) if (norm(gr.getValue(f)) !== norm(vals[f])) { gr.setValue(f, vals[f]); changed = true; }
    if (changed) { gr.update(); cc.updated++; } else { cc.unchanged++; }
    return gr.getUniqueValue();
  }
  gr.initialize();
  for (k in key) gr.setValue(k, key[k]);
  for (f in vals) gr.setValue(f, vals[f]);
  var id = gr.insert();
  cc.created++;
  return id;
}

(function main() {
  var i, r;
  // ---- Preconditions ----
  var role = new GlideRecord('sys_user_role');
  if (!role.get('name', ROLE_NAME)) { gs.error('SEED-01 ABORT: role ' + ROLE_NAME + ' not found (Phase 02).'); return; }
  var depName = PROFILES[0].department_display, heads = [];
  for (i = 0; i < PROFILES.length; i++) {
    if (PROFILES[i].department_display !== depName) { gs.error('SEED-01 ABORT: more than one department value in 02_profiles.csv'); return; }
    if (PROFILES[i].professional_role === DEPT_HEAD_ROLE) heads.push(PROFILES[i].employee_alias);
  }
  if (heads.length !== 1) { gs.error('SEED-01 ABORT: expected exactly 1 department head, found ' + heads.length); return; }

  // ---- Step 1: department ----
  var DEP = upsert('cmn_department', { name: depName }, {});

  // ---- Step 2: teams (active) ----
  var G = {};
  for (i = 0; i < PROFILES.length; i++) G[PROFILES[i].team_alias] = '';
  for (var t in G) G[t] = upsert('sys_user_group', { name: t }, { active: true });

  // ---- Step 3: users ----
  var U = {};
  for (i = 0; i < PROFILES.length; i++) {
    r = PROFILES[i];
    U[r.employee_alias] = upsert('sys_user', { user_name: 'cai.' + r.employee_alias }, {
      first_name: r.employee_display, last_name: '', active: true, department: DEP
    });
  }

  // ---- Step 4: memberships (exactly the profile team) ----
  for (i = 0; i < PROFILES.length; i++) {
    r = PROFILES[i];
    var m = new GlideRecord('sys_user_grmember');
    m.addQuery('user', U[r.employee_alias]);
    m.addQuery('group', '!=', G[r.team_alias]);
    m.query();
    while (m.next()) { info('removed membership cai.' + r.employee_alias + ' -> ' + m.group.getDisplayValue()); m.deleteRecord(); c('sys_user_grmember').removed++; }
    upsert('sys_user_grmember', { user: U[r.employee_alias], group: G[r.team_alias] }, {});
  }

  // ---- Step 5: department head ----
  upsert('cmn_department', { sys_id: DEP }, { dept_head: U[heads[0]] }, 'cmn_department.dept_head');

  // ---- Step 6: group managers (DEV -> or; others empty) ----
  for (var g in G) upsert('sys_user_group', { sys_id: G[g] }, { manager: GROUP_MANAGERS[g] ? U[GROUP_MANAGERS[g]] : '' }, 'sys_user_group.manager');

  // ---- Step 7: role grant ----
  for (i = 0; i < PROFILES.length; i++) upsert('sys_user_has_role', { user: U[PROFILES[i].employee_alias], role: role.getUniqueValue() }, {});

  // ---- Summary ----
  info('--- Summary (created / updated / unchanged / removed) ---');
  for (var n in CNT) info(n + ': ' + CNT[n].created + ' / ' + CNT[n].updated + ' / ' + CNT[n].unchanged + ' / ' + CNT[n].removed);
  info('done. Next step: run SEED-02 (Fix Script, scope Continuity AI).');
})();
/* END SEED-01 */
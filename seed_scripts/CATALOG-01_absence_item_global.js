/* NOTE (Round 4): the CCS-1 / CCS-2 script text on the instance was updated by R4-CATALOG-02 (R4-02). Do not re-run this
 * script to "restore" the catalog; if it is ever needed again, take the CCS-1 / CCS-2 text from R4-CATALOG-02 first. */
/* Continuity AI – CATALOG-01 (GLOBAL background script). Phase 04 (UPDATED spec, ZIP (2)) Part A.
 * Creates / updates the single Catalog Item "בקשת היעדרות" in GLOBAL with exactly 6 variables (§3.2), the 6 approved
 * absence_reason choices (§3.3) and exactly 4 catalog client scripts CCS-1…CCS-4 (§3.4). Idempotent (find-or-create / update).
 * flow_designer_flow / workflow are NEVER touched here (the Phase 13 binding is preserved).
 * Scope safety (user decision 2026-12-08): admin's current application pointed to the old scope x_2316178_contin_0,
 * which stamps new Global records into it (F1). This script switches the current application to Global, verifies it,
 * writes, verifies every record is Global, then sets the current application to the new scope x_2326042_contin.
 */
var ITEM_NAME = 'בקשת היעדרות';
var SERVICE_CATALOG = 'e0d08b13c3330100c8b837659bba8fb4';
var OLD_SCOPE = '35f8e15683a85310e1615529feaad35a';
var NEW_SCOPE = '390eda637d014c12a7a5b91fb66cb93d';
var AJAX = 'x_2326042_contin.ContinuityCatalogAjax';
var VARS = [
    { order: 100, name: 'absent_user', question_text: 'שם היוזר הנעדר', type: '8', reference: 'sys_user', mandatory: 'true', default_value: 'javascript:gs.getUserID()' },
    { order: 200, name: 'dept_head', question_text: 'מנהל המחלקה', type: '8', reference: 'sys_user', mandatory: 'false', read_only: 'true' },
    { order: 300, name: 'absence_reason', question_text: 'סיבת היעדרות', type: '5', mandatory: 'true' },
    { order: 400, name: 'start_date', question_text: 'תאריך התחלה', type: '9', mandatory: 'true' },
    { order: 500, name: 'end_date', question_text: 'תאריך סיום', type: '9', mandatory: 'true' },
    { order: 600, name: 'absence_description', question_text: 'תיאור סיבת היעדרות', type: '2', mandatory: 'false' }
];
var REASONS = [
    { order: 100, value: 'vacation', text: 'חופשה' },
    { order: 200, value: 'sick_leave', text: 'מחלה' },
    { order: 300, value: 'reserve_duty', text: 'מילואים' },
    { order: 400, value: 'personal_leave', text: 'היעדרות אישית' },
    { order: 500, value: 'training', text: 'הכשרה / קורס' },
    { order: 600, value: 'other', text: 'אחר' }
];
var CCS = [
    { name: 'CCS-1 End not before start', type: 'onChange', variable: 'end_date', script:
"function onChange(control, oldValue, newValue, isLoading) {\n    g_form.hideFieldMsg('end_date', true);\n    if (isLoading || !newValue) return;\n    var start = g_form.getValue('start_date');\n    if (start && newValue < start) {\n        g_form.showFieldMsg('end_date', 'תאריך הסיום לא יכול להיות לפני תאריך ההתחלה', 'error');\n    }\n}" },
    { name: 'CCS-2 Block invalid date range', type: 'onSubmit', script:
"function onSubmit() {\n    var start = g_form.getValue('start_date');\n    var end = g_form.getValue('end_date');\n    if (start && end && end < start) {\n        g_form.addErrorMessage('תאריך הסיום לא יכול להיות לפני תאריך ההתחלה');\n        return false;\n    }\n    return true;\n}" },
    { name: 'CCS-3 Dept head on load', type: 'onLoad', script:
"function onLoad() {\n    g_form.setReadOnly('dept_head', true);\n    var u = g_form.getValue('absent_user');\n    if (!u) return;\n    var ga = new GlideAjax('" + AJAX + "');\n    ga.addParam('sysparm_name', 'getDeptHead');\n    ga.addParam('sysparm_user', u);\n    ga.getXMLAnswer(function (answer) {\n        var r = answer ? JSON.parse(answer) : {};\n        if (r.sys_id) g_form.setValue('dept_head', r.sys_id, r.name);\n    });\n}" },
    { name: 'CCS-4 Dept head on user change', type: 'onChange', variable: 'absent_user', script:
"function onChange(control, oldValue, newValue, isLoading) {\n    if (isLoading) return;\n    if (!newValue) { g_form.clearValue('dept_head'); return; }\n    var ga = new GlideAjax('" + AJAX + "');\n    ga.addParam('sysparm_name', 'getDeptHead');\n    ga.addParam('sysparm_user', newValue);\n    ga.getXMLAnswer(function (answer) {\n        var r = answer ? JSON.parse(answer) : {};\n        if (r.sys_id) g_form.setValue('dept_head', r.sys_id, r.name);\n        else g_form.clearValue('dept_head');\n    });\n}" }
];
var C = {};
function cnt(n, k) { (C[n] = C[n] || { created: 0, updated: 0, unchanged: 0 })[k]++; }
function norm(v) { v = v === null || v === undefined ? '' : String(v); return v === 'true' ? '1' : v === 'false' ? '0' : v; }
function upsert(table, key, vals) {
    var gr = new GlideRecord(table), k, f;
    for (k in key) gr.addQuery(k, key[k]);
    gr.query();
    if (gr.next()) {
        var ch = false;
        for (f in vals) if (norm(gr.getValue(f)) !== norm(vals[f])) { gr.setValue(f, vals[f]); ch = true; }
        if (ch) { gr.update(); cnt(table, 'updated'); } else cnt(table, 'unchanged');
        return gr.getUniqueValue();
    }
    gr.initialize();
    for (k in key) gr.setValue(k, key[k]);
    for (f in vals) gr.setValue(f, vals[f]);
    var id = gr.insert(); cnt(table, 'created'); return id;
}
(function () {
    if (gs.getCurrentScopeName() != 'rhino.global') { gs.error('CATALOG-01 ABORT: run in scope global (current: ' + gs.getCurrentScopeName() + ')'); return; }
    gs.info('CATALOG-01 current application BEFORE: ' + gs.getCurrentApplicationId());
    gs.setCurrentApplicationId('global');
    if (gs.getCurrentApplicationId() != 'global') { gs.error('CATALOG-01 ABORT: could not switch the current application to Global (' + gs.getCurrentApplicationId() + ')'); return; }
    gs.info('CATALOG-01 current application for writes: ' + gs.getCurrentApplicationId());
    var startedAt = new GlideDateTime().getValue();

    var item = upsert('sc_cat_item', { name: ITEM_NAME }, {
        sc_catalogs: SERVICE_CATALOG, active: 'true', request_method: 'submit',
        no_quantity: 'true', no_quantity_v2: 'true', no_delivery_time_v2: 'true',
        short_description: 'בקשת היעדרות לעובד'
    });
    var vid = {};
    for (var i = 0; i < VARS.length; i++) {
        var v = VARS[i];
        var vals = { question_text: v.question_text, type: v.type, mandatory: v.mandatory, order: String(v.order), active: 'true',
            default_value: v.default_value || '', read_only: v.read_only || 'false' };
        if (v.reference) vals.reference = v.reference;
        vid[v.name] = upsert('item_option_new', { cat_item: item, name: v.name }, vals);
        if (v.name === 'absence_reason')
            for (var j = 0; j < REASONS.length; j++)
                upsert('question_choice', { question: vid[v.name], value: REASONS[j].value }, { text: REASONS[j].text, order: String(REASONS[j].order), inactive: 'false' });
    }
    for (var c = 0; c < CCS.length; c++) {
        var s = CCS[c];
        var cv = { applies_to: 'item', type: s.type, script: s.script, ui_type: '10', active: 'true', applies_catalog: 'true', cat_variable: s.variable ? 'IO:' + vid[s.variable] : '' };
        // key on the "CCS-n " prefix (the name column is short; an earlier run stored truncated names)
        var ex = new GlideRecord('catalog_script_client'); ex.addQuery('cat_item', item); ex.addQuery('name', 'STARTSWITH', s.name.split(' ')[0] + ' '); ex.query();
        cv.name = s.name;
        if (ex.next()) upsert('catalog_script_client', { sys_id: ex.getUniqueValue() }, cv);
        else upsert('catalog_script_client', { cat_item: item, name: s.name }, cv);
    }

    // Verify: every record of the item is Global (repair only records of THIS item if the platform stamped another scope)
    var bad = [];
    function chk(gr) { if (gr.getValue('sys_scope') != 'global') { bad.push(gr.getTableName() + ':' + gr.getUniqueValue() + ':' + gr.getValue('sys_scope')); gr.setValue('sys_scope', 'global'); gr.setValue('sys_package', 'global'); gr.setWorkflow(false); gr.update(); } }
    var fx = new GlideRecord('sc_cat_item'); fx.get(item); chk(fx);
    var fm = new GlideRecord('sc_cat_item_catalog'); fm.addQuery('sc_cat_item', item); fm.query(); while (fm.next()) chk(fm);
    var fv = new GlideRecord('item_option_new'); fv.addQuery('cat_item', item); fv.query();
    while (fv.next()) { chk(fv); var fq = new GlideRecord('question_choice'); fq.addQuery('question', fv.getUniqueValue()); fq.query(); while (fq.next()) chk(fq); }
    var fc = new GlideRecord('catalog_script_client'); fc.addQuery('cat_item', item); fc.query(); while (fc.next()) chk(fc);
    var ux = new GlideAggregate('sys_update_xml'); ux.addQuery('application', OLD_SCOPE); ux.addQuery('sys_created_on', '>=', startedAt); ux.addAggregate('COUNT'); ux.query(); ux.next();

    var it = new GlideRecord('sc_cat_item'); it.get(item);
    gs.info('CATALOG-01 item sys_id=' + item + ' scope=' + it.sys_scope.scope + ' flow_designer_flow=' + (it.flow_designer_flow.getDisplayValue() || '(empty)'));
    gs.info('CATALOG-01 records not Global at check: ' + (bad.length ? bad.join(', ') : 'none') + ' | old-scope update_xml created during run: ' + ux.getAggregate('COUNT'));
    for (var t in C) gs.info('CATALOG-01 ' + t + ': created ' + C[t].created + ' / updated ' + C[t].updated + ' / unchanged ' + C[t].unchanged);

    gs.setCurrentApplicationId(NEW_SCOPE);
    gs.getUser().savePreference('apps.current_app', NEW_SCOPE); // persist (setCurrentApplicationId alone is session-only here)
    var pref = new GlideRecord('sys_user_preference'); pref.addQuery('user', gs.getUserID()); pref.addQuery('name', 'apps.current_app'); pref.query();
    gs.info('CATALOG-01 current application AFTER: session ' + gs.getCurrentApplicationId() + ' / saved preference ' + (pref.next() ? pref.getValue('value') : '(none)'));
})();
/* END CATALOG-01 */

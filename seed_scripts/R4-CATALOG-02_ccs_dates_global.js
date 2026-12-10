/* Continuity AI – R4-CATALOG-02 (GLOBAL, focused update). R4-02: the date error indicator must disappear once the range
 * is fixed, whether the user fixes the start date or the end date.
 * Root cause: CCS-2 (onSubmit) wrote a FORM message (addErrorMessage) that nothing ever cleared, and CCS-1 only listened
 * to end_date (start_date has no script — exactly 4 CCS by spec).
 * Fix (still exactly 4 CCS, same names / types / variables): one shared check that hides the field message and clears the
 * form message when the range is valid; CCS-1 and CCS-2 also register a Service Portal change listener
 * (g_form.onUserChangeValue, guarded) so a change of start_date re-checks too. CCS-2 still blocks an invalid submit;
 * the Flow's server validation is unchanged.
 * Updates ONLY the 'script' field of the two existing records (no create / delete). Switches the current app to Global
 * for the write and back to x_2326042_contin afterwards (handover rule). Set DRY_RUN=false to write. */
var DRY_RUN = false;
var ITEM = '6632da1993815b10be68f925b503d633';
var NEW_SCOPE = '390eda637d014c12a7a5b91fb66cb93d';
var CHECK = "    var MSG = 'תאריך הסיום לא יכול להיות לפני תאריך ההתחלה';\n" +
"    function caiCheckDates() {\n" +
"        var s = g_form.getValue('start_date'), e = g_form.getValue('end_date');\n" +
"        g_form.hideFieldMsg('end_date', true);\n" +
"        if (s && e && e < s) { g_form.showFieldMsg('end_date', MSG, 'error'); return false; }\n" +
"        g_form.clearMessages();\n" +
"        return true;\n" +
"    }\n" +
"    if (!g_form.caiDatesWatched && typeof g_form.onUserChangeValue == 'function') {\n" +
"        g_form.caiDatesWatched = true;\n" +
"        g_form.onUserChangeValue(function () { caiCheckDates(); });\n" +
"    }\n";
var SCRIPTS = {
    'CCS-1 ': "function onChange(control, oldValue, newValue, isLoading) {\n" + CHECK + "    if (isLoading) return;\n    caiCheckDates();\n}",
    'CCS-2 ': "function onSubmit() {\n" + CHECK + "    if (!caiCheckDates()) {\n        g_form.addErrorMessage(MSG);\n        return false;\n    }\n    return true;\n}"
};
(function () {
    if (gs.getCurrentScopeName() != 'rhino.global') { gs.error('R4-CATALOG-02 ABORT: run in scope global'); return; }
    var before = gs.getCurrentApplicationId();
    gs.setCurrentApplicationId('global');
    var out = [];
    for (var prefix in SCRIPTS) {
        var g = new GlideRecord('catalog_script_client');
        g.addQuery('cat_item', ITEM);
        g.addQuery('name', 'STARTSWITH', prefix);
        g.query();
        if (g.getRowCount() != 1) { out.push(prefix + 'ABORT rows=' + g.getRowCount()); continue; }
        g.next();
        var same = g.getValue('script') == SCRIPTS[prefix];
        out.push(prefix.trim() + ' ' + g.getUniqueValue() + ' type=' + g.getValue('type') + ' var=' + g.getValue('cat_variable') + ' scope=' + g.getValue('sys_scope') + (same ? ' unchanged' : DRY_RUN ? ' would update' : ' updated'));
        if (!same && !DRY_RUN) { g.setValue('script', SCRIPTS[prefix]); g.update(); }
    }
    var n = new GlideAggregate('catalog_script_client'); n.addQuery('cat_item', ITEM); n.addAggregate('COUNT'); n.query(); n.next();
    var v = new GlideAggregate('item_option_new'); v.addQuery('cat_item', ITEM); v.addAggregate('COUNT'); v.query(); v.next();
    var it = new GlideRecord('sc_cat_item'); it.get(ITEM);
    out.push('CCS count=' + n.getAggregate('COUNT') + ' variables=' + v.getAggregate('COUNT') + ' flow=' + it.flow_designer_flow.getDisplayValue());
    gs.setCurrentApplicationId(NEW_SCOPE);
    gs.getUser().savePreference('apps.current_app', NEW_SCOPE);
    out.push('app before=' + before + ' after=' + gs.getCurrentApplicationId());
    gs.info('R4-CATALOG-02 ' + out.join(' | '));
})();

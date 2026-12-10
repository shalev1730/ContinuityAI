/* Continuity AI – BIND-13 (GLOBAL background script). Phase 13 Part B.
 * Binds the catalog item "בקשת היעדרות" to the Flow "Continuity – Absence Request" through
 * sc_cat_item.flow_designer_flow ONLY. Stops if the field already holds another flow (never overwrites). */
(function () {
    var FLOW_NAME = 'Continuity – Absence Request', ITEM_NAME = 'בקשת היעדרות';
    var f = new GlideRecord('sys_hub_flow');
    f.addQuery('name', FLOW_NAME);
    f.addQuery('active', true);
    f.query();
    if (!f.next()) { gs.error('BIND-13 ABORT: active flow not found: ' + FLOW_NAME); return; }
    var it = new GlideRecord('sc_cat_item');
    if (!it.get('name', ITEM_NAME)) { gs.error('BIND-13 ABORT: catalog item not found'); return; }
    var cur = it.getValue('flow_designer_flow') || '';
    if (cur && cur != f.getUniqueValue()) { gs.error('BIND-13 ABORT: item already bound to another flow ' + cur + ' (not overwritten)'); return; }
    if (cur == f.getUniqueValue()) { gs.info('BIND-13 already bound to ' + FLOW_NAME); return; }
    it.setValue('flow_designer_flow', f.getUniqueValue());
    it.update();
    var chk = new GlideRecord('sc_cat_item'); chk.get(it.getUniqueValue());
    gs.info('BIND-13 bound: flow_designer_flow=' + chk.flow_designer_flow.getDisplayValue() + ' workflow=' + (chk.getValue('workflow') || 'empty') + ' item scope=' + chk.sys_scope.scope);
})();
/* END BIND-13 */

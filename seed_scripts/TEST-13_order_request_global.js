/* Continuity AI – TEST-13a (GLOBAL). Orders the catalog item for a seed user (server-side stand-in for the portal form).
 * Edit the three values below. Prints the REQ / RITM numbers. */
var WHO = 'lior', START = '2026-12-09', END = '2026-12-10';
(function () {
    var u = new GlideRecord('sys_user'); u.get('user_name', 'cai.' + WHO);
    var it = new GlideRecord('sc_cat_item'); it.get('name', 'בקשת היעדרות');
    var cart = new sn_sc.CartJS();
    var res = cart.orderNow({ sysparm_id: it.getUniqueValue(), sysparm_quantity: '1', sysparm_requested_for: u.getUniqueValue(),
        variables: { absent_user: u.getUniqueValue(), start_date: START, end_date: END, absence_reason: 'vacation' } });
    var r = new GlideRecord('sc_req_item'); r.addQuery('request', res.request_id); r.query(); r.next();
    gs.info('TEST-13a REQ=' + res.request_number + ' RITM=' + r.getValue('number') + ' ritm_sys_id=' + r.getUniqueValue() + ' flow=' + it.flow_designer_flow.getDisplayValue());
})();
/* END TEST-13a */

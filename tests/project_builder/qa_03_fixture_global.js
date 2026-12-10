/* QA fixture (global scope): alias + HTTP connection to an unresolvable host, no credential */
var NAME = 'Continuity PB – QA unreachable endpoint';
var a = new GlideRecord('sys_alias');
if (!a.get('name', NAME)) { a.initialize(); a.setValue('name', NAME); a.setValue('id', 'pb_qa_unreachable'); a.setValue('type', 'connection'); a.setValue('connection_type', 'http_connection'); a.setValue('description', 'QA FIXTURE ONLY (AI Project Builder transport-failure test). Connection deactivated after the test. Not used by the product.'); a.insert(); }
var c = new GlideRecord('http_connection'); c.addQuery('connection_alias', a.getUniqueValue()); c.query();
var isNew = !c.next();
if (isNew) { c.initialize(); c.setValue('name', 'PB QA unreachable'); c.setValue('connection_alias', a.getUniqueValue()); c.setValue('connection_url', 'https://pb-qa-unreachable.invalid/v1'); }
c.setValue('active', true);
var cid = isNew ? c.insert() : (c.update(), c.getUniqueValue());
gs.info('FIXTURE alias=' + a.getUniqueValue() + ' scope=' + a.sys_scope.getDisplayValue() + ' connection=' + cid + ' url=' + c.getValue('connection_url') + ' active=' + c.getValue('active'));
/* Continuity AI – TEST-R3 parallel execute (scoped). Concurrency test: this same script is started TWICE at the same time
 * (two separate now-sdk sessions) right after a decision is approved, while the Flow loop may also pick it up.
 * The exec_claim (unique idempotency key claim:<decision>) must let exactly one executor transfer hours. */
var ITEM = '9def4b51930d5b10be68f925b503d64c:12dfc751930d5b10be68f925b503d6db';
var TAG = 'A';
(function () {
  var t0 = new GlideDateTime().getNumericValue();
  var r = new ContinuityExecution().executeItem(ITEM);
  gs.info('PARALLEL ' + TAG + ' ' + JSON.stringify({ status: r.status, messages: r.messages, ms: new GlideDateTime().getNumericValue() - t0 }));
})();

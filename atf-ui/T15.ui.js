/* Round 4 (R4-06): native Workspace. Routes are path segments /x/2326042/continuity-ai/<route>[/<sysId>]; the left rail is the
 * platform chrome_toolbar (outside the app element); page content is the custom element x-2326042-contin-app (shadow root)
 * with plain <button class="cai-btn">, role=tab tabs and .cai-modal dialogs. */
const WS = '/x/2326042/continuity-ai/';
const APP = ['דף הבית', 'רשימת היעדרויות', 'היעדרויות שמחכות להחלפה', 'התראות', 'עובדים'];
const STATE = () => sn_atf.evaluate(() => {
  const find = (r) => { for (const e of r.querySelectorAll('*')) { if (e.localName === 'x-2326042-contin-app') return e; if (e.shadowRoot) { const x = find(e.shadowRoot); if (x) return x; } } return null; };
  const el = find(document); if (!el || !el.shadowRoot) return null; const s = el.shadowRoot;
  const txt = (e) => (e ? e.textContent || '' : '').replace(/\s+/g, ' ').trim();
  const modal = [...s.querySelectorAll('.cai-modal')].pop();
  return { path: location.pathname, text: s.textContent, loading: !!s.querySelector('.cai-state[role=status]'),
    rows: s.querySelectorAll('.cai-main .cai-table tbody tr').length, subtitle: txt(s.querySelector('.cai-page-head .cai-page-titles > .cai-muted')),
    buttons: [...s.querySelectorAll('button.cai-btn')].map(txt), tabs: [...s.querySelectorAll('.cai-main [role=tablist]')].filter(t => !t.closest('.cai-modal')).map(t => [...t.querySelectorAll('[role=tab]')].map(txt)),
    modal: modal ? { subtitle: txt(modal.querySelector('.cai-modal-head .cai-muted')), footer: [...modal.querySelectorAll('.cai-modal-foot button')].map(txt), tabs: [...modal.querySelectorAll('[role=tab]')].map(txt), text: txt(modal),
      cands: modal.querySelectorAll('.cai-cand').length, allocRows: modal.querySelectorAll('.cai-alloc-row').length } : null };
});
/* click a <button> by its exact visible text; inModal = inside the top dialog only */
const CLICK = (label, inModal) => sn_atf.evaluate((a) => {
  const find = (r) => { for (const e of r.querySelectorAll('*')) { if (e.localName === 'x-2326042-contin-app') return e; if (e.shadowRoot) { const x = find(e.shadowRoot); if (x) return x; } } return null; };
  const s = find(document).shadowRoot; const root = a.m ? [...s.querySelectorAll('.cai-modal')].pop() : s; if (!root) return false;
  const b = [...root.querySelectorAll('button')].find(x => (x.textContent || '').replace(/\s+/g, ' ').trim() === a.l && !x.disabled);
  if (!b) return false; b.click(); return true; }, { l: label, m: !!inModal });
/* the native left rail: every element (outside the app) whose aria-label or leaf text is a known rail label, in the same column
 * as "דף הבית", ordered top to bottom */
const RAIL = () => sn_atf.evaluate(() => {
  const want = ['דף הבית', 'רשימת היעדרויות', 'היעדרויות שמחכות להחלפה', 'התראות', 'עובדים', 'Home', 'List'], hits = [];
  const walk = (root) => { for (const e of root.querySelectorAll('*')) { if (e.localName === 'x-2326042-contin-app') continue;
    const a = (e.getAttribute('aria-label') || '').trim(), t = e.children.length === 0 ? (e.textContent || '').trim() : '';
    const l = want.indexOf(a) > -1 ? a : want.indexOf(t) > -1 ? t : '';
    if (l) { const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0) hits.push({ l, top: r.top, cx: r.left + r.width / 2 }); }
    if (e.shadowRoot) walk(e.shadowRoot); } };
  walk(document);
  const home = hits.find(h => h.l === 'דף הבית'); if (!home) return { items: [], hits: hits.length };
  const best = {}; hits.filter(h => Math.abs(h.cx - home.cx) < 40).forEach(h => { if (!(h.l in best) || h.top < best[h.l]) best[h.l] = h.top; });
  return { items: Object.keys(best).sort((x, y) => best[x] - best[y]), hits: hits.length };
});
const API = (p) => sn_atf.evaluate(async (u) => { const r = await fetch(u, { headers: { Accept: 'application/json', 'X-UserToken': window.g_ck } }); return { status: r.status, json: await r.json().catch(() => null) }; }, p);
const TABLE = async (t, q) => ((await API('/api/now/table/' + t + '?sysparm_limit=100&sysparm_exclude_reference_link=true&sysparm_query=' + encodeURIComponent(q))).json || {}).result || [];
/* the RITM of THIS scenario (catalog variable absence_description = marker), newest first */
const RITM_BY = async (marker, active) => { const m = await TABLE('sc_item_option_mtom', 'sc_item_option.item_option_new.name=absence_description^sc_item_option.value=' + marker + (active === undefined ? '' : '^request_item.active=' + active) + '^ORDERBYDESCsys_created_on'); return m.length ? m[0].request_item : ''; };
const OPEN = async (route) => { await sn_atf.navigate(WS + route); await waitFor(async () => { const st = await STATE(); expect(st).not.toBeNull(); expect(st.path).toContain('/continuity-ai/' + route.split('/')[0]); expect(st.loading).toBe(false); expect(st.text.length).toBeGreaterThan(40); }, { timeout: 60000, interval: 1500 }); return STATE(); };
const USER = async (name) => (await TABLE('sys_user', 'user_name=' + name))[0].sys_id;
// Coverage Picker rules (Phase 06 §4 + R4-03): opened from a request in replacement_review; no percentages; approve disabled
// until the server validates; max 2 replacements. Needs one request in replacement_review (data-driven, e.g. after T19).
await sn_atf.impersonate('cai.maya');
await OPEN('absences'); // the frame must be on an instance page before API calls
const rows = (await API('/api/x_2326042_contin/continuity/v1/absences?filter=all')).json.result;
const r = rows.find(x => x.status.value === 'replacement_review');
if (!r) throw new Error('no request in replacement_review is visible to maya — create one (isolated) before running T15');
await OPEN('ritm/' + r.sys_id);
await waitFor(async () => { const st = await STATE(); expect(st.tabs[0]).toContain('החלטות החלפה'); }, { timeout: 30000, interval: 1500 });
await sn_atf.delay(1500);
const opened = await sn_atf.evaluate(() => { const find = (r) => { for (const e of r.querySelectorAll('*')) { if (e.localName === 'x-2326042-contin-app') return e; if (e.shadowRoot) { const x = find(e.shadowRoot); if (x) return x; } } return null; }; const s = find(document).shadowRoot; const b = s.querySelector('.cai-item-card button.cai-btn.primary'); if (!b) return false; b.click(); return true; });
expect(opened).toBe(true);
await waitFor(async () => { const st = await STATE(); expect(st.modal).not.toBeNull(); expect(st.modal.text).toContain('שעות נדרשות'); expect(st.modal.text).toContain('חלוקת שעות'); }, { timeout: 30000, interval: 1500 });
let st = await STATE();
expect(/\d+\s*%/.test(st.modal.text)).toBe(false);
const approveDisabled = await sn_atf.evaluate(() => { const find = (r) => { for (const e of r.querySelectorAll('*')) { if (e.localName === 'x-2326042-contin-app') return e; if (e.shadowRoot) { const x = find(e.shadowRoot); if (x) return x; } } return null; }; const m = [...find(document).shadowRoot.querySelectorAll('.cai-modal')].pop(); const b = [...m.querySelectorAll('button')].find(x => x.textContent.trim() === 'אישור ההחלפה'); return b ? !!b.disabled : null; });
expect(approveDisabled).toBe(true);
const picks = await sn_atf.evaluate(() => { const find = (r) => { for (const e of r.querySelectorAll('*')) { if (e.localName === 'x-2326042-contin-app') return e; if (e.shadowRoot) { const x = find(e.shadowRoot); if (x) return x; } } return null; }; const m = [...find(document).shadowRoot.querySelectorAll('.cai-modal')].pop(); const bs = [...m.querySelectorAll('.cai-cand button')]; bs.slice(0, 2).forEach(b => b.click()); return bs.length; });
await sn_atf.delay(1500);
const after = await sn_atf.evaluate(() => { const find = (r) => { for (const e of r.querySelectorAll('*')) { if (e.localName === 'x-2326042-contin-app') return e; if (e.shadowRoot) { const x = find(e.shadowRoot); if (x) return x; } } return null; }; const m = [...find(document).shadowRoot.querySelectorAll('.cai-modal')].pop(); const bs = [...m.querySelectorAll('.cai-cand button')]; return { rows: m.querySelectorAll('.cai-alloc-row').length, rest: bs.slice(2).map(b => !!b.disabled) }; });
if (picks >= 2) expect(after.rows).toBe(2);
if (picks > 2) expect(after.rest.every(Boolean)).toBe(true);
expect(await CLICK('ביטול', true)).toBe(true);

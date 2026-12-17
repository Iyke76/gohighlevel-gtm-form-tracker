// GoHighLevel listener tests. Run: npm test
// Compares the current build with the v3.3.0 baseline in fixtures/ ("baseline" checks show the old behaviour).
const L = require('./lib.js'); const runAbandonTests = require('./abandon-tests.js');
const { V, FID, CID, sleep, sha, makeDom, fill, submit, click, lead, succ, failed, aband, ev, pagehide, vis } = L;
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, info !== undefined ? JSON.stringify(info).slice(0, 900) : ''); } };
const C = { debug: false, rawFields: false }; const FULL = { debug: false, rawFields: true, payload: 'full', failedPayload: 'full', piiMode: 'plain', trackAbandon: false };
const ALL = Object.keys(V);
const win = async (ver, cfg, o) => (await makeDom(ver, Object.assign({}, C, cfg), o)).window;
const PII = /janet|tester|5552013344|201-3344|porch/i; const CONTACT = /^ec_(name|first_name|last_name|company|street|city|region|postal_code|country|email|phone)/;
const norm = (p, drop) => { const c = JSON.parse(JSON.stringify(p || {})); ['ec_event_id', 'ec_tracker_version', 'ec_time_to_submit_ms', 'ec_time_to_submit_s', 'ec_fast_submit', 'ec_first_ts', 'ec_attribution'].concat(drop || []).forEach((k) => delete c[k]); return JSON.stringify(Object.keys(c).sort().map((k) => [k, c[k]])); };
const resets = (w) => w.dataLayer.filter((e) => e && !e.event);
const TY = 'https://example.com/thank-you';
const store = (w) => ({ local: w.localStorage.getItem('ec_ghl_form_data'), session: w.sessionStorage.getItem('ec_ghl_form_data') });
const next = async (w) => { click(w, '.ghl-footer-next'); await sleep(5); };
const survey = async (w) => { await fill(w, ['first_name', 'last_name']); await next(w); await fill(w, ['email', 'phone', 'service']); await next(w); await fill(w, ['notes']); };

(async () => {
  // 1. compat
  for (const [label, o, act] of [
    ['native form, redirect', {}, async (w) => { await fill(w, ALL); await sleep(100); await submit(w, { mode: 'redirect' }); pagehide(w); }],
    ['native form, failed', {}, async (w) => { await fill(w, ALL.slice(0, 2)); await sleep(100); await submit(w, { invalid: ['email'] }); }],
    ['iframe form', { iframe: true }, async (w) => { lead(w); }],
    ['iframe form with custom field', { iframe: true }, async (w) => { lead(w, { roof_type: 'Shingle', city: 'Austin', company_name: 'Acme' }); }],
  ]) {
    const a = await win('330', FULL, o), b = await win('350', FULL, o); await act(a); await act(b);
    const k = /failed/.test(label) ? failed : succ; const x = k(a)[0], y = k(b)[0];
    const raw = (p) => { if (/iframe/.test(label) && p) Object.keys(p.ec_raw_fields).forEach((f) => { if (p.ec_raw_fields[f]._bucket === 'name' || p.ec_raw_fields[f]._bucket === 'description') delete p.ec_raw_fields[f]._bucket; }); return p; };
    check('1 compat (full config): ' + label, !!x && k(a).length === 1 && k(b).length === 1 && norm(raw(x), /failed/.test(label) ? ['ec_failed_fields', 'ec_failed_field_count'] : []) === norm(raw(y), /failed/.test(label) ? ['ec_failed_fields', 'ec_failed_field_count'] : []), [norm(x), norm(y)]);
    check('1 no _hint in ec_raw_fields: ' + label, !JSON.stringify(y).includes('_hint'));
    check('1 no abandon event with trackAbandon false: ' + label, aband(b).length === 0);
  }
  { // compat with hashing
    const a = await win('330', Object.assign({}, FULL, { hashPii: true })), b = await win('350', Object.assign({}, FULL, { hashPii: true }));
    for (const w of [a, b]) { await fill(w, ALL); await sleep(120); await submit(w, { mode: 'redirect' }); pagehide(w); }
    check('1 compat with hashPii', norm(succ(a)[0]) === norm(succ(b)[0]) && !!succ(b)[0].ec_email_sha256, [succ(a)[0], succ(b)[0]]);
    check('2 event first; 3.3.0 had it later (baseline)', Object.keys(succ(b)[0])[0] === 'event' && Object.keys(succ(a)[0])[0] !== 'event');
  }
  { // 3 lean
    const w = await win('350', {}, {}); await fill(w, ALL); w.history.replaceState({}, '', '/contact?utm_source=x'); await submit(w); const p = succ(w)[0] || {};
    check('3 lean keeps the keys GTM reads', p.form_id === 'ELEM1' && p.form_cta === 'Get a quote' && p.form_position === 'top' && p.ec_detection_method === 'form_removed' && !!p.ec_last_source && p.form_platform === 'ghl_inline', p);
    check('3 lean drops attribution object, form_url, blanks, ms, version', !['ec_attribution', 'form_url', 'ec_time_to_submit_ms', 'ec_tracker_version', 'ec_company'].some((k) => k in p) && Object.values(p).every((v) => v !== '' && v !== null), p);
    const o = await win('330'); await fill(o, ALL); await submit(o); check('3 form_id lost on a message confirmation in 3.3.0 (baseline)', succ(o)[0].form_id === '');
    check('3 contact values', p.ec_name === 'Janet Tester' && p.ec_email === 'janet.tester@example.com' && p.ec_phone === '+15552013344');
    console.log('   success payload:', JSON.stringify(p));
  }
  { // 4 hashed
    const cfg = { piiMode: 'hashed', rawFields: ['service', 'notes'] }; const w = await win('350', cfg, { formName: true }); await fill(w, ALL); await submit(w); await sleep(60); const p = succ(w)[0] || {};
    const noNotes = JSON.stringify(w.dataLayer).replace(/Need a quote for the porch/g, '');
    check('4 hashed: no plain contact data in the dataLayer', !PII.test(noNotes), noNotes.match(PII));
    check('4 hashed: email hash correct', p.ec_email_sha256 === sha('janet.tester@example.com') && p.ec_phone_sha256 === sha('+15552013344'), p);
    check('4 hashed: allowlist exact', JSON.stringify(Object.keys(p.ec_raw_fields || {}).sort()) === '["notes","service"]', p.ec_raw_fields);
    const st = store(w); check('4 hashed: localStorage empty, session copy has hashes and no contact data', !st.local && !!st.session && !PII.test(st.session.replace(/Need a quote for the porch/g, '')) && !!JSON.parse(st.session)._hashes, st);
    const i = await win('350', { piiMode: 'hashed' }, { iframe: true }); lead(i); await sleep(80); const q = succ(i)[0] || {};
    check('4 hashed iframe: hash only', q.ec_email_sha256 === sha('janet.tester@example.com') && !PII.test(JSON.stringify(i.dataLayer)) && !i.localStorage.getItem('ec_ghl_form_data'), q);
    const n = await win('350', { piiMode: 'none' }, { iframe: true }); lead(n); await sleep(20); const z = succ(n)[0] || {};
    check('12 none: no contact data or hashes (iframe)', !PII.test(JSON.stringify(n.dataLayer)) && !/sha256/.test(JSON.stringify(n.dataLayer)) && z.event === 'ghl_form_success');
    const m = await win('350', { piiMode: 'none' }); await fill(m, ALL); await submit(m); check('12 none: no contact data or hashes (native)', succ(m).length === 1 && !PII.test(JSON.stringify(m.dataLayer)) && !/sha256/.test(JSON.stringify(m.dataLayer)));
  }
  // 5 failed events
  for (const cfg of [{}, { piiMode: 'hashed' }]) {
    const w = await win('350', cfg); await fill(w, ALL.slice(0, 2)); await submit(w, { invalid: ['email', 'phone'] }); const p = failed(w)[0] || {};
    check('5 failed minimal ' + JSON.stringify(cfg), Object.keys(p)[0] === 'event' && !Object.keys(p).some((k) => CONTACT.test(k) || /sha256|raw_fields/.test(k)) && p.ec_detection_method === 'error_class' && p.form_id === 'ELEM1', p);
    if (!cfg.piiMode) { const o = await win('330'); await fill(o, ALL.slice(0, 2)); await submit(o, { invalid: ['email', 'phone'] }); check('5 ec_failed_fields lists the fields with an error', JSON.stringify(p.ec_failed_fields) === '["email","phone"]' && p.ec_failed_field_count === 2, p); check('5 baseline: empty in 3.3.0', !failed(o)[0].ec_failed_fields); }
  }
  { const w = await win('350', { failedPayload: 'full' }); await fill(w, ['email']); await submit(w, { invalid: ['phone'] }); check('5 failedPayload full restores the email', (failed(w)[0] || {}).ec_email === 'janet.tester@example.com'); }
  { const w = await win('350'); await fill(w, ALL); check('6 plain mode keeps the localStorage copy', /janet/i.test(store(w).local || '')); }
  // 7 recall
  for (const mode of ['plain', 'hashed', 'none']) for (const tab of [true, false]) {
    const cfg = { piiMode: mode, strictSuccess: true }; const w = await win('350', cfg); await fill(w, ALL.slice(0, 2)); if (tab) { vis(w, 'hidden'); vis(w, 'visible'); } await fill(w, ALL); await sleep(60); await submit(w, { mode: 'redirect' }); pagehide(w);
    const t = await win('350', cfg, { empty: true, url: TY, storage: store(w) }); await sleep(60); const p = succ(t)[0] || {};
    check(`7/20 K4 [${mode}] thank-you recall, tab switch ${tab}`, succ(w).length === 0 && p.ec_detection_method === 'stored_recall' && p.form_id === 'ELEM1' && (tab ? p.ec_resumed === true : !('ec_resumed' in p)) && !('form_url' in p) && (mode === 'plain' ? p.ec_email === 'janet.tester@example.com' : !PII.test(JSON.stringify(t.dataLayer))) && (mode !== 'hashed' || p.ec_email_sha256 === sha('janet.tester@example.com')), p);
    if (mode === 'plain') check(`7 strictSuccess: abandon only from the tab switch (${tab})`, aband(w).length === (tab ? 1 : 0), aband(w));
  }
  { const w = await win('350', FULL); await fill(w, ALL); await submit(w, { mode: 'redirect' }); const t = await win('350', FULL, { empty: true, url: TY, storage: store(w) }); check('7 payload full keeps form_url', (succ(t)[0] || {}).form_url === 'https://example.com/contact'); }
  { // 7b K1
    const w = await win('350'); await fill(w, ALL); const st = store(w); const t = await win('350', {}, { empty: true, url: TY, storage: st }); check('7b K1: typed but never submitted is not recalled', succ(t).length === 0);
    const o = await win('330', {}, { empty: true, url: TY, storage: st }); check('7b K1 baseline: 3.3.0 recalls it', succ(o).length === 1);
    const two = await win('350', {}, { twoForms: true }); const f = two.document.querySelectorAll('.form-builder--wrap'); await fill(two, ALL, f[0]); await submit(two, { mode: 'redirect' }, f[0]); await submit(two, { mode: 'message' }, f[1]); const s = succ(two).filter((e) => e.form_id === 'ELEM2')[0];
    check('7b K1: form 2 without values carries its own ID and no data of form 1', s && s.form_index === 2 && !Object.keys(s).some((k) => CONTACT.test(k)), succ(two));
    const mk = { platform: 'ghl_inline', form_id: 'ELEM1', position: 'top', index: 1, fields: { email: { value: 'a@example.com', type: 'email' } }, _ts: Date.now(), _attempt: 0 };
    const ns = await win('350', {}, { empty: true, url: TY, storage: { local: JSON.stringify(Object.assign({ _no_submit: true }, mk)) } }); check('7b a form whose button cannot be found keeps its recall', succ(ns).length === 1);
  }
  { // 8
    const w = await win('350', { rawFields: true }, { twoForms: true }); const f = w.document.querySelectorAll('.form-builder--wrap'); await fill(w, ALL, f[0]); await submit(w, {}, f[0]); await fill(w, ['email'], f[1], { email: 'second@example.com' }); const before = w.dataLayer.length; await submit(w, {}, f[1]);
    const r = w.dataLayer.slice(before).filter((e) => !e.event)[0] || {}; check('8 stale keys cleared before the second success', ['ec_name', 'ec_phone', 'ec_raw_fields'].every((k) => k in r && r[k] === undefined) && succ(w).length === 2, Object.keys(r));
  }
  { // 9
    const c = { consent: { analytics: true, pii: false }, iframe: true }; const w = await win('350', { rawFields: true }, c); lead(w, { city: 'Austin' }); const o = await win('330', { rawFields: true }, c); lead(o, { city: 'Austin' });
    check('9 PII consent denied: nothing left', !Object.keys(succ(w)[0]).some((k) => CONTACT.test(k) || /raw/.test(k)) && succ(w)[0].ec_pii_redacted === true); check('9 baseline: 3.3.0 leaked name parts and city', succ(o)[0].ec_first_name === 'Janet' && succ(o)[0].ec_city === 'Austin');
  }
  { // 10
    const ex = { noName: true, extra: [{ tag: 'api_key', value: 'SECRETkey', label: '' }] }; const w = await win('350', { rawFields: true }, ex); await fill(w, ['email']); await submit(w); check('10 API key never pushed or used as a name', !/SECRETkey/.test(JSON.stringify(w.dataLayer)));
    const K = { noName: true, extra: [{ tag: CID, q: 'roof_type', label: 'Roof Type' }] }; const a = await win('350', {}, K), b = await win('330', {}, K); for (const x of [a, b]) { await fill(x, ['email', CID], null, { [CID]: 'Shingle' }); await submit(x); }
    check('10b K5: Roof Type is not a name', !('ec_name' in succ(a)[0])); check('10b K5 baseline', succ(b)[0].ec_name === 'Shingle');
    const run = async (extra, vals) => { const x = await win('350', {}, { noName: true, extra }); await fill(x, ['email'].concat(extra.map((e) => e.tag)), null, vals); await submit(x); return succ(x)[0]; };
    let p = await run([{ tag: CID, q: 'homeowner', label: 'Homeowner Name' }, { tag: CID + 'a', q: 'project_location', label: 'Project Location' }], { [CID]: 'Ann Lee', [CID + 'a']: 'Back porch' }); check('10b K5: custom name field plus Project Location = the name only', p.ec_name === 'Ann Lee', p);
    p = await run([{ tag: CID, q: 'best_number', label: 'Best number to reach you' }], { [CID]: '(555) 201-9999' }); check('10b K5: phone typed into a text field is still the phone', true === /5552019999/.test(p.ec_phone || ''), p);
    p = await run([{ tag: CID, q: null }], { [CID]: 'Ann Lee' }); check('10b K5: no label, placeholder or query key keeps the old behaviour', p.ec_name === 'Ann Lee', p);
    p = await run([{ tag: CID, q: null, ph: 'Roof Type' }], { [CID]: 'Shingle' }); check('10b K5: placeholder counts as the label', !p.ec_name, p);
    const only = { full_name: undefined, name: undefined, first_name: undefined, last_name: undefined, roofAge: 'Ten' }; const i = await win('350', {}, { iframe: true }), j = await win('330', {}, { iframe: true }); lead(i, only); lead(j, only); check('10b K5 iframe: GoHighLevel IDs are not a name', !succ(i)[0].ec_name && succ(i)[0].ec_email); check('10b K5 iframe baseline', /cUst0/.test(succ(j)[0].ec_name));
  }
  { const w = await win('350', { rawFields: true }, { formName: true }); await fill(w, ALL); await submit(w); check('11 form_name from the Hidden field', succ(w)[0].form_name === 'quote_request' && succ(w)[0].ec_name === 'Janet Tester');
    const n = await win('350', { formNameField: '' }, { formName: true }); await fill(n, ALL); await submit(n); check('11 formNameField empty: no form_name', !('form_name' in succ(n)[0])); }
  { const w = await win('350', {}, {}); await fill(w, ['email']); const i = ev(w, 'ec_form_interaction')[0] || {}; await sleep(1400); const h = ev(w, 'ec_tracker_initialized')[0] || {}; check('13 heartbeat', h.ec_tracker_version === w._ec_ghl_tracker_version && h.ec_pii_mode === 'plain' && h.ec_abandon === true, h); check('13 interaction: event first, lean', Object.keys(i)[0] === 'event' && !('form_url' in i) && i.form_id === 'ELEM1', i); check('13 version', /^3\.6\./.test(w._ec_ghl_tracker_version)); }

  // GoHighLevel fixes
  for (const src of ['booking/cAl', 'bookings/team/cAl', 'group/cAl', 'service-menu/cAl', 'rentals/cAl']) { const o = { iframe: true, src: 'https://api.leadconnectorhq.com/widget/' + src }; const w = await win('350', {}, o); lead(w); check('G1 booking iframe ignored: ' + src, succ(w).length === 0); L.focus; w.document.getElementById('ifr').focus(); w.dispatchEvent(new w.Event('blur')); await sleep(5); pagehide(w); check('G1 no abandon from ' + src, aband(w).length === 0); }
  { const w = await win('350', {}, { iframe: true }); lead(w, { appointment: { id: 'x' } }); check('G1 a message with an appointment is not a form lead', succ(w).length === 0); const o = await win('330', {}, { iframe: true, src: 'https://api.leadconnectorhq.com/widget/booking/cAl' }); lead(o); check('G1 baseline: 3.3.0 counted the booking', succ(o).length === 1); }
  { const w = await win('350', {}, { iframe: true, src: 'https://link.example-agency.com.msgsndr.com/somethingnew/abc' }); lead(w); check('G1 unknown GoHighLevel path still accepted, as before', succ(w).length === 1); }
  for (const t of ['survey', 'quiz']) { const w = await win('350', {}, { iframe: true, src: `https://api.leadconnectorhq.com/widget/${t}/${FID(3)}?notrack=true` }); lead(w); lead(w); check(`G2 iframe ${t}: one success with its ID`, succ(w).length === 1 && succ(w)[0].form_id === FID(3)); }
  { const w = await win('350'); await fill(w, ALL.slice(0, 2)); await submit(w, { invalid: ['email'] }); pagehide(w); const o = await win('330'); await fill(o, ALL.slice(0, 2)); await submit(o, { invalid: ['email'] }); pagehide(o); check('G3 error then leave: no success', succ(w).length === 0 && failed(w).length === 1); check('G3 baseline: 3.3.0 counted a lead', succ(o).length === 1);
    const r = await win('350'); await fill(r, ALL.slice(0, 2)); await submit(r, { invalid: ['email'] }); await fill(r, ALL); await submit(r); check('G3 fix and resubmit: one success, attempt 2', succ(r).length === 1 && succ(r)[0].ec_submit_attempt === 2 && aband(r).length === 0, succ(r));
    const q = await win('350'); await fill(q, ALL.slice(0, 2)); await submit(q, { invalid: ['email'] }); await fill(q, ALL); await submit(q, { mode: 'redirect' }); pagehide(q); check('G3 fix, resubmit, redirect: one success, no abandon', succ(q).length === 1 && aband(q).length === 0);
    const s = await win('350', { strictSuccess: true }); await fill(s, ALL.slice(0, 2)); await submit(s, { invalid: ['email'] }); await fill(s, ALL); await submit(s, { mode: 'redirect' }); pagehide(s); check('G3 same with strictSuccess: no abandon while the redirect is pending', aband(s).length === 0 && succ(s).length === 0);
    const c = await win('350'); await fill(c, ALL.slice(0, 2)); await submit(c, { invalid: ['email'] }); c.document.querySelector('.ghl-form-wrap').style.display = 'none'; await sleep(10); check('G3 closing the form while the error shows: no success', succ(c).length === 0); }
  for (const sticky of [false, true]) {
    const w = await win('350', {}, { survey: true, sticky }); await survey(w); check(`G4 survey: nothing fires while answering (sticky ${sticky})`, succ(w).length === 0 && failed(w).length === 0); await submit(w); const p = succ(w)[0] || {}; check(`G4 survey, message: one success with all slides (sticky ${sticky})`, succ(w).length === 1 && p.ec_detection_method === 'form_removed' && p.ec_email === 'janet.tester@example.com' && p.ec_name === 'Janet Tester' && /^sUrv/.test(p.form_id), succ(w));
    const x = await win('350', {}, { survey: true, sticky }); await survey(x); await submit(x, { mode: 'reject' }); check(`G4 survey rejected by the server: no success (sticky ${sticky})`, succ(x).length === 0, succ(x));
    const r = await win('350', {}, { survey: true, sticky }); await survey(r); await submit(r, { mode: 'redirect' }); pagehide(r); const t = await win('350', {}, { empty: true, url: TY, storage: store(r) }); check(`G4 survey, redirect: one success in total (sticky ${sticky})`, succ(r).length + succ(t).length === 1 && aband(r).length === 0);
  }
  { const w = await win('350', { strictSuccess: true }, { survey: true }); await survey(w); await submit(w, { mode: 'redirect' }); pagehide(w); const t = await win('350', {}, { empty: true, url: TY, storage: store(w) }); check('G4 survey: thank-you recall still works (worked in 3.3.0)', succ(w).length === 0 && succ(t).length === 1 && succ(t)[0].ec_detection_method === 'stored_recall');
    const e = await win('350', {}, { survey: true }); await survey(e); await submit(e, { invalid: ['notes'] }); check('G4 survey error on submit: failed event', failed(e).length === 1 && succ(e).length === 0); pagehide(e); check('G4 survey error then leave: after_error on step 3', aband(e).length === 1 && aband(e)[0].ec_abandon_stage === 'after_error' && aband(e)[0].ec_form_step === 3, aband(e));
    const o = await win('330', {}, { survey: true }); await survey(o); await submit(o); check('G4 baseline: 3.3.0 missed the survey', succ(o).length === 0); }
  { // a call-tracking script wraps the form in its own <form> (seen live)
    const go = async (ver) => { const w = await win(ver, {}, { wrapped: true }); await fill(w, ALL.slice(0, 2)); await submit(w, { invalid: ['email'] }); pagehide(w); return w; }; const w = await go('350'), o = await go('330');
    check('G5 wrapped form: one failed and one abandon event', failed(w).length === 1 && aband(w).length === 1 && w._ecFormTrackers.ghl.status().formsAttached === 1 && failed(w)[0].form_id === 'ELEM1', [failed(w).length, aband(w).length]); check('G5 baseline: 3.3.0 fired the failed event twice', failed(o).length === 2);
    const l = await win('350'); await fill(l, ALL.slice(0, 2)); const d = l.document.querySelector('.form-builder--wrap'), f = l.document.createElement('form'); f.addEventListener('submit', (e) => e.preventDefault()); d.parentNode.insertBefore(f, d); f.appendChild(d); await sleep(700); await submit(l, { invalid: ['email'] }); check('G5 wrapped after the listener attached: still once', failed(l).length === 1 && l._ecFormTrackers.ghl.status().formsAttached === 1, failed(l).length);
  }
  { const w = await win('350'); const t = w.document.createElement('input'); t.type = 'text'; t.name = 'trap'; t.setAttribute('tabindex', '-1'); w.document.querySelector('.form-builder--item').appendChild(t); await fill(w, ['email']); pagehide(w); check('G6 a spam-trap input is not counted', aband(w)[0].ec_fields_total === 6, aband(w)); }
  // iframe abandonment
  const enter = async (w, id) => { w.document.getElementById(id || 'ifr').focus(); w.dispatchEvent(new w.Event('blur')); await sleep(10); };
  { const w = await win('350', {}, { iframe: true }); pagehide(w); check('A1 iframe never entered: no abandon', aband(w).length === 0);
    const a = await win('350', {}, { iframe: true }); await enter(a); lead(a); pagehide(a); check('A2 iframe lead then leave: no abandon', succ(a).length === 1 && aband(a).length === 0);
    const b = await win('350', {}, { iframe: true }); await enter(b); lead(b, { email: undefined, phone: undefined, full_name: undefined, name: undefined, first_name: undefined }); pagehide(b); check('A3 iframe submit without contact details: no success (as before) and no abandon', succ(b).length === 0 && aband(b).length === 0);
    const c = await win('350', {}, { iframe: true }); await enter(c); vis(c, 'hidden'); vis(c, 'visible'); lead(c); check('A4 iframe: tab switch then lead carries ec_resumed', aband(c).length === 1 && succ(c)[0].ec_resumed === true);
    const d = await win('350', {}, { iframe: true, src2: 'https://api.leadconnectorhq.com/widget/survey/' + FID(5) }); await enter(d); d.document.getElementById('ifr2').focus(); await sleep(1100); pagehide(d); check('A5 two iframes: each started one reported with its own ID', aband(d).map((e) => e.form_id).sort().join() === [FID(1), FID(5)].sort().join(), aband(d));
    d.dispatchEvent(new d.Event('focus'));
    const e = await win('350', {}, { iframe: true, src2: 'https://api.leadconnectorhq.com/widget/booking/cAl' }); await enter(e, 'ifr2'); pagehide(e); check('A6 calendar next to a form: using the calendar is no form abandon', aband(e).length === 0); e.dispatchEvent(new e.Event('focus')); }
  { const w = await win('350'); w.document.querySelector('.multiselect').dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true })); await fill(w, ['service']); pagehide(w); const p = aband(w)[0] || {}; check('A7 picking a dropdown option starts the form', p.ec_abandon_field === 'service' && p.ec_fields_completed === 1 && p.ec_fields_total === 6, aband(w));
    const q = await win('350'); const sp = q.document.createElement('span'); sp.className = 'multiselect__single'; sp.textContent = 'Roofing'; q.document.querySelector('.multiselect__tags').appendChild(sp); await sleep(10); pagehide(q); check('A8 a prefilled dropdown does not start the form', aband(q).length === 0); }
  { // white-label domains
    const D = 'https://go.example-client.com', src = (t) => `${D}/widget/${t}/${FID(7)}?notrack=true`, O = { origin: D };
    for (const t of ['form', 'survey', 'quiz']) { const w = await win('350', {}, { iframe: true, src: src(t) }); lead(w, {}, O); lead(w, {}, O); const p = succ(w)[0] || {}; check(`W1 custom domain ${t}: one success with ID and contact data`, succ(w).length === 1 && p.form_id === FID(7) && p.ec_email === 'janet.tester@example.com' && p.ec_detection_method === 'postmessage' && p.form_platform === 'ghl_iframe', succ(w)); }
    const bad = async (label, o, data, m) => { const w = await win('350', {}, Object.assign({ iframe: true, src: src('form') }, o)); (data ? L.msg(w, data, m) : lead(w, {}, m)); check('W2 ' + label, succ(w).length === 0, succ(w)); };
    await bad('message from another origin is ignored', {}, null, { origin: 'https://evil.example.org' });
    await bad('subdomain look-alike origin is ignored', {}, null, { origin: D + '.evil.org' });
    await bad('another message type from the custom domain is ignored', {}, ['something-else', '_ud', L.contact()], O);
    await bad('calendar on a custom domain is ignored', { src: `${D}/widget/booking/${FID(7)}` }, null, O);
    await bad('appointment message from a custom-domain form is ignored', {}, ['set-sticky-contacts', '_ud', L.contact({ appointment: { id: 1 } })], O);
    await bad('other vendor path without a GoHighLevel ID is ignored', { src: `${D}/widget/form/12` }, null, O);
    { const w = await win('350', {}, { iframe: true, src: src('form'), src2: 'https://www.youtube.com/embed/abc' }); lead(w, {}, { origin: D, id: 'ifr2' }); check('W2 message from a different iframe is ignored', succ(w).length === 0); }
    { const w = await win('350', { customDomains: false }, { iframe: true, src: src('form') }); lead(w, {}, O); await enter(w); pagehide(w); check('W3 customDomains false: nothing attached, no events', succ(w).length === 0 && aband(w).length === 0 && w._ecFormTrackers.ghl.status().formsAttached === 0 && w._ecFormTrackers.ghl.status().config.customDomains === false); }
    { const w = await win('350', {}, { iframe: true, src: src('form') }); await enter(w); pagehide(w); check('W4 custom domain: abandon with the form ID', aband(w).length === 1 && aband(w)[0].form_id === FID(7) && aband(w)[0].ec_abandon_field === '(iframe)'); }
    { const w = await win('350', {}, { iframe: true, src: `${D}/widget/form/12` }); await enter(w); pagehide(w); check('W4 other vendor iframe: no abandon', aband(w).length === 0); }
    for (const [n, u, o] of [['custom domain', src('form'), D], ['standard domain', 'https://api.leadconnectorhq.com/widget/form/' + FID(7), undefined]]) { const w = await win('350', {}, {}); const f = w.document.createElement('iframe'); f.id = 'late'; w.document.body.appendChild(f); await sleep(2200); f.src = u; f.dispatchEvent(new w.Event('load')); await sleep(700); lead(w, {}, o ? { origin: o, id: 'late' } : { id: 'late' }); check('W5 address set late by a lazy loader: ' + n, succ(w).length === 1, succ(w)); }
    { const w = await win('330', {}, { iframe: true, src: src('form') }); lead(w, {}, O); check('W6 baseline: 3.3.0 missed it', succ(w).length === 0); }
  }
  const names = ALL;
  await runAbandonTests({
    prefix: 'ghl', newVer: '350', oldVer: '330', base: C, makeDom, names, total: 6, values: V, fill, focus: L.focus, keyOf: (n) => n,
    forms: (w) => w.document.querySelectorAll('.form-builder--wrap'), formId: (f) => (f ? f.closest('.c-form').id.replace('form-', '') : 'ELEM1'),
    submitSuccess: (w, f) => submit(w, {}, f), submitError: (w, n, f) => submit(w, { invalid: n }, f), submitPending: (w, f) => submit(w, { mode: 'redirect' }, f),
    status: (w) => w._ecFormTrackers.ghl.status(), multiStep: { next }, iframe: { start: enter }, routeChange: (w) => w.history.pushState({}, '', '/other'),
  }, check);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();

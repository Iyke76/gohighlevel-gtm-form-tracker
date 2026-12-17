// GoHighLevel stand-in (markup and behaviour from GoHighLevel's own form, survey and embed code, Dec 2026)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { JSDOM } = require('jsdom');
const here = (f) => path.join(__dirname, f);
const FILES = { '330': process.env.GHL_OLD || here('fixtures/gohighlevel-form-tracker-v3.3.0.gtm.html'), '350': process.env.GHL_NEW || here('../gohighlevel-form-tracker.gtm.html') };
const body = (f) => { const s = fs.readFileSync(f, 'utf8'); return s.slice(s.indexOf('<script>') + 8, s.lastIndexOf('</script>')).replace('window.EC_FORM_CONFIG = {', 'window.EC_FORM_CONFIG = window.EC_FORM_CONFIG || {'); };
const BODY = {}; for (const k of Object.keys(FILES)) if (fs.existsSync(FILES[k])) BODY[k] = body(FILES[k]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const FID = (n) => 'fOrmAbc123XyZ45678' + n;      // 19 characters, like a real form ID
const CID = 'q7Zx0afWzBKlYguTihFu';              // custom field ID without a query key

const wrap = (fid, tag, i, inner, hidden) => `<div id="el_${fid}_${tag}_${i}" class="col-12 form-field-wrapper"><div class="form-field-container"><div class="form-builder--item field-container${hidden ? ' d-none' : ''}">${inner}</div></div></div>`;
const text = (fid, i, o) => wrap(fid, o.tag, i, `${o.label ? `<label class="field-label" for="${o.tag}">${o.label} <span>*</span></label>` : ''}<div class="flex-col"><input type="${o.type || 'text'}" name="${o.tag}" id="${o.tag}" ${o.q === null ? '' : `data-q="${o.q || o.tag}"`} ${o.ph ? `placeholder="${o.ph}"` : ''} class="form-control" value="${o.value || ''}"></div>`, o.hidden);
const multi = (fid, i, tag) => wrap(fid, tag, i, `<label class="field-label" for="${tag}">Service</label><div class="flex-col"><div tabindex="-1" class="multiselect multi_select_form"><div class="multiselect__tags"><div class="multiselect__tags-wrap"></div><input name="${tag}" id="${tag}" type="text" class="multiselect__input" value=""><span class="multiselect__placeholder">Pick</span></div></div></div>`);

function formHtml(n, o) {
  const f = FID(n); const x = []; let i = 0;
  if (!o.noName) { x.push(text(f, i++, { tag: 'first_name', label: 'First Name' }), text(f, i++, { tag: 'last_name', label: 'Last Name' })); }
  x.push(text(f, i++, { tag: 'email', type: 'email', label: 'Email' }), text(f, i++, { tag: 'phone', type: 'tel', label: 'Phone' }));
  x.push(multi(f, i++, 'service'));
  x.push(wrap(f, 'notes', i++, '<textarea name="notes" id="notes" data-q="notes"></textarea>'));
  (o.extra || []).forEach((e) => x.push(text(f, i++, e)));
  if (o.formName) x.push(text(f, i++, { tag: 'Hid0afWzBKlYguTihFu1', q: 'form_name', value: 'quote_request', hidden: true }));
  x.push(text(f, i++, { tag: 'Hid0afWzBKlYguTihFu2', q: 'utm_source', value: 'newsletter', hidden: true }));
  const btn = `<div class="form-field-wrapper"><div class="form-builder--btn-submit"><button type="submit" class="btn button-element"><div class="button-text"><p>Get a quote</p></div></button><div class="loader-submit"></div></div></div>`;
  return `<div class="c-section"><div id="form-ELEM${n}" class="c-form c-wrapper"><div class="hl-app"><section id="form-builder" class="hl_form-builder--main"><div class="ghl-form-wrap"><div id="_builder-form" name="builder-form" class="form-builder--wrap">${x.join('')}${btn}</div></div></section></div></div></div>`;
}
function surveyHtml(o) {
  const f = 'sUrvAbc123XyZ456789'; const s = (k, cur, inner) => `<div class="slide-no-${k} form-builder--wrap-questions ghl-question${cur ? ' ghl-page-current' : ''}">${inner}</div>`;
  const foot = `<div class="ghl-footer"><div class="ghl-footer-buttons"><div role="button" tabindex="0" class="ghl-btn ghl-footer-next">Next</div></div></div>`;
  const slides = s(1, true, text(f, 0, { tag: 'first_name', label: 'First Name' }) + text(f, 1, { tag: 'last_name', label: 'Last Name' })) + s(2, false, text(f, 0, { tag: 'email', type: 'email', label: 'Email' }) + text(f, 1, { tag: 'phone', type: 'tel', label: 'Phone' }) + multi(f, 2, 'service')) + s(3, false, wrap(f, 'notes', 0, '<textarea name="notes" id="notes" data-q="notes"></textarea>'));
  return `<div class="c-section"><div id="survey-ELEM9" class="c-survey c-wrapper"><div class="hl-app"><section id="hl_form_builder_main"><div class="ghl-form-wrap"><form id="_builder-form" name="builder-form" class="ghl-survey-form"><div class="ghl-question-set">${slides}</div>${o.sticky ? '' : foot}</form>${o.sticky ? foot : ''}</div></section></div></div></div>`;
}
function iframeHtml(src, id) { return `<div><iframe id="${id || 'ifr'}" src="${src}"></iframe></div>`; }

// Runtime stand-in: validation, async post, then message / redirect / nothing. Bound before the listener.
function installRuntime(w) {
  const R = w.__ghl = { mode: 'message', invalid: null, delay: 10, posts: 0 };
  const clearErr = (root) => root.querySelectorAll('#error-container').forEach((e) => e.remove());
  const addErr = (root, names) => names.forEach((n) => { const el = root.querySelector(`[name="${n}"]`); const d = w.document.createElement('div'); d.id = 'error-container'; d.className = 'error'; d.textContent = n + ' is required'; el.closest('.form-builder--item').appendChild(d); });
  R.submit = (root) => {
    clearErr(root);
    if (R.invalid && R.invalid.length) { addErr(root, R.invalid); return; }
    const foot = root.closest('.ghl-form-wrap').querySelector('.ghl-submit-btn');
    if (foot) { const ph = w.document.createElement('div'); ph.className = 'ghl-btn-placeholder'; ph.setAttribute('role', 'status'); foot.replaceWith(ph); }
    setTimeout(() => {
      R.posts++;
      if (R.mode === 'reject') return;
      if (R.mode === 'redirect') { R.redirected = true; return; }
      const wrapEl = root.parentNode; root.remove();               // Vue removes the form, then shows the message
      const t = w.document.createElement('div'); t.id = '_builder-form'; t.className = 'submit-message'; t.textContent = 'Thanks'; wrapEl.appendChild(t);
    }, R.delay);
  };
  w.document.addEventListener('click', (e) => {
    const t = e.target;
    const go = t.closest('.form-builder--wrap button[type="submit"]'); if (go) return R.submit(go.closest('.form-builder--wrap'));
    const sv = t.closest('.ghl-submit-btn'); if (sv) return R.submit(sv.closest('.ghl-form-wrap').querySelector('form'));
    const nx = t.closest('.ghl-footer-next'); if (nx) R.next(nx.closest('.ghl-form-wrap'));
  });
  R.next = (wr) => {
    const q = [].slice.call(wr.querySelectorAll('.ghl-question')); const i = q.findIndex((x) => x.classList.contains('ghl-page-current'));
    q[i].classList.remove('ghl-page-current'); q[i + 1].classList.add('ghl-page-current');
    if (i + 1 === q.length - 1) { const b = w.document.createElement('div'); b.className = 'ghl-btn ghl-submit-btn'; b.setAttribute('role', 'button'); b.textContent = 'Submit'; wr.querySelector('.ghl-footer-next').replaceWith(b); }
  };
}
async function makeDom(ver, cfg, o) {
  o = o || {}; let html;
  if (o.iframe) html = iframeHtml(o.src || 'https://api.leadconnectorhq.com/widget/form/' + FID(1)) + (o.src2 ? iframeHtml(o.src2, 'ifr2') : '') + '<input id="own">';
  else if (o.multiStep || o.survey) html = surveyHtml(o);
  else if (o.empty) html = '<p>Thanks</p>';
  else { html = formHtml(1, o); if (o.twoForms) html += formHtml(2, Object.assign({}, o, o.second)); }
  const dom = new JSDOM(`<!doctype html><html><head><style>.ghl-question{display:none}.ghl-page-current{display:block}.d-none{display:none}</style></head><body>${html}</body></html>`, { url: o.url || 'https://example.com/contact', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  if (o.wrapped) w.document.querySelectorAll('.form-builder--wrap').forEach((d) => { const f = w.document.createElement('form'); f.className = 'wc_form_test'; d.parentNode.insertBefore(f, d); f.appendChild(d); f.addEventListener('submit', (e) => e.preventDefault()); });  // call-tracking scripts do this
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { configurable: true, get() { if (!w.document.body.contains(this)) return null; for (let e = this; e && e !== w.document.body; e = e.parentElement) if (w.getComputedStyle(e).display === 'none') return null; return w.document.body; } });
  Object.defineProperty(w, 'crypto', { value: crypto.webcrypto, configurable: true }); w.TextEncoder = TextEncoder;
  if (o.storage) { if (o.storage.local) w.localStorage.setItem('ec_ghl_form_data', o.storage.local); if (o.storage.session) w.sessionStorage.setItem('ec_ghl_form_data', o.storage.session); if (o.storage.dedupe) w.sessionStorage.setItem('ec_form_dedupe', o.storage.dedupe); }
  w.dataLayer = []; w.EC_FORM_CONFIG = JSON.parse(JSON.stringify(cfg || {}));
  const consent = o.consent; w.EC_FORM_CONSENT_CHECK = () => consent || true;
  installRuntime(w); w.eval(BODY[ver]); await sleep(30); return dom;
}
const V = { first_name: 'Janet', last_name: 'Tester', email: 'Janet.Tester@Example.com', phone: '(555) 201-3344', service: 'Roofing', notes: 'Need a quote for the porch' };
const root = (w, form) => form || w.document.querySelector('.form-builder--wrap, .ghl-survey-form');
async function fill(w, names, form, vals) {
  for (const n of names) {
    const el = root(w, form).querySelector(`[name="${n}"]`); const v = (vals && vals[n]) || V[n];
    el.dispatchEvent(new w.Event('focusin', { bubbles: true }));
    if (el.classList.contains('multiselect__input')) { const ms = el.closest('.multiselect'); const sp = w.document.createElement('span'); sp.className = 'multiselect__single'; sp.textContent = v; ms.querySelector('.multiselect__tags').appendChild(sp); await sleep(5); continue; }
    el.value = v; ['input', 'change', 'blur'].forEach((t) => el.dispatchEvent(new w.Event(t, { bubbles: t !== 'blur' })));
  }
  await sleep(5);
}
const focus = (w, n, form) => root(w, form).querySelector(`[name="${n}"]`).dispatchEvent(new w.Event('focusin', { bubbles: true }));
const click = (w, sel, form) => (form || w.document).querySelector(sel).dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
async function submit(w, o, form) { Object.assign(w.__ghl, { mode: 'message', invalid: null }, o || {}); const r = root(w, form); click(w, r.tagName === 'FORM' ? '.ghl-submit-btn' : 'button[type="submit"]', r.tagName === 'FORM' ? r.closest('.ghl-form-wrap') : r); await sleep(45); }
const msg = (w, data, o) => { o = o || {}; w.dispatchEvent(new w.MessageEvent('message', { data, origin: o.origin || 'https://api.leadconnectorhq.com', source: w.document.getElementById(o.id || 'ifr').contentWindow })); };
const contact = (x) => JSON.stringify(Object.assign({ full_address: '', customer_id: 'cUst0afWzBKlYguTihFu', id: 'cUst0afWzBKlYguTihFu', full_name: 'Janet Tester', name: 'Janet Tester', first_name: 'Janet', last_name: 'Tester', email: 'janet.tester@example.com', phone: '+15552013344', location_id: 'lOca0afWzBKlYguTihFu' }, x));
const lead = (w, x, o) => msg(w, ['set-sticky-contacts', '_ud', contact(x), 'lOca0afWzBKlYguTihFu', 'fp'], o);
const ev = (w, n) => w.dataLayer.filter((e) => e && e.event === n);
const succ = (w) => ev(w, 'ghl_form_success'), failed = (w) => ev(w, 'ghl_form_failed'), aband = (w) => ev(w, 'ghl_form_abandon');
const pagehide = (w) => w.dispatchEvent(new w.Event('pagehide'));
const vis = (w, s) => { Object.defineProperty(w.document, 'visibilityState', { value: s, configurable: true }); w.document.dispatchEvent(new w.Event('visibilitychange')); };
module.exports = { BODY, FILES, FID, CID, V, sleep, sha, makeDom, fill, focus, click, submit, msg, lead, contact, ev, succ, failed, aband, pagehide, vis, root };

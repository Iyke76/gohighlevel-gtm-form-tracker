# GoHighLevel GTM Form Tracker

Confirmation-render-based form tracking for GoHighLevel inline and iframe forms in Google Tag Manager.

This standalone tracker fires dataLayer events when GoHighLevel inline forms produce an observable success/failure state, or when GoHighLevel iframe forms, surveys and quizzes send their lead `postMessage`. Calendar bookings are ignored. It is built for GTM, GA4, server-side GTM, Meta CAPI, and Google Enhanced Conversions workflows where button-click tracking is too noisy.

## Why this exists

Most form tracking is wired to a submit button click or a thank-you page view.

Click tracking counts validation failures, repeated clicks, and rage clicks. Thank-you-page tracking can count refreshes, direct visits, and bookmarked URLs. This script watches GoHighLevel form behavior so the dataLayer event is closer to a real form outcome.

## Files

| File | Use case |
| --- | --- |
| `gohighlevel-form-tracker.js` | Raw JavaScript for GitHub, CDN, or custom hosting. Do not wrap this file in another `<script>` tag when loading by URL. |
| `gohighlevel-form-tracker.gtm.html` | GTM Custom HTML paste-ready version. Includes the `<script>` wrapper and a production config block at the top. |
| `gohighlevel-gtm-container.json` | Importable GTM container: the listener, GA4 `generate_lead` / `form_failed` / `form_abandon`, a Google Ads conversion with Enhanced Conversions, triggers and variables. Import with **Merge** and **Rename conflicting**. |

## Events

```text
ghl_form_success
ghl_form_failed
ghl_form_abandon
ec_form_interaction
ec_tracker_initialized
```

### Native (inline) success

On GoHighLevel's own pages, forms, surveys and quizzes are part of the page. `ghl_form_success` fires on the first of these after a submit:

- The form is removed or hidden (GoHighLevel swaps it for the thank-you message)
- A new node appears next to the form during the submit window
- The page unloads inside the submit window (`pagehide`), with no error showing
- A same-domain thank-you page loads and finds the stored record of a submitted form

A validation error that is still showing blocks all of the on-page signals, so a failed submit followed by leaving the page is not a lead.

### Iframe success

On other websites, GoHighLevel forms, surveys and quizzes are cross-origin iframes. `ghl_form_success` fires when the frame sends its lead message: from `leadconnectorhq.com`, `msgsndr.com`, `gohighlevel.com` or the iframe's own white-label domain, sent by a GoHighLevel iframe on the page, with an email, phone or name.

Calendars, service menus and rentals send the same contact message when a booking is made. The listener ignores them by the iframe's address and by the appointment inside the message. For bookings, use the [GoHighLevel booking listener](https://iyrexmedia.com/gtm-form-listeners/gohighlevel-booking/).

### Failure event

`ghl_form_failed` fires on native embeds when a visible error renders after the visitor has interacted with the form and submitted. Iframe validation errors can't be seen from the parent page, so there is no failed event for iframes.

By default (`failedPayload: 'minimal'`) a failed event carries no contact data, hashes or raw field values. It keeps the form metadata, `ec_detection_method`, `ec_failed_fields` (field names only, never values) and `ec_failed_field_count`. Set `failedPayload: 'full'` for the v3.3.0 behaviour.

### Abandon event

`ghl_form_abandon` fires when a visitor starts a form and leaves without submitting. See [Form abandonment](#form-abandonment).

### Diagnostic events

`ec_form_interaction` fires once per native form after the first real input. It carries metadata only, no PII.

`ec_tracker_initialized` fires once per page load so you can confirm the script loaded before a test submission.

## Payload example

Default (`payload: 'lean'`, `piiMode: 'plain'`):

```js
{
  event: "ghl_form_success",
  ec_name: "Jane Doe",
  ec_first_name: "Jane",
  ec_last_name: "Doe",
  ec_email: "jane@example.com",
  ec_phone: "+15551234567",
  form_name: "quote_request",
  form_cta: "Get a quote",
  form_platform: "ghl_inline",
  form_position: "top",
  form_index: 1,
  form_id: "abc123",
  ec_event_id: "uuid-v4",
  ec_detection_method: "pagehide",
  ec_submit_attempt: 1,
  ec_time_to_submit_s: 42,
  ec_fast_submit: false,
  ec_first_source: "google",
  ec_first_medium: "cpc",
  ec_last_source: "google",
  ec_last_medium: "cpc",
  ec_click_id: "Cj0K...",
  ec_click_id_type: "gclid"
}
```

- `event` is always the first key.
- Lean mode drops the `ec_attribution` object, `ec_first_landing`, `ec_first_referrer`, `ec_first_ts`, `ec_time_to_submit_ms` and `form_url` (GA4 already has `page_location`), plus any blank key. `ec_tracker_version` and `ec_dedupe_basis` are only sent with `debug: true`.
- `payload: 'full'` restores the v3.3.0 key set.
- `form_platform` is `ghl_inline` (native) or `ghl_iframe`.
- `form_name` comes from a Hidden field on native embeds (see Platform notes). Use it in triggers so they keep working when a form is rebuilt with a new ID.
- With `rawFields: true`, `ec_raw_fields` is added with every captured field and its `_bucket` classification. `rawFields` also accepts an allowlist of field keys, e.g. `rawFields: ['service', 'location']`.
- With `hashPii: true`, `ec_email_sha256` and `ec_phone_sha256` are added.
- Before each push, keys from an earlier push that the new event does not set are cleared, so one form's data never leaks into the next event in GTM's data model.

When PII consent is denied, contact keys, hashes and raw fields are removed and `ec_pii_redacted: true` is added.

## Privacy modes

| `piiMode` | Payload | Browser storage (thank-you recall) |
| --- | --- | --- |
| `'plain'` (default) | Normalised contact keys (`ec_email`, `ec_phone`, name, address) | localStorage and sessionStorage, as in v3.3.0 |
| `'hashed'` | No plain contact keys. Email and phone only as `ec_email_sha256` / `ec_phone_sha256` | sessionStorage only: no plain contact data, choice fields, allowlisted fields and the hashes |
| `'none'` | No contact keys and no hashes | sessionStorage only, no contact data |

In `'hashed'` mode the listener waits up to `hashWaitMs` (default 300 ms) for the hash before it pushes, so an instant submit still gets its hash. In `'hashed'` and `'none'` mode without an allowlist, `ec_raw_fields` keeps only select, radio and checkbox values.

Recommended for most sites:

```js
piiMode: 'hashed', payload: 'lean', failedPayload: 'minimal', rawFields: false
```

Need the v3.3.0 payload exactly? Use `payload: 'full'`, `failedPayload: 'full'`, `piiMode: 'plain'` and `trackAbandon: false`. Only the safety fixes marked * in the changelog stay.

## Form abandonment

`ghl_form_abandon` tells you who started a form and left without submitting, which field they stopped on, how far they got and how long they spent. **It never sends what was typed**: no field values, contact keys, hashes or raw fields, in any privacy mode.

- **Started** means the first `input` or `change` that leaves a field with a value (autofill and picking a dropdown option count). Focus alone does not count. Hidden fields, redacted fields and the `form_name` field are not counted.
- **Exit signals**: `pagehide`, the tab going hidden (`abandonOnHidden`, catches mobile closes), and SPA route changes. The first one wins, and a form fires at most one abandon per page load.
- **Never fires** after a success, while a submit is still waiting for its result (the redirect to a thank-you page), or when analytics consent is denied.
- **Stage**: `before_submit` (never submitted) or `after_error` (submitted, an error was shown, no success; native embeds only).
- **Coming back**: if the abandon fired because the tab went hidden and the visitor comes back and submits, the success carries `ec_resumed: true`, also when that success fires on a thank-you page after a redirect.

```js
{
  event: "ghl_form_abandon",
  form_id: "abc123",
  form_name: "quote_request",
  form_platform: "ghl_inline",
  form_position: "top",
  form_index: 1,
  ec_detection_method: "pagehide",   // pagehide | visibility_hidden | spa_route
  ec_abandon_stage: "before_submit", // before_submit | after_error
  ec_abandon_field: "phone",         // the last field the visitor was in
  ec_fields_completed: 2,
  ec_fields_total: 5,
  ec_form_step: 2,                   // surveys and quizzes only
  ec_time_on_form_s: 47,
  ec_event_id: "uuid-v4"
}
```

`ec_abandon_field` uses the field's query key, the same key as the other payloads (`(redacted)` for a redacted field name).

**Iframe embeds are field-blind.** The page can't see inside the frame, so clicking or tabbing into it counts as started, `ec_abandon_field` is `(iframe)`, and there are no field counts, step or `after_error` stage. An accidental click into the frame counts too, so read iframe abandons as a trend. Calendars never fire an abandon.

**Native surveys and quizzes** report the slide the visitor left on as `ec_form_step`.

Turn the event off with `trackAbandon: false`. Don't send abandons to Google Ads or Meta as conversions.

## Quick start in GTM

1. Open Google Tag Manager and create a **Custom HTML** tag.
2. Paste the full contents of `gohighlevel-form-tracker.gtm.html`.
3. Trigger it on **All Pages (Page View)**, or **Consent Initialization** if your consent setup needs the tracker early.
4. Create a **Custom Event** trigger with regex `^ghl_form_(success|failed)$`, or event name `ghl_form_success` for leads only. Give `ghl_form_abandon` its own trigger and GA4 `form_abandon` tag.
5. Create Data Layer Variables for the keys you need (`form_id`, `ec_detection_method`, `ec_event_id`, `ec_email`, `ec_phone`, ...).
6. Attach your GA4, Google Ads, Meta or server-side GTM tags to the trigger.
7. Preview, submit a real test form, confirm one `ghl_form_success`, then publish.

Or skip steps 1 to 6: import `gohighlevel-gtm-container.json` (Admin, Import Container, choose **Merge** and **Rename conflicting tags, triggers and variables**). It adds the listener, the GA4 `generate_lead`, `form_failed` and `form_abandon` tags, a Google Ads conversion with Enhanced Conversions, the triggers and variables, in one folder. Then fill in the three `Const -` variables and turn on user-provided data in the container's Settings.

Retire any old click or thank-you trigger for the same form, otherwise each lead is counted twice.

## Loading as raw JavaScript

If you host `gohighlevel-form-tracker.js` yourself, load it like this:

```html
<script src="https://your-domain.example/gohighlevel-form-tracker.js"></script>
```

Do not use `gohighlevel-form-tracker.gtm.html` as a hosted JavaScript file. It is only for GTM Custom HTML paste-in use.

## Platform notes

- **Native or iframe?** Pages built in GoHighLevel render forms, surveys and quizzes in the page (`form_platform: "ghl_inline"`). Embeds on any other site are iframes (`ghl_iframe`).
- **Surveys and quizzes** are tracked as one form: one success at the end, or `ec_form_step` on an abandon. If a survey is set to save partial answers, GoHighLevel sends its lead message as soon as it has the contact details, so in an iframe the success fires at that point, not after the last question. Answers given after it are not seen, and no abandon fires.
- **Disqualified leads** in a survey or form still count as a success, because GoHighLevel saves the contact.
- **`form_id`**: the form, survey or quiz ID from the iframe address. On native pages it is the form element's ID on the page, or the survey or quiz ID.
- **`form_name`** (native embeds): add a **Hidden** field whose query key or label is `form_name`, or set `formNameField` to the field you use. Its value is never treated as contact data. Iframes don't pass it on, so use `form_id` there.
- **`ec_name`**: only a field that looks like a name fills it. Give custom fields a clear label or query key.
- **Custom dropdowns** appear in `ec_abandon_field` and `ec_failed_fields` under their GoHighLevel field ID, because GoHighLevel doesn't put the query key of a dropdown in the page.
- **White-label domains** (3.6.0): iframes on an agency's or client's own domain are tracked when their address follows GoHighLevel's pattern, `https://go.example.com/widget/form/<form ID>` (also `survey` and `quiz`). Only GoHighLevel's lead message counts, and only when that iframe sends it from its own domain. If those leads are already counted another way, remove that conversion first, or set `customDomains: false`.
- Storage is namespaced (`ec_ghl_form_data`), so it can run next to other standalones, but not next to the universal tracker.

## Configuration

Edit the config block at the top of the GTM file, or define `window.EC_FORM_CONFIG` before the raw `.js` loads.

| Option | Default | What it does |
| --- | --- | --- |
| `debug` | `false` | `[EC]` console logs. Testing only |
| `piiMode` | `'plain'` | `'plain'`, `'hashed'` (email and phone only as SHA-256) or `'none'` (no contact data). See Privacy modes |
| `hashPii` | `false` | Add SHA-256 hashes of email and phone (HTTPS only). Forced on by `piiMode: 'hashed'` |
| `hashWaitMs` | `300` | In hashed mode, how long to wait for the hash before pushing |
| `rawFields` | `false` | Include `ec_raw_fields`, or pass an array of field keys as an allowlist. Keep it out of GA4 |
| `payload` | `'lean'` | `'lean'` sends only keys with a use; `'full'` = v3.3.0 key set |
| `failedPayload` | `'minimal'` | `'minimal'` = no contact data on failed events; `'full'` = v3.3.0 behaviour |
| `formNameField` | `'form_name'` | Hidden field (query key, input name or label) whose value is pushed as `form_name` |
| `trackAbandon` | `true` | Push `ghl_form_abandon` when a started form is left unsubmitted |
| `abandonOnHidden` | `true` | Also treat the tab going hidden as an exit. `false` = only `pagehide` and SPA route changes |
| `customDomains` | `true` | Also track GoHighLevel iframes on a white-label domain |
| `dedupe` | `true` | Suppress a repeat success for the same form and person within 5 minutes |
| `strictSuccess` | `false` | Drop inferred successes (`pagehide`, `form_removed`) |
| `defaultCountryCode` | `"1"` | Phone fallback when the form has no country field |
| `countryCodeField` | `""` | Exact field name holding an ISO2 or dial code |
| `redactFields` | `[]` | Extra field names (strings or RegExps) to strip |
| `extraThankYouPatterns` | `[]` | Extra thank-you URL substrings |
| `queueOnDenied` | `true` | Queue events while consent is denied and replay them on grant |
| `submitWindowMs` | `15000` | How long after submit a success signal is accepted |
| `ttlMs` | `600000` | Freshness window for thank-you recall |

Password, card, SSN, IBAN and similar field names are always redacted, and so are API key, secret, access or auth token, CSRF and nonce fields.

Reproduce the v3.3.0 payload: `payload: 'full'`, `failedPayload: 'full'`, `piiMode: 'plain'`, `trackAbandon: false`.

## Consent

Auto-detected: Google Consent Mode v2, OneTrust, Cookiebot.

For anything else, define this before the tracker loads:

```html
<script>
window.EC_FORM_CONSENT_CHECK = function () {
  return { analytics: true, pii: false };
};
</script>
```

| Consent state | Behavior |
| --- | --- |
| `analytics: false` | Nothing fires and nothing is stored. Events queue and replay on grant |
| `pii: false` | Events fire without contact keys, hashes or raw fields, and with `ec_pii_redacted: true` |

If no CMP or override is found, the tracker assumes full consent. Match that to your own legal requirements.

## PII warning

`ec_name`, `ec_email`, `ec_phone`, the address keys and `ec_raw_fields` are for Enhanced Conversions, Meta CAPI and first-party CRM workflows. **Do not send them to GA4.** GA4's terms prohibit PII in event parameters. Send `form_id`, `form_name` and `ec_detection_method` to GA4 instead. If you don't need plain contact data in the browser at all, use `piiMode: 'hashed'` (Enhanced Conversions and Meta accept the hashes) or `piiMode: 'none'`.

## GA4 reporting

- Success: send `form_id`, `form_name` and `ec_detection_method`. Don't send `form_url` (GA4 has `page_location`); `form_platform` only helps if you use both native and iframe embeds.
- Failed: `failure_reason` = `ec_detection_method`, `failed_fields` = `ec_failed_fields` joined with commas (Custom JavaScript variable), `failed_field_count` = `ec_failed_field_count`. Register `failure_reason` and `failed_fields` as event-scoped custom dimensions and **`failed_field_count` as a custom metric** (unit Standard).
- Abandon: a GA4 event tag `form_abandon` with `form_id`, `form_name`, `abandon_stage`, `abandon_field`, `abandon_trigger` (from `ec_detection_method`), `form_step`, `fields_completed`, `fields_total` and `time_on_form` (from `ec_time_on_form_s`). Register the first four text parameters as custom dimensions and `fields_completed`, `fields_total` and `time_on_form` as custom metrics (unit Standard; `time_on_form` can use Seconds).
- Funnel: `ec_form_interaction` (form start) to `form_abandon` / `form_submit`, broken down by `abandon_field` and `abandon_stage`. Filter out `abandon_trigger = visibility_hidden` when you compare with later successes.
- Step-by-step setup: [GA4 custom dimensions how-to](https://iyrexmedia.com/gravity-forms-gtm-tracking/#ga4-dimensions).

## Detection methods

Every success/failure event includes `ec_detection_method`.

Common success methods:

```text
postmessage
form_removed
generic_node
stored_recall
pagehide
```

Common failure methods:

```text
error_class
error_render
```

`postmessage` is the iframe success method. GoHighLevel doesn't document the message. If it changes, iframe tracking can stop until the listener is updated.

`pagehide` and `generic_node` are weaker inline fallbacks. Segment or QA those methods separately if you use the data for paid-media optimization.

## Debugging

```js
window._ecFormTrackers.ghl.status()
```

Returns version, consent state, forms attached, the last event, the active config and per-form abandon state.

Set `debug: true` while testing to see `[EC]` logs, including why each iframe message was ignored. Those messages can contain lead data, so never leave debug mode on in production.

## Browser support

The script uses standard browser APIs including:

- `MutationObserver`
- `postMessage`
- `localStorage`
- `sessionStorage`
- `history.pushState`
- `crypto.randomUUID` with fallback
- `crypto.subtle` for optional hashing

Optional SHA-256 hashing requires a secure context, usually HTTPS.

## Known limitations

- Iframe validation errors and fields can't be seen from the parent page: no failed event, and field-blind abandons.
- The iframe message is not documented by GoHighLevel and could change.
- Iframe forms that collect no email, phone or name send nothing the listener can count.
- `pagehide` and `generic_node` are inferred. Set `strictSuccess: true` to drop them, along with `form_removed`.
- Cross-domain redirects cannot use same-domain recall.
- Bot submissions that pass GoHighLevel's own validation still count as success. Use `ec_fast_submit` to filter.
- Phone normalization is best-effort.

## Suggested GTM triggers

Success trigger:

```text
Event name equals ghl_form_success
```

Failure trigger:

```text
Event name equals ghl_form_failed
```

Abandon trigger (its own GA4 `form_abandon` tag, never an ad conversion):

```text
Event name equals ghl_form_abandon
```

Interaction trigger:

```text
Event name equals ec_form_interaction
```

Diagnostic trigger:

```text
Event name equals ec_tracker_initialized
```

## Version

Current version: `3.6.0`. See `CHANGELOG.md`.

## Tests

`npm install` then `npm test` runs the listener in jsdom with a stand-in for GoHighLevel's form, survey and iframe behaviour, and compares it with the v3.3.0 baseline in `test/fixtures/`.

## License

MIT. See `LICENSE`.

## Author

Iyke Abel  
LinkedIn: https://www.linkedin.com/in/iykeabel/  
Email: abeliyke05@gmail.com

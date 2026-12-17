# Changelog

## 3.6.0 (2026-12-17)

- GoHighLevel iframe forms, surveys and quizzes on an agency's or client's own domain (`https://go.example.com/widget/form/<form ID>`) are now tracked. Earlier versions only saw `leadconnectorhq.com`, `msgsndr.com` and `gohighlevel.com`. The success needs GoHighLevel's lead message, sent by that iframe from its own domain. `customDomains: false` turns it off
- \* An iframe whose address is set late by a lazy-loading plugin is now tracked

**Check your numbers after updating:** this adds leads on pages with a white-label form. If you already count those leads another way, remove that conversion first.

## 3.5.1 (2026-12-17)

Found by checking 3.5.0 on live native GoHighLevel pages, with every outgoing request blocked so no lead was sent.

- \* A form that another script wraps in its own `<form>` tag (call-tracking tools such as WhatConverts do this) is tracked once. 3.5.0 and 3.3.0 attached twice, so `ghl_form_failed` and `ghl_form_abandon` fired twice. Successes were not affected, because the repeat was suppressed
- \* `ec_failed_fields` and `ec_failed_field_count` now list the fields GoHighLevel shows an error under. They were empty on real native forms
- \* Spam-trap inputs that can't be reached by keyboard (call-tracking tools add them) no longer count in `ec_fields_total`

## 3.5.0 (2026-12-17)

Privacy and data-minimisation update (the v3.4.0 changes, shipped here for the first time) plus form abandonment tracking. Every change is config-controlled: `payload: 'full'` + `failedPayload: 'full'` + `piiMode: 'plain'` + `trackAbandon: false` reproduce the 3.3.0 payload apart from the fixes marked *.

**Check your numbers after updating:** lead counts can go down where a calendar is embedded, or where people left after a validation error, because 3.3.0 counted those as leads. They can go up on native surveys and quizzes, which 3.3.0 mostly missed.

- `event` is the first key in every push
- `piiMode`: `'plain'` (default, as before), `'hashed'` (email and phone only as `ec_email_sha256` / `ec_phone_sha256`, with `hashWaitMs` so an instant submit still gets its hash) or `'none'` (no contact data)
- `rawFields` accepts an array of field keys as an allowlist
- `formNameField` (default `'form_name'`): a Hidden field on a native embed, pushed as `form_name` and never classified as contact data
- `failedPayload: 'minimal'` (default): failed events carry no contact data, hashes or raw fields; `ec_failed_fields` (names only) and `ec_failed_field_count` stay
- `payload: 'lean'` (default): no `ec_attribution` object, `ec_first_landing`, `ec_first_referrer`, `ec_first_ts`, `ec_time_to_submit_ms` or `form_url`, no blank keys; `ec_tracker_version` and `ec_dedupe_basis` only with `debug: true`
- Stale-key reset: keys from an earlier push that the new event does not set are cleared first
- In `'hashed'` and `'none'` mode the thank-you recovery copy holds no plain contact data and lives in sessionStorage only
- New `ghl_form_abandon` event: a started form left unsubmitted (`pagehide`, tab hidden, SPA route change), with `ec_abandon_stage`, `ec_abandon_field`, `ec_fields_completed`, `ec_fields_total`, `ec_form_step` (native surveys and quizzes) and `ec_time_on_form_s`. Iframe embeds report `(iframe)` without field detail. Never carries what was typed. `trackAbandon` and `abandonOnHidden` options
- A success after the visitor came back to a hidden tab carries `ec_resumed: true`, on the form page and on a thank-you page
- Heartbeat adds `ec_pii_mode` and `ec_abandon`; `status()` lists the new options and per-form abandon state
- \* A calendar booking is no longer counted as a form lead. GoHighLevel calendars, service menus and rentals send the same contact message as forms, and 3.3.0 only skipped the separate booking message
- \* A submit with a validation error showing, followed by leaving the page or closing the form, no longer fires a success. 3.3.0 fired both `ghl_form_failed` and `ghl_form_success`
- \* Native surveys and quizzes with more than one slide are tracked on the page itself. Their submit button only exists on the last slide, so 3.3.0 never saw it and relied on a thank-you page
- \* `form_id` is kept when GoHighLevel replaces the form with its thank-you message (3.3.0 sent it blank), and is filled for surveys and quizzes
- \* Only fields that look like a name go into `ec_name` (K5). A custom field such as Roof Type, or GoHighLevel's internal contact IDs on an iframe form with no name field, used to end up there. Native fields with no label, placeholder or query key keep the old behaviour; email, phone and zip are still found by value
- \* A success never borrows another form's stored data, and a thank-you page only recalls a form that was actually submitted, not one that was only typed into (K1)
- \* Lean mode always drops `form_url` (K2)
- \* `ec_resumed` travels in the stored record, so a thank-you page success keeps it (K4)
- \* API key, secret, access or auth token, CSRF and nonce fields are always stripped
- \* With PII consent denied, the first, last, company and address keys are stripped too (3.3.0 stripped only name, email and phone)
- Not affected: K3 (GoHighLevel does not reset the form before its success signal, and unchecked choices were already skipped)
- Public tests (`npm test`) and an importable GTM container

Based on GoHighLevel's current embed and form code (December 2026), automated tests and a Chromium test with simulated iframe messages.

## GoHighLevel submit timing (2026-11-06)

The submit click is now stamped in the capture phase, so a validation error rendered during the same click is seen and fires `ghl_form_failed`. Retested on a live form.

## GoHighLevel failure fix (2026-11-06)

`ghl_form_failed` could stay silent on a native form because the check only looked at the first element with an error class, and that element could be hidden. It now looks for any visible error with text. Found on a live GoHighLevel form.

## 3.3.0 (2026-11-06)

Rebuilt from the universal tracker v3.3.0. Existing event names and keys are unchanged, so current triggers and variables keep working.

- `ec_first_name`, `ec_last_name`, `ec_company`, `ec_street`, `ec_city`, `ec_region`, `ec_postal_code` and `ec_country`
- Phone validation to E.164, with `defaultCountryCode` and `countryCodeField`
- Consent queue: events raised while analytics consent is denied replay when it is granted
- First and last touch attribution with click IDs
- Failure diagnostics: `ec_submit_attempt`, `ec_time_to_submit_s`, `ec_fast_submit`, `ec_failed_fields`
- `strictSuccess` to drop inferred successes
- `rawFields` and `redactFields`. The GTM file now ships `rawFields: false`, so `ec_raw_fields` is off unless you turn it on
- Password, card, SSN and IBAN style field names are always stripped

## 3.0.1

Initial standalone GoHighLevel release prepared for public GitHub publishing.

### Included

- GoHighLevel inline and iframe tracking.
- `ghl_form_success` and `ghl_form_failed` dataLayer events.
- First-interaction event: `ec_form_interaction` for inline forms.
- Load diagnostic event: `ec_tracker_initialized`.
- Consent detection for Google Consent Mode v2, OneTrust, and Cookiebot.
- `window.EC_FORM_CONSENT_CHECK` override hook.
- PII redaction when PII consent is denied.
- Optional SHA-256 hashing for normalized email and phone values.
- Duplicate success suppression using a 5-minute session dedupe ledger.
- SPA route-change rescanning.
- GTM Custom HTML paste-ready file and raw JavaScript file.

### Privacy hardening

- Debug logging defaults to disabled.
- Dedupe runs after PII redaction.
- Analytics-denied consent prevents event firing and storage writes.
- PII-denied consent redacts both stored and in-memory recall data.

### Fixed before public release

- Corrected heartbeat tracker version reference for the GoHighLevel standalone.
- Removed `<script>` wrapper from the raw `.js` file.
- Added visible-error guard before inline `pagehide` success.
- Improved late iframe position/index assignment when a message arrives before observer registration.

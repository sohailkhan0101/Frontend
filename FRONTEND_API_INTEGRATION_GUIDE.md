# Matloob Frontend API Integration Guide

This guide covers the implemented backend through Admin access management and the dashboard. Use the [approved scenarios](FRONTEND_FEATURE_SCENARIOS.md) to design the screens and the running backend’s OpenAPI schema (`/openapi.json`) for typed request and response fields. Some endpoints, including the form-builder lookups, return objects without a detailed response schema. Their field names and behaviour are described here.

Defer frontend integration of privacy requests, retention rules, and record holds until explicitly requested.

| Phase | Integration details |
| --- | --- |
| Worker accounts and onboarding | [Registration flow](#3-registration-flow-summary), [login and sessions](#13-login-and-session-apis), [lookups](#14-reference-and-taxonomy-lookups) and [documents](#15-document-actions) |
| Admin access and taxonomy | [Provision Admin accounts](#admin-accounts) and [manage taxonomy](#editing-the-taxonomy) |
| Admin master data | [Maintain shared options](#admin-master-data) |
| Profile Review and Role Review | [Read submissions, request corrections and record decisions](#profile-review-and-role-review) |
| Events and Job Opportunities | [Build, publish and browse jobs](#events-and-job-opportunities) |
| Applications, invitations and selection | [Apply, review candidates and confirm selection](#job-applications-and-applicant-selection) |
| Assignment operations | [Manage bookings and rosters](#assignment-operations) |
| Private assessments, external payments and reports | [Rate workers, record payments and export reports](#private-assessments-external-payments-and-reports) |
| Dynamic Forms | [Author and publish forms](#authoring-and-lookups) and [render and save worker answers](#rendering-and-saving-worker-answers) |
| Policy and consent management | [Publish policies, prompt returning workers and track decisions](#policy-publishing-and-consent) |
| Notifications | [Request a WhatsApp verification code](#verify-the-phone), [sign in by phone](#13-login-and-session-apis) and [open the notification centre](#notifications) |
| Admin access and overview | [Manage account access and read dashboard figures](#admin-access-management-and-overview) |

## 1. API Basics

Local API URL:

```text
http://127.0.0.1:8000/api/v1
```


Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

For JSON requests, send:

```http
Content-Type: application/json
```

For protected requests, send the current token:

```http
Authorization: Bearer TOKEN_VALUE
```

Browser requests must include credentials so the browser can receive and send the
HttpOnly refresh-token cookie:

```javascript
fetch(url, {
  credentials: "include"
})
```

For Axios, use `withCredentials: true`.

Do not switch between `localhost` and `127.0.0.1` during the same session. Browser cookies
belong to the host that created them.

## 2. Understand the Two Tokens

The registration flow uses two different tokens.

| Token | Returned by | Used for |
| --- | --- | --- |
| `registration_token` | `POST /auth/register` or `POST /auth/login` for a pending account | Screen 2 contact verification and reading onboarding progress before verification |
| `access_token` | `POST /auth/registration/exchange`, login, or refresh | All protected APIs after contact verification |

Keep tokens in application memory. Never put either token in a URL. Do not log them.

### Required Token Exchange

After both email and phone are verified:

1. Call `POST /auth/registration/exchange` with the `registration_token`.
2. Read the `access_token` from the response.
3. Remove the `registration_token` from frontend state.
4. Store the `access_token` in frontend memory.
5. Use the new `access_token` for every later registration screen.

The exchange also sets an HttpOnly refresh-token cookie. Frontend JavaScript cannot and
should not read this cookie. The browser handles it when `credentials: "include"` is used.

Do not call worker, document, taxonomy, or payment APIs with the `registration_token`.

## 3. Registration Flow Summary

Use `GET /onboarding/me` to restore the saved flow and choose the correct screen.

| `current_step` | Frontend screen |
| --- | --- |
| `verification` | Email and phone verification |
| `personal_details` | Personal, identity, and health details |
| `work_role` | Preferred work role |
| `education_documents` | Optional education and documents |
| `languages` | Optional languages |
| `payment_details` | Bank details |
| `review_submission` | Review and submit |
| `null` with status `submitted` | Registration status page |

Do not decide progress only from local frontend state. Read `/onboarding/me` after login,
token exchange, or a page refresh.

## 4. Screen 1: Create the Account

### Select the Language Before Registration

```http
GET /auth/preferred-locale
PATCH /auth/preferred-locale
Content-Type: application/json

{"preferred_locale": "en"}
```

These endpoints work without an account. Both return `{"preferred_locale": "en"}`
or `{"preferred_locale": "ar"}`; Arabic is the default. PATCH stores the selection
in an HttpOnly browser cookie. Use `credentials: "include"` for these requests and
registration so the browser retains and sends the cookie. Read the locale through
GET rather than reading the cookie from JavaScript. The cookie uses the same Secure
and SameSite settings as authentication cookies, so the frontend/API deployment
must support those cookie settings.

Registration copies the validated cookie preference into the new account. The
registration JSON must not contain `preferred_locale`; unsupported fields return
422. Without a supported cookie value, the account is created with `ar`.

After registration, send the registration token or normal access token to the same
locale endpoints. GET then returns the account preference, and PATCH updates the
account as well as the cookie. This works before contact verification. Changes do
not require a worker profile and remain available after registration is completed
with a normal access token. Invalid supplied tokens return 401 rather than falling
back to anonymous access. `/auth/me` continues to include the saved locale.

OAuth authorization also uses this cookie when its optional locale query parameter
is omitted. Existing accounts keep their saved locale until explicitly updated.

### Register

```http
POST /auth/register
```

```json
{
  "email": "worker@example.com",
  "password": "Strong-Password-2026!"
}
```

The saved account locale controls emails and can also control the frontend language.

The response contains:

```json
{
  "registration_token": "...",
  "expires_in": 1800,
  "account_status": "pending_verification",
  "email": "worker@example.com",
  "phone_e164": null,
  "verification_complete": false,
  "onboarding_session_id": "UUID"
}
```

Save the `registration_token` in memory and open screen 2.

### Return to an Unfinished Registration

The frontend should show only the normal login form. When the registration token expires
or the user returns later, call:

```http
POST /auth/login
```

```json
{
  "email": "worker@example.com",
  "password": "Strong-Password-2026!"
}
```

When `access_type` is `registration`, save the returned `registration_token` and follow
`next_action=verify_contacts`. When `access_type` is `access`, save the `access_token` and
follow `next_action`. Only the newest session stays active, but saved registration data is
kept. `/auth/registration/resume` is deprecated and should not be used by new frontend code.

## 5. Screen 2: Verify Email and Phone

Every API in this section uses the `registration_token`.

### Save the Phone and Send the First Email OTP

```http
POST /auth/registration/contacts
```

```json
{
  "phone_e164": "+966 55 123 4567"
}
```

The frontend can send an international number with display spaces. Both POST and PATCH
save and return compact E.164 (for example, `+966551234567`). The backend reads the
email from the registered account.

The request saves the phone and sends the first email OTP. The response includes
`email_verified`, `phone_verified`, and `verification_complete`.

Correct an email or an unverified phone with:

```http
PATCH /auth/registration/contacts
```

Send only the values being changed:

```json
{
  "email": "corrected@example.com"
}
```

Changing the email clears its old verification, cancels its old email OTP, and sends a new
OTP to the corrected address.

### Resend the Email OTP

Call this only when the resend timer has finished:

```http
POST /auth/otp/email/request
```

Body:

```json
{}
```

Use `resend_after` from the response to control the resend button. The latest OTP should be
used.

### Verify the Email

```http
POST /auth/otp/email/verify
```

```json
{
  "code": "123456"
}
```

Enter the latest code delivered to that address. Example codes in this guide are placeholders.

### Verify the Phone

For local testing with `LOCAL_PHONE_VERIFICATION_TEST_MODE=true`, the registration
screen can submit `123456` directly after saving the phone number, including when
resuming an account that already has an unverified number.

After saving the number, call `POST /auth/otp/phone/request` with the registration bearer token and no body. Use the same endpoint for resend. The `202` response contains `message`, `destination_masked`, `expires_in` and `resend_after` (seconds). Use the resend countdown. A `429` means the request limit was reached; `503 whatsapp_delivery_unavailable` means delivery could not be confirmed. Let the worker check the saved number or request another code after the cooldown.

```http
POST /auth/otp/phone/verify
```

```json
{
  "code": "123456"
}
```

Submit the six digits from the WhatsApp Authentication message as a string, including leading zeros. A successful delivery receipt alone does not verify a number.

### Exchange the Token

When `verification_complete` becomes `true`, immediately call:

```http
POST /auth/registration/exchange
```

This request has no body and still uses the `registration_token`. It returns an
`access_token` and sets the refresh cookie.

Replace the token in frontend memory, then call:

```http
GET /auth/me
GET /onboarding/me
```

The expected next step is `personal_details`.

## 6. Screen 3: Personal, Identity, and Health Details

All APIs from this point use the normal `access_token`.

This screen is complete only after personal details, one identity document, and a health
declaration have all been saved.

### Load Location Options

Reference-data endpoints do not use pagination.

```http
GET /reference-data/countries?search=Saudi Arabia
GET /reference-data/regions?country_id=COUNTRY_ID&search=Riyadh
GET /reference-data/cities?country_id=COUNTRY_ID&region_id=REGION_ID&search=Riyadh
```

Use returned UUIDs in the form. A region must belong to the selected residence country. A
city must belong to both the selected country and region. Clear the selected region and
city when their parent selection changes.

### Save Personal Details

```http
POST /workers/me
```

```json
{
  "full_name_en": "Aisha Al-Harbi",
  "full_name_ar": "عائشة الحربي",
  "gender": "Female",
  "date_of_birth": "1997-04-18",
  "nationality_country_id": "COUNTRY_ID",
  "residence_country_id": "COUNTRY_ID",
  "region_id": "REGION_ID",
  "city_id": "CITY_ID",
  "height": 165.5,
  "weight": 62.4
}
```

`gender` is `Male` or `Female`. Height is in centimetres and must be between 50 and 250.
Weight is in kilograms and must be between 20 and 300.

Use `GET /workers/me` to load saved details. Use `PATCH /workers/me` for edits and include
the latest `row_version` returned by the API.

### Save Identity Details

```http
POST /workers/me/identity-document
```

```json
{
  "identity_type": "iqama",
  "document_number": "2000000001"
}
```

Allowed types are `national_id`, `iqama`, and `passport`. Use
`GET /workers/me/identity-document` to load the masked value. Use PATCH with the latest
`row_version` to edit it.

### Save the Health Declaration

Without a reported condition:

```http
POST /workers/me/health-declaration
```

```json
{
  "has_disability": false,
  "disability_report_document_id": null,
  "has_chronic_condition": false,
  "chronic_condition_report_document_id": null
}
```

When a condition is `true`, upload its report first and send that document ID in the
matching field. Disability and chronic-condition reports must be separate documents.

Use `GET /workers/me/health-declaration` to load it and PATCH with `row_version` to edit it.

After all three sections are saved, call `GET /onboarding/me`. The expected next step is
`work_role`.

## 7. Screen 4: Preferred Work Role

### Preferred Locations and Work Times

Use `GET /workers/me/work-preferences` to read the current selection and profile
`row_version`. Before the first selection it returns empty `city_ids`, `cities`,
and `time_periods` arrays. A worker profile must already exist.

Create the initial selection with `POST /workers/me/work-preferences` (201):

```json
{
  "city_ids": ["CITY_ID"],
  "time_periods": ["morning", "night"],
  "row_version": 1
}
```

Update it with `PATCH /workers/me/work-preferences` (200). Supply the latest profile
`row_version` and at least one selection array. Omitted arrays stay unchanged;
supplied arrays replace that selection. Arrays must be nonempty and unique; null
is rejected. Read and write responses contain `city_ids`, compact `cities` objects
(`id`, `name_en`, `name_ar`), `time_periods`, and the refreshed `row_version`.

POST rejects an existing selection with 409 `preference_conflict`; PATCH before
creation returns 404 `preference_not_found`. PUT is no longer supported. Existing
verification, editability, and backend permission checks still apply.

### Preferred Role

The role input should search while the user types. Debounce the input so the frontend does
not send a request for every keystroke.

```http
GET /taxonomy/roles?search=Event&page=1&page_size=20&is_active=true&include_deleted=false
```

This endpoint requires the normal access token. Display human-readable role names, but
save the selected role's `id`.

```http
POST /workers/me/role-preferences
```

```json
{
  "taxonomy_role_id": "ROLE_ID",
  "experience_years": 3.5
}
```

Registration accepts one preferred role. `experience_years` is optional. Use
`GET /workers/me/role-preferences` to load it and PATCH with `row_version` to edit it.

After saving the role, open its attached forms using the taxonomy role ID. If the response is empty, continue onboarding. Otherwise render the returned questions and save the answers before submitting the profile. See [rendering and saving worker answers](#rendering-and-saving-worker-answers).

The expected next step is `education_documents`.

## 8. Screen 5: Optional Education and Documents

The user may add multiple education records and documents, or skip the screen completely.

### Load Education Levels and Document Types

```http
GET /reference-data/education-levels?search=Bachelor
GET /documents/types
```

Use each document type's `allowed_mime_types`, `max_size_bytes`, and `requires_expiry` to
configure frontend validation. The backend remains the final validator.

### Upload a Document

```http
POST /workers/me/documents
```

Send `multipart/form-data` with:

| Field | Value |
| --- | --- |
| `document_type_id` | UUID returned by `/documents/types` |
| `file` | Selected file |
| `issued_on` | Optional `YYYY-MM-DD` |
| `expires_on` | Optional `YYYY-MM-DD` |

Do not manually set the multipart `Content-Type` header in browser code. The browser must
add the boundary.

Allowed uploads depend on the document type. Current registration uploads use JPEG, PNG,
PDF, or DOCX with a maximum size of 10 MB unless the type endpoint returns a smaller limit.

### Add Education

If an education has a certificate, upload it first and use the returned document ID:

```http
POST /workers/me/educations
```

```json
{
  "education_level_id": "EDUCATION_LEVEL_ID",
  "specialization": "Event Management",
  "institution_name": "King Saud University",
  "country_id": "COUNTRY_ID",
  "completion_year": 2020,
  "certificate_document_id": "DOCUMENT_ID"
}
```

Only `education_level_id` is required. The remaining fields are optional.

Use `GET /workers/me/educations` and `GET /workers/me/documents` to restore the screen.

### Complete or Skip the Screen

Always call this when the user selects Next, even if no education or document was added:

```http
POST /onboarding/me/education/complete
```

The expected next step is `languages`.

## 9. Screen 6: Optional Languages

Load available languages:

```http
GET /reference-data/languages?search=Arabic
```

Add one selected language:

```http
POST /workers/me/languages
```

```json
{
  "language_reference_id": "LANGUAGE_ID",
  "proficiency_level": "fluent_native"
}
```

Allowed levels are `basic`, `intermediate`, `advanced`, and `fluent_native`. A worker may
add multiple different languages.

Use `GET /workers/me/languages` to restore the screen.

Always call this when the user selects Next, even if no language was added:

```http
POST /onboarding/me/languages/complete
```

The expected next step is `payment_details`.

## 10. Screen 7: Payment Details

Read `GET /workers/me/payment-method` to obtain `payment_method` and the current
profile `row_version`. The method is null before the first selection.

Create a selection with `POST /workers/me/payment-method` (201), then use
`PATCH /workers/me/payment-method` (200) to change it:

```json
{"payment_method": "bank_transfer", "row_version": 1}
```

The method accepts `cash` or `bank_transfer`. Both write responses return the saved
method and refreshed profile version. POST on an existing selection returns 409
`preference_conflict`; PATCH before creation returns 404 `preference_not_found`.
PUT is no longer supported. A stale version returns 409 `stale_worker_data`.

For bank transfer, one bank account and an IBAN certificate are required. Selecting
cash does not require bank details or approve an existing bank account.

1. Call `GET /documents/types?search=IBAN`.
2. Upload the certificate with `POST /workers/me/documents`.
3. Save the returned document ID.
4. Create the bank account.

```http
POST /workers/me/bank-accounts
```

```json
{
  "bank_name": "Saudi National Bank",
  "iban": "SA0380000000608010167519",
  "account_holder_name": "Aisha Al-Harbi",
  "iban_certificate_document_id": "DOCUMENT_ID"
}
```

The response masks the IBAN and holder name. Never send masked response values back in a
PATCH request. Keep the user's unmasked form values only for the current edit operation,
or ask the user to enter them again.

Use `GET /workers/me/bank-accounts` to restore the screen. Use
`PATCH /workers/me/bank-accounts/{bank_account_id}` with the latest `row_version` to edit.

The expected next step is `review_submission`.

## 11. Screen 8: Review and Submit

### Load the Complete Review

```http
GET /onboarding/me/review
```

Render the sections returned by this response. Important fields are:

| Field | Meaning |
| --- | --- |
| `editable` | Whether edit controls should be available |
| `can_submit` | Whether all required backend checks passed |
| `issues` | Missing or invalid sections that must be corrected |

Do not enable Submit unless `can_submit` is `true`.

During initial registration, an issue at `policies` or `consent_purposes` links to the [worker’s policy and consent step](#opening-the-worker-application). After recording their decisions, reload the review to refresh `can_submit`.

### Edit from the Review Screen

Use the existing PATCH APIs for each section. Do not create separate review-edit APIs.

Every PATCH body must include the latest `row_version` returned for that record. After a
successful PATCH, replace the local record and its `row_version` with the response.

| Section | Edit endpoint |
| --- | --- |
| Personal details | `PATCH /workers/me` |
| Identity | `PATCH /workers/me/identity-document` |
| Health | `PATCH /workers/me/health-declaration` |
| Work role | `PATCH /workers/me/role-preferences` |
| Education | `PATCH /workers/me/educations/{education_id}` |
| Language | `PATCH /workers/me/languages/{language_id}` |
| Document details | `PATCH /workers/me/documents/{document_id}` |
| Document file | `PATCH /workers/me/documents/{document_id}/file` |
| Bank account | `PATCH /workers/me/bank-accounts/{bank_account_id}` |

Deletes for education, language, and documents receive `row_version` as a query parameter.
A document linked to health, education, or bank details must be unlinked or replaced before
it can be deleted.

```text
DELETE /workers/me/educations/{education_id}?row_version=CURRENT_VERSION
DELETE /workers/me/languages/{language_id}?row_version=CURRENT_VERSION
DELETE /workers/me/documents/{document_id}?row_version=CURRENT_VERSION
```

Reload `GET /onboarding/me/review` after edits.

### Submit

```http
POST /onboarding/me/submit
```

This request has no body. A successful response has `status: "submitted"` and a message
that the profile is awaiting review. A confirmation email is sent in the user's preferred
language.

After submission, show the status from `GET /workers/me/reviews`. A profile correction
request reopens the onboarding fields and includes the reviewer’s instructions.

The following calls remain available:

```text
GET  /auth/me
GET  /onboarding/me
GET  /onboarding/me/review
POST /auth/refresh
POST /auth/logout
```

Use the Profile Review decision to distinguish an approved profile from one awaiting review.
The onboarding session retains its submission status after approval.

## 12. Restoring the Correct Screen

Use this process when the application starts or the page reloads:

1. If an access token is in memory, call `GET /auth/me` and `GET /onboarding/me`.
2. If the access token is missing or expired, call `POST /auth/refresh` with credentials.
3. Save the returned access token, then call `/auth/me` and `/onboarding/me`.
4. If refresh fails and the user has an unfinished pre-verification registration, show the
   registration-resume form.
5. Route using `current_step`, not a hardcoded local screen number.
6. If onboarding is submitted, show the worker’s current Profile Review status and any correction instructions. Keep job browsing accessible. A completed profile and the advertised role allow the worker to apply while either approval is pending.

## 13. Login and Session APIs

### Current Account, Roles, and Permissions

```http
GET /auth/me
Authorization: Bearer <access_token>
```

The full route is `GET /api/v1/auth/me`. Use a normal access token; a restricted
registration token cannot call this endpoint. The response preserves the existing
account and session fields and adds required `roles: string[]` and
`permissions: string[]` fields. Example `200 OK` response:

```json
{
  "id": "4973aa8c-706a-457c-b591-d73900fc4a42",
  "email": "user@example.com",
  "phone_e164": "+14155552671",
  "account_status": "active",
  "preferred_locale": "en",
  "email_verified_at": "2026-11-22T08:00:00Z",
  "phone_verified_at": "2026-11-22T08:05:00Z",
  "must_change_password": false,
  "session_id": "69d556af-71ea-4eab-ab75-2bc14342eaae",
  "session_expires_at": "2026-12-22T08:00:00Z",
  "roles": ["user"],
  "permissions": ["profile.read_own", "profile.update_own"]
}
```

The example permissions are illustrative; always use the actual arrays returned.

- Both arrays contain sorted, unique, lowercase codes. Their order does not indicate
  priority. They are empty arrays when no matching grants exist.
- `roles` contains active authorization role codes, not occupational/taxonomy roles.
  A role can appear even if it has no permissions. The internal `developer` role
  code is hidden from the application; its valid permissions are still included.
- Role assignments must belong to the authenticated user, be undeleted and
  unrevoked, have `granted_at <= now`, and have no expiry or `expires_at > now`.
  Deleted roles are excluded. Permissions are the union from qualifying roles,
  excluding deleted permission records and deleted role-permission mappings.
- All access data is resolved from the database on each request. Access tokens
  are unchanged and do not contain role or permission claims.

Fetch `/auth/me` after login or token exchange, after restoring/refreshing a
session, and when access changes need to be reflected. Keep the returned access
state with the current session and clear it on logout. Responses use
`Cache-Control: no-store`.

Use `roles.includes("operations_admin")` for role-specific navigation and
`permissions.includes("job.manage")` to control a feature's visibility. These
checks support the UI only: the backend independently checks permissions for
protected actions. Handle a backend `403` even if the last response showed the
permission, because grants may have changed. An invalid, expired, or revoked
authentication session returns the existing `401` error response.

### Email and Password Login

`POST /api/v1/auth/login` limits valid login requests before checking credentials:
30 per client IP and 10 per normalized email in a 300-second window by default.
Successful and unsuccessful attempts both count, including unknown emails.
Existing account lockout remains separate and unchanged. Phone login, OAuth,
registration/resume, and password recovery do not use this new limiter.

When a limit is reached, the response is HTTP 429 with `error.code` set to
`login_rate_limited` and a `Retry-After` header containing whole seconds. Disable
resubmission for that duration; do not automatically retry credentials. The message
does not identify which limit was reached or whether an account exists. Blocked
requests do not extend the blocked counter's expiry; the two windows start when
their respective counters are first consumed.

The limiter uses `async-lru` for in-memory counters. It does not cache login
responses or credential checks. A lock serializes counter updates so concurrent
attempts in the same backend process are all counted. No Redis, database table,
additional credentials, or schema setup is required.

Install the updated requirements and configure `LOGIN_RATE_LIMIT_WINDOW_SECONDS=300`,
`LOGIN_RATE_LIMIT_PER_IP=30`, and `LOGIN_RATE_LIMIT_PER_EMAIL=10`. The existing
`SECURITY_SECRET_KEY` protects the email/IP cache keys with HMAC digests.

**Deployment boundary:** each backend worker/replica has independent counters.
Use one worker/replica for these to be application-wide limits. Restarting or
reloading the process resets its counters. Existing database-backed account lockout
remains unchanged. Application-wide limits across multiple workers would require
a different coordination mechanism.

TTL expiration removes unused counters. The cache holds at most 20,000 keys;
active counters are never evicted to admit new keys. When capacity is full, requests
needing a new key receive HTTP 503 / `login_temporarily_unavailable` with
`Retry-After: 5`; existing keys continue to be checked normally. The same response
is used if the local counter store is unavailable. No unprotected fallback is used.

IP identification uses the ASGI client address. Configure the server to accept
forwarded addresses only from trusted reverse proxies; do not trust arbitrary
`X-Forwarded-For` headers or use a wildcard trusted-proxy setting. Syntactically
invalid request bodies still return normal validation errors without consuming
these credential-check budgets.

```http
POST /auth/login
```

```json
{
  "email": "worker@example.com",
  "password": "Strong-Password-2026!",
  "device_id": "web-browser"
}
```

Inspect `access_type` first:

- `registration`: store `registration_token` and open contact verification.
- `access`: store `access_token`; the response also sets the refresh cookie.

Then follow `next_action`: `change_password`, `check_registration_progress`, or
`open_application`. For `check_registration_progress`, call `GET /onboarding/me` and route
using `current_step` or the submitted status.

### Phone OTP Login

Request:

```http
POST /auth/login/phone/request
```

```json
{
  "phone_e164": "+966 55 123 4567"
}
```

Verify:

```http
POST /auth/login/phone/verify
```

```json
{
  "phone_e164": "+966 55 123 4567",
  "code": "123456",
  "device_id": "web-browser"
}
```

Request a sign-in code and submit the six digits delivered by WhatsApp. An eligible account must already have verified that number. The public request returns the same acknowledgment for unknown or ineligible numbers. Registration and sign-in codes are scoped to separate challenges.

Each successful login becomes the user's only active session. An older access token on
another device will stop working.

### Refresh an Expired Access Token

```http
POST /auth/refresh
```

No body or Authorization header is required. The browser sends the HttpOnly cookie when
credentials are included. Save the new access token returned by the API.

When a normal protected request returns `401`, the API client may try refresh once and
then retry the original request once. Do not create an infinite retry loop. Do not use
refresh for failed `registration_token` requests.

### Logout

```http
POST /auth/logout
```

Send the access token and include credentials. On success, clear the access token and all
user-specific frontend state.

### Change Password

```http
POST /auth/change-password
```

```json
{
  "current_password": "Current-Password-2026!",
  "new_password": "New-Password-2026!"
}
```

A successful password change revokes all sessions. Clear frontend authentication state
and return to login.

### Forgot and Reset Password

```http
POST /auth/password/forgot
```

```json
{
  "email": "worker@example.com"
}
```

The response is intentionally the same whether or not the email exists.

```http
POST /auth/password/reset
```

```json
{
  "email": "worker@example.com",
  "code": "123456",
  "new_password": "New-Password-2026!"
}
```

Password reset revokes all sessions. Return to login after success.

## 14. Reference and Taxonomy Lookups

Saved-data responses include compact display information where the frontend needs
to render a selected reference, while retaining the original ID fields:

- Personal details: `nationality_country`, `residence_country`, `region`, and `city`.
- Education: `education_level` and optional `country`.
- Work preferences: `cities` alongside `city_ids`.
- Documents: `document_type` with `id`, `code`, `name_en`, and `name_ar`.

The location and education objects contain only `id`, `name_en`, and `name_ar`.
Role and language selections already include their display data. These are returned
by read and save operations, including the corresponding registration review
sections. No audit fields or storage credentials are added. Existing bank/identity
masking is unchanged. Historical saved references can retain their display names
even when unavailable for new selections.

Location search is `GET /reference-data/search?search=...&limit_per_type=10`
(full path: `/api/v1/reference-data/search`). It uses the existing reference-data
router and replaces `/locations/search`. Its query parameters and response are unchanged.

Reference-data lists are small lookup lists and are not paginated. Their common filters are
`search`, `is_active`, and `include_deleted`. Regions also accept `country_id`. Cities accept
`country_id` and `region_id`.

```text
GET /reference-data/countries
GET /reference-data/regions
GET /reference-data/cities
GET /reference-data/languages
GET /reference-data/education-levels
```

Search only when it helps the user find a human-readable option. Do not search technical
fields such as ISO codes or dial codes.

Taxonomy endpoints require an authenticated user with taxonomy-view permission:

```text
GET /taxonomy/categories
GET /taxonomy/subcategories
GET /taxonomy/roles
GET /taxonomy/roles/{role_id}
GET /taxonomy/skills
GET /taxonomy/event-types
GET /taxonomy/engagement-types
GET /taxonomy/tags
GET /taxonomy/credentials
GET /taxonomy/industries
```

The roles endpoint uses `page` and `page_size`. Use the returned pagination object instead
of calculating whether another page exists on the frontend.

### Admin accounts

Seed the first Super Admin with `python -m scripts.seed_users --role super_admin`.
Populate the Admin role selector from `GET /auth/admins/roles` using the same
authorization as account creation. The response is an array of configured roles.
For example, an item is `{"code":"operations_admin","name_en":"Operations Admin","name_ar":"مسؤول العمليات"}`.
Display localized names in a multi-select. Send `POST /auth/admins` with `email`, `password` and `roles`, for example `["profile_review_admin","finance_admin"]`. The 201 response includes `id`, normalized `email` and the assigned `roles`. An existing email returns 409. Existing clients can still provide a single `role` and receive their original response. Supply exactly one format. The Super Admin shares the initial credentials directly with the new Admin.
Staff sign in at `POST /auth/login` and can use `POST /auth/change-password`.
Their login opens the application directly. Staff accounts use a fixed email.

### Editing the taxonomy

Enable catalogue editing for `taxonomy.manage`. The editable collections are
`categories`, `subcategories`, `roles`, `skills`, `tags`, `event-types`,
`engagement-types`, `credentials`, and `industries`. The same operations apply to
role-specific collections under `roles/{role_id}/` for `aliases`, `skills`, `tags`,
`event-types`, and `engagement-types`.

| Operation | Request |
| --- | --- |
| Create | POST /taxonomy/{collection} |
| Load one entry for editing, including its current version | GET /taxonomy/management/{collection}/{id} |
| Edit fields, move an entry to another parent, or change availability | PATCH /taxonomy/{collection}/{id} with changed fields and `row_version` |
| Soft-delete | DELETE /taxonomy/{collection}/{id}?row_version={version} |
| Load a role's editable associations and their link IDs | GET /taxonomy/roles/{role_id}/{collection} |

OpenAPI lists the accepted fields for each collection. A new skill link, for example,
accepts `{"skill_id": "<skill UUID>", "is_core": true}`. Its response includes the
link ID, the skill ID, both skill names, and the version. Use the link ID to edit
or remove that association. Other roles can use the same skill independently.

Supply both names when creating a named entry. The server assigns the next
`sort_order` across the table wherever ordering is supported. For temporary
retirement use `is_active: false`. An inactive category hides its branch from new
worker selections while preserving each child's settings. A duplicate code, slug,
or link, or an outdated edit version, returns 409. Reload before retrying a stale edit.

Role search accepts English/Arabic names, alternative names and the role profile
code. Role results include bilingual category and subcategory names. Filter lists
with `is_active=false` to see inactive entries and `include_deleted=true` to include
soft-deleted entries matching the selected activity filter.

## 15. Document Actions

```text
GET    /documents/types
GET    /workers/me/documents
POST   /workers/me/documents
GET    /workers/me/documents/{document_id}
GET    /workers/me/documents/{document_id}/download
PATCH  /workers/me/documents/{document_id}
PATCH  /workers/me/documents/{document_id}/file
DELETE /workers/me/documents/{document_id}?row_version=CURRENT_VERSION
```

The download endpoint returns file bytes, not JSON. Read it as a Blob and use the filename
from `Content-Disposition`. Files are private; do not build a public file URL.

The metadata PATCH accepts `row_version`, `issued_on`, and `expires_on`. Replacing the file
uses multipart fields `row_version` and `file`.

## 16. Standard Error Handling

Gmail SMTP remains the email transport. For verification emails, an immediate
SMTP/configuration failure returns `503 email_delivery_unavailable`. An accepted
SMTP submission does not guarantee inbox delivery: a later bounce email cannot
change a completed API response, and bounce processing is not enabled. Password
recovery retains its generic public response rather than revealing account details.

All errors use this shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request validation failed.",
    "details": [
      {
        "loc": ["body", "field_name"],
        "msg": "Explanation of the invalid value",
        "type": "value_error"
      }
    ],
    "request_id": "UUID"
  }
}
```

The frontend should use `error.code` for behavior and `error.message` or field details for
display. Keep `request_id` available for support and log investigation.

| Status | Frontend behavior |
| --- | --- |
| `400` | Show the safe message and keep the form open. |
| `401` | For normal access, try refresh once. Otherwise return to the correct login or resume flow. |
| `403` | Do not retry. Show that the action is unavailable. |
| `404` | Reload the related record or show that it no longer exists. |
| `409` | Reload the latest record. This commonly means duplicate data or stale `row_version`. |
| `422` | Map `details[].loc` to form fields and display validation messages. |
| `429` | Disable retry until `Retry-After` or the shown cooldown has passed. |
| `500` | Show a general error and retain `request_id`; never display a stack trace. |

Do not display raw database errors. Do not send passwords, OTPs, tokens, identity numbers,
IBANs, or uploaded file contents to frontend logging or analytics.

## 17. Worker Onboarding Implementation Order

1. Create one API client with the base URL, JSON handling, credentials, Bearer tokens, and
   standard error parsing.
2. Create an in-memory auth store that distinguishes `registration_token` from
   `access_token`.
3. Implement register, unified login routing, and screen 2 verification.
4. Implement the required token exchange and refresh handling.
5. Implement `/onboarding/me` routing and registration-status protection.
6. Implement screens 3 through 7 in the order shown in this guide.
7. Implement the review screen using the existing GET, PATCH, and DELETE APIs.
8. Implement submission and the read-only pending-review state.
9. Add password login, phone login, logout, and password recovery.
10. Test expired tokens, stale `row_version`, failed uploads, validation errors, refresh,
    page reloads, and resumed registrations.

## 18. Rules That Must Not Be Skipped

- Do not use the registration token after `/auth/registration/exchange`.
- Do not call later screens before `/onboarding/me` says their prerequisites are complete.
- Do not skip the education or language completion endpoint when those screens are empty.
- Do not trust only frontend progress; restore it from `/onboarding/me`.
- Do not send masked identity or bank values back as update values.
- Do not reuse an old `row_version` after a successful edit.
- Do not manually set the multipart boundary for file uploads.
- Use the job’s application eligibility endpoint when deciding whether to offer Apply. Current profile and role approvals are required at final selection.
- Do not read or store the HttpOnly refresh token in JavaScript.

## Admin master data

All paths below are relative to `/api/v1/reference-data`. Catalogue management requires
an access token with `reference_data.manage`. The backend authorizes every write.

| Resource | Stable key provided at creation | Additional fields |
| --- | --- | --- |
| `languages` | `iso_code`, e.g. `ar` | Backend assigns `sort_order` |
| `education-levels` | `code` | Backend assigns `sort_order` |
| `experience-levels` | `code` | Backend assigns `sort_order` |
| `banks` | `code` | `country_id` selects a seeded country. Responses include its bilingual `country` object. |
| `currencies` | Three uppercase letters, e.g. `SAR` | The code is also the URL identifier. Amounts use two minor-unit digits. |
| `identity-document-types` | `national_id`, `iqama`, or `passport` | `requires_expiry`, `applies_to` (`any`, `citizen`, `resident`, `international`) |
| `document-types` | `code` | `allowed_mime_types`, `requires_expiry`, optional `description_en` and `description_ar` |

- **Browse or inspect.** `GET /management/{resource}` returns an array with IDs or currency codes, bilingual names, availability, deletion state and `row_version`. It includes active and inactive entries. Use `search`, `is_active`, and `include_deleted` to filter. Banks also accept `country_id`. `GET /management/{resource}/{id}` returns one entry, including a soft-deleted entry.
- **Add.** `POST /{resource}` takes the stable key, `name_en`, `name_ar`, and resource-specific fields. `is_active` defaults to true. A successful response is `201` and includes the saved entry. For ordered lists the server assigns the next position, counting retired entries.
- **Edit or retire.** `PATCH /{resource}/{id}` takes the last returned `row_version` and the fields to change. Set `is_active` to false to retire the option or true to reactivate it. `DELETE /{resource}/{id}?row_version=…` soft-deletes it and returns `204`. A stale edit or duplicate code returns `409`. On a stale edit, fetch the entry again before retrying.
- **Choose a document format.** `GET /document-formats` returns objects such as `{"label":"PDF","mime_type":"application/pdf"}`. Submit the selected MIME strings in `allowed_mime_types`. The server sets new document types to 921,600 bytes. Registration exposes its supported upload purposes. The IBAN certificate and conditional health report types must remain available.
- **Populate selectors.** Existing language and education GETs keep their response envelopes. `GET /experience-levels`, `GET /banks`, and `GET /identity-document-types` return arrays of active choices. `GET /currencies` requires `reference_data.manage`, `job.manage`, or `payment.record`. Location lookups and search remain seed-managed.
- **Show existing selections.** Render the labels returned on a worker's saved record, including a retired selection. Use the active lookup when offering a replacement. Bank accounts retain the bank name saved with the account.


## Profile Review and Role Review

All routes below are relative to `/api/v1` and require an access token. Registration submission captures one immutable Profile Review containing the worker's registration role, personal and work details, documents, payment choice and, for bank transfer, the bank details and IBAN certificate. Each additional work role has its own Role Review.

| Action | Endpoint | How to use it |
| --- | --- | --- |
| Find reviews | `GET /admin/reviews` | Combine `scope` (profile or role), `status`, worker-name `search`, and `taxonomy_role_id` from `GET /taxonomy/roles`. The role filter matches the registration role submitted for a Profile Review or the specific role submitted for a Role Review. Pagination uses `offset` and `limit` (default 50, maximum 100). |
| Read submitted details | `GET /admin/reviews/{id}` | Defaults to the latest full submission. Use a `submission_id` from the history for an earlier revision. |
| Compare submissions | `GET /admin/reviews/{id}?view=changes` | Each difference contains a field path, previous value and submitted value. A null differences list means there is no comparable baseline. |
| Open submitted evidence | `GET /admin/reviews/{id}/documents/{document_id}?submission_id={submission_id}` | Downloads the file associated with that submission, subject to the reviewer's permissions and the file's availability. |
| Start or approve | `POST /admin/reviews/{id}/start`, `POST /admin/reviews/{id}/approve` | Send the latest `submission_id` and request `row_version`. A 409 requires reloading the review. |
| Ask for corrections | `POST /admin/reviews/{id}/request-changes` | Also send a nonempty `corrections` list. Each entry has a `field_key`, an `instruction` for the worker and an optional `target_record_id`. |
| Read one's own status | `GET /workers/me/reviews`, `GET /workers/me/reviews/{id}` | The detail includes reviewer instructions, status and submission history. |
| Read decision messages | `GET /workers/me/reviews/notifications` | Returns in-app messages in the worker's preferred locale and the corresponding review IDs. |
| Resubmit a profile | `POST /onboarding/me/submit` | After a correction request the normal onboarding endpoints accept edits throughout the profile. Submission adds a revision to the open request. |
| Amend an approved profile | `POST /workers/me/reviews/profile/amend` | Reopens the registration details. The next submission can be compared with the previously approved profile. |
| Add another work role | `POST /workers/me/roles/drafts`, then `POST /workers/me/additional-roles` | Send `taxonomy_role_id` and optionally `experience_years`. Open and save the role’s forms between these calls. The second call submits the role and returns its Role Review. |
| Revise an additional role | `POST /workers/me/reviews/{id}/resubmit-role` | Send the role details and latest request `row_version`. Corrections to the same role stay on its open request. Editing an approved role starts a new review. If the worker chooses a replacement role, stage it and complete its own forms before resubmitting. |
| Read a worker's bank details | `GET /admin/workers/{worker_id}/bank-accounts` | Requires `bank.read`. Returns bank name, IBAN, account holder, review status and whether the account is current. |

Review decisions use the worker's submitted revision. The complete profile and its registration role, bank account and documents are approved in one transaction. Finance Admins can read bank details. Profile Review Admins and roles with the corresponding review permissions can decide reviews. An older profile snapshot without combined evidence reports `requires_resubmission=true`; request an updated submission before approval.


## Events and Job Opportunities

All paths below use the `/api/v1` prefix. Admin authoring requires `job.manage`. Publication, cancellation, archiving and application intake controls require `job.publish`. New events and jobs start as drafts and receive generated codes. Each edit or transition takes the current `row_version`. On HTTP 409, reload before retrying. OpenAPI at `/docs` includes the complete request and response schemas.

| Workflow | Endpoints |
| --- | --- |
| Manage events | `GET` and `POST /admin/events`, `GET` and `PATCH /admin/events/{id}`, `POST /admin/events/{id}/{publish,cancel,archive}` |
| Manage jobs | `GET` and `POST /admin/jobs`, `GET` and `PATCH /admin/jobs/{id}`, `GET /admin/jobs/{id}/preview` |
| Publish and retire | `POST /admin/jobs/{id}/{publish,schedule,unschedule,cancel,archive}`. Scheduling also takes an offset-aware `publish_at`. Scheduling the same job again changes the time. |
| Application window | `PATCH /admin/jobs/{id}/application-control` with `automatic`, `paused` or `closed`. Automatic intake opens at the opening instant and closes at the deadline. Extend an expired deadline before reopening. |
| Shift planning | `POST /admin/jobs/{id}/shifts` creates a bilingual named shift and dated occurrences. `PATCH /admin/jobs/{id}/shifts/{shift_id}` edits the group, updates occurrences by ID and adds new ones without IDs. Omitted occurrences are preserved. Both take the **job's** version. |
| Cancel one occurrence | `POST /admin/jobs/{id}/occurrences/{occurrence_id}/cancel` takes the job version and an optional reason. The cancellation remains in the Admin view. |
| History | `GET /admin/jobs/{id}/history` returns publication and application-control transitions. `GET /admin/jobs/{id}/changes` returns a page of audited edits with actor, timestamp and affected fields. |
| Browse | `GET /events`, `GET /events/{id}`, `GET /jobs`, `GET /jobs/{id}`. Use `GET /jobs?event_id={id}` on the event page. Visitors can browse anonymously. |

### Selectors and multiple values

| Selector | Lookup |
| --- | --- |
| Event | `GET /admin/jobs/event-options` with optional `search` and pagination |
| Schedule mode, pay basis, gender, timezone and lifecycle choices | `GET /admin/jobs/options` |
| Industry, event type, category, subcategory, role and skills | `GET /taxonomy/industries`, `/taxonomy/event-types`, `/taxonomy/categories`, `/taxonomy/subcategories`, `/taxonomy/roles`, `/taxonomy/skills` |
| Location and nationalities | `GET /reference-data/countries`, `/reference-data/regions`, `/reference-data/cities`, or `/reference-data/search`. Use the selected country ID for nationality. |
| Experience level and currency | `GET /reference-data/experience-levels` and `GET /reference-data/currencies` |
| Public filter choices | `GET /jobs/filters/roles`, `/jobs/filters/categories`, `/jobs/filters/industries` return bilingual choices from publicly discoverable jobs. |

Send `skill_ids` and `nationality_ids` as lists. PATCH replaces a supplied list, omission preserves it and an empty list clears it. Mandatory nationality requires at least one selection. Jobs have one occupational role, with category and subcategory derived from taxonomy. Event industry comes from the linked event. A requirement for a certificate can be described in `credential_requirements_en` and `credential_requirements_ar`.

### Public discovery and publication

Lists support `page` and `page_size`. Job filters include `role_id`, `category_id`, `industry_id`, `event_id`, `region_id`, `city_id`, `applications_open` and bilingual `search`. Use **`browse_role_id` for ranking** and **`role_id` for an exact filter**. Send an access token for personalized ordering. Within the filtered results, exact browsed-role matches come first, followed by other active profile roles, roles sharing a subcategory, roles sharing a skill, then other jobs. Each job occurs once. A guest receives the same ranking using only the browsed role.

Both the event and job must be published for public display. Lists and details expose the venue. Hidden compensation is omitted entirely. Visible compensation includes the amount, basis and currency labels. Use `applications_are_open` for current availability. Format offset-aware times using the returned IANA `timezone` (for example, `Intl.DateTimeFormat(locale, { timeZone: job.timezone, dateStyle: "medium", timeStyle: "short" })`). Send Saudi local times with an explicit offset such as `2030-03-15T08:00:00+03:00`.

A published Saudi opportunity needs a published event, role, region, city, bilingual title, overview and venue, compensation, experience level, application opening and deadline. Provide either a single work period with positive headcount or at least one active dated shift with staffing and break details. Optional bilingual descriptions can be left empty in both languages. Dates and skills are rechecked as applicable.

See [scheduled publication deployment](docs/SCHEDULED_JOB_PUBLICATION.md) for the 10-minute Linux timer and local command.

## Job applications and applicant selection

All paths below use the `/api/v1` prefix. Worker endpoints use the authenticated account. The job determines the occupational role, so the application form has no role picker.

| Worker action | Endpoint and behavior |
| --- | --- |
| Check eligibility | `GET /jobs/{id}/application-eligibility` returns `can_apply`, `code`, `message`, `taxonomy_role_id` and any existing `application_id`. Use `job_role_required` to link to adding the advertised role and `profile_incomplete` to link to onboarding. |
| Apply | Open the job’s forms and save the worker’s answers before calling `POST /jobs/{id}/applications` with no body. The worker needs a completed profile and an active entry for the exact advertised role. Pending review and requested changes both permit submission. A repeat after submission returns the existing application, including a previously withdrawn application. |
| Track or withdraw | `GET /workers/me/applications` lists applications. `GET /workers/me/applications/{id}` includes confirmed dates after final selection. `POST /workers/me/applications/{id}/withdraw` takes `row_version` and an optional reason. Withdrawal before a final decision releases any held places. |
| Respond to an invitation | `GET /workers/me/invitations` lists invitations. `PATCH /workers/me/invitations/{id}` takes `row_version` and `status` of `accepted` or `declined`. Acceptance records interest. The worker still submits their application through the job. |

| Admin action | Endpoint and behavior |
| --- | --- |
| Find invitation candidates | With `invitation.send`, call `GET /admin/jobs/{id}/invitation-candidates`. Optionally send worker-name `search`, repeated `city_ids` from `GET /reference-data/cities`, and repeated `time_periods` (`morning`, `night`). For example, `?city_ids=CITY_A&city_ids=CITY_B&time_periods=night` finds workers with the job role who prefer either city and night work. Omit a parameter to clear that filter. Each worker appears once, and pagination totals reflect all active filters. |
| Invite a worker | Send `worker_profile_id` to `POST /admin/jobs/{id}/invitations`. This creates an in-app invitation. `GET` on the same invitations path lists responses. |
| Review applicants | With `application.review`, open `GET /admin/jobs/{id}/applications` or `GET /admin/applications/{id}`. The list accepts `status` and `approvals_current=true/false`. Rows include worker name, role experience, both review statuses, current approval flags, and open review request IDs. The existing review endpoints enforce their own permissions. |
| Shortlist or reserve | `PATCH /admin/applications/{id}/review` accepts `row_version`, a review status, optional internal notes and optional reserve priority. `GET /admin/applications/options` supplies bilingual choices. Reserves occupy zero places. `GET /admin/applications/{id}/history` lists decisions. |
| Propose exact terms | With `application.select`, read `GET /admin/jobs/{id}/staffing` for dated choices and `GET /admin/applications/{id}/contact` for the applicant's contact details. `POST /admin/applications/{id}/proposals` takes `row_version`, `contact_method`, optional pay amount/basis and a list of `occurrence_ids`. Omit the list for a single-period job. A proposal holds capacity. Changing dates or pay requires a fresh confirmation. |
| Record the call outcome | `PATCH /admin/applications/{id}/confirmation` takes the current application version and `accepted` or `declined` in `status`. A decline releases held places and returns the application to review. `GET /admin/applications/{id}/confirmations` shows the exact terms for each proposal. |
| Finalize selection | `POST /admin/applications/{id}/select` takes `row_version` and the accepted `occurrence_ids` for a shift-based job. Both the profile and the advertised role must have current approvals. A changed set of dates needs a revised proposal. The worker's application shows the selected schedule. |

Staffing reports distinguish required, selected (`assigned_count`), held (`pending_count`) and available places for each dated shift. The total number of distinct selected workers counts each person once, even when they cover multiple dates. Admin edits use the latest application version. Reload on a stale-version conflict.

## Assignment operations

All paths use the `/api/v1` prefix. Workers contact Operations externally. Only authorized staff can change a confirmed booking.

| Action | Endpoint and contract |
| --- | --- |
| My bookings and updates | `GET /workers/me/assignments` returns upcoming confirmed bookings with venue, directions, timezone and dated periods. Set `upcoming=false` to include past bookings. `GET /workers/me/assignments/updates` returns one-way updates in the worker's language. Both are paginated. |
| Event roster | `GET /admin/events/{event_id}/roster` requires `assignment.manage`. Each job includes its version, coverage by date and the workers holding or filling each place. Match roster members by `occurrence_id`. Single-period assignments have a null occurrence ID. Each member's `row_version` is the **application** version used for booking operations. |
| Revise dates or pay | `POST /admin/assignments/{id}/revisions` takes the member version, contact method, the **complete desired set** of dated occurrence IDs, and optional revised pay. Omitted pay fields retain the existing negotiated terms. The original booking stays in force. New dates are checked again at acceptance and are not held by the revision proposal. |
| Record the external response | `PATCH /admin/assignments/{id}/revisions/{confirmation_id}` takes the version returned by the proposal, `status` of `accepted` or `declined`, and an optional reason. Recording acceptance applies the exact revised terms atomically. A conflict leaves the original booking intact. |
| Release a booking | `POST /admin/assignments/{id}/release` takes the member version and reason. Include `occurrence_id` to cancel one confirmed date. Releasing the last date cancels the whole assignment. A provisional offer affected by cancellation returns to review and releases all its provisional holds so staff can confirm a new offer. |
| Cancel a staffed shift or job | `POST /admin/jobs/{job_id}/staffing/occurrences/{occurrence_id}/cancel` or `POST /admin/jobs/{job_id}/staffing/cancel` takes the **job** version, reason and `affected` list. Supply each affected assignment ID and member version once, using the reviewed roster. The server rejects an outdated list. The dated action requires job management and the whole-job action requires publishing permission, in addition to assignment management. Cancelling the final scheduled occurrence closes intake. |
| Inspect history or fill a vacancy | `GET /admin/assignments/{id}/history` returns assignment and shift decisions with actor and reason. Use the application confirmation history for the exact terms discussed. Use the existing reserve filter, proposal and selection endpoints to staff an open place. |

Before using partial cancellation during reapproval on a deployment, apply the [targeted PostgreSQL update](deploy/sql/allow_confirmed_shift_release.sql) manually.

## Private assessments, external payments and reports

Paths below are relative to `/api/v1`. Use the permission codes from `GET /auth/me` to choose controls.

| Action | Endpoint and contract |
|---|---|
| Assess a confirmed assignment | `POST /admin/assignments/{assignment_id}/ratings` with integer `performance_score` and `behaviour_score` (1–5) and optional `comments`. Requires `rating.write`. An early or duplicate assessment returns 409. |
| See a worker’s prior assessments | `GET /admin/workers/{worker_id}/ratings` with `page` and `page_size`. Use the applicant’s `worker_profile_id`. Each item includes job titles, the exact confirmed work dates in `periods` (each with `starts_at` and `ends_at`), scores, comments, assessor email, rating date and row version. Show “No prior assessments” for an empty list. Requires `rating.read`. |
| Correct an assessment | `PATCH /admin/ratings/{id}` with the latest `row_version` and changed fields. Send `comments: null` to clear a remark. Only the original assessor can edit it. `GET /admin/ratings/{id}/history` returns change times, actors and changed field names. |
| Choose payment details | Under `/admin/finance/lookups`, use `GET /workers?q=...` to search names and see payment preferences, `GET /workers/{worker_id}/assignments` for linked jobs and dated shifts, and `GET /payment-methods` for localized method labels. Use the reference-data currency lookup and the separately permissioned `GET /admin/workers/{worker_id}/bank-accounts` for bank details. |
| Record a payment | `POST /admin/finance/payments` takes `worker_profile_id`, positive `amount` with up to two decimal places, `currency_code`, `payment_date` (YYYY-MM-DD) and `payment_method`. Optional fields are `external_transaction_reference`, `notes` and the work context. Choose `job_opportunity_id` first, then optional `assignment_record_id`, then optional `assignment_shift_id`. Requires `payment.record`. |
| Inspect, correct or void | `GET /admin/finance/payments/{id}` returns the current payment and all `revisions` newest first. To correct, POST the full corrected financial values, `current_revision_id` and `change_reason` to `/{id}/revisions` under the payments path. To void, POST the current revision ID and reason to `/{id}/void` with `payment.void`. A stale revision returns 409. Void and recreate a payment recorded against the wrong worker or work. |
| Attach or retrieve receipts | POST one multipart `file` per request to `/admin/finance/payments/{id}/revisions/{revision_id}/receipts`. Repeat for multiple receipts. JPEG, PNG, PDF and DOCX use the configured upload limit up to 921,600 bytes. GET that path plus `/{receipt_id}` to download with `payment.read`. Add `?preview=true` for inline image or PDF display. Each revision lists its own attachments. |
| View the financial report | `GET /admin/finance/payments` accepts `worker_profile_id`, `job_opportunity_id`, inclusive payment dates `date_from` and `date_to`, `payment_method`, `currency_code`, `status`, `page` and `page_size`. The response starts with `pagination`, followed by `totals`, then `items`. Each total has `currency_code`, `payment_count` and `total_amount` for recorded payments across **all** matching pages. Voided entries can appear in the rows and pagination count. They contribute nothing to the currency totals. |
| View operational activity | `GET /admin/reports/operations` accepts optional `event_id` and `job_opportunity_id` with `operational_report.read`. It returns `status_counts`, `jobs`, `shifts` and `distinct_assigned_workers`. Profile and role review counts appear in the platform-wide report. Use shift slots for capacity and the distinct-worker total for people. |
| Export a report | Append `/export` to either report path. Send the same business filters and `format=csv` or `format=xlsx`. The response is a downloadable file covering all matching rows. The financial export also requires `payment.export`, and the operational export also requires `operational_report.export`. |

For example, to record SAR 250 paid externally for a specific work date, send the following to `POST /admin/finance/payments`, substituting the IDs from the worker and assignment lookups.

```json
{
  "worker_profile_id": "<worker UUID>",
  "job_opportunity_id": "<job UUID>",
  "assignment_record_id": "<assignment UUID>",
  "assignment_shift_id": "<dated assignment shift UUID>",
  "amount": "250.00",
  "currency_code": "SAR",
  "payment_date": "2026-11-29",
  "payment_method": "bank_transfer"
}
```

## Dynamic forms

All paths in this section are relative to `/api/v1`. The backend delivers the complete published definition when a worker opens their forms. Keep the returned definition and evaluate it locally as the worker types or changes a choice. Save at a deliberate save point, such as **Continue**, **Save draft** or a debounced autosave. A visibility change needs no network request.

### Authoring and lookups

`GET /admin/forms/lookups` returns six lists: `answer_formats`, `operators`, `usage_scopes`, `match_modes`, `eligibility_modes` and `version_statuses`. Each option supplies `code`, `name_en` and `name_ar`. Each answer format also supplies `operators`, the list of operator codes valid for that format. Use the codes in requests and the localized labels in the builder.

| Task | Endpoint and behaviour |
|---|---|
| Load builder controls | `GET /admin/forms/lookups` returns English and Arabic labels for answer formats, the operators supported by each format, usage scopes, ALL/ANY modes, eligibility modes and version statuses. For reference-backed options, use the existing country, language and taxonomy credential lookups. |
| Organize questions | `GET/POST /admin/forms/categories`, `PATCH /admin/forms/categories/{id}`. Filter choices by `scope=role` or `job`. A category may be deactivated. |
| Maintain the Question Bank | `GET/POST /admin/forms/questions`. Search with `q`, `scope`, `category_id`, `status`, `page`, `page_size`. Create with a unique `code`, `usage_scope`, a category ID list and a `question`. Open its version to get the complete editable question and options. Copy it into the form draft, keep its `source_template_version_id`, and change the local wording, type, options or required flag. Generate a fresh question key if inserting the same question twice. An explicit bank POST saves a variation as a new bank question. |
| Find a form | `GET /admin/forms/definitions` accepts `q`, `scope`, `status`, `library`, `page` and `page_size`. Set `library=true` for reusable forms. Each item gives the definition `id`, matching `version_id`, `version_number`, `status`, `usage_scope`, `name_en` and `name_ar`. Use the version ID to open the editor. |
| Build a form | `POST /admin/forms/definitions` accepts `usage_scope`, optional bilingual names, `is_reusable` and a `blueprint`. Reusable forms need both names. The blueprint contains bilingual titles/instructions, ordered questions, condition groups and eligibility rules. Array order sets display order. |
| Preview and maintain versions | For `questions` or `definitions`, GET `/admin/forms/{collection}/versions/{id}`. Preview locally using its content. PATCH that path with `row_version` and the complete edited `question` or `blueprint`. POST `/publish`, `/revise` or `/retire` on that path with `row_version`. Revise returns a new draft. Keep the version and group keys returned by each save. Managing requires `form.manage`, publishing and retiring require `form.publish`. |
| Edit library membership | PATCH `/admin/forms/questions/{template_id}/settings` with the settings row version, category IDs and active flag. PATCH `/admin/forms/definitions/{definition_id}/settings` with the settings row version, names, reusable flag and active flag. Version detail returns the settings and their separate row version. |
| Attach to a role or job | Use `GET /admin/forms/role-library` or `job-library` for compatible published reusable versions. Under `/admin/roles/{taxonomy_role_id}/forms` or `/admin/jobs/{job_id}/forms`, GET attachments, POST `version_id` and `is_required`, or DELETE `/{attachment_id}` to deactivate. A new version of the same form replaces the active attachment for future starters. To publish a one-off form and attach it in one transaction, include `attach: {scope, target_id, is_required}` in the form publish request. The corresponding taxonomy or job management permission is also required. |

### Rendering and saving worker answers

| Where the worker sees the form | When to open and submit it |
| --- | --- |
| Registration | After saving the first role, open its `role` forms. Save answers before `POST /onboarding/me/submit` so they enter the single Profile Review. |
| Additional role | Create or resume the role draft at `POST /workers/me/roles/drafts`, open its `role` forms and save answers. Use `POST /workers/me/additional-roles` to submit the role for review. For a correction, save the revised answers before `POST /workers/me/reviews/{id}/resubmit-role`. |
| Job application | Open `job` forms for the advertised job and save answers before `POST /jobs/{id}/applications`. An empty form list needs no form screen. Opening or saving a form leaves the application in draft until the worker applies. |

The open response is an array of forms. Each entry contains `response_id`, `attachment_id`, `version_id`, `version_number`, `row_version`, `status`, `is_required`, `blueprint`, `answers`, `eligibility_feedback` and `files`. Use `version_id` to identify the published questions and `row_version` for edits to this worker’s response.

1. Use `POST /workers/me/forms/{scope}/{target_id}/open`, where `scope` is `role` or `job` and the target is the **taxonomy role ID** or **job ID**. For registration, save the selected role first. For an additional role, create the pending role with `POST /workers/me/roles/drafts` using the normal role payload. Opening returns an array, possibly empty. Each entry contains its pinned version, response ID, row version, full blueprint, current answers, file labels and eligibility feedback.
2. A question’s stable `question_key` identifies its answer. A choice uses `option_key`. A question with `visibility_group: null` is visible. Otherwise evaluate the matching group against the current answers. Several questions may reference one group. Evaluate parents before children, even if their display order differs.
3. A condition with a hidden source is false, including `unanswered`. For a visible source, null, blank text and empty lists mean unanswered. **False and zero are answers.** For an unanswered source only `unanswered` matches. Use membership for `selected` and `not_selected`, numeric comparisons for numbers, and chronological comparisons for ISO dates. Combine conditions with the group’s `all` or `any` mode. Clear newly hidden answers, including nested descendants.
4. PATCH `/workers/me/forms/{scope}/{target_id}/{response_id}` with `row_version` and an `answers` object keyed by question UUID. Send changed fields only. Null clears an answer. Text, number and boolean questions use JSON scalars, dates use YYYY-MM-DD, and choice/file answers use lists of option/document UUIDs. Single choice accepts at most one ID. Replace the local response with the returned one. On a stale version, reopen before saving again.
5. Use `GET /workers/me/forms/file-options` for the worker’s eligible existing documents and current upload limits. To upload directly to a visible file question, POST multipart `file` and `row_version` to the response path plus `/questions/{question_key}/files`. It returns the saved response. The form attachment type controls allowed MIME types and effective size. Supported existing work documents can also be selected by ID. Use `GET /workers/me/form-responses/{response_id}/files/{file_id}` for the worker’s files and `GET /admin/form-responses/{response_id}/files/{file_id}` for authorized reviewers of the submitted response.
6. Submit through the existing onboarding, additional-role, role-resubmission or job-application endpoint. The backend recalculates visibility, validates visible required fields and checks strict eligibility using the saved answers. An optional form can be skipped. Once the worker has started answering an optional form, its visible required questions must be completed. A failed check keeps the draft available. Submitted forms are immutable. Corrections receive a successor response ID.
7. Profile and Role Review details include `submitted_details.forms`; use the existing full, changes and historical submission views. Application reviewers use `GET /admin/applications/{application_id}/forms`. Job answers are independent of role answers, even if the question originated from the same template.

For a file picker, `GET /workers/me/forms/file-options` returns `documents` and `upload`. Each document has `id`, `original_filename`, `mime_type` and `size_bytes`. When `upload` is present, use its `allowed_mime_types` and `max_size_bytes` for the upload control. When it is null, show only eligible existing documents.

**Example follow-up.** The following excerpt uses short identifiers for readability. The API uses UUIDs. Both follow-ups appear immediately when the worker selects the wireless microphone option.

```json
{
  "questions": [
    {"question_key": "equipment", "question_type": "multi_select", "visibility_group": null,
     "options": [{"option_key": "wireless", "label_en": "Wireless microphones"}]},
    {"question_key": "systems", "question_type": "short_text", "visibility_group": "wireless-selected"},
    {"question_key": "experience", "question_type": "paragraph", "visibility_group": "wireless-selected"}
  ],
  "groups": [
    {"key": "wireless-selected", "match_mode": "all", "conditions": [
      {"source_key": "equipment", "operator": "selected", "option_key": "wireless"}
    ]}
  ]
}
```

**Eligibility example.** Either boolean value answers “Can you work overnight?” To require Yes for submission, create a condition group testing `equals true`, reference it from `eligibility`, set `is_strict=true`, and provide both failure messages. A strict rule can only be attached through a required form. With `is_strict=false`, a failed condition is feedback and submission can proceed. Ordinary missing or invalid required information is still a validation error.

## Policy publishing and consent

All paths use the `/api/v1` prefix. Public readers can use `GET /policies` and `GET /policies/versions/{version_id}?locale=ar` without signing in. The list contains the currently effective release of each active document. Use the content response for the selected language. A future release becomes current by its effective time.

### Opening the worker application

1. After obtaining or restoring the worker’s access token, call `GET /workers/me/policies`. Recheck when the app resumes. The response contains `outstanding_documents` and `consent_purposes`. An empty document list clears the policy prompt. Staff sign-in and visitors browsing public pages are separate flows.
2. For each outstanding document, show the title, version, change summary and published content in the chosen language. Ask for its exact `required_action`. Terms use `accepted`. Privacy, cookie and consent notices requiring acknowledgement use `acknowledged`.
3. POST `{"action":"accepted","locale":"ar"}` (or the corresponding acknowledgement) to `/workers/me/policies/{version_id}/acceptance` after an explicit click. Repeated submissions of the same current version give the original receipt. A 409 means the displayed version has changed. Reload the list and let the worker read the new wording. Fetch the state again after responding.
4. The frontend owns the returning-worker prompt. A pending document is independent of login, sessions, roles, profile approval and access to ordinary worker APIs. During initial registration, the review and submit endpoints check the worker’s required documents and onboarding consent purposes. Issues are identified by `policies` or `consent_purposes`. Profile corrections after registration do not start another onboarding consent check.

### Consent choices and evidence

Each purpose in the worker state includes bilingual wording, availability, `is_required_for_onboarding`, `can_be_withdrawn`, `row_version`, `current_event_id`, `decision` and `needs_renewal`. A null decision means the worker has never responded. Keep optional choices separate from the policy prompt. If the purpose wording changes after a grant, show the new wording and ask for a fresh decision. A retired purpose with history remains visible so an eligible grant can still be withdrawn.

POST to `/workers/me/consent-purposes/{purpose_id}/decisions` with the worker’s explicit choice. Send the latest event ID as `previous_event_id`, or null for the first decision. If the worker was shown a particular published consent notice, include its `legal_document_version_id`. A 409 requires refreshing the state. For example, a first grant can use this body.

```json
{"decision":"granted","locale":"en","row_version":1,"previous_event_id":null}
```

Use `declined` to decline and `withdrawn` to withdraw an existing withdrawable grant. `GET /workers/me/policy-history` returns only the authenticated account’s decisions. Each receipt includes its action, locale, time, relevant IDs and recorded evidence.

### Admin publishing and history

| Task | Endpoint and behaviour |
| --- | --- |
| Find or start a draft | `GET /admin/policies/lookups` supplies bilingual document types and version statuses. `GET /admin/policies` accepts `document_id`, `status`, `page` and `page_size`. `POST /admin/policies` creates a document and its first draft with `code`, `title_en`, optional `title_ar`, `document_type`, `requires_acceptance` and `version_label`. |
| Resume, edit or preview | GET or PATCH `/admin/policies/versions/{version_id}`. PATCH takes the latest `row_version`, optional `change_summary` and a `content` map keyed by `ar` or `en`. Send only the translations being edited. Catalogue titles can be edited before first publication. Each translation is an editor document, for example `{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Terms of use"}]}]}`. Use the structured nodes for rendering. |
| Publish, revise or retire | Under the same version path, POST `/publish` with `row_version` and optional timezone-aware `effective_from`, `/revise` with `row_version` and a new `version_label`, or `/retire` with `row_version`. Publication requires both titles and both translations. A revision copies both translations into a new draft. Retiring a scheduled release before it takes effect keeps the earlier release available. |
| Manage purposes | GET or POST `/admin/consent-purposes`. Create with `code`, `name_en`, `name_ar`, `description_en`, `description_ar` and the onboarding and withdrawal flags. PATCH `/admin/consent-purposes/{purpose_id}` with `row_version` and changed fields. Set `is_active=false` to retire. Use a new purpose code for a distinct use of data. |
| Find evidence | `GET /admin/policy-history/users?q=...` finds users with recorded decisions by email or worker name. `GET /admin/policy-history` accepts `user_id`, `purpose_id`, `version_id`, `page` and `page_size`. `GET /admin/policy-history/versions/{version_id}?locale=en` reopens historical published wording. Use the locale on the receipt. |

Authoring requires `policy.manage`, publishing and retirement require `policy.publish`, and staff evidence access requires `consent.read`.

## Notifications

Use the application bearer token for the notification centre. `GET /workers/me/notifications?page=1&page_size=20` returns `pagination` followed by `items` in newest-first order. Each item has `id`, localized `title` and `body`, `entity_type`, `entity_id`, `internal_path`, `created_at` and nullable `read_at`. Display schedule line breaks as written.

`PATCH /workers/me/notifications/{notice_id}/read` takes no body. It returns 204 on first and repeat reads, and 404 for an unavailable notice. Read status is independent of responding to an invitation or opening a review.

Handle these signed-in frontend routes in both email links and the centre. Preserve the destination across sign-in and load it through the current user's API.

| Frontend path | Record |
|---|---|
| `/reviews/{id}` | Profile or Role Review |
| `/applications/{id}` | Job application |
| `/invitations/{id}` | Job invitation |
| `/assignments/{id}` | Assignment |

Email delivery runs after the business transaction. The successful workflow response is authoritative even if the email is delayed. WhatsApp is used only for phone verification and phone-code sign-in.

## Admin access management and overview

| Action | API contract |
|---|---|
| Find staff | `GET /auth/admins` takes `search` (email), `role`, `status`, `page` and `page_size`. Each matching person appears once with all their roles. `GET /auth/admins/{id}` reloads one account. Fields are `id`, `email`, `roles`, `account_status` and `row_version`. |
| Edit roles | `PATCH /auth/admins/{id}/roles` with `{"roles":["profile_review_admin","finance_admin"],"row_version":4}`. Send the complete selection of distinct business role codes. Omitted roles are revoked. The next protected request uses the new permissions. Refresh `GET /auth/me` to update navigation. |
| Deactivate or reactivate staff | `PATCH /auth/admins/{id}/access` with `{"enabled":false,"reason":"Left the team","row_version":4}`. Use `true` and a reason for restoration. Changes return the updated account. Old sessions cannot be reused. |
| Find or suspend workers | `GET /admin/worker-accounts` takes `search` (email or English/Arabic profile name), `status` and pagination. `GET /admin/worker-accounts/{id}` returns the account with available profile names. Use the **account ID** for `PATCH /admin/worker-accounts/{id}/access` with the same body as staff access. Requires `worker.access_manage`. |
| Read access history | Append `/{id}/history` to either directory path. GET returns management actions recorded by these workflows, newest first, with `action`, `occurred_at`, `actor_email`, previous and resulting roles and account status, and `reason`. A null actor email can be displayed as “Internal administrator”. |
| Open the overview | `GET /admin/dashboard` returns the union of counters the signed-in Admin may see. Display a returned zero and omit a card whose field is absent. Worker accounts receive 403. |

Directory and history responses use `pagination` followed by `items`. A deactivated or suspended account has status `suspended`. Stale edits or removal of the last active Super Admin return 409. Reload the detail before retrying. Hidden or out-of-scope targets return 404 to an authorized manager.

| Dashboard field | Definition and drill-down |
|---|---|
| `registrations` | Worker accounts across statuses, including registrations with no profile yet. Open the worker account directory. |
| `pending_profile_reviews`, `pending_role_reviews` | Use `GET /admin/reviews?scope=profile&status=pending_review` or `scope=role`. Reviews already under way have their own status. |
| `published_jobs` | Use `GET /admin/jobs?status=published`. |
| `applications` | Non-draft applications across jobs, including decisions and withdrawals. Use the operational report and per-job applicant lists. |
| `staffing` | `required_slots`, `assigned_slots` and `pending_slots` across published jobs. Open the staffing report for coverage by job and shift. A worker booked for two dates can fill two slots. |
| `payment_records`, `draft_policies` | Total records in the Finance ledger and draft versions in the policy catalogue, respectively. |

The existing master seed (`python -m scripts.seed_master_data`) adds `worker.access_manage` and its initial grants to Super Admin and the internal Developer.

# Live verification test plan

This document is the running manual verification record for the Matloob frontend and its connected backend. Keep the full detail in this file. Add new tests, observations, request IDs, and fixes here after each verification response. Do not replace older test steps with a shortened summary.

## How to contribute verification cases

1. **Choose a home for the case.** Extend the relevant module or journey. For a new module, add a heading with its module number and name. Give each new case a stable label. When a supplied API example already has an identifier such as `staff_before`, reuse it so a tester can find the matching exchange. Keep existing labels and detailed steps. If behavior changes, add a dated note explaining which expectation the new case supersedes.
2. **Write a reproducible browser walkthrough.** Specify the actor, effective permissions, starting account or record state, and entry route. Number the actions in order using the labels visible on screen. After each significant action, state what the tester should see and how to confirm any saved change. Include relevant failure and recovery paths. For example, a version-conflict case needs two editors, the order of their saves, the visible conflict, and the fresh read before retry. Document any setup that needs to be restored after the run.
3. **Pair the UI action with its API checkpoint.** Use the M03 [request and response checkpoints](#request-and-response-checkpoints) as the worked example. Record the method, path, relevant query parameters, expected HTTP status, and sanitized JSON request and response. Preserve the fields that determine the outcome, including pagination, omitted values, versions and structured errors where applicable. Use illustrative data in published examples. Redact credentials, cookies, personal contact details, document numbers and banking information from captured evidence.
4. **Record what actually ran.** Mark a new live case **Not run** until exercised. Append each run to the [verification record](#verification-record) with date, environment, commit, account type, case labels, result and sanitized request IDs or notes. Include the backend revision when known. Identify fixture-browser, local connected-backend and Codespaces runs separately. For a failure, record the expected and observed behavior. For a blocked case, record the missing prerequisite and the last completed step. After a fix, append a fresh run linked to the original case.

A tester should be able to start from the stated prerequisites, follow the UI, identify the corresponding Network request, and decide whether the case passed without consulting the original conversation.

## How to run the verification

Run the backend locally and confirm its API base URL is reachable from the browser that serves the frontend. Start the frontend with the repository's normal development command. Use a dedicated test worker account and a separate staff account. Never record passwords, one-time codes, access tokens, refresh tokens, or complete cookie values in this document.

For every browser run, open developer tools before starting, enable **Preserve log**, and inspect the Network panel. Record the method, path, status, sanitized request body, response code, and request ID where relevant. In the Application/Storage panel inspect cookie names and attributes without copying cookie values.

Run each core journey once on the local frontend/backend and once through the Codespaces frontend against the reachable backend. A local pass does not prove that the Codespaces cookie, origin, proxy, or CORS settings are correct.

## Test accounts and preparation

1. Create or identify a worker account whose email can receive messages and whose phone can receive WhatsApp or test messages.
2. Create or identify a Super Admin account for staff-route checks.
3. Keep one worker with a saved but unverified phone number and another worker with both contacts verified.
4. Keep one worker whose onboarding progress is at Payment and one worker with an incomplete profile for eligibility checks.
5. Clear only the test browser's site data before a fresh registration test. Do not clear cookies during a session-reload test.
6. Confirm the backend's configured frontend return URL for OAuth matches the frontend route `/oauth/callback` or `/auth/oauth/callback`.
7. Confirm the backend accepts the frontend origin and permits credentials for requests that use the refresh cookie.

## A. First visit, locale, and splash

### A1. First visit on a fresh browser

1. Clear the test origin's session storage and cookies.
2. Open `/login`, then repeat with `/register`, `/jobs`, and `/admin`.
3. Confirm the splash screen appears before the language selection prompt on the first visit.
4. Confirm the splash remains visible for the configured duration and does not depend on visiting `/jobs` first.
5. Choose English.
6. Confirm `preferred_locale` is retained in browser storage for the logged-out visit.
7. Confirm a subsequent visit in the same browser does not repeatedly interrupt the user with the first-visit splash and language prompt unless the product configuration explicitly requests it.

### A2. Anonymous locale API

1. On a fresh visitor without a stored preference, confirm `GET /api/v1/auth/preferred-locale` returns the backend default.
2. Choose a different language.
3. Confirm `PATCH /api/v1/auth/preferred-locale` sends `{ "preferred_locale": "en" }` or `{ "preferred_locale": "ar" }`.
4. Confirm the browser includes credentials and the response sets the locale cookie.
5. Reload and confirm the selected language is restored.

### A3. Account locale restoration

1. Sign in to an account whose saved preference is English while the browser's old local preference is Arabic.
2. Confirm the account locale is read after authentication.
3. Confirm the UI adopts the account's saved preference.
4. Confirm the frontend does not immediately overwrite the account with the browser's stale language.
5. Change the language intentionally.
6. Confirm the PATCH is sent once and the selected preference remains after reload.

## B. Registration and contact verification

### B1. New registration

1. Open `/register` and submit email and password.
2. Confirm `POST /api/v1/auth/register` contains email and password only.
3. Confirm the returned registration token is kept in the restricted session state.
4. Confirm the frontend requests the email code with `POST /api/v1/auth/otp/email/request` and an empty JSON object.
5. Confirm the email code screen shows the masked destination and resend countdown.
6. Enter the six-digit code from the email.
7. Confirm `POST /api/v1/auth/otp/email/verify` contains `{ "code": "..." }`.
8. Confirm a successful response advances to phone setup without treating the email response as phone ownership.

### B2. Save and verify a first phone number

1. Enter a valid phone number.
2. Confirm `POST /api/v1/auth/registration/contacts` contains the normalized `phone_e164` value.
3. Confirm the returned saved phone is displayed from the backend response.
4. Confirm `POST /api/v1/auth/otp/phone/request` is sent with the registration bearer and no request body.
5. Confirm the code input stays disabled until the request has succeeded or the backend explicitly reports a resend cooldown for an already issued code.
6. Enter the WhatsApp code.
7. Confirm `POST /api/v1/auth/otp/phone/verify` contains only `{ "code": "..." }` for registration verification.
8. Confirm both verification flags become true.
9. Confirm `POST /api/v1/auth/registration/exchange` is sent once with no body.
10. Confirm the restricted registration token is replaced by the access token and the refresh cookie is set.

### B3. Resume a saved, unverified phone

1. Register a worker, verify email, save the phone, and stop before phone verification.
2. Close the tab or let the registration token expire.
3. Open `/login` and sign in with the same email and password.
4. Confirm the login response is handled as `access_type: "registration"` with `next_action: "verify_contacts"`.
5. Confirm `GET /api/v1/onboarding/me` is called with the new registration bearer.
6. Confirm the saved phone and verified email are displayed.
7. Confirm `POST /api/v1/auth/otp/phone/request` happens before Verify is enabled.
8. Enter the delivered code and confirm the verification request succeeds.
9. Confirm exchange occurs exactly once and the worker is routed to the saved onboarding destination.

### B4. Code request errors

1. Return `429 otp_resend_cooldown`. Confirm the existing code remains usable and the resend button shows the server-provided countdown.
2. Return `429 otp_request_limit`. Confirm the UI does not imply that a new code was delivered and does not enable verification solely because of the limit.
3. Return `429 otp_locked`. Confirm code entry is disabled and the user is told to request a new code when permitted.
4. Return `503 whatsapp_delivery_unavailable` or `503 email_delivery_unavailable`. Confirm the saved contact remains visible, the verification state does not advance, and Retry sends a new request.
5. Return `400 otp_expired`. Confirm the entered code is cleared and the user can request a new code.
6. Verify that request IDs appear in error feedback while secrets remain absent from the UI and logs.

## C. Password, phone, and OAuth sign-in

### C1. Password sign-in routing

1. Sign in as a verified worker.
2. Confirm `POST /api/v1/auth/login` returns `access_type: "access"`.
3. Confirm the frontend calls `GET /api/v1/auth/me` and `GET /api/v1/onboarding/me` before choosing a destination.
4. Confirm an incomplete worker resumes at the backend's current step.
5. Confirm a worker at `personal`, `work_preferences`, `payment`, or `review_submit` is routed to the matching frontend screen.
6. Confirm an unknown current step shows a recoverable error or reload action instead of silently restarting at Personal.
7. Confirm `must_change_password` always routes to `/change-password` before the workspace.
8. Confirm staff roles route to `/admin`.

### C2. Phone sign-in

1. Open `/phone-login`.
2. Submit the normalized phone number.
3. Confirm `POST /api/v1/auth/login/phone/request` contains the phone number.
4. Confirm the code input is enabled only after a successful request or a known cooldown response.
5. Confirm `POST /api/v1/auth/login/phone/verify` contains both `phone_e164` and `code`.
6. Verify an access response routes like password sign-in.
7. Verify a registration response routes to registration contact verification and requests the saved phone code before Verify is enabled.

### C3. Google and Apple

1. Click Google and confirm the browser navigates to `/api/v1/auth/oauth/google/authorize?preferred_locale=...`.
2. Click Apple and confirm the equivalent Apple authorization URL.
3. Complete each provider flow in the same browser.
4. Confirm the provider callback returns to the configured frontend callback route.
5. Confirm the callback removes the handoff code from the visible URL.
6. Confirm exactly one `POST /api/v1/auth/oauth/exchange` is made, including under React Strict Mode.
7. Confirm a registration response routes to `/register`.
8. Confirm an access response routes through the shared account destination resolver.
9. Confirm an `oauth_email_required` response displays the email form and retries the same handoff with the supplied email.
10. Confirm an `oauth_account_link_required` response tells the user to sign in with the existing method before linking.
11. Cancel the provider flow and confirm the user returns to usable sign-in methods.

## D. Session restoration and sign-out

### D1. Access refresh after reload

1. Sign in and leave the access token valid.
2. Reload a worker page and an Admin page.
3. Confirm the first access restoration performs one `POST /api/v1/auth/refresh` with the refresh cookie.
4. Confirm the response returns a new access token and rotates the cookie.
5. Confirm `GET /api/v1/auth/me` succeeds using the refreshed token.
6. Confirm the user remains on the requested route.
7. Repeat after the access token expires naturally.
8. Confirm concurrent API calls coordinate around one refresh request.

### D2. Refresh failure and connectivity

1. Return `401 invalid_refresh_token`.
2. Confirm the access session is cleared and the user is routed to sign-in.
3. Confirm transient network or server errors do not look like a deliberate sign-out and provide Retry.
4. Confirm no stale restricted content remains visible while the access state is unavailable.

### D3. Sign-out

1. Sign out as a worker and as an Admin.
2. Confirm `POST /api/v1/auth/logout` is sent with the access bearer and no body.
3. Confirm the query cache, draft owner, in-memory token, and browser-visible account state are cleared.
4. Confirm a protected route opened directly after sign-out leads to sign-in.
5. Confirm a refresh after sign-out does not restore the old account.

## E. Saved onboarding details and drafts

1. Enter personal, work, payment, and review values without saving.
2. Reload before Save and continue.
3. Confirm the session-scoped draft restores the unsaved values.
4. Save the step and confirm the backend request succeeds.
5. Confirm the saved draft is cleared after a successful save.
6. Reload and confirm the values come from the backend.
7. Sign in from another device and confirm the same saved values and current step appear.
8. Force a 409 version conflict and confirm the UI asks to reload before overwriting newer data.
9. Confirm an uncertain mutation reconciles by reading the affected resource before retrying.

## F. Worker policies and account access

1. Sign in as a worker with no outstanding policies. Confirm no policy prompt is shown.
2. Return a `PolicyState` containing outstanding documents. Confirm titles, versions, change summaries, and required actions are shown in the chosen language.
3. Confirm policy data is loaded with `GET /api/v1/workers/me/policies` after access restoration and on application resume.
4. Accept or acknowledge only after an explicit user action.
5. Confirm the acceptance request includes the current version and locale.
6. Return 409 for a changed version. Confirm the frontend reloads the policy state and presents the new version.
7. Verify staff accounts do not receive the worker policy prompt.

## G. Codespaces-specific checks

1. Open the Codespaces frontend URL and the local backend URL in the intended configuration.
2. Confirm the frontend API base URL is correct for that browser. `127.0.0.1` inside Codespaces points to the Codespaces machine, not the developer's separate device.
3. Confirm the backend allows the Codespaces origin in CORS.
4. Confirm the refresh response includes a cookie with a domain and path usable by the frontend API origin, `HttpOnly`, an appropriate `SameSite` value, and `Secure` when served over HTTPS.
5. Confirm the browser reports no blocked-cookie warning.
6. Confirm the `/auth/refresh` request includes the refresh cookie.
7. Confirm the API response does not redirect the browser to a backend port for normal frontend navigation.
8. Repeat the reload, logout, OAuth, and protected-route tests from the Codespaces URL.

## Verification record

Record each run below without removing earlier runs.

| Date | Environment | Commit | Account type | Tests | Result | Request IDs / notes |
|---|---|---|---|---|---|---|
| 2026-12-03 | Local fixture browser verification | 920e6c0 | Worker and OAuth fixture flows | Registration resume, cooldown, request limit, delivery failure, phone sign-in, provider callback, account-link callback | Passed | Fixture responses were based on M01 API examples. No real message delivery or provider credentials were used. |
| 2026-12-03 | Codespaces / local backend | Pending | — | — | Not run | Backend was not reachable from the verification environment. |
| 2026-12-04 | Local Chromium with M04 example responses | M04 review based on 6cbfa76 | Fixture manager | M04-01, M04-02 (selected checks) | Passed | English and Arabic branch-to-child defaults; retired category and skill excluded from new choices. No backend writes. |
| 2026-12-04 | Connected local backend / Codespaces | M04 review based on 6cbfa76 | Manager, viewer and worker | M04-01 through M04-04 | Not run | Configured API at 127.0.0.1:8000 was unreachable. Database, authorization and cross-browser checks remain pending. |
| 2026-12-04 | Chromium, intercepted M05 reference API | M05 review based on fef8f42 | Fixture manager | M05-01 and M05-04 (selected checks) | Passed | Submitted all seven Create forms in English and Arabic and inspected their keys. Simulated a committed POST with a lost response and verified one creation. Simulated a stale education edit, reloaded, and verified an explicit PATCH of only the intended label at version 2. No backend writes. |
| 2026-12-04 | Local connected backend / Codespaces | M05 review based on fef8f42 | Manager, job publisher, workers | M05-01 through M05-04 | Not run | The configured local API on port 8000 was unreachable. Worker persistence, authorization and cross-account retirement still need a connected run. |
| 2026-12-04 | Chromium with intercepted M15 example responses | M15 review based on 9bb0a4e | Fixture manager | M15-01 | Passed | Opened the supplied bank and definition details in fresh browser contexts. Connected-backend verification is pending. |
| 2026-12-04 | Node, supplied M02 responses | Based on 783de0c | Worker fixture | M02-01 and M02-04, selected checks | Passed | Resume to Payment and submitted Profile routes and completion flags checked. Both blocked and ready review payloads parsed successfully. Connected browser cases remain unrun. |
| 2026-12-04 | Chromium with intercepted M06 example responses | Based on cea5bde | Worker and reviewer fixtures | M06-01 through M06-04, selected checks | Passed | Replayed eight API exchanges. Opened and refreshed a worker notification, revised a role without staging it, and saved the corrected answer. Opened the Admin role comparison and legacy correction dialog. No backend writes. |
| 2026-12-04 | Connected deployment | Pending | Worker and reviewers with different grants | M06-01 through M06-04 | Not run | Backend authorization, durable saves, actual file delivery and cross-account notifications require connected acceptance. |
| 2026-12-04 | Chromium, intercepted M07 responses | Based on ee3ee78 | Operations publisher fixture | M07-01 through M07-04, selected checks | Passed | Replayed 13 detail, preview, lifecycle and audit exchanges. Opened a draft worker preview and record changes by URL, checked private pay was absent, opened both attached editions and the job library, and published the event through its dialog. |
| 2026-12-04 | Connected deployment | Pending | Manager, publisher and guest | M07-01 through M07-04 | Not run | Verify backend scheduling, filtering, permissions, conflicts and cross-account discovery with the deployed API. |
| 2026-12-06 | Local Chromium, M11 preview | M11 based on 392a642 | Simulated worker and Operations | Proposal, recovery after reload, acceptance, dated release, cancellation, history and notice destination | Passed | No live API traffic during this walkthrough. Arabic RTL roster and worker schedule also opened successfully. |
| 2026-12-06 | Connected backend | Pending | Worker and staff with distinct grants | M11 cases 1–7 | Not run | Requires seeded backend accounts and assignments. |

## H. M03 staff access and Admin overview

Live status: pending. The 53 examples below describe expected exchanges. Use dedicated test accounts and replace the example identifiers, versions, dates and counts with the records in the test environment. Record the frontend and backend revisions, actor, action, observed status, visible result and sanitized request ID for each run. A missing screen or action is a frontend gap; record it as blocked even if the API succeeds independently.

### Setup and browser walkthrough

1. Open separate browser profiles for Layla (Super Admin), Hessa (review and finance after provisioning), Omar (operations), and a worker. Keep Layla signed in while creating Hessa. Use a disposable tenant for the last-Super-Admin handover. Arrange a pending worker with a verified email and saved unverified phone, and an active worker with a confirmed shift and an existing payment. Capture the initial access state, shift and payment status.
2. As Layla open Staff access, search by email, change the page size, and move between pages. Filter by Finance and account status on the server. Create Hessa with both configured business roles. Confirm exactly one submission, the manager session stays active, and the new row shows both localized labels. Repeat the list and detail reads after reload. Test the labels, reason fields, navigation and pagination in English and Arabic.
3. Open Hessa's detail in two manager tabs. Leave Hessa's own payment screen open in a third browser. Remove Finance using the complete desired role set and the detail's current row version. Confirm Hessa loses the payment link, a bookmarked payment route is denied, and reviews still work. Attempt to save the stale tab. Show the conflict and reload before presenting a fresh edit. Submit an identical role set and compare version and history with the example.
4. Deactivate Hessa with a reason and observe her existing session and a fresh login. Restore her with a reason. Confirm the old session stays revoked and a fresh login works. Inspect access history across pages, including who made each change, when, the reason when supplied, and newest-first ordering.
5. Open Worker accounts. Search by email and supported worker name, including an account with no completed profile name. Change status filters, page and page size. Try a search with no matches. Verify labels and pagination reflect the returned records. Use the worker account identifier internally when opening detail and history.
6. Suspend the pending worker, then restore and sign in again. Check the verification flags and saved contacts against the original progress. Request the saved phone's code before verifying it. Repeat suspension and restoration with the active worker. Compare the original confirmed shift and payment status after each change.
7. Load Overview as each actor. Compare the response with the cards: show returned zero counts, hide omitted metrics, and offer Retry on request failure. Follow registrations to Worker accounts, pending reviews to their respective pending queues, published jobs to the published directory, applications to the job-specific applicants workflow, staffing to the operations report, payments to the ledger, and draft policies to the draft directory. Refresh counts when returning after a relevant update. Staffing figures count dated slots; payment records count ledger entries.
8. Interrupt a create response after the backend commits. Recover by searching for the exact email and comparing the assigned roles before another submission. Interrupt a role or access save and compare current detail and history before retrying. Change filters, switch detail records, and sign out during slow reads. Check that delayed results cannot populate the wrong screen.
9. Exercise duplicate-contact and missing-configured-role conflicts separately. Check password and reason validation at their inputs. Open a staff detail link for a worker and confirm a recoverable unavailable-account screen. Open the staff directory directly as a restricted reviewer. Confirm permission refresh on denial and sign-in recovery after expiry.
10. Attempt to deactivate or demote the final active Super Admin. Confirm the failed operation leaves the manager active. Grant Omar Super Admin, confirm the grant through a fresh read, and use Omar's session to complete the handover. Re-read Layla's roles, history and dashboard. Record results before restoring the disposable test accounts.

### Request and response checkpoints

Run each group from the actor and account state described in the scenario. For each checkpoint, perform the action through the UI, inspect the Network request, compare status and business fields, and reload the affected screen to verify the visible state. The JSON below uses illustrative data. Authentication secrets are redacted.

#### 01 create and find staff

**staff_before** — Layla opens Staff. Two existing accounts appear.

`GET /api/v1/auth/admins` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 2,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000001",
        "email": "layla.alsalem@example.com",
        "roles": [
          "super_admin"
        ],
        "account_status": "active",
        "row_version": 4
      },
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000002",
        "email": "omar.alqahtani@example.com",
        "roles": [
          "operations_admin"
        ],
        "account_status": "active",
        "row_version": 3
      }
    ]
  }
}
```

**role_options** — Open Create staff and read configured names in both languages.

`GET /api/v1/auth/admins/roles` → HTTP 200.

```json
{
  "expected": [
    {
      "code": "finance_admin",
      "name_en": "Finance Admin",
      "name_ar": "المسؤول المالي"
    },
    {
      "code": "operations_admin",
      "name_en": "Operations Admin",
      "name_ar": "مسؤول العمليات"
    },
    {
      "code": "policy_compliance_admin",
      "name_en": "Policy and Compliance Admin",
      "name_ar": "مسؤول السياسات والامتثال"
    },
    {
      "code": "profile_review_admin",
      "name_en": "Profile Review Admin",
      "name_ar": "مسؤول مراجعة الملفات"
    },
    {
      "code": "super_admin",
      "name_en": "Super Admin",
      "name_ar": "المسؤول العام"
    }
  ]
}
```

**create_hessa** — Create one account for the reviewer who also handles payments.

`POST /api/v1/auth/admins` → HTTP 201.

```json
{
  "request": {
    "email": "hessa.almansour@example.com",
    "password": "[redacted]",
    "roles": [
      "profile_review_admin",
      "finance_admin"
    ]
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "finance_admin",
      "profile_review_admin"
    ]
  }
}
```

**staff_after** — Refresh the directory after creation.

`GET /api/v1/auth/admins` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 3,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000003",
        "email": "hessa.almansour@example.com",
        "roles": [
          "finance_admin",
          "profile_review_admin"
        ],
        "account_status": "active",
        "row_version": 1
      },
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000001",
        "email": "layla.alsalem@example.com",
        "roles": [
          "super_admin"
        ],
        "account_status": "active",
        "row_version": 4
      },
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000002",
        "email": "omar.alqahtani@example.com",
        "roles": [
          "operations_admin"
        ],
        "account_status": "active",
        "row_version": 3
      }
    ]
  }
}
```

**filter_staff** — Find the active Finance staff member by email fragment.

`GET /api/v1/auth/admins?search=hessa&role=finance_admin&status=active&page=1&page_size=20` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 1,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000003",
        "email": "hessa.almansour@example.com",
        "roles": [
          "finance_admin",
          "profile_review_admin"
        ],
        "account_status": "active",
        "row_version": 1
      }
    ]
  }
}
```

**reconcile_create** — If the creation response was lost, look up the submitted email and compare the returned email and roles.

`GET /api/v1/auth/admins?search=hessa.almansour%40example.com` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 1,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000003",
        "email": "hessa.almansour@example.com",
        "roles": [
          "finance_admin",
          "profile_review_admin"
        ],
        "account_status": "active",
        "row_version": 1
      }
    ]
  }
}
```

**staff_detail** — Read Hessa’s current account and version before editing.

`GET /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "finance_admin",
      "profile_review_admin"
    ],
    "account_status": "active",
    "row_version": 1
  }
}
```

#### 02 dashboard by actor

**dashboard_super** — Layla sees all business areas, including the three worker accounts.

`GET /api/v1/admin/dashboard` → HTTP 200.

```json
{
  "expected": {
    "registrations": 3,
    "pending_profile_reviews": 2,
    "pending_role_reviews": 0,
    "published_jobs": 2,
    "applications": 9,
    "staffing": {
      "required_slots": 12,
      "assigned_slots": 7,
      "pending_slots": 2
    },
    "payment_records": 5,
    "draft_policies": 1
  }
}
```

**hessa_first_login** — Hessa signs in to the provisioned staff account. Her browser receives its own session.

`POST /api/v1/auth/login` → HTTP 200.

```json
{
  "request": {
    "email": "hessa.almansour@example.com",
    "password": "[redacted]",
    "device_id": "hessa-office-browser"
  },
  "expected": {
    "access_token": "[redacted]",
    "token_type": "bearer",
    "expires_in": 899,
    "session_expires_at": "2027-01-02T09:08:00Z",
    "must_change_password": false,
    "account_status": "active",
    "access_type": "access",
    "next_action": "open_application"
  },
  "response_headers": {
    "Set-Cookie": [
      "matloob_refresh_token=illustrative-refresh-hessa; expires=Sat, 02 Jan 2027 09:08:00 GMT; Max-Age=2591999; Path=/api/v1/auth; HttpOnly; Secure; SameSite=lax"
    ]
  }
}
```

**hessa_me** — After her M01 password sign-in, Hessa opens her own session.

`GET /api/v1/auth/me` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "phone_e164": null,
    "account_status": "active",
    "preferred_locale": "ar",
    "email_verified_at": "2026-12-03T09:00:00Z",
    "phone_verified_at": null,
    "must_change_password": false,
    "session_id": "2c5c427a-6f32-4eed-8d60-000000000044",
    "session_expires_at": "2027-01-02T09:08:00Z",
    "roles": [
      "finance_admin",
      "profile_review_admin"
    ],
    "permissions": [
      "bank.read",
      "bank.review",
      "document.read",
      "document.review",
      "health.read",
      "payment.export",
      "payment.read",
      "payment.record",
      "payment.void",
      "profile.read",
      "profile.review",
      "role.review",
      "taxonomy.view"
    ]
  }
}
```

**dashboard_dual** — Hessa has both review queues and the payments count.

`GET /api/v1/admin/dashboard` → HTTP 200.

```json
{
  "expected": {
    "pending_profile_reviews": 2,
    "pending_role_reviews": 0,
    "payment_records": 5
  }
}
```

**dashboard_ops** — Omar sees jobs, applications and dated staffing slots.

`GET /api/v1/admin/dashboard` → HTTP 200.

```json
{
  "expected": {
    "published_jobs": 2,
    "applications": 9,
    "staffing": {
      "required_slots": 12,
      "assigned_slots": 7,
      "pending_slots": 2
    }
  }
}
```

**restricted_directory** — Hessa follows a saved link to the staff directory.

`GET /api/v1/auth/admins` → HTTP 403.

```json
{
  "expected": {
    "error": {
      "code": "permission_denied",
      "message": "You do not have permission to perform this action.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000811"
    }
  }
}
```

**worker_dashboard_denied** — Noura follows an Admin overview link with her worker token.

`GET /api/v1/admin/dashboard` → HTTP 403.

```json
{
  "expected": {
    "error": {
      "code": "permission_denied",
      "message": "You do not have permission to perform this action.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000812"
    }
  }
}
```

#### 03 change roles and recover a tab

**read_roles_before_edit** — Read the current version after Hessa has signed in. Both editor tabs start with this version.

`GET /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "finance_admin",
      "profile_review_admin"
    ],
    "account_status": "active",
    "row_version": 2
  }
}
```

**replace_roles** — Layla removes Finance and keeps Profile Review.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003/roles` → HTTP 200.

```json
{
  "request": {
    "roles": [
      "profile_review_admin"
    ],
    "row_version": 2
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "profile_review_admin"
    ],
    "account_status": "active",
    "row_version": 3
  }
}
```

**me_after_roles** — Hessa’s same session now returns only reviewer permissions.

`GET /api/v1/auth/me` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "phone_e164": null,
    "account_status": "active",
    "preferred_locale": "ar",
    "email_verified_at": "2026-12-03T09:00:00Z",
    "phone_verified_at": null,
    "must_change_password": false,
    "session_id": "2c5c427a-6f32-4eed-8d60-000000000044",
    "session_expires_at": "2027-01-02T09:08:00Z",
    "roles": [
      "profile_review_admin"
    ],
    "permissions": [
      "bank.read",
      "bank.review",
      "document.read",
      "document.review",
      "health.read",
      "profile.read",
      "profile.review",
      "role.review",
      "taxonomy.view"
    ]
  }
}
```

**dashboard_reviewer** — Refresh the dashboard when Finance is removed.

`GET /api/v1/admin/dashboard` → HTTP 200.

```json
{
  "expected": {
    "pending_profile_reviews": 2,
    "pending_role_reviews": 0
  }
}
```

**finance_removed** — Hessa tries to reload an open payments list.

`GET /api/v1/admin/finance/payments` → HTTP 403.

```json
{
  "expected": {
    "error": {
      "code": "permission_denied",
      "message": "You do not have permission to perform this action.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000816"
    }
  }
}
```

**stale_roles** — A second manager tab submits its original version.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003/roles` → HTTP 409.

```json
{
  "request": {
    "roles": [
      "finance_admin",
      "profile_review_admin"
    ],
    "row_version": 2
  },
  "expected": {
    "error": {
      "code": "conflict",
      "message": "Account access has changed. Reload before saving.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000817"
    }
  }
}
```

**reload_staff** — Reload Hessa after the conflicting save, or after losing the first response.

`GET /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "profile_review_admin"
    ],
    "account_status": "active",
    "row_version": 3
  }
}
```

**same_roles** — A fresh save of Hessa’s existing role set creates no new change.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003/roles` → HTTP 200.

```json
{
  "request": {
    "roles": [
      "profile_review_admin"
    ],
    "row_version": 3
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "profile_review_admin"
    ],
    "account_status": "active",
    "row_version": 3
  }
}
```

#### 04 deactivate restore and read staff history

**deactivate_hessa** — Layla deactivates Hessa at the end of the rotation.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003/access` → HTTP 200.

```json
{
  "request": {
    "row_version": 3,
    "enabled": false,
    "reason": "Seasonal review rotation ended on 3 December."
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "profile_review_admin"
    ],
    "account_status": "suspended",
    "row_version": 4
  }
}
```

**old_token** — Hessa returns to a tab opened before deactivation.

`GET /api/v1/auth/me` → HTTP 401.

```json
{
  "expected": {
    "error": {
      "code": "invalid_access_token",
      "message": "Authentication is invalid or has expired.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000821"
    }
  },
  "response_headers": {
    "WWW-Authenticate": "Bearer"
  }
}
```

**suspended_login** — Hessa tries her correct password during suspension.

`POST /api/v1/auth/login` → HTTP 403.

```json
{
  "request": {
    "email": "hessa.almansour@example.com",
    "password": "[redacted]"
  },
  "expected": {
    "error": {
      "code": "account_unavailable",
      "message": "This account is not available for login.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000822"
    }
  }
}
```

**suspended_detail** — Reopen from the directory before restoring access.

`GET /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "profile_review_admin"
    ],
    "account_status": "suspended",
    "row_version": 4
  }
}
```

**restore_hessa** — Restore access when Hessa rejoins.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003/access` → HTTP 200.

```json
{
  "request": {
    "row_version": 4,
    "enabled": true,
    "reason": "Approved for the winter recruitment review rotation."
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000003",
    "email": "hessa.almansour@example.com",
    "roles": [
      "profile_review_admin"
    ],
    "account_status": "active",
    "row_version": 5
  }
}
```

**restored_old_token** — Restoring Hessa does not revive her previous login.

`GET /api/v1/auth/me` → HTTP 401.

```json
{
  "expected": {
    "error": {
      "code": "invalid_access_token",
      "message": "Authentication is invalid or has expired.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000825"
    }
  },
  "response_headers": {
    "WWW-Authenticate": "Bearer"
  }
}
```

**hessa_new_login** — Hessa signs in again after restoration and receives a new token and refresh cookie.

`POST /api/v1/auth/login` → HTTP 200.

```json
{
  "request": {
    "email": "hessa.almansour@example.com",
    "password": "[redacted]",
    "device_id": "hessa-office-browser"
  },
  "expected": {
    "access_token": "[redacted]",
    "token_type": "bearer",
    "expires_in": 899,
    "session_expires_at": "2027-01-02T11:02:00Z",
    "must_change_password": false,
    "account_status": "active",
    "access_type": "access",
    "next_action": "open_application"
  },
  "response_headers": {
    "Set-Cookie": [
      "matloob_refresh_token=illustrative-refresh-hessa-restored; expires=Sat, 02 Jan 2027 11:02:00 GMT; Max-Age=2591999; Path=/api/v1/auth; HttpOnly; Secure; SameSite=lax"
    ]
  }
}
```

**staff_history** — Read Hessa’s four changes, newest first.

`GET /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000003/history?page=1&page_size=20` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 4,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "action": "staff_reactivated",
        "occurred_at": "2026-12-03T11:00:00Z",
        "actor_email": "layla.alsalem@example.com",
        "previous_roles": [
          "profile_review_admin"
        ],
        "roles": [
          "profile_review_admin"
        ],
        "previous_status": "suspended",
        "account_status": "active",
        "reason": "Approved for the winter recruitment review rotation."
      },
      {
        "action": "staff_deactivated",
        "occurred_at": "2026-12-03T10:20:00Z",
        "actor_email": "layla.alsalem@example.com",
        "previous_roles": [
          "profile_review_admin"
        ],
        "roles": [
          "profile_review_admin"
        ],
        "previous_status": "active",
        "account_status": "suspended",
        "reason": "Seasonal review rotation ended on 3 December."
      },
      {
        "action": "roles_changed",
        "occurred_at": "2026-12-03T10:00:00Z",
        "actor_email": "layla.alsalem@example.com",
        "previous_roles": [
          "finance_admin",
          "profile_review_admin"
        ],
        "roles": [
          "profile_review_admin"
        ],
        "previous_status": "active",
        "account_status": "active",
        "reason": null
      },
      {
        "action": "staff_created",
        "occurred_at": "2026-12-03T09:00:00Z",
        "actor_email": "layla.alsalem@example.com",
        "previous_roles": [],
        "roles": [
          "finance_admin",
          "profile_review_admin"
        ],
        "previous_status": null,
        "account_status": "active",
        "reason": null
      }
    ]
  }
}
```

#### 05 worker access and verification handoff

**worker_directory** — Find three worker accounts, including one without a profile.

`GET /api/v1/admin/worker-accounts` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 3,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000006",
        "email": "faisal.alotaibi@example.com",
        "roles": [
          "user"
        ],
        "account_status": "active",
        "row_version": 5,
        "full_name_en": "Faisal Alotaibi",
        "full_name_ar": "فيصل العتيبي"
      },
      {
        "id": "4b13f0b9-4201-4669-b268-3df7bcef3bcb",
        "email": "noura.alharbi@example.com",
        "roles": [
          "user"
        ],
        "account_status": "active",
        "row_version": 8,
        "full_name_en": "Noura Alharbi",
        "full_name_ar": "نورة الحربي"
      },
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000005",
        "email": "sara.aldosari@example.com",
        "roles": [
          "user"
        ],
        "account_status": "pending_verification",
        "row_version": 2
      }
    ]
  }
}
```

**worker_next_page** — Read the next page when using two rows per page.

`GET /api/v1/admin/worker-accounts?page=2&page_size=2` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 2,
      "page_size": 2,
      "total_items": 3,
      "total_pages": 2,
      "has_next": false,
      "has_previous": true
    },
    "items": [
      {
        "id": "2c5c427a-6f32-4eed-8d60-000000000005",
        "email": "sara.aldosari@example.com",
        "roles": [
          "user"
        ],
        "account_status": "pending_verification",
        "row_version": 2
      }
    ]
  }
}
```

**worker_name** — Find Noura by her Arabic family name.

`GET /api/v1/admin/worker-accounts?search=%D8%A7%D9%84%D8%AD%D8%B1%D8%A8%D9%8A&status=active` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 1,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "4b13f0b9-4201-4669-b268-3df7bcef3bcb",
        "email": "noura.alharbi@example.com",
        "roles": [
          "user"
        ],
        "account_status": "active",
        "row_version": 8,
        "full_name_en": "Noura Alharbi",
        "full_name_ar": "نورة الحربي"
      }
    ]
  }
}
```

**named_worker** — Open Noura’s account using the directory ID.

`GET /api/v1/admin/worker-accounts/4b13f0b9-4201-4669-b268-3df7bcef3bcb` → HTTP 200.

```json
{
  "expected": {
    "id": "4b13f0b9-4201-4669-b268-3df7bcef3bcb",
    "email": "noura.alharbi@example.com",
    "roles": [
      "user"
    ],
    "account_status": "active",
    "row_version": 8,
    "full_name_en": "Noura Alharbi",
    "full_name_ar": "نورة الحربي"
  }
}
```

**pending_detail** — Sara has a saved phone awaiting verification and no profile name.

`GET /api/v1/admin/worker-accounts/2c5c427a-6f32-4eed-8d60-000000000005` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000005",
    "email": "sara.aldosari@example.com",
    "roles": [
      "user"
    ],
    "account_status": "pending_verification",
    "row_version": 2
  }
}
```

**suspend_sara** — Suspend Sara’s account while registration is unfinished.

`PATCH /api/v1/admin/worker-accounts/2c5c427a-6f32-4eed-8d60-000000000005/access` → HTTP 200.

```json
{
  "request": {
    "row_version": 2,
    "enabled": false,
    "reason": "Registration follow-up paused at the worker’s request."
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000005",
    "email": "sara.aldosari@example.com",
    "roles": [
      "user"
    ],
    "account_status": "suspended",
    "row_version": 3
  }
}
```

**resume_worker_edit** — After closing the tab, reload Sara to learn whether suspension was saved.

`GET /api/v1/admin/worker-accounts/2c5c427a-6f32-4eed-8d60-000000000005` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000005",
    "email": "sara.aldosari@example.com",
    "roles": [
      "user"
    ],
    "account_status": "suspended",
    "row_version": 3
  }
}
```

**restore_sara** — Allow Sara to continue registration.

`PATCH /api/v1/admin/worker-accounts/2c5c427a-6f32-4eed-8d60-000000000005/access` → HTTP 200.

```json
{
  "request": {
    "row_version": 3,
    "enabled": true,
    "reason": "Sara confirmed she is ready to finish phone verification."
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000005",
    "email": "sara.aldosari@example.com",
    "roles": [
      "user"
    ],
    "account_status": "pending_verification",
    "row_version": 4
  }
}
```

**worker_history** — Read the reasons and the return to pending verification.

`GET /api/v1/admin/worker-accounts/2c5c427a-6f32-4eed-8d60-000000000005/history` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 2,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "action": "worker_restored",
        "occurred_at": "2026-12-03T11:30:00Z",
        "actor_email": "layla.alsalem@example.com",
        "previous_roles": [
          "user"
        ],
        "roles": [
          "user"
        ],
        "previous_status": "suspended",
        "account_status": "pending_verification",
        "reason": "Sara confirmed she is ready to finish phone verification."
      },
      {
        "action": "worker_suspended",
        "occurred_at": "2026-12-03T10:30:00Z",
        "actor_email": "layla.alsalem@example.com",
        "previous_roles": [
          "user"
        ],
        "roles": [
          "user"
        ],
        "previous_status": "pending_verification",
        "account_status": "suspended",
        "reason": "Registration follow-up paused at the worker’s request."
      }
    ]
  }
}
```

**empty_worker_search** — A filter with no matching suspended accounts has an empty page.

`GET /api/v1/admin/worker-accounts?status=suspended` → HTTP 200.

```json
{
  "expected": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 0,
      "total_pages": 0,
      "has_next": false,
      "has_previous": false
    },
    "items": []
  }
}
```

#### 06 independent guardrails and handover

**suspend_active_worker** — Independent branch. Noura is already active and has a confirmed shift. Layla suspends account access.

`PATCH /api/v1/admin/worker-accounts/4b13f0b9-4201-4669-b268-3df7bcef3bcb/access` → HTTP 200.

```json
{
  "request": {
    "enabled": false,
    "reason": "Worker requested a temporary pause while replacing her phone.",
    "row_version": 8
  },
  "expected": {
    "id": "4b13f0b9-4201-4669-b268-3df7bcef3bcb",
    "email": "noura.alharbi@example.com",
    "roles": [
      "user"
    ],
    "account_status": "suspended",
    "row_version": 9
  }
}
```

**reload_named_worker** — Reopen Noura. Her profile names are available in detail after the access update.

`GET /api/v1/admin/worker-accounts/4b13f0b9-4201-4669-b268-3df7bcef3bcb` → HTTP 200.

```json
{
  "expected": {
    "id": "4b13f0b9-4201-4669-b268-3df7bcef3bcb",
    "email": "noura.alharbi@example.com",
    "roles": [
      "user"
    ],
    "account_status": "suspended",
    "row_version": 9,
    "full_name_en": "Noura Alharbi",
    "full_name_ar": "نورة الحربي"
  }
}
```

**restore_active_worker** — Restore Noura after the pause. She can sign in again as an active worker.

`PATCH /api/v1/admin/worker-accounts/4b13f0b9-4201-4669-b268-3df7bcef3bcb/access` → HTTP 200.

```json
{
  "request": {
    "enabled": true,
    "reason": "Worker confirmed receipt of her replacement phone.",
    "row_version": 9
  },
  "expected": {
    "id": "4b13f0b9-4201-4669-b268-3df7bcef3bcb",
    "email": "noura.alharbi@example.com",
    "roles": [
      "user"
    ],
    "account_status": "active",
    "row_version": 10
  }
}
```

**duplicate_email** — Attempt to create Hessa again.

`POST /api/v1/auth/admins` → HTTP 409.

```json
{
  "request": {
    "email": "hessa.almansour@example.com",
    "password": "[redacted]",
    "roles": [
      "profile_review_admin",
      "finance_admin"
    ]
  },
  "expected": {
    "error": {
      "code": "registration_conflict",
      "message": "An account cannot be created with the supplied contact details.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000837"
    }
  }
}
```

**role_configuration_changed** — Independent branch. An option became unavailable after the form opened.

`POST /api/v1/auth/admins` → HTTP 409.

```json
{
  "request": {
    "email": "hessa.almansour@example.com",
    "password": "[redacted]",
    "roles": [
      "profile_review_admin",
      "finance_admin"
    ]
  },
  "expected": {
    "error": {
      "code": "conflict",
      "message": "A selected Admin role has not been configured.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000838"
    }
  }
}
```

**reason_required** — Independent branch. Restoration of suspended Sara lacks a usable reason.

`PATCH /api/v1/admin/worker-accounts/2c5c427a-6f32-4eed-8d60-000000000005/access` → HTTP 422.

```json
{
  "request": {
    "row_version": 3,
    "enabled": true,
    "reason": "   "
  },
  "expected": {
    "error": {
      "code": "validation_error",
      "message": "Request validation failed.",
      "details": [
        {
          "loc": [
            "body",
            "reason"
          ],
          "msg": "String should have at least 1 character",
          "type": "string_too_short"
        }
      ],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000839"
    }
  }
}
```

**wrong_directory** — A worker account ID was used on a staff detail URL.

`GET /api/v1/auth/admins/4b13f0b9-4201-4669-b268-3df7bcef3bcb` → HTTP 404.

```json
{
  "expected": {
    "error": {
      "code": "application_error",
      "message": "Account not found.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000840"
    }
  }
}
```

**last_super** — Layla tries to deactivate the only active Super Admin.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000001/access` → HTTP 409.

```json
{
  "request": {
    "row_version": 4,
    "enabled": false,
    "reason": "Operations leadership handover."
  },
  "expected": {
    "error": {
      "code": "conflict",
      "message": "Another active Super Admin is required before this change.",
      "details": [],
      "request_id": "2c5c427a-6f32-4eed-8d60-000000000841"
    }
  }
}
```

**successor_detail** — Read the active successor’s current roles.

`GET /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000002` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000002",
    "email": "omar.alqahtani@example.com",
    "roles": [
      "operations_admin"
    ],
    "account_status": "active",
    "row_version": 3
  }
}
```

**grant_successor** — Give Omar Super Admin and keep his existing Operations role.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000002/roles` → HTTP 200.

```json
{
  "request": {
    "row_version": 3,
    "roles": [
      "operations_admin",
      "super_admin"
    ]
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000002",
    "email": "omar.alqahtani@example.com",
    "roles": [
      "operations_admin",
      "super_admin"
    ],
    "account_status": "active",
    "row_version": 4
  }
}
```

**outgoing_detail** — Omar, using his own session, reloads Layla before completing the handover.

`GET /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000001` → HTTP 200.

```json
{
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000001",
    "email": "layla.alsalem@example.com",
    "roles": [
      "super_admin"
    ],
    "account_status": "active",
    "row_version": 4
  }
}
```

**complete_handover** — Omar moves Layla to Policy and Compliance after accepting responsibility.

`PATCH /api/v1/auth/admins/2c5c427a-6f32-4eed-8d60-000000000001/roles` → HTTP 200.

```json
{
  "request": {
    "row_version": 4,
    "roles": [
      "policy_compliance_admin"
    ]
  },
  "expected": {
    "id": "2c5c427a-6f32-4eed-8d60-000000000001",
    "email": "layla.alsalem@example.com",
    "roles": [
      "policy_compliance_admin"
    ],
    "account_status": "active",
    "row_version": 5
  }
}
```

**dashboard_policy** — Layla reloads her own overview after the handover.

`GET /api/v1/admin/dashboard` → HTTP 200.

```json
{
  "expected": {
    "draft_policies": 1
  }
}
```

## Future additions

Add every newly discovered backend response, browser observation, test account state, route, request sequence, and regression check here. Keep the original steps intact so this file remains the complete testing reference for the finished UI.

## M03 implementation verification · Admin account screens and dashboard destinations

The earlier 53 M03 exchanges remain the connected-backend acceptance checklist. The checks below describe the frontend interactions added for these screens. Use disposable accounts for live access changes. Keep authentication tokens, cookies, and initial passwords out of the test evidence.

### Walk the dashboard as a manager and a reviewer

1. Sign in as the test manager. Open `/admin`. Inspect the successful `GET /auth/me` and `GET /admin/dashboard` responses. Compare each card with the returned values. In the supplied manager scenario, Pending role reviews reads 0. In a reviewer session where payment records are omitted, verify that there is no payment count.
2. Open each pending-review card. Verify its scope and pending-review filter in the destination request. Open Published jobs, confirm that the jobs list requests `status=published`, and use View all jobs to return to the unfiltered directory.
3. Open Applications, choose a job by title, and compare the displayed worker names, occupational roles and submission times with that job’s applications endpoint. Return to the list and choose a second job to confirm that its records load separately.
4. Open Staffing. Compare each job’s required, assigned and pending slots with the operations report. With selection permission, open a job and compare its dated shifts and counts with the job staffing response. Confirm that the displayed start time respects the job’s timezone.
5. Open Payment records and compare worker, job, date, currency amount and recorded/voided status with the returned financial report items. Use the page-size selector and page buttons on a dataset spanning two pages. Open Draft policies and verify the draft status filter, title, version label and change summary.
6. In a second session, remove the reviewer’s Finance role. Return focus to the reviewer’s tab and confirm a new identity read. Verify the available navigation, dashboard figures, and direct access to the former payment URL. Confirm the reviewer can still open their authorized review queue.

### Exercise the versioned account editor

1. Open Staff access, enter a partial email, select Finance and Active, and inspect the combined server query. Confirm the page resets to one and that a matching dual-role account displays both roles. Open its email link and bookmark the detail URL.
2. Open Edit roles in two manager sessions. Record the version read when each editor opens. Save a role change in the first. Save the previously opened editor in the second. Verify the second manager sees the server’s conflict, the refreshed account and recent history. Confirm that no PATCH is sent again until the manager explicitly reopens the editor and saves. Inspect the full role array and version of that second intentional write.
3. In Worker accounts, open a worker with verified email and incomplete phone verification. Suspend with a reason, then restore with a different reason. Compare the returned status and each history entry. Expect pending verification for this worker. Repeat with an active worker and verify the returned status is active. Check English and Arabic labels, and that an unnamed worker can be opened by email.
4. Use a session with worker-management permission alone. Visit the bookmarked staff URL and confirm the access-unavailable view offers a route to Overview. Inspect the Network panel and verify no staff role, directory, detail or history request was issued for the denied route.
5. On a slow connection, navigate between two accounts and sign out during an outstanding read. Confirm that old account data never appears under the new account and that returning to the bookmarked URL requires an authorized session.

**Verification performed in the frontend workspace.** Chromium exercised the manager dashboard, job applicants, shift coverage, ledger and draft-policy destinations with intercepted API responses. It also exercised full-set role replacement following a simulated version conflict, suspension and restoration of a pending worker, the Arabic history heading, and a denied staff deep link. These checks exercise browser behavior. Session invalidation, database persistence, permission changes across real accounts, and the last-active-Super-Admin safeguard still require the connected-backend walkthrough above.

## M04 · Occupational taxonomy

**Connected-backend status for all cases below: Not run.** Use a disposable catalogue, a manager with `taxonomy.manage`, a staff browser with only `taxonomy.view`, and a worker who can open Work & skills. Start at `/admin/taxonomy?view=categories`. Enable Preserve log. Use a separate manager tab for conflicts. Substitute the tenant's returned IDs and versions in the checkpoints. The examples describe independent edits and removals after the initial catalogue has been built.

### M04-01 · Permissions and hierarchy creation

1. As the viewer, open Categories, follow a category and subcategory to a role. Inspect `GET /auth/me` and the active reads. No Create, Edit or Remove action should be available. With neither taxonomy permission, try the same bookmarked URL and confirm the catalogue does not load.
2. As the manager use Create for Event Production and Guest Services. Enter both names. Create Technical Production and Stage Operations inside Event Production. Confirm the parent is already selected. Open Technical Production and create AV Technician with profile code AVT-101 and bilingual equipment/shift guidance. Check the two preselected parents. Verify the three POST sequences in group 01 and the returned parent IDs. Verify the backend assigns order and that internal code and slug are absent from the form.
3. Use the role directory's filters to choose another category. Verify the subcategory clears, the page resets and the next GET carries a valid combination. Check English and Arabic names, empty branches, pagination totals and the breadcrumb after reload.

### M04-02 · Shared terms and role associations

1. As manager create the six kinds of shared values in group 01. Open the role editor. Add the two aliases, skills, tags, event types and engagement types from group 02 and save. Verify one scoped POST per new association. Reopen Edit and compare all five scoped GET arrays to the form.
2. Change Audio troubleshooting from core to additional. Check the skill link PATCH uses the association ID, its own row version and only the changed flag. Remove the Backstage link, verify a 204 with no body and reopen the shared Tags directory to confirm Backstage still exists. For the other four link types repeat the inspect/edit/remove checks from groups 04–05 on disposable copies. A combined editor reads the scoped lists. The individual inspect endpoints are separate API checks when a specific link needs inspection.
3. Rename a shared value and reopen the linked role in the other browser. Retire a skill with an existing association. Its saved label should remain readable. Try adding a fresh skill row on another role and verify the retired option cannot be selected.

### M04-03 · Search, worker choices and moves

1. In the worker browser search by AVT-101, each title and each alias from group 02. Verify the same role ID in the results and the correct bilingual parent context. Inspect the role detail and compare the localized guidance and core flags. Check the independent core-skills query against the same role. Repeat with `is_core=false` after changing a core flag.
2. In the manager role directory apply category, subcategory and the four relationship filters. Check query keys, selected IDs and totals across pages. Industries and credentials are standalone catalogues. Check their bare array responses separately from the named arrays and paginated roles.
3. Move the role to Stage Operations and check its new branch, unchanged ID and associations in both browsers. Move the subcategory to Guest Services, refresh and verify the derived category. Run `wrong_branch` as an independent API check for a mismatched pair.
4. Retire the parent category and reload worker choices. The branch should disappear from new selections. Reopen a bookmarked child as manager and inspect its saved parent. Reopen the category through its own directory, reactivate it, then verify the branch returns and an individually retired child stays unavailable. The active and inactive directories cannot enumerate every active descendant beneath a retired parent. Record this distinction when comparing directory totals.

### M04-04 · Interrupted saves and concurrent edits

1. In a test proxy, let the role POST reach the backend and discard only its successful response. In the same editor, restore connectivity and press Save. Check the directory read and management GET against the intended identifier before another write. Confirm the recovery message, review the form and finish saving. Search again and verify one role. Separately close the editor after a confirmed creation, find the existing role and finish its links through Edit.
2. Repeat the lost-response test on the second skill or alias. Retry while offline first and verify no mutation goes through. Reconnect. Expect a fresh scoped list before a retry. Verify the acknowledged first link and newly discovered second link appear once. Repeat after renaming the pending alias in the editor, and with a committed PATCH or DELETE whose response was lost.
3. Open the same role in two manager tabs. Save a guidance change in the first. Save a different change from the second. Check the 409 response, choose Reload latest, compare the current values and deliberately reapply the change. Verify the fresh PATCH uses the new version. Repeat on a link. For a duplicate association from another editor, inspect `duplicate_link` and correct the conflicting value. Check that duplicate and stale responses lead to different recovery actions.
4. Retire a target in the second tab before the first saves a new assignment. Check the rejected write, refreshed choices and retained unrelated form input. Exercise a 422 on a named field, a session expiry, loss of management permission and removal of a row while open. Verify errors are visible and a denied write does not appear as saved.
5. On disposable copies only, exercise the group 05 removals with current versions. Reopen a known deleted record for inspection, verify that editing is unavailable and check its absence from fresh selectors. Restore moved and retired test records; use new disposable copies for the independent deletion scenarios.

### M04 request and response checkpoints

These 106 illustrative exchanges cover the 71 method/path operations in the supplied endpoint index. Expand a group and search by its example label. For each browser step record the actual status and request ID separately. Body values and version transitions below belong to the example dataset. Authentication headers are omitted.

<details>
<summary>01 build catalogue (27 exchanges)</summary>

**create_categories_1** — `POST /api/v1/taxonomy/categories` → HTTP 201

```json
{
  "request": {
    "name_en": "Event Production",
    "name_ar": "إنتاج الفعاليات",
    "is_active": true,
    "code": "EVENT-PRODUCTION",
    "slug": "event-production",
    "description_en": null,
    "description_ar": null
  },
  "response": {
    "name_en": "Event Production",
    "name_ar": "إنتاج الفعاليات",
    "is_active": true,
    "code": "EVENT-PRODUCTION",
    "slug": "event-production",
    "description_en": null,
    "description_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**create_categories_2** — `POST /api/v1/taxonomy/categories` → HTTP 201

```json
{
  "request": {
    "name_en": "Guest Services",
    "name_ar": "خدمات الضيوف",
    "is_active": true,
    "code": "GUEST-SERVICES",
    "slug": "guest-services",
    "description_en": null,
    "description_ar": null
  },
  "response": {
    "name_en": "Guest Services",
    "name_ar": "خدمات الضيوف",
    "is_active": true,
    "code": "GUEST-SERVICES",
    "slug": "guest-services",
    "description_en": null,
    "description_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000002",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 2
  }
}
```

**create_categories_3** — `POST /api/v1/taxonomy/categories` → HTTP 201

```json
{
  "request": {
    "name_en": "Venue Operations",
    "name_ar": "عمليات الموقع",
    "is_active": true,
    "code": "VENUE-OPERATIONS",
    "slug": "venue-operations",
    "description_en": null,
    "description_ar": null
  },
  "response": {
    "name_en": "Venue Operations",
    "name_ar": "عمليات الموقع",
    "is_active": true,
    "code": "VENUE-OPERATIONS",
    "slug": "venue-operations",
    "description_en": null,
    "description_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000003",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 3
  }
}
```

**create_subcategories_1** — `POST /api/v1/taxonomy/subcategories` → HTTP 201

```json
{
  "request": {
    "name_en": "Technical Production",
    "name_ar": "الإنتاج التقني",
    "is_active": true,
    "code": "TECHNICAL-PRODUCTION",
    "slug": "technical-production",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000001"
  },
  "response": {
    "name_en": "Technical Production",
    "name_ar": "الإنتاج التقني",
    "is_active": true,
    "code": "TECHNICAL-PRODUCTION",
    "slug": "technical-production",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1,
    "related_name_en": "Event Production",
    "related_name_ar": "إنتاج الفعاليات"
  }
}
```

**create_subcategories_2** — `POST /api/v1/taxonomy/subcategories` → HTTP 201

```json
{
  "request": {
    "name_en": "Stage Operations",
    "name_ar": "عمليات المسرح",
    "is_active": true,
    "code": "STAGE-OPERATIONS",
    "slug": "stage-operations",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000001"
  },
  "response": {
    "name_en": "Stage Operations",
    "name_ar": "عمليات المسرح",
    "is_active": true,
    "code": "STAGE-OPERATIONS",
    "slug": "stage-operations",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "id": "3d36e400-2a6a-4e5b-a569-000000000005",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 2,
    "related_name_en": "Event Production",
    "related_name_ar": "إنتاج الفعاليات"
  }
}
```

**create_subcategories_3** — `POST /api/v1/taxonomy/subcategories` → HTTP 201

```json
{
  "request": {
    "name_en": "Show Coordination",
    "name_ar": "تنسيق العروض",
    "is_active": true,
    "code": "SHOW-COORDINATION",
    "slug": "show-coordination",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000001"
  },
  "response": {
    "name_en": "Show Coordination",
    "name_ar": "تنسيق العروض",
    "is_active": true,
    "code": "SHOW-COORDINATION",
    "slug": "show-coordination",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "id": "3d36e400-2a6a-4e5b-a569-000000000006",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 3,
    "related_name_en": "Event Production",
    "related_name_ar": "إنتاج الفعاليات"
  }
}
```

**create_roles_1** — `POST /api/v1/taxonomy/roles` → HTTP 201

```json
{
  "request": {
    "name_en": "AV Technician",
    "name_ar": "فني الصوت والصورة",
    "is_active": true,
    "profile_code": "AVT-101",
    "slug": "av-technician",
    "description_en": "Set up and operate sound and video systems for live events.",
    "description_ar": "إعداد وتشغيل أنظمة الصوت والصورة للفعاليات المباشرة.",
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": "Afternoon setup through evening teardown.",
    "typical_shift_ar": "من التجهيز بعد الظهر حتى التفكيك مساءً.",
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": "A headset and test monitor are provided on site.",
    "equipment_note_ar": "تتوفر سماعة وشاشة اختبار في الموقع.",
    "physical_demands_en": null,
    "physical_demands_ar": null
  },
  "response": {
    "name_en": "AV Technician",
    "name_ar": "فني الصوت والصورة",
    "is_active": true,
    "profile_code": "AVT-101",
    "slug": "av-technician",
    "description_en": "Set up and operate sound and video systems for live events.",
    "description_ar": "إعداد وتشغيل أنظمة الصوت والصورة للفعاليات المباشرة.",
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": "Afternoon setup through evening teardown.",
    "typical_shift_ar": "من التجهيز بعد الظهر حتى التفكيك مساءً.",
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": "A headset and test monitor are provided on site.",
    "equipment_note_ar": "تتوفر سماعة وشاشة اختبار في الموقع.",
    "physical_demands_en": null,
    "physical_demands_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000007",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1,
    "related_name_en": "Technical Production",
    "related_name_ar": "الإنتاج التقني"
  }
}
```

**create_roles_2** — `POST /api/v1/taxonomy/roles` → HTTP 201

```json
{
  "request": {
    "name_en": "Lighting Technician",
    "name_ar": "فني الإضاءة",
    "is_active": true,
    "profile_code": "LGT-102",
    "slug": "lighting-technician",
    "description_en": null,
    "description_ar": null,
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": null,
    "typical_shift_ar": null,
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": null,
    "equipment_note_ar": null,
    "physical_demands_en": null,
    "physical_demands_ar": null
  },
  "response": {
    "name_en": "Lighting Technician",
    "name_ar": "فني الإضاءة",
    "is_active": true,
    "profile_code": "LGT-102",
    "slug": "lighting-technician",
    "description_en": null,
    "description_ar": null,
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": null,
    "typical_shift_ar": null,
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": null,
    "equipment_note_ar": null,
    "physical_demands_en": null,
    "physical_demands_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000008",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 2,
    "related_name_en": "Technical Production",
    "related_name_ar": "الإنتاج التقني"
  }
}
```

**create_roles_3** — `POST /api/v1/taxonomy/roles` → HTTP 201

```json
{
  "request": {
    "name_en": "Sound Engineer",
    "name_ar": "مهندس الصوت",
    "is_active": true,
    "profile_code": "SND-103",
    "slug": "sound-engineer",
    "description_en": null,
    "description_ar": null,
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": null,
    "typical_shift_ar": null,
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": null,
    "equipment_note_ar": null,
    "physical_demands_en": null,
    "physical_demands_ar": null
  },
  "response": {
    "name_en": "Sound Engineer",
    "name_ar": "مهندس الصوت",
    "is_active": true,
    "profile_code": "SND-103",
    "slug": "sound-engineer",
    "description_en": null,
    "description_ar": null,
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": null,
    "typical_shift_ar": null,
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": null,
    "equipment_note_ar": null,
    "physical_demands_en": null,
    "physical_demands_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000009",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 3,
    "related_name_en": "Technical Production",
    "related_name_ar": "الإنتاج التقني"
  }
}
```

**create_skills_1** — `POST /api/v1/taxonomy/skills` → HTTP 201

```json
{
  "request": {
    "name_en": "Audio troubleshooting",
    "name_ar": "استكشاف أعطال الصوت",
    "is_active": true,
    "code": "AUDIO-TROUBLESHOOTING"
  },
  "response": {
    "name_en": "Audio troubleshooting",
    "name_ar": "استكشاف أعطال الصوت",
    "is_active": true,
    "code": "AUDIO-TROUBLESHOOTING",
    "id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_skills_2** — `POST /api/v1/taxonomy/skills` → HTTP 201

```json
{
  "request": {
    "name_en": "Cable management",
    "name_ar": "تنظيم الكابلات",
    "is_active": true,
    "code": "CABLE-MANAGEMENT"
  },
  "response": {
    "name_en": "Cable management",
    "name_ar": "تنظيم الكابلات",
    "is_active": true,
    "code": "CABLE-MANAGEMENT",
    "id": "3d36e400-2a6a-4e5b-a569-000000000011",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_skills_3** — `POST /api/v1/taxonomy/skills` → HTTP 201

```json
{
  "request": {
    "name_en": "Signal routing",
    "name_ar": "توجيه الإشارات",
    "is_active": true,
    "code": "SIGNAL-ROUTING"
  },
  "response": {
    "name_en": "Signal routing",
    "name_ar": "توجيه الإشارات",
    "is_active": true,
    "code": "SIGNAL-ROUTING",
    "id": "3d36e400-2a6a-4e5b-a569-000000000012",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_tags_1** — `POST /api/v1/taxonomy/tags` → HTTP 201

```json
{
  "request": {
    "name_en": "Backstage",
    "name_ar": "خلف الكواليس",
    "is_active": true,
    "code": "BACKSTAGE"
  },
  "response": {
    "name_en": "Backstage",
    "name_ar": "خلف الكواليس",
    "is_active": true,
    "code": "BACKSTAGE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000013",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_tags_2** — `POST /api/v1/taxonomy/tags` → HTTP 201

```json
{
  "request": {
    "name_en": "Indoor",
    "name_ar": "داخلي",
    "is_active": true,
    "code": "INDOOR"
  },
  "response": {
    "name_en": "Indoor",
    "name_ar": "داخلي",
    "is_active": true,
    "code": "INDOOR",
    "id": "3d36e400-2a6a-4e5b-a569-000000000014",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_tags_3** — `POST /api/v1/taxonomy/tags` → HTTP 201

```json
{
  "request": {
    "name_en": "Outdoor",
    "name_ar": "خارجي",
    "is_active": true,
    "code": "OUTDOOR"
  },
  "response": {
    "name_en": "Outdoor",
    "name_ar": "خارجي",
    "is_active": true,
    "code": "OUTDOOR",
    "id": "3d36e400-2a6a-4e5b-a569-000000000015",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_event_types_1** — `POST /api/v1/taxonomy/event-types` → HTTP 201

```json
{
  "request": {
    "name_en": "Conference",
    "name_ar": "مؤتمر",
    "is_active": true,
    "code": "CONFERENCE"
  },
  "response": {
    "name_en": "Conference",
    "name_ar": "مؤتمر",
    "is_active": true,
    "code": "CONFERENCE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000016",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_event_types_2** — `POST /api/v1/taxonomy/event-types` → HTTP 201

```json
{
  "request": {
    "name_en": "Exhibition",
    "name_ar": "معرض",
    "is_active": true,
    "code": "EXHIBITION"
  },
  "response": {
    "name_en": "Exhibition",
    "name_ar": "معرض",
    "is_active": true,
    "code": "EXHIBITION",
    "id": "3d36e400-2a6a-4e5b-a569-000000000017",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_event_types_3** — `POST /api/v1/taxonomy/event-types` → HTTP 201

```json
{
  "request": {
    "name_en": "Festival",
    "name_ar": "مهرجان",
    "is_active": true,
    "code": "FESTIVAL"
  },
  "response": {
    "name_en": "Festival",
    "name_ar": "مهرجان",
    "is_active": true,
    "code": "FESTIVAL",
    "id": "3d36e400-2a6a-4e5b-a569-000000000018",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_engagement_types_1** — `POST /api/v1/taxonomy/engagement-types` → HTTP 201

```json
{
  "request": {
    "name_en": "Day shift",
    "name_ar": "وردية نهارية",
    "is_active": true,
    "code": "DAY-SHIFT"
  },
  "response": {
    "name_en": "Day shift",
    "name_ar": "وردية نهارية",
    "is_active": true,
    "code": "DAY-SHIFT",
    "id": "3d36e400-2a6a-4e5b-a569-000000000019",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_engagement_types_2** — `POST /api/v1/taxonomy/engagement-types` → HTTP 201

```json
{
  "request": {
    "name_en": "Multi-day contract",
    "name_ar": "عقد متعدد الأيام",
    "is_active": true,
    "code": "MULTI-DAY-CONTRACT"
  },
  "response": {
    "name_en": "Multi-day contract",
    "name_ar": "عقد متعدد الأيام",
    "is_active": true,
    "code": "MULTI-DAY-CONTRACT",
    "id": "3d36e400-2a6a-4e5b-a569-000000000020",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_engagement_types_3** — `POST /api/v1/taxonomy/engagement-types` → HTTP 201

```json
{
  "request": {
    "name_en": "Night shift",
    "name_ar": "وردية ليلية",
    "is_active": true,
    "code": "NIGHT-SHIFT"
  },
  "response": {
    "name_en": "Night shift",
    "name_ar": "وردية ليلية",
    "is_active": true,
    "code": "NIGHT-SHIFT",
    "id": "3d36e400-2a6a-4e5b-a569-000000000021",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**create_industries_1** — `POST /api/v1/taxonomy/industries` → HTTP 201

```json
{
  "request": {
    "name_en": "Events",
    "name_ar": "الفعاليات",
    "is_active": true,
    "code": "EVENTS"
  },
  "response": {
    "name_en": "Events",
    "name_ar": "الفعاليات",
    "is_active": true,
    "code": "EVENTS",
    "id": "3d36e400-2a6a-4e5b-a569-000000000022",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**create_industries_2** — `POST /api/v1/taxonomy/industries` → HTTP 201

```json
{
  "request": {
    "name_en": "Hospitality",
    "name_ar": "الضيافة",
    "is_active": true,
    "code": "HOSPITALITY"
  },
  "response": {
    "name_en": "Hospitality",
    "name_ar": "الضيافة",
    "is_active": true,
    "code": "HOSPITALITY",
    "id": "3d36e400-2a6a-4e5b-a569-000000000023",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 2
  }
}
```

**create_industries_3** — `POST /api/v1/taxonomy/industries` → HTTP 201

```json
{
  "request": {
    "name_en": "Media",
    "name_ar": "الإعلام",
    "is_active": true,
    "code": "MEDIA"
  },
  "response": {
    "name_en": "Media",
    "name_ar": "الإعلام",
    "is_active": true,
    "code": "MEDIA",
    "id": "3d36e400-2a6a-4e5b-a569-000000000024",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 3
  }
}
```

**create_credentials_1** — `POST /api/v1/taxonomy/credentials` → HTTP 201

```json
{
  "request": {
    "name_en": "Audio systems certificate",
    "name_ar": "شهادة أنظمة الصوت",
    "is_active": true,
    "code": "AUDIO-SYSTEMS-CERTIFICATE"
  },
  "response": {
    "name_en": "Audio systems certificate",
    "name_ar": "شهادة أنظمة الصوت",
    "is_active": true,
    "code": "AUDIO-SYSTEMS-CERTIFICATE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000025",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**create_credentials_2** — `POST /api/v1/taxonomy/credentials` → HTTP 201

```json
{
  "request": {
    "name_en": "First aid certificate",
    "name_ar": "شهادة الإسعافات الأولية",
    "is_active": true,
    "code": "FIRST-AID-CERTIFICATE"
  },
  "response": {
    "name_en": "First aid certificate",
    "name_ar": "شهادة الإسعافات الأولية",
    "is_active": true,
    "code": "FIRST-AID-CERTIFICATE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000026",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 2
  }
}
```

**create_credentials_3** — `POST /api/v1/taxonomy/credentials` → HTTP 201

```json
{
  "request": {
    "name_en": "Stage safety certificate",
    "name_ar": "شهادة سلامة المسرح",
    "is_active": true,
    "code": "STAGE-SAFETY-CERTIFICATE"
  },
  "response": {
    "name_en": "Stage safety certificate",
    "name_ar": "شهادة سلامة المسرح",
    "is_active": true,
    "code": "STAGE-SAFETY-CERTIFICATE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000027",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 3
  }
}
```

</details>

<details>
<summary>02 link av technician (10 exchanges)</summary>

**attach_aliases_1** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/aliases` → HTTP 201

```json
{
  "request": {
    "locale": "ar",
    "alias_term": "فني سمعيات ومرئيات"
  },
  "response": {
    "locale": "ar",
    "alias_term": "فني سمعيات ومرئيات",
    "id": "3d36e400-2a6a-4e5b-a569-000000000028",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**attach_aliases_2** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/aliases` → HTTP 201

```json
{
  "request": {
    "locale": "en",
    "alias_term": "Audio Visual Technician"
  },
  "response": {
    "locale": "en",
    "alias_term": "Audio Visual Technician",
    "id": "3d36e400-2a6a-4e5b-a569-000000000029",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**attach_skills_1** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/skills` → HTTP 201

```json
{
  "request": {
    "skill_id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "is_core": true
  },
  "response": {
    "skill_id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "is_core": true,
    "id": "3d36e400-2a6a-4e5b-a569-000000000030",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Audio troubleshooting",
    "related_name_ar": "استكشاف أعطال الصوت"
  }
}
```

**attach_skills_2** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/skills` → HTTP 201

```json
{
  "request": {
    "skill_id": "3d36e400-2a6a-4e5b-a569-000000000011",
    "is_core": false
  },
  "response": {
    "skill_id": "3d36e400-2a6a-4e5b-a569-000000000011",
    "is_core": false,
    "id": "3d36e400-2a6a-4e5b-a569-000000000031",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Cable management",
    "related_name_ar": "تنظيم الكابلات"
  }
}
```

**attach_tags_1** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/tags` → HTTP 201

```json
{
  "request": {
    "tag_id": "3d36e400-2a6a-4e5b-a569-000000000013"
  },
  "response": {
    "tag_id": "3d36e400-2a6a-4e5b-a569-000000000013",
    "id": "3d36e400-2a6a-4e5b-a569-000000000032",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Backstage",
    "related_name_ar": "خلف الكواليس"
  }
}
```

**attach_tags_2** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/tags` → HTTP 201

```json
{
  "request": {
    "tag_id": "3d36e400-2a6a-4e5b-a569-000000000014"
  },
  "response": {
    "tag_id": "3d36e400-2a6a-4e5b-a569-000000000014",
    "id": "3d36e400-2a6a-4e5b-a569-000000000033",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Indoor",
    "related_name_ar": "داخلي"
  }
}
```

**attach_event_types_1** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/event-types` → HTTP 201

```json
{
  "request": {
    "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000016"
  },
  "response": {
    "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000016",
    "id": "3d36e400-2a6a-4e5b-a569-000000000034",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Conference",
    "related_name_ar": "مؤتمر"
  }
}
```

**attach_event_types_2** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/event-types` → HTTP 201

```json
{
  "request": {
    "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000017"
  },
  "response": {
    "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000017",
    "id": "3d36e400-2a6a-4e5b-a569-000000000035",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Exhibition",
    "related_name_ar": "معرض"
  }
}
```

**attach_engagement_types_1** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/engagement-types` → HTTP 201

```json
{
  "request": {
    "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000019"
  },
  "response": {
    "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000019",
    "id": "3d36e400-2a6a-4e5b-a569-000000000036",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Day shift",
    "related_name_ar": "وردية نهارية"
  }
}
```

**attach_engagement_types_2** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/engagement-types` → HTTP 201

```json
{
  "request": {
    "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000020"
  },
  "response": {
    "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000020",
    "id": "3d36e400-2a6a-4e5b-a569-000000000037",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Multi-day contract",
    "related_name_ar": "عقد متعدد الأيام"
  }
}
```

</details>

<details>
<summary>03 browse (17 exchanges)</summary>

**browse_categories** — `GET /api/v1/taxonomy/categories` → HTTP 200

```json
{
  "response": {
    "categories": [
      {
        "name_en": "Event Production",
        "name_ar": "إنتاج الفعاليات",
        "is_active": true,
        "code": "EVENT-PRODUCTION",
        "slug": "event-production",
        "description_en": null,
        "description_ar": null,
        "id": "3d36e400-2a6a-4e5b-a569-000000000001",
        "sort_order": 1
      },
      {
        "name_en": "Guest Services",
        "name_ar": "خدمات الضيوف",
        "is_active": true,
        "code": "GUEST-SERVICES",
        "slug": "guest-services",
        "description_en": null,
        "description_ar": null,
        "id": "3d36e400-2a6a-4e5b-a569-000000000002",
        "sort_order": 2
      },
      {
        "name_en": "Venue Operations",
        "name_ar": "عمليات الموقع",
        "is_active": true,
        "code": "VENUE-OPERATIONS",
        "slug": "venue-operations",
        "description_en": null,
        "description_ar": null,
        "id": "3d36e400-2a6a-4e5b-a569-000000000003",
        "sort_order": 3
      }
    ]
  }
}
```

**browse_subcategories** — `GET /api/v1/taxonomy/subcategories?category_id=3d36e400-2a6a-4e5b-a569-000000000001` → HTTP 200

```json
{
  "response": {
    "subcategories": [
      {
        "name_en": "Technical Production",
        "name_ar": "الإنتاج التقني",
        "is_active": true,
        "code": "TECHNICAL-PRODUCTION",
        "slug": "technical-production",
        "description_en": null,
        "description_ar": null,
        "category_id": "3d36e400-2a6a-4e5b-a569-000000000001",
        "id": "3d36e400-2a6a-4e5b-a569-000000000004",
        "sort_order": 1
      },
      {
        "name_en": "Stage Operations",
        "name_ar": "عمليات المسرح",
        "is_active": true,
        "code": "STAGE-OPERATIONS",
        "slug": "stage-operations",
        "description_en": null,
        "description_ar": null,
        "category_id": "3d36e400-2a6a-4e5b-a569-000000000001",
        "id": "3d36e400-2a6a-4e5b-a569-000000000005",
        "sort_order": 2
      },
      {
        "name_en": "Show Coordination",
        "name_ar": "تنسيق العروض",
        "is_active": true,
        "code": "SHOW-COORDINATION",
        "slug": "show-coordination",
        "description_en": null,
        "description_ar": null,
        "category_id": "3d36e400-2a6a-4e5b-a569-000000000001",
        "id": "3d36e400-2a6a-4e5b-a569-000000000006",
        "sort_order": 3
      }
    ]
  }
}
```

**browse_roles** — `GET /api/v1/taxonomy/roles?subcategory_id=3d36e400-2a6a-4e5b-a569-000000000004` → HTTP 200

```json
{
  "response": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 3,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000007",
        "name_en": "AV Technician",
        "name_ar": "فني الصوت والصورة",
        "is_active": true,
        "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
        "profile_code": "AVT-101",
        "slug": "av-technician",
        "description_en": "Set up and operate sound and video systems for live events.",
        "description_ar": "إعداد وتشغيل أنظمة الصوت والصورة للفعاليات المباشرة.",
        "sort_order": 1,
        "category_name_en": "Event Production",
        "category_name_ar": "إنتاج الفعاليات",
        "subcategory_name_en": "Technical Production",
        "subcategory_name_ar": "الإنتاج التقني"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000008",
        "name_en": "Lighting Technician",
        "name_ar": "فني الإضاءة",
        "is_active": true,
        "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
        "profile_code": "LGT-102",
        "slug": "lighting-technician",
        "description_en": null,
        "description_ar": null,
        "sort_order": 2,
        "category_name_en": "Event Production",
        "category_name_ar": "إنتاج الفعاليات",
        "subcategory_name_en": "Technical Production",
        "subcategory_name_ar": "الإنتاج التقني"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000009",
        "name_en": "Sound Engineer",
        "name_ar": "مهندس الصوت",
        "is_active": true,
        "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
        "profile_code": "SND-103",
        "slug": "sound-engineer",
        "description_en": null,
        "description_ar": null,
        "sort_order": 3,
        "category_name_en": "Event Production",
        "category_name_ar": "إنتاج الفعاليات",
        "subcategory_name_en": "Technical Production",
        "subcategory_name_ar": "الإنتاج التقني"
      }
    ]
  }
}
```

**browse_skills** — `GET /api/v1/taxonomy/skills` → HTTP 200

```json
{
  "response": {
    "skills": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000010",
        "name_en": "Audio troubleshooting",
        "name_ar": "استكشاف أعطال الصوت",
        "is_active": true,
        "code": "AUDIO-TROUBLESHOOTING"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000011",
        "name_en": "Cable management",
        "name_ar": "تنظيم الكابلات",
        "is_active": true,
        "code": "CABLE-MANAGEMENT"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000012",
        "name_en": "Signal routing",
        "name_ar": "توجيه الإشارات",
        "is_active": true,
        "code": "SIGNAL-ROUTING"
      }
    ]
  }
}
```

**browse_tags** — `GET /api/v1/taxonomy/tags` → HTTP 200

```json
{
  "response": {
    "tags": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000013",
        "name_en": "Backstage",
        "name_ar": "خلف الكواليس",
        "is_active": true,
        "code": "BACKSTAGE"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000014",
        "name_en": "Indoor",
        "name_ar": "داخلي",
        "is_active": true,
        "code": "INDOOR"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000015",
        "name_en": "Outdoor",
        "name_ar": "خارجي",
        "is_active": true,
        "code": "OUTDOOR"
      }
    ]
  }
}
```

**browse_event_types** — `GET /api/v1/taxonomy/event-types` → HTTP 200

```json
{
  "response": {
    "event_types": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000016",
        "name_en": "Conference",
        "name_ar": "مؤتمر",
        "is_active": true,
        "code": "CONFERENCE"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000017",
        "name_en": "Exhibition",
        "name_ar": "معرض",
        "is_active": true,
        "code": "EXHIBITION"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000018",
        "name_en": "Festival",
        "name_ar": "مهرجان",
        "is_active": true,
        "code": "FESTIVAL"
      }
    ]
  }
}
```

**browse_engagement_types** — `GET /api/v1/taxonomy/engagement-types` → HTTP 200

```json
{
  "response": {
    "engagement_types": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000019",
        "name_en": "Day shift",
        "name_ar": "وردية نهارية",
        "is_active": true,
        "code": "DAY-SHIFT"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000020",
        "name_en": "Multi-day contract",
        "name_ar": "عقد متعدد الأيام",
        "is_active": true,
        "code": "MULTI-DAY-CONTRACT"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000021",
        "name_en": "Night shift",
        "name_ar": "وردية ليلية",
        "is_active": true,
        "code": "NIGHT-SHIFT"
      }
    ]
  }
}
```

**browse_industries** — `GET /api/v1/taxonomy/industries` → HTTP 200

```json
{
  "response": [
    {
      "id": "3d36e400-2a6a-4e5b-a569-000000000022",
      "name_en": "Events",
      "name_ar": "الفعاليات",
      "is_active": true,
      "code": "EVENTS",
      "sort_order": 1
    },
    {
      "id": "3d36e400-2a6a-4e5b-a569-000000000023",
      "name_en": "Hospitality",
      "name_ar": "الضيافة",
      "is_active": true,
      "code": "HOSPITALITY",
      "sort_order": 2
    },
    {
      "id": "3d36e400-2a6a-4e5b-a569-000000000024",
      "name_en": "Media",
      "name_ar": "الإعلام",
      "is_active": true,
      "code": "MEDIA",
      "sort_order": 3
    }
  ]
}
```

**browse_credentials** — `GET /api/v1/taxonomy/credentials` → HTTP 200

```json
{
  "response": [
    {
      "id": "3d36e400-2a6a-4e5b-a569-000000000025",
      "name_en": "Audio systems certificate",
      "name_ar": "شهادة أنظمة الصوت",
      "is_active": true,
      "code": "AUDIO-SYSTEMS-CERTIFICATE",
      "sort_order": 1
    },
    {
      "id": "3d36e400-2a6a-4e5b-a569-000000000026",
      "name_en": "First aid certificate",
      "name_ar": "شهادة الإسعافات الأولية",
      "is_active": true,
      "code": "FIRST-AID-CERTIFICATE",
      "sort_order": 2
    },
    {
      "id": "3d36e400-2a6a-4e5b-a569-000000000027",
      "name_en": "Stage safety certificate",
      "name_ar": "شهادة سلامة المسرح",
      "is_active": true,
      "code": "STAGE-SAFETY-CERTIFICATE",
      "sort_order": 3
    }
  ]
}
```

**linked_aliases** — `GET /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/aliases` → HTTP 200

```json
{
  "response": [
    {
      "locale": "ar",
      "alias_term": "فني سمعيات ومرئيات",
      "id": "3d36e400-2a6a-4e5b-a569-000000000028",
      "row_version": 1,
      "is_deleted": false
    },
    {
      "locale": "en",
      "alias_term": "Audio Visual Technician",
      "id": "3d36e400-2a6a-4e5b-a569-000000000029",
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

**linked_skills** — `GET /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/skills` → HTTP 200

```json
{
  "response": [
    {
      "skill_id": "3d36e400-2a6a-4e5b-a569-000000000010",
      "is_core": true,
      "id": "3d36e400-2a6a-4e5b-a569-000000000030",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Audio troubleshooting",
      "related_name_ar": "استكشاف أعطال الصوت"
    },
    {
      "skill_id": "3d36e400-2a6a-4e5b-a569-000000000011",
      "is_core": false,
      "id": "3d36e400-2a6a-4e5b-a569-000000000031",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Cable management",
      "related_name_ar": "تنظيم الكابلات"
    }
  ]
}
```

**linked_tags** — `GET /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/tags` → HTTP 200

```json
{
  "response": [
    {
      "tag_id": "3d36e400-2a6a-4e5b-a569-000000000013",
      "id": "3d36e400-2a6a-4e5b-a569-000000000032",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Backstage",
      "related_name_ar": "خلف الكواليس"
    },
    {
      "tag_id": "3d36e400-2a6a-4e5b-a569-000000000014",
      "id": "3d36e400-2a6a-4e5b-a569-000000000033",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Indoor",
      "related_name_ar": "داخلي"
    }
  ]
}
```

**linked_event_types** — `GET /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/event-types` → HTTP 200

```json
{
  "response": [
    {
      "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000016",
      "id": "3d36e400-2a6a-4e5b-a569-000000000034",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Conference",
      "related_name_ar": "مؤتمر"
    },
    {
      "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000017",
      "id": "3d36e400-2a6a-4e5b-a569-000000000035",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Exhibition",
      "related_name_ar": "معرض"
    }
  ]
}
```

**linked_engagement_types** — `GET /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/engagement-types` → HTTP 200

```json
{
  "response": [
    {
      "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000019",
      "id": "3d36e400-2a6a-4e5b-a569-000000000036",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Day shift",
      "related_name_ar": "وردية نهارية"
    },
    {
      "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000020",
      "id": "3d36e400-2a6a-4e5b-a569-000000000037",
      "row_version": 1,
      "is_deleted": false,
      "related_name_en": "Multi-day contract",
      "related_name_ar": "عقد متعدد الأيام"
    }
  ]
}
```

**public_role_detail** — `GET /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007` → HTTP 200

```json
{
  "response": {
    "id": "3d36e400-2a6a-4e5b-a569-000000000007",
    "name_en": "AV Technician",
    "name_ar": "فني الصوت والصورة",
    "is_active": true,
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "profile_code": "AVT-101",
    "slug": "av-technician",
    "description_en": "Set up and operate sound and video systems for live events.",
    "description_ar": "إعداد وتشغيل أنظمة الصوت والصورة للفعاليات المباشرة.",
    "sort_order": 1,
    "category_name_en": "Event Production",
    "category_name_ar": "إنتاج الفعاليات",
    "subcategory_name_en": "Technical Production",
    "subcategory_name_ar": "الإنتاج التقني",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": "Afternoon setup through evening teardown.",
    "typical_shift_ar": "من التجهيز بعد الظهر حتى التفكيك مساءً.",
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": "A headset and test monitor are provided on site.",
    "equipment_note_ar": "تتوفر سماعة وشاشة اختبار في الموقع.",
    "physical_demands_en": null,
    "physical_demands_ar": null,
    "aliases": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000028",
        "locale": "ar",
        "alias_term": "فني سمعيات ومرئيات"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000029",
        "locale": "en",
        "alias_term": "Audio Visual Technician"
      }
    ],
    "skills": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000010",
        "name_en": "Audio troubleshooting",
        "name_ar": "استكشاف أعطال الصوت",
        "is_active": true,
        "code": "AUDIO-TROUBLESHOOTING",
        "is_core": true
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000011",
        "name_en": "Cable management",
        "name_ar": "تنظيم الكابلات",
        "is_active": true,
        "code": "CABLE-MANAGEMENT",
        "is_core": false
      }
    ],
    "tags": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000013",
        "name_en": "Backstage",
        "name_ar": "خلف الكواليس",
        "is_active": true,
        "code": "BACKSTAGE"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000014",
        "name_en": "Indoor",
        "name_ar": "داخلي",
        "is_active": true,
        "code": "INDOOR"
      }
    ],
    "event_types": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000016",
        "name_en": "Conference",
        "name_ar": "مؤتمر",
        "is_active": true,
        "code": "CONFERENCE"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000017",
        "name_en": "Exhibition",
        "name_ar": "معرض",
        "is_active": true,
        "code": "EXHIBITION"
      }
    ],
    "engagement_types": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000019",
        "name_en": "Day shift",
        "name_ar": "وردية نهارية",
        "is_active": true,
        "code": "DAY-SHIFT"
      },
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000020",
        "name_en": "Multi-day contract",
        "name_ar": "عقد متعدد الأيام",
        "is_active": true,
        "code": "MULTI-DAY-CONTRACT"
      }
    ]
  }
}
```

**search_alias** — `GET /api/v1/taxonomy/roles?search=Audio%20Visual%20Technician&skill_id=3d36e400-2a6a-4e5b-a569-000000000010` → HTTP 200

```json
{
  "response": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 1,
      "total_pages": 1,
      "has_next": false,
      "has_previous": false
    },
    "items": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000007",
        "name_en": "AV Technician",
        "name_ar": "فني الصوت والصورة",
        "is_active": true,
        "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
        "profile_code": "AVT-101",
        "slug": "av-technician",
        "description_en": "Set up and operate sound and video systems for live events.",
        "description_ar": "إعداد وتشغيل أنظمة الصوت والصورة للفعاليات المباشرة.",
        "sort_order": 1,
        "category_name_en": "Event Production",
        "category_name_ar": "إنتاج الفعاليات",
        "subcategory_name_en": "Technical Production",
        "subcategory_name_ar": "الإنتاج التقني"
      }
    ]
  }
}
```

**core_skills** — `GET /api/v1/taxonomy/skills?role_id=3d36e400-2a6a-4e5b-a569-000000000007&is_core=true` → HTTP 200

```json
{
  "response": {
    "skills": [
      {
        "id": "3d36e400-2a6a-4e5b-a569-000000000010",
        "name_en": "Audio troubleshooting",
        "name_ar": "استكشاف أعطال الصوت",
        "is_active": true,
        "code": "AUDIO-TROUBLESHOOTING"
      }
    ]
  }
}
```

</details>

<details>
<summary>04 independent edits catalogues (25 exchanges)</summary>

**inspect_categories** — `GET /api/v1/taxonomy/management/categories/3d36e400-2a6a-4e5b-a569-000000000001` → HTTP 200

```json
{
  "response": {
    "name_en": "Event Production",
    "name_ar": "إنتاج الفعاليات",
    "is_active": true,
    "code": "EVENT-PRODUCTION",
    "slug": "event-production",
    "description_en": null,
    "description_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**edit_categories** — `PATCH /api/v1/taxonomy/categories/3d36e400-2a6a-4e5b-a569-000000000001` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "name_en": "Event Production",
    "name_ar": "إنتاج الفعاليات",
    "is_active": false,
    "code": "EVENT-PRODUCTION",
    "slug": "event-production",
    "description_en": null,
    "description_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "row_version": 2,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**reactivate_categories** — `PATCH /api/v1/taxonomy/categories/3d36e400-2a6a-4e5b-a569-000000000001` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "name_en": "Event Production",
    "name_ar": "إنتاج الفعاليات",
    "is_active": true,
    "code": "EVENT-PRODUCTION",
    "slug": "event-production",
    "description_en": null,
    "description_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "row_version": 3,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**inspect_subcategories** — `GET /api/v1/taxonomy/management/subcategories/3d36e400-2a6a-4e5b-a569-000000000004` → HTTP 200

```json
{
  "response": {
    "name_en": "Technical Production",
    "name_ar": "الإنتاج التقني",
    "is_active": true,
    "code": "TECHNICAL-PRODUCTION",
    "slug": "technical-production",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000001",
    "id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1,
    "related_name_en": "Event Production",
    "related_name_ar": "إنتاج الفعاليات"
  }
}
```

**edit_subcategories** — `PATCH /api/v1/taxonomy/subcategories/3d36e400-2a6a-4e5b-a569-000000000004` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000002"
  },
  "response": {
    "name_en": "Technical Production",
    "name_ar": "الإنتاج التقني",
    "is_active": true,
    "code": "TECHNICAL-PRODUCTION",
    "slug": "technical-production",
    "description_en": null,
    "description_ar": null,
    "category_id": "3d36e400-2a6a-4e5b-a569-000000000002",
    "id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "row_version": 2,
    "is_deleted": false,
    "sort_order": 1,
    "related_name_en": "Guest Services",
    "related_name_ar": "خدمات الضيوف"
  }
}
```

**inspect_roles** — `GET /api/v1/taxonomy/management/roles/3d36e400-2a6a-4e5b-a569-000000000007` → HTTP 200

```json
{
  "response": {
    "name_en": "AV Technician",
    "name_ar": "فني الصوت والصورة",
    "is_active": true,
    "profile_code": "AVT-101",
    "slug": "av-technician",
    "description_en": "Set up and operate sound and video systems for live events.",
    "description_ar": "إعداد وتشغيل أنظمة الصوت والصورة للفعاليات المباشرة.",
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000004",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": "Afternoon setup through evening teardown.",
    "typical_shift_ar": "من التجهيز بعد الظهر حتى التفكيك مساءً.",
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": "A headset and test monitor are provided on site.",
    "equipment_note_ar": "تتوفر سماعة وشاشة اختبار في الموقع.",
    "physical_demands_en": null,
    "physical_demands_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000007",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1,
    "related_name_en": "Technical Production",
    "related_name_ar": "الإنتاج التقني"
  }
}
```

**edit_roles** — `PATCH /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000005"
  },
  "response": {
    "name_en": "AV Technician",
    "name_ar": "فني الصوت والصورة",
    "is_active": true,
    "profile_code": "AVT-101",
    "slug": "av-technician",
    "description_en": "Set up and operate sound and video systems for live events.",
    "description_ar": "إعداد وتشغيل أنظمة الصوت والصورة للفعاليات المباشرة.",
    "subcategory_id": "3d36e400-2a6a-4e5b-a569-000000000005",
    "credential_check_en": null,
    "credential_check_ar": null,
    "typical_shift_en": "Afternoon setup through evening teardown.",
    "typical_shift_ar": "من التجهيز بعد الظهر حتى التفكيك مساءً.",
    "portfolio_note_en": null,
    "portfolio_note_ar": null,
    "equipment_note_en": "A headset and test monitor are provided on site.",
    "equipment_note_ar": "تتوفر سماعة وشاشة اختبار في الموقع.",
    "physical_demands_en": null,
    "physical_demands_ar": null,
    "id": "3d36e400-2a6a-4e5b-a569-000000000007",
    "row_version": 2,
    "is_deleted": false,
    "sort_order": 1,
    "related_name_en": "Stage Operations",
    "related_name_ar": "عمليات المسرح"
  }
}
```

**inspect_skills** — `GET /api/v1/taxonomy/management/skills/3d36e400-2a6a-4e5b-a569-000000000010` → HTTP 200

```json
{
  "response": {
    "name_en": "Audio troubleshooting",
    "name_ar": "استكشاف أعطال الصوت",
    "is_active": true,
    "code": "AUDIO-TROUBLESHOOTING",
    "id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**edit_skills** — `PATCH /api/v1/taxonomy/skills/3d36e400-2a6a-4e5b-a569-000000000010` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "name_en": "Audio troubleshooting",
    "name_ar": "استكشاف أعطال الصوت",
    "is_active": false,
    "code": "AUDIO-TROUBLESHOOTING",
    "id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "row_version": 2,
    "is_deleted": false
  }
}
```

**reactivate_skills** — `PATCH /api/v1/taxonomy/skills/3d36e400-2a6a-4e5b-a569-000000000010` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "name_en": "Audio troubleshooting",
    "name_ar": "استكشاف أعطال الصوت",
    "is_active": true,
    "code": "AUDIO-TROUBLESHOOTING",
    "id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_tags** — `GET /api/v1/taxonomy/management/tags/3d36e400-2a6a-4e5b-a569-000000000013` → HTTP 200

```json
{
  "response": {
    "name_en": "Backstage",
    "name_ar": "خلف الكواليس",
    "is_active": true,
    "code": "BACKSTAGE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000013",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**edit_tags** — `PATCH /api/v1/taxonomy/tags/3d36e400-2a6a-4e5b-a569-000000000013` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "name_en": "Backstage",
    "name_ar": "خلف الكواليس",
    "is_active": false,
    "code": "BACKSTAGE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000013",
    "row_version": 2,
    "is_deleted": false
  }
}
```

**reactivate_tags** — `PATCH /api/v1/taxonomy/tags/3d36e400-2a6a-4e5b-a569-000000000013` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "name_en": "Backstage",
    "name_ar": "خلف الكواليس",
    "is_active": true,
    "code": "BACKSTAGE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000013",
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_event_types** — `GET /api/v1/taxonomy/management/event-types/3d36e400-2a6a-4e5b-a569-000000000016` → HTTP 200

```json
{
  "response": {
    "name_en": "Conference",
    "name_ar": "مؤتمر",
    "is_active": true,
    "code": "CONFERENCE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000016",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**edit_event_types** — `PATCH /api/v1/taxonomy/event-types/3d36e400-2a6a-4e5b-a569-000000000016` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "name_en": "Conference",
    "name_ar": "مؤتمر",
    "is_active": false,
    "code": "CONFERENCE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000016",
    "row_version": 2,
    "is_deleted": false
  }
}
```

**reactivate_event_types** — `PATCH /api/v1/taxonomy/event-types/3d36e400-2a6a-4e5b-a569-000000000016` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "name_en": "Conference",
    "name_ar": "مؤتمر",
    "is_active": true,
    "code": "CONFERENCE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000016",
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_engagement_types** — `GET /api/v1/taxonomy/management/engagement-types/3d36e400-2a6a-4e5b-a569-000000000019` → HTTP 200

```json
{
  "response": {
    "name_en": "Day shift",
    "name_ar": "وردية نهارية",
    "is_active": true,
    "code": "DAY-SHIFT",
    "id": "3d36e400-2a6a-4e5b-a569-000000000019",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**edit_engagement_types** — `PATCH /api/v1/taxonomy/engagement-types/3d36e400-2a6a-4e5b-a569-000000000019` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "name_en": "Day shift",
    "name_ar": "وردية نهارية",
    "is_active": false,
    "code": "DAY-SHIFT",
    "id": "3d36e400-2a6a-4e5b-a569-000000000019",
    "row_version": 2,
    "is_deleted": false
  }
}
```

**reactivate_engagement_types** — `PATCH /api/v1/taxonomy/engagement-types/3d36e400-2a6a-4e5b-a569-000000000019` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "name_en": "Day shift",
    "name_ar": "وردية نهارية",
    "is_active": true,
    "code": "DAY-SHIFT",
    "id": "3d36e400-2a6a-4e5b-a569-000000000019",
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_industries** — `GET /api/v1/taxonomy/management/industries/3d36e400-2a6a-4e5b-a569-000000000022` → HTTP 200

```json
{
  "response": {
    "name_en": "Events",
    "name_ar": "الفعاليات",
    "is_active": true,
    "code": "EVENTS",
    "id": "3d36e400-2a6a-4e5b-a569-000000000022",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**edit_industries** — `PATCH /api/v1/taxonomy/industries/3d36e400-2a6a-4e5b-a569-000000000022` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "name_en": "Events",
    "name_ar": "الفعاليات",
    "is_active": false,
    "code": "EVENTS",
    "id": "3d36e400-2a6a-4e5b-a569-000000000022",
    "row_version": 2,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**reactivate_industries** — `PATCH /api/v1/taxonomy/industries/3d36e400-2a6a-4e5b-a569-000000000022` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "name_en": "Events",
    "name_ar": "الفعاليات",
    "is_active": true,
    "code": "EVENTS",
    "id": "3d36e400-2a6a-4e5b-a569-000000000022",
    "row_version": 3,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**inspect_credentials** — `GET /api/v1/taxonomy/management/credentials/3d36e400-2a6a-4e5b-a569-000000000025` → HTTP 200

```json
{
  "response": {
    "name_en": "Audio systems certificate",
    "name_ar": "شهادة أنظمة الصوت",
    "is_active": true,
    "code": "AUDIO-SYSTEMS-CERTIFICATE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000025",
    "row_version": 1,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**edit_credentials** — `PATCH /api/v1/taxonomy/credentials/3d36e400-2a6a-4e5b-a569-000000000025` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "name_en": "Audio systems certificate",
    "name_ar": "شهادة أنظمة الصوت",
    "is_active": false,
    "code": "AUDIO-SYSTEMS-CERTIFICATE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000025",
    "row_version": 2,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

**reactivate_credentials** — `PATCH /api/v1/taxonomy/credentials/3d36e400-2a6a-4e5b-a569-000000000025` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "name_en": "Audio systems certificate",
    "name_ar": "شهادة أنظمة الصوت",
    "is_active": true,
    "code": "AUDIO-SYSTEMS-CERTIFICATE",
    "id": "3d36e400-2a6a-4e5b-a569-000000000025",
    "row_version": 3,
    "is_deleted": false,
    "sort_order": 1
  }
}
```

</details>

<details>
<summary>05 independent removals (14 exchanges)</summary>

**remove_categories** — `DELETE /api/v1/taxonomy/categories/3d36e400-2a6a-4e5b-a569-000000000001?row_version=1` → HTTP 204

Empty response body.

**remove_subcategories** — `DELETE /api/v1/taxonomy/subcategories/3d36e400-2a6a-4e5b-a569-000000000004?row_version=1` → HTTP 204

Empty response body.

**remove_roles** — `DELETE /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007?row_version=1` → HTTP 204

Empty response body.

**remove_skills** — `DELETE /api/v1/taxonomy/skills/3d36e400-2a6a-4e5b-a569-000000000010?row_version=1` → HTTP 204

Empty response body.

**remove_tags** — `DELETE /api/v1/taxonomy/tags/3d36e400-2a6a-4e5b-a569-000000000013?row_version=1` → HTTP 204

Empty response body.

**remove_event_types** — `DELETE /api/v1/taxonomy/event-types/3d36e400-2a6a-4e5b-a569-000000000016?row_version=1` → HTTP 204

Empty response body.

**remove_engagement_types** — `DELETE /api/v1/taxonomy/engagement-types/3d36e400-2a6a-4e5b-a569-000000000019?row_version=1` → HTTP 204

Empty response body.

**remove_industries** — `DELETE /api/v1/taxonomy/industries/3d36e400-2a6a-4e5b-a569-000000000022?row_version=1` → HTTP 204

Empty response body.

**remove_credentials** — `DELETE /api/v1/taxonomy/credentials/3d36e400-2a6a-4e5b-a569-000000000025?row_version=1` → HTTP 204

Empty response body.

**remove_link_aliases** — `DELETE /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/aliases/3d36e400-2a6a-4e5b-a569-000000000028?row_version=1` → HTTP 204

Empty response body.

**remove_link_skills** — `DELETE /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/skills/3d36e400-2a6a-4e5b-a569-000000000030?row_version=1` → HTTP 204

Empty response body.

**remove_link_tags** — `DELETE /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/tags/3d36e400-2a6a-4e5b-a569-000000000032?row_version=1` → HTTP 204

Empty response body.

**remove_link_event_types** — `DELETE /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/event-types/3d36e400-2a6a-4e5b-a569-000000000034?row_version=1` → HTTP 204

Empty response body.

**remove_link_engagement_types** — `DELETE /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/engagement-types/3d36e400-2a6a-4e5b-a569-000000000036?row_version=1` → HTTP 204

Empty response body.

</details>

<details>
<summary>04 independent edits role links (10 exchanges)</summary>

**inspect_link_aliases** — `GET /api/v1/taxonomy/management/roles/3d36e400-2a6a-4e5b-a569-000000000007/aliases/3d36e400-2a6a-4e5b-a569-000000000028` → HTTP 200

```json
{
  "response": {
    "locale": "ar",
    "alias_term": "فني سمعيات ومرئيات",
    "id": "3d36e400-2a6a-4e5b-a569-000000000028",
    "row_version": 1,
    "is_deleted": false
  }
}
```

**edit_link_aliases** — `PATCH /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/aliases/3d36e400-2a6a-4e5b-a569-000000000028` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "alias_term": "فني الصوت والفيديو"
  },
  "response": {
    "locale": "ar",
    "alias_term": "فني الصوت والفيديو",
    "id": "3d36e400-2a6a-4e5b-a569-000000000028",
    "row_version": 2,
    "is_deleted": false
  }
}
```

**inspect_link_skills** — `GET /api/v1/taxonomy/management/roles/3d36e400-2a6a-4e5b-a569-000000000007/skills/3d36e400-2a6a-4e5b-a569-000000000030` → HTTP 200

```json
{
  "response": {
    "skill_id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "is_core": true,
    "id": "3d36e400-2a6a-4e5b-a569-000000000030",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Audio troubleshooting",
    "related_name_ar": "استكشاف أعطال الصوت"
  }
}
```

**edit_link_skills** — `PATCH /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/skills/3d36e400-2a6a-4e5b-a569-000000000030` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_core": false
  },
  "response": {
    "skill_id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "is_core": false,
    "id": "3d36e400-2a6a-4e5b-a569-000000000030",
    "row_version": 2,
    "is_deleted": false,
    "related_name_en": "Audio troubleshooting",
    "related_name_ar": "استكشاف أعطال الصوت"
  }
}
```

**inspect_link_tags** — `GET /api/v1/taxonomy/management/roles/3d36e400-2a6a-4e5b-a569-000000000007/tags/3d36e400-2a6a-4e5b-a569-000000000032` → HTTP 200

```json
{
  "response": {
    "tag_id": "3d36e400-2a6a-4e5b-a569-000000000013",
    "id": "3d36e400-2a6a-4e5b-a569-000000000032",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Backstage",
    "related_name_ar": "خلف الكواليس"
  }
}
```

**edit_link_tags** — `PATCH /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/tags/3d36e400-2a6a-4e5b-a569-000000000032` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "tag_id": "3d36e400-2a6a-4e5b-a569-000000000015"
  },
  "response": {
    "tag_id": "3d36e400-2a6a-4e5b-a569-000000000015",
    "id": "3d36e400-2a6a-4e5b-a569-000000000032",
    "row_version": 2,
    "is_deleted": false,
    "related_name_en": "Outdoor",
    "related_name_ar": "خارجي"
  }
}
```

**inspect_link_event_types** — `GET /api/v1/taxonomy/management/roles/3d36e400-2a6a-4e5b-a569-000000000007/event-types/3d36e400-2a6a-4e5b-a569-000000000034` → HTTP 200

```json
{
  "response": {
    "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000016",
    "id": "3d36e400-2a6a-4e5b-a569-000000000034",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Conference",
    "related_name_ar": "مؤتمر"
  }
}
```

**edit_link_event_types** — `PATCH /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/event-types/3d36e400-2a6a-4e5b-a569-000000000034` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000018"
  },
  "response": {
    "event_type_id": "3d36e400-2a6a-4e5b-a569-000000000018",
    "id": "3d36e400-2a6a-4e5b-a569-000000000034",
    "row_version": 2,
    "is_deleted": false,
    "related_name_en": "Festival",
    "related_name_ar": "مهرجان"
  }
}
```

**inspect_link_engagement_types** — `GET /api/v1/taxonomy/management/roles/3d36e400-2a6a-4e5b-a569-000000000007/engagement-types/3d36e400-2a6a-4e5b-a569-000000000036` → HTTP 200

```json
{
  "response": {
    "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000019",
    "id": "3d36e400-2a6a-4e5b-a569-000000000036",
    "row_version": 1,
    "is_deleted": false,
    "related_name_en": "Day shift",
    "related_name_ar": "وردية نهارية"
  }
}
```

**edit_link_engagement_types** — `PATCH /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/engagement-types/3d36e400-2a6a-4e5b-a569-000000000036` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000021"
  },
  "response": {
    "engagement_type_id": "3d36e400-2a6a-4e5b-a569-000000000021",
    "id": "3d36e400-2a6a-4e5b-a569-000000000036",
    "row_version": 2,
    "is_deleted": false,
    "related_name_en": "Night shift",
    "related_name_ar": "وردية ليلية"
  }
}
```

</details>

<details>
<summary>06 recovery (3 exchanges)</summary>

**stale_role** — `PATCH /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007` → HTTP 409

```json
{
  "request": {
    "row_version": 1,
    "name_en": "Audiovisual Technician"
  },
  "response": {
    "error": {
      "code": "conflict",
      "message": "This entry has changed. Reload it before editing.",
      "details": [],
      "request_id": "3d36e400-2a6a-4e5b-a569-000000000038"
    }
  }
}
```

**duplicate_link** — `POST /api/v1/taxonomy/roles/3d36e400-2a6a-4e5b-a569-000000000007/skills` → HTTP 409

```json
{
  "request": {
    "skill_id": "3d36e400-2a6a-4e5b-a569-000000000010",
    "is_core": true
  },
  "response": {
    "error": {
      "code": "conflict",
      "message": "That code, slug, alias, or role link already exists.",
      "details": [],
      "request_id": "3d36e400-2a6a-4e5b-a569-000000000039"
    }
  }
}
```

**wrong_branch** — `GET /api/v1/taxonomy/roles?category_id=3d36e400-2a6a-4e5b-a569-000000000002&subcategory_id=3d36e400-2a6a-4e5b-a569-000000000004` → HTTP 400

```json
{
  "response": {
    "error": {
      "code": "invalid_taxonomy_filter",
      "message": "Subcategory does not belong to the selected category.",
      "details": [],
      "request_id": "3d36e400-2a6a-4e5b-a569-000000000040"
    }
  }
}
```

</details>

## M05 · Master data and reference lookups

**Connected local backend and Codespaces: Not run.** Use a disposable tenant, a manager with `reference_data.manage`, a job publisher without that permission and two workers. Keep two manager tabs open for stale-version checks. Use the default management lists and inspect the Network log. Replace the illustrative IDs and versions below with those returned during the run. Groups 01–04 build up the example. Removals and failures are independent alternatives.

### M05-01 · Create, browse and authorize all seven directories

1. As manager open Master data at `/admin/master-data?view=languages`. Select Create, choose Italian by name, review both labels and save. Verify one POST with `iso_code: "it"`, a 201 response, and a matching directory row after reload. Double-click Save on a throttled connection. Expect one write. For a missing ISO key, compare the independent 422 exchange with the valid request.
2. Repeat for education and experience, Banks, Currencies, Identity document types and Upload document types using group 02. Use a disposable environment with an unused supported identity kind. For banks, select Saudi Arabia. For currencies choose US Dollar. Confirm USD is the currency detail URL key. Identity type, language and currency selections carry their canonical keys even if the display names are edited. Other create keys must satisfy the contract and remain stable through a retry. Verify there are no ordering, precision or size fields in the write.
3. Search a bank by name, combine search with the country filter and move between pages. The default management list includes retired rows. Switch language and reload a detail bookmark. Confirm the labels, country context and version come from management detail. Remove a disposable row, confirm 204, revisit its bookmark and verify detail is read-only.
4. As publisher open job creation. Verify currency and experience choices load. Attempt the bookmarked management route without management permission. Repeat after withdrawing the manager's permission in a second session. Check navigation, denied action, 403 handling and return to Overview.

### M05-02 · Retire, resume and restore across accounts

1. Worker A opens Payment details and selects the new bank. Check the active banks GET carries the Saudi country ID. Save, record the saved bank label and switch the interface language. Reopen Payment details and check that saving another field does not rewrite the saved bank name.
2. In the manager browser clear Active for the bank and save. Expect a PATCH with only the version and active flag. Reload the worker form. Worker A can read the old name and worker B cannot select the retired bank in a fresh form. Reload the manager's bookmarked detail, confirm the retirement and restore it with the current version. Worker B should see it again.
3. Edit only the Arabic education label. Verify the same UUID and a one-field PATCH, then refresh an education selector. Repeat the retirement/reactivation checks with the language and experience selectors. Confirm the app's display language remains independent of a worker's spoken languages.

### M05-03 · Identity eligibility and upload rules

1. Choose Saudi nationality, then another nationality with Saudi residence, then international residence. Compare the identity options to the active rules for citizen, resident, international and any. Verify both languages. A change that makes the selected type ineligible must require another valid selection. A previously saved retired type should remain readable when reopening unchanged details.
2. Select a type requiring expiry. Try a missing date and yesterday, then use a valid date. Inspect the worker identity POST or versioned PATCH and confirm the saved date on reload. Change only the expiry on an existing masked identity and check that the number is not overwritten.
3. In Upload document types create Professional licence. Select PDF, JPEG and PNG by label, enable expiry and save. Check the MIME values in the request and the server's byte limit in the response. Edit and confirm the checked formats. Fail the format lookup once; retry and confirm the draft survives. Try a type with zero formats, a PDF profile photo and a protected IBAN type retirement/removal. Verify the rejected operation leaves the stored row intact. Registration uses its own document-type lookup for supported upload purposes.

### M05-04 · Location selection, errors and recovery

1. In worker personal details select Saudi Arabia, Riyadh Region and Riyadh from the dependent fields. Delay the cities response, change region and then country. Verify old children clear and old responses cannot populate the new branch. Reload a saved address with slow lookups and confirm loading alone never clears the saved IDs.
2. Use Search locations, search for الرياض and select the region result. Verify its country and region and an empty city. Select the city result and verify all returned IDs. Test blank search and an unknown term. Inspect `wrong_region` as an independent 400 checkpoint. No location-management controls are needed.
3. Open a bank editor in both manager tabs. Change one label in A and save. Change another in B. Inspect the 409, choose Reload latest, compare the latest saved value with the retained draft and explicitly save. Check the second PATCH uses the fresh version and only the intended changes.
4. In a test proxy drop the response after a create has committed. Retry in the same editor. Confirm the management search uses the original key and inspect the matching detail before any second POST. For a duplicate ISO selection use View existing record and compare names. Drop a successful DELETE response and confirm the known detail's deleted flag before another removal. Test failures before commit separately. Close and reopen the affected record to verify the final state.
5. Restore retired options and any edited labels or upload rules. Use fresh disposable rows for each group 05 removal. Record actual request IDs, UI results, actor, environment and revisions. Never record identity numbers, banking details or authorization headers.

### M05 request and response checkpoints

The 64 illustrative exchanges below cover the 46 operations in the supplied M05 index. They are expected examples for comparison with browser traffic. Bearer headers are omitted.

<details>
<summary>01 choose location (5 exchanges)</summary>

**countries** — `GET /api/v1/reference-data/countries` → HTTP 200

```json
{
  "response": {
    "countries": [
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "iso2": "SA",
        "iso3": "SAU",
        "name_en": "Saudi Arabia",
        "name_ar": "المملكة العربية السعودية",
        "nationality_name_en": "Saudi",
        "nationality_name_ar": "سعودي",
        "dial_code": "+966",
        "is_active": true,
        "sort_order": 1
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000002",
        "iso2": "AE",
        "iso3": "ARE",
        "name_en": "United Arab Emirates",
        "name_ar": "الإمارات العربية المتحدة",
        "nationality_name_en": "Emirati",
        "nationality_name_ar": "إماراتي",
        "dial_code": "+971",
        "is_active": true,
        "sort_order": 2
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000003",
        "iso2": "BH",
        "iso3": "BHR",
        "name_en": "Bahrain",
        "name_ar": "البحرين",
        "nationality_name_en": "Bahraini",
        "nationality_name_ar": "بحريني",
        "dial_code": "+973",
        "is_active": true,
        "sort_order": 3
      }
    ]
  }
}
```

**saudi_regions** — `GET /api/v1/reference-data/regions?country_id=53fe9f0a-31f2-46d3-b473-000000000001` → HTTP 200

```json
{
  "response": {
    "regions": [
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000011",
        "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "code": "riyadh",
        "name_en": "Riyadh Region",
        "name_ar": "منطقة الرياض",
        "is_active": true,
        "sort_order": 1
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000012",
        "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "code": "makkah",
        "name_en": "Makkah Region",
        "name_ar": "منطقة مكة المكرمة",
        "is_active": true,
        "sort_order": 2
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000013",
        "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "code": "eastern",
        "name_en": "Eastern Province",
        "name_ar": "المنطقة الشرقية",
        "is_active": true,
        "sort_order": 3
      }
    ]
  }
}
```

**riyadh_cities** — `GET /api/v1/reference-data/cities?country_id=53fe9f0a-31f2-46d3-b473-000000000001&region_id=53fe9f0a-31f2-46d3-b473-000000000011` → HTTP 200

```json
{
  "response": {
    "cities": [
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000021",
        "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "region_id": "53fe9f0a-31f2-46d3-b473-000000000011",
        "code": "riyadh",
        "name_en": "Riyadh",
        "name_ar": "الرياض",
        "is_active": true,
        "sort_order": 1
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000022",
        "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "region_id": "53fe9f0a-31f2-46d3-b473-000000000011",
        "code": "al_kharj",
        "name_en": "Al Kharj",
        "name_ar": "الخرج",
        "is_active": true,
        "sort_order": 2
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000023",
        "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "region_id": "53fe9f0a-31f2-46d3-b473-000000000011",
        "code": "diriyah",
        "name_en": "Diriyah",
        "name_ar": "الدرعية",
        "is_active": true,
        "sort_order": 3
      }
    ]
  }
}
```

**location_search** — `GET /api/v1/reference-data/search?search=%D8%A7%D9%84%D8%B1%D9%8A%D8%A7%D8%B6&limit_per_type=3` → HTTP 200

```json
{
  "response": [
    {
      "type": "region",
      "id": "53fe9f0a-31f2-46d3-b473-000000000011",
      "label": "Riyadh Region, Saudi Arabia",
      "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "region_id": "53fe9f0a-31f2-46d3-b473-000000000011",
      "city_id": null
    },
    {
      "type": "city",
      "id": "53fe9f0a-31f2-46d3-b473-000000000021",
      "label": "Riyadh, Riyadh Region, Saudi Arabia",
      "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "region_id": "53fe9f0a-31f2-46d3-b473-000000000011",
      "city_id": "53fe9f0a-31f2-46d3-b473-000000000021"
    }
  ]
}
```

**blank_search** — `GET /api/v1/reference-data/search?search=` → HTTP 200

```json
{
  "response": []
}
```

</details>

<details>
<summary>02 configure options (15 exchanges)</summary>

**upload_formats** — `GET /api/v1/reference-data/document-formats` → HTTP 200

```json
{
  "response": [
    {
      "label": "JPEG",
      "mime_type": "image/jpeg"
    },
    {
      "label": "PNG",
      "mime_type": "image/png"
    },
    {
      "label": "PDF",
      "mime_type": "application/pdf"
    },
    {
      "label": "DOCX",
      "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    }
  ]
}
```

**add_languages** — `POST /api/v1/reference-data/languages` → HTTP 201

```json
{
  "request": {
    "iso_code": "it",
    "name_en": "Italian",
    "name_ar": "الإيطالية",
    "is_active": true
  },
  "response": {
    "iso_code": "it",
    "name_en": "Italian",
    "name_ar": "الإيطالية",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000103",
    "sort_order": 3,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**manage_languages** — `GET /api/v1/reference-data/management/languages` → HTTP 200

```json
{
  "response": [
    {
      "iso_code": "ar",
      "name_en": "Arabic",
      "name_ar": "العربية",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000101",
      "sort_order": 1,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "iso_code": "en",
      "name_en": "English",
      "name_ar": "الإنجليزية",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000102",
      "sort_order": 2,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "iso_code": "it",
      "name_en": "Italian",
      "name_ar": "الإيطالية",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000103",
      "sort_order": 3,
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

**add_education_levels** — `POST /api/v1/reference-data/education-levels` → HTTP 201

```json
{
  "request": {
    "code": "technical_diploma",
    "name_en": "Technical diploma",
    "name_ar": "الدبلوم التقني",
    "is_active": true
  },
  "response": {
    "code": "technical_diploma",
    "name_en": "Technical diploma",
    "name_ar": "الدبلوم التقني",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000106",
    "sort_order": 3,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**manage_education_levels** — `GET /api/v1/reference-data/management/education-levels` → HTTP 200

```json
{
  "response": [
    {
      "code": "secondary",
      "name_en": "Secondary school",
      "name_ar": "الثانوية العامة",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000104",
      "sort_order": 1,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "bachelor",
      "name_en": "Bachelor’s degree",
      "name_ar": "البكالوريوس",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000105",
      "sort_order": 2,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "technical_diploma",
      "name_en": "Technical diploma",
      "name_ar": "الدبلوم التقني",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000106",
      "sort_order": 3,
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

**add_experience_levels** — `POST /api/v1/reference-data/experience-levels` → HTTP 201

```json
{
  "request": {
    "code": "senior",
    "name_en": "Senior",
    "name_ar": "متقدم",
    "is_active": true
  },
  "response": {
    "code": "senior",
    "name_en": "Senior",
    "name_ar": "متقدم",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000109",
    "sort_order": 3,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**manage_experience_levels** — `GET /api/v1/reference-data/management/experience-levels` → HTTP 200

```json
{
  "response": [
    {
      "code": "entry",
      "name_en": "Entry level",
      "name_ar": "مبتدئ",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000107",
      "sort_order": 1,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "intermediate",
      "name_en": "Intermediate",
      "name_ar": "متوسط",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000108",
      "sort_order": 2,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "senior",
      "name_en": "Senior",
      "name_ar": "متقدم",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000109",
      "sort_order": 3,
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

**add_banks** — `POST /api/v1/reference-data/banks` → HTTP 201

```json
{
  "request": {
    "code": "alinma",
    "name_en": "Alinma Bank",
    "name_ar": "مصرف الإنماء",
    "is_active": true,
    "country_id": "53fe9f0a-31f2-46d3-b473-000000000001"
  },
  "response": {
    "code": "alinma",
    "name_en": "Alinma Bank",
    "name_ar": "مصرف الإنماء",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000112",
    "sort_order": 3,
    "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
    "country": {
      "id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "name_en": "Saudi Arabia",
      "name_ar": "المملكة العربية السعودية"
    },
    "row_version": 1,
    "is_deleted": false
  }
}
```

**manage_banks** — `GET /api/v1/reference-data/management/banks?country_id=53fe9f0a-31f2-46d3-b473-000000000001` → HTTP 200

```json
{
  "response": [
    {
      "code": "al_rajhi",
      "name_en": "Al Rajhi Bank",
      "name_ar": "مصرف الراجحي",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000110",
      "sort_order": 1,
      "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "country": {
        "id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "name_en": "Saudi Arabia",
        "name_ar": "المملكة العربية السعودية"
      },
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "riyad_bank",
      "name_en": "Riyad Bank",
      "name_ar": "بنك الرياض",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000111",
      "sort_order": 2,
      "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "country": {
        "id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "name_en": "Saudi Arabia",
        "name_ar": "المملكة العربية السعودية"
      },
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "alinma",
      "name_en": "Alinma Bank",
      "name_ar": "مصرف الإنماء",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000112",
      "sort_order": 3,
      "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "country": {
        "id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "name_en": "Saudi Arabia",
        "name_ar": "المملكة العربية السعودية"
      },
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

**add_currencies** — `POST /api/v1/reference-data/currencies` → HTTP 201

```json
{
  "request": {
    "code": "USD",
    "name_en": "US Dollar",
    "name_ar": "الدولار الأمريكي",
    "is_active": true
  },
  "response": {
    "code": "USD",
    "name_en": "US Dollar",
    "name_ar": "الدولار الأمريكي",
    "is_active": true,
    "minor_unit_digits": 2,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**manage_currencies** — `GET /api/v1/reference-data/management/currencies` → HTTP 200

```json
{
  "response": [
    {
      "code": "SAR",
      "name_en": "Saudi Riyal",
      "name_ar": "الريال السعودي",
      "is_active": true,
      "minor_unit_digits": 2,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "AED",
      "name_en": "UAE Dirham",
      "name_ar": "الدرهم الإماراتي",
      "is_active": true,
      "minor_unit_digits": 2,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "USD",
      "name_en": "US Dollar",
      "name_ar": "الدولار الأمريكي",
      "is_active": true,
      "minor_unit_digits": 2,
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

**add_identity_document_types** — `POST /api/v1/reference-data/identity-document-types` → HTTP 201

```json
{
  "request": {
    "code": "passport",
    "name_en": "Passport",
    "name_ar": "جواز السفر",
    "is_active": true,
    "applies_to": "any",
    "requires_expiry": true
  },
  "response": {
    "code": "passport",
    "name_en": "Passport",
    "name_ar": "جواز السفر",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000115",
    "applies_to": "any",
    "requires_expiry": true,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**manage_identity_document_types** — `GET /api/v1/reference-data/management/identity-document-types` → HTTP 200

```json
{
  "response": [
    {
      "code": "iqama",
      "name_en": "Iqama",
      "name_ar": "الإقامة",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000114",
      "applies_to": "resident",
      "requires_expiry": true,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "national_id",
      "name_en": "National ID",
      "name_ar": "الهوية الوطنية",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000113",
      "applies_to": "citizen",
      "requires_expiry": true,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "passport",
      "name_en": "Passport",
      "name_ar": "جواز السفر",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000115",
      "applies_to": "any",
      "requires_expiry": true,
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

**add_document_types** — `POST /api/v1/reference-data/document-types` → HTTP 201

```json
{
  "request": {
    "code": "licence",
    "name_en": "Professional licence",
    "name_ar": "الرخصة المهنية",
    "is_active": true,
    "description_en": "Licence issued by the relevant professional body.",
    "description_ar": "رخصة صادرة من الجهة المهنية المختصة.",
    "allowed_mime_types": [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ],
    "requires_expiry": true
  },
  "response": {
    "code": "licence",
    "name_en": "Professional licence",
    "name_ar": "الرخصة المهنية",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000118",
    "description_en": "Licence issued by the relevant professional body.",
    "description_ar": "رخصة صادرة من الجهة المهنية المختصة.",
    "allowed_mime_types": [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ],
    "requires_expiry": true,
    "max_size_bytes": 921600,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**manage_document_types** — `GET /api/v1/reference-data/management/document-types` → HTTP 200

```json
{
  "response": [
    {
      "code": "iban_certificate",
      "name_en": "IBAN certificate",
      "name_ar": "شهادة الآيبان",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000116",
      "description_en": "Bank-issued proof of account ownership.",
      "description_ar": "إثبات ملكية الحساب من البنك.",
      "allowed_mime_types": [
        "application/pdf"
      ],
      "requires_expiry": false,
      "max_size_bytes": 921600,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "licence",
      "name_en": "Professional licence",
      "name_ar": "الرخصة المهنية",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000118",
      "description_en": "Licence issued by the relevant professional body.",
      "description_ar": "رخصة صادرة من الجهة المهنية المختصة.",
      "allowed_mime_types": [
        "application/pdf",
        "image/jpeg",
        "image/png"
      ],
      "requires_expiry": true,
      "max_size_bytes": 921600,
      "row_version": 1,
      "is_deleted": false
    },
    {
      "code": "profile_photo",
      "name_en": "Profile photo",
      "name_ar": "الصورة الشخصية",
      "is_active": true,
      "id": "53fe9f0a-31f2-46d3-b473-000000000117",
      "description_en": "A clear portrait of the worker.",
      "description_ar": "صورة واضحة للعامل.",
      "allowed_mime_types": [
        "image/jpeg",
        "image/png"
      ],
      "requires_expiry": false,
      "max_size_bytes": 921600,
      "row_version": 1,
      "is_deleted": false
    }
  ]
}
```

</details>

<details>
<summary>03 populate forms (6 exchanges)</summary>

**choices_languages** — `GET /api/v1/reference-data/languages` → HTTP 200

```json
{
  "response": {
    "languages": [
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000101",
        "name_en": "Arabic",
        "name_ar": "العربية",
        "iso_code": "ar",
        "sort_order": 1,
        "is_active": true
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000102",
        "name_en": "English",
        "name_ar": "الإنجليزية",
        "iso_code": "en",
        "sort_order": 2,
        "is_active": true
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000103",
        "name_en": "Italian",
        "name_ar": "الإيطالية",
        "iso_code": "it",
        "sort_order": 3,
        "is_active": true
      }
    ]
  }
}
```

**choices_education_levels** — `GET /api/v1/reference-data/education-levels` → HTTP 200

```json
{
  "response": {
    "education_levels": [
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000104",
        "name_en": "Secondary school",
        "name_ar": "الثانوية العامة",
        "code": "secondary",
        "sort_order": 1,
        "is_active": true
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000105",
        "name_en": "Bachelor’s degree",
        "name_ar": "البكالوريوس",
        "code": "bachelor",
        "sort_order": 2,
        "is_active": true
      },
      {
        "id": "53fe9f0a-31f2-46d3-b473-000000000106",
        "name_en": "Technical diploma",
        "name_ar": "الدبلوم التقني",
        "code": "technical_diploma",
        "sort_order": 3,
        "is_active": true
      }
    ]
  }
}
```

**choices_experience_levels** — `GET /api/v1/reference-data/experience-levels` → HTTP 200

```json
{
  "response": [
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000107",
      "name_en": "Entry level",
      "name_ar": "مبتدئ",
      "code": "entry"
    },
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000108",
      "name_en": "Intermediate",
      "name_ar": "متوسط",
      "code": "intermediate"
    },
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000109",
      "name_en": "Senior",
      "name_ar": "متقدم",
      "code": "senior"
    }
  ]
}
```

**choices_banks** — `GET /api/v1/reference-data/banks?country_id=53fe9f0a-31f2-46d3-b473-000000000001` → HTTP 200

```json
{
  "response": [
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000110",
      "name_en": "Al Rajhi Bank",
      "name_ar": "مصرف الراجحي",
      "code": "al_rajhi",
      "country": {
        "id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "name_en": "Saudi Arabia",
        "name_ar": "المملكة العربية السعودية"
      }
    },
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000111",
      "name_en": "Riyad Bank",
      "name_ar": "بنك الرياض",
      "code": "riyad_bank",
      "country": {
        "id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "name_en": "Saudi Arabia",
        "name_ar": "المملكة العربية السعودية"
      }
    },
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000112",
      "name_en": "Alinma Bank",
      "name_ar": "مصرف الإنماء",
      "code": "alinma",
      "country": {
        "id": "53fe9f0a-31f2-46d3-b473-000000000001",
        "name_en": "Saudi Arabia",
        "name_ar": "المملكة العربية السعودية"
      }
    }
  ]
}
```

**choices_currencies** — `GET /api/v1/reference-data/currencies` → HTTP 200

```json
{
  "response": [
    {
      "code": "SAR",
      "name_en": "Saudi Riyal",
      "name_ar": "الريال السعودي",
      "minor_unit_digits": 2
    },
    {
      "code": "AED",
      "name_en": "UAE Dirham",
      "name_ar": "الدرهم الإماراتي",
      "minor_unit_digits": 2
    },
    {
      "code": "USD",
      "name_en": "US Dollar",
      "name_ar": "الدولار الأمريكي",
      "minor_unit_digits": 2
    }
  ]
}
```

**choices_identity_document_types** — `GET /api/v1/reference-data/identity-document-types` → HTTP 200

```json
{
  "response": [
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000114",
      "name_en": "Iqama",
      "name_ar": "الإقامة",
      "code": "iqama",
      "applies_to": "resident",
      "requires_expiry": true
    },
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000113",
      "name_en": "National ID",
      "name_ar": "الهوية الوطنية",
      "code": "national_id",
      "applies_to": "citizen",
      "requires_expiry": true
    },
    {
      "id": "53fe9f0a-31f2-46d3-b473-000000000115",
      "name_en": "Passport",
      "name_ar": "جواز السفر",
      "code": "passport",
      "applies_to": "any",
      "requires_expiry": true
    }
  ]
}
```

</details>

<details>
<summary>04 lifecycle (22 exchanges)</summary>

**inspect_languages** — `GET /api/v1/reference-data/management/languages/53fe9f0a-31f2-46d3-b473-000000000103` → HTTP 200

```json
{
  "response": {
    "iso_code": "it",
    "name_en": "Italian",
    "name_ar": "الإيطالية",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000103",
    "sort_order": 3,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**retire_languages** — `PATCH /api/v1/reference-data/languages/53fe9f0a-31f2-46d3-b473-000000000103` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "iso_code": "it",
    "name_en": "Italian",
    "name_ar": "الإيطالية",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000103",
    "sort_order": 3,
    "row_version": 2,
    "is_deleted": false
  }
}
```

**restore_languages** — `PATCH /api/v1/reference-data/languages/53fe9f0a-31f2-46d3-b473-000000000103` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "iso_code": "it",
    "name_en": "Italian",
    "name_ar": "الإيطالية",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000103",
    "sort_order": 3,
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_education_levels** — `GET /api/v1/reference-data/management/education-levels/53fe9f0a-31f2-46d3-b473-000000000106` → HTTP 200

```json
{
  "response": {
    "code": "technical_diploma",
    "name_en": "Technical diploma",
    "name_ar": "الدبلوم التقني",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000106",
    "sort_order": 3,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**retire_education_levels** — `PATCH /api/v1/reference-data/education-levels/53fe9f0a-31f2-46d3-b473-000000000106` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "code": "technical_diploma",
    "name_en": "Technical diploma",
    "name_ar": "الدبلوم التقني",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000106",
    "sort_order": 3,
    "row_version": 2,
    "is_deleted": false
  }
}
```

**restore_education_levels** — `PATCH /api/v1/reference-data/education-levels/53fe9f0a-31f2-46d3-b473-000000000106` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "code": "technical_diploma",
    "name_en": "Technical diploma",
    "name_ar": "الدبلوم التقني",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000106",
    "sort_order": 3,
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_experience_levels** — `GET /api/v1/reference-data/management/experience-levels/53fe9f0a-31f2-46d3-b473-000000000109` → HTTP 200

```json
{
  "response": {
    "code": "senior",
    "name_en": "Senior",
    "name_ar": "متقدم",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000109",
    "sort_order": 3,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**retire_experience_levels** — `PATCH /api/v1/reference-data/experience-levels/53fe9f0a-31f2-46d3-b473-000000000109` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "code": "senior",
    "name_en": "Senior",
    "name_ar": "متقدم",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000109",
    "sort_order": 3,
    "row_version": 2,
    "is_deleted": false
  }
}
```

**restore_experience_levels** — `PATCH /api/v1/reference-data/experience-levels/53fe9f0a-31f2-46d3-b473-000000000109` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "code": "senior",
    "name_en": "Senior",
    "name_ar": "متقدم",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000109",
    "sort_order": 3,
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_banks** — `GET /api/v1/reference-data/management/banks/53fe9f0a-31f2-46d3-b473-000000000112` → HTTP 200

```json
{
  "response": {
    "code": "alinma",
    "name_en": "Alinma Bank",
    "name_ar": "مصرف الإنماء",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000112",
    "sort_order": 3,
    "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
    "country": {
      "id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "name_en": "Saudi Arabia",
      "name_ar": "المملكة العربية السعودية"
    },
    "row_version": 1,
    "is_deleted": false
  }
}
```

**retire_banks** — `PATCH /api/v1/reference-data/banks/53fe9f0a-31f2-46d3-b473-000000000112` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "code": "alinma",
    "name_en": "Alinma Bank",
    "name_ar": "مصرف الإنماء",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000112",
    "sort_order": 3,
    "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
    "country": {
      "id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "name_en": "Saudi Arabia",
      "name_ar": "المملكة العربية السعودية"
    },
    "row_version": 2,
    "is_deleted": false
  }
}
```

**resume_retired_bank** — `GET /api/v1/reference-data/management/banks/53fe9f0a-31f2-46d3-b473-000000000112` → HTTP 200

```json
{
  "response": {
    "code": "alinma",
    "name_en": "Alinma Bank",
    "name_ar": "مصرف الإنماء",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000112",
    "sort_order": 3,
    "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
    "country": {
      "id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "name_en": "Saudi Arabia",
      "name_ar": "المملكة العربية السعودية"
    },
    "row_version": 2,
    "is_deleted": false
  }
}
```

**restore_banks** — `PATCH /api/v1/reference-data/banks/53fe9f0a-31f2-46d3-b473-000000000112` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "code": "alinma",
    "name_en": "Alinma Bank",
    "name_ar": "مصرف الإنماء",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000112",
    "sort_order": 3,
    "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
    "country": {
      "id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "name_en": "Saudi Arabia",
      "name_ar": "المملكة العربية السعودية"
    },
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_currencies** — `GET /api/v1/reference-data/management/currencies/USD` → HTTP 200

```json
{
  "response": {
    "code": "USD",
    "name_en": "US Dollar",
    "name_ar": "الدولار الأمريكي",
    "is_active": true,
    "minor_unit_digits": 2,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**retire_currencies** — `PATCH /api/v1/reference-data/currencies/USD` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "code": "USD",
    "name_en": "US Dollar",
    "name_ar": "الدولار الأمريكي",
    "is_active": false,
    "minor_unit_digits": 2,
    "row_version": 2,
    "is_deleted": false
  }
}
```

**restore_currencies** — `PATCH /api/v1/reference-data/currencies/USD` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "code": "USD",
    "name_en": "US Dollar",
    "name_ar": "الدولار الأمريكي",
    "is_active": true,
    "minor_unit_digits": 2,
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_identity_document_types** — `GET /api/v1/reference-data/management/identity-document-types/53fe9f0a-31f2-46d3-b473-000000000115` → HTTP 200

```json
{
  "response": {
    "code": "passport",
    "name_en": "Passport",
    "name_ar": "جواز السفر",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000115",
    "applies_to": "any",
    "requires_expiry": true,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**retire_identity_document_types** — `PATCH /api/v1/reference-data/identity-document-types/53fe9f0a-31f2-46d3-b473-000000000115` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "code": "passport",
    "name_en": "Passport",
    "name_ar": "جواز السفر",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000115",
    "applies_to": "any",
    "requires_expiry": true,
    "row_version": 2,
    "is_deleted": false
  }
}
```

**restore_identity_document_types** — `PATCH /api/v1/reference-data/identity-document-types/53fe9f0a-31f2-46d3-b473-000000000115` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "code": "passport",
    "name_en": "Passport",
    "name_ar": "جواز السفر",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000115",
    "applies_to": "any",
    "requires_expiry": true,
    "row_version": 3,
    "is_deleted": false
  }
}
```

**inspect_document_types** — `GET /api/v1/reference-data/management/document-types/53fe9f0a-31f2-46d3-b473-000000000118` → HTTP 200

```json
{
  "response": {
    "code": "licence",
    "name_en": "Professional licence",
    "name_ar": "الرخصة المهنية",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000118",
    "description_en": "Licence issued by the relevant professional body.",
    "description_ar": "رخصة صادرة من الجهة المهنية المختصة.",
    "allowed_mime_types": [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ],
    "requires_expiry": true,
    "max_size_bytes": 921600,
    "row_version": 1,
    "is_deleted": false
  }
}
```

**retire_document_types** — `PATCH /api/v1/reference-data/document-types/53fe9f0a-31f2-46d3-b473-000000000118` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "is_active": false
  },
  "response": {
    "code": "licence",
    "name_en": "Professional licence",
    "name_ar": "الرخصة المهنية",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000118",
    "description_en": "Licence issued by the relevant professional body.",
    "description_ar": "رخصة صادرة من الجهة المهنية المختصة.",
    "allowed_mime_types": [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ],
    "requires_expiry": true,
    "max_size_bytes": 921600,
    "row_version": 2,
    "is_deleted": false
  }
}
```

**restore_document_types** — `PATCH /api/v1/reference-data/document-types/53fe9f0a-31f2-46d3-b473-000000000118` → HTTP 200

```json
{
  "request": {
    "row_version": 2,
    "is_active": true
  },
  "response": {
    "code": "licence",
    "name_en": "Professional licence",
    "name_ar": "الرخصة المهنية",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000118",
    "description_en": "Licence issued by the relevant professional body.",
    "description_ar": "رخصة صادرة من الجهة المهنية المختصة.",
    "allowed_mime_types": [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ],
    "requires_expiry": true,
    "max_size_bytes": 921600,
    "row_version": 3,
    "is_deleted": false
  }
}
```

</details>

<details>
<summary>05 independent removal (8 exchanges)</summary>

**remove_languages** — `DELETE /api/v1/reference-data/languages/53fe9f0a-31f2-46d3-b473-000000000103?row_version=1` → HTTP 204

Empty response body.

**remove_education_levels** — `DELETE /api/v1/reference-data/education-levels/53fe9f0a-31f2-46d3-b473-000000000106?row_version=1` → HTTP 204

Empty response body.

**remove_experience_levels** — `DELETE /api/v1/reference-data/experience-levels/53fe9f0a-31f2-46d3-b473-000000000109?row_version=1` → HTTP 204

Empty response body.

**remove_banks** — `DELETE /api/v1/reference-data/banks/53fe9f0a-31f2-46d3-b473-000000000112?row_version=1` → HTTP 204

Empty response body.

**inspect_removed_bank** — `GET /api/v1/reference-data/management/banks/53fe9f0a-31f2-46d3-b473-000000000112` → HTTP 200

```json
{
  "response": {
    "code": "alinma",
    "name_en": "Alinma Bank",
    "name_ar": "مصرف الإنماء",
    "is_active": false,
    "id": "53fe9f0a-31f2-46d3-b473-000000000112",
    "sort_order": 3,
    "country_id": "53fe9f0a-31f2-46d3-b473-000000000001",
    "country": {
      "id": "53fe9f0a-31f2-46d3-b473-000000000001",
      "name_en": "Saudi Arabia",
      "name_ar": "المملكة العربية السعودية"
    },
    "row_version": 2,
    "is_deleted": true
  }
}
```

**remove_currencies** — `DELETE /api/v1/reference-data/currencies/USD?row_version=1` → HTTP 204

Empty response body.

**remove_identity_document_types** — `DELETE /api/v1/reference-data/identity-document-types/53fe9f0a-31f2-46d3-b473-000000000115?row_version=1` → HTTP 204

Empty response body.

**remove_document_types** — `DELETE /api/v1/reference-data/document-types/53fe9f0a-31f2-46d3-b473-000000000118?row_version=1` → HTTP 204

Empty response body.

</details>

<details>
<summary>06 alternate outcomes (8 exchanges)</summary>

**stale_bank** — `PATCH /api/v1/reference-data/banks/53fe9f0a-31f2-46d3-b473-000000000112` → HTTP 409

```json
{
  "request": {
    "row_version": 1,
    "name_en": "Alinma Bank"
  },
  "response": {
    "error": {
      "code": "conflict",
      "message": "This entry has changed. Reload it before editing.",
      "details": [],
      "request_id": "53fe9f0a-31f2-46d3-b473-000000000119"
    }
  }
}
```

**missing_iso** — `POST /api/v1/reference-data/languages` → HTTP 422

```json
{
  "request": {
    "name_en": "Italian",
    "name_ar": "الإيطالية",
    "is_active": true
  },
  "response": {
    "error": {
      "code": "validation_error",
      "message": "Request validation failed.",
      "details": [
        {
          "loc": [
            "body",
            "iso_code"
          ],
          "msg": "Field required",
          "type": "missing"
        }
      ],
      "request_id": "53fe9f0a-31f2-46d3-b473-000000000120"
    }
  }
}
```

**duplicate_iso** — `POST /api/v1/reference-data/languages` → HTTP 409

```json
{
  "request": {
    "name_en": "Italian",
    "name_ar": "الإيطالية",
    "iso_code": "it"
  },
  "response": {
    "error": {
      "code": "conflict",
      "message": "That reference code is already in use.",
      "details": [],
      "request_id": "53fe9f0a-31f2-46d3-b473-000000000121"
    }
  }
}
```

**wrong_region** — `GET /api/v1/reference-data/cities?country_id=53fe9f0a-31f2-46d3-b473-000000000002&region_id=53fe9f0a-31f2-46d3-b473-000000000011` → HTTP 400

```json
{
  "response": {
    "error": {
      "code": "invalid_reference_data_filter",
      "message": "Region does not belong to the selected country.",
      "details": [],
      "request_id": "53fe9f0a-31f2-46d3-b473-000000000122"
    }
  }
}
```

**required_document** — `DELETE /api/v1/reference-data/document-types/53fe9f0a-31f2-46d3-b473-000000000116?row_version=1` → HTTP 409

```json
{
  "response": {
    "error": {
      "code": "conflict",
      "message": "This document type is required by a registration workflow.",
      "details": [],
      "request_id": "53fe9f0a-31f2-46d3-b473-000000000123"
    }
  }
}
```

**photo_formats** — `PATCH /api/v1/reference-data/document-types/53fe9f0a-31f2-46d3-b473-000000000117` → HTTP 400

```json
{
  "request": {
    "row_version": 1,
    "allowed_mime_types": [
      "application/pdf"
    ]
  },
  "response": {
    "error": {
      "code": "invalid_reference_data_filter",
      "message": "Profile photos must use JPEG or PNG.",
      "details": [],
      "request_id": "53fe9f0a-31f2-46d3-b473-000000000124"
    }
  }
}
```

**manager_denied** — `GET /api/v1/reference-data/management/banks` → HTTP 403

```json
{
  "response": {
    "error": {
      "code": "permission_denied",
      "message": "You do not have permission to perform this action.",
      "details": [],
      "request_id": "53fe9f0a-31f2-46d3-b473-000000000125"
    }
  }
}
```

**correct_education_label** — `PATCH /api/v1/reference-data/education-levels/53fe9f0a-31f2-46d3-b473-000000000106` → HTTP 200

```json
{
  "request": {
    "row_version": 1,
    "name_ar": "دبلوم تقني"
  },
  "response": {
    "code": "technical_diploma",
    "name_en": "Technical diploma",
    "name_ar": "دبلوم تقني",
    "is_active": true,
    "id": "53fe9f0a-31f2-46d3-b473-000000000106",
    "sort_order": 3,
    "row_version": 2,
    "is_deleted": false
  }
}
```

</details>

## Worker profile header layout

1. Open the worker profile in English on a desktop viewport. With an unnamed test profile, check that “My profile” sits beside the avatar and the camera overlaps the avatar’s lower trailing edge. Confirm the profile status label and badge occupy the trailing end of the header row and “My reviews” is absent from that header.
2. Select the camera and confirm that the photo editor opens. Close it and repeat on a narrow viewport. The status should fit beneath the name with the camera still attached to the avatar.
3. Switch to Arabic and check that the header mirrors with the reading direction. Repeat with a named profile and verify that the worker’s name occupies the same position as the fallback title.

Connected-backend status: Not run.

Local preview result: Passed in Chromium at 1280px and 390px in both English and Arabic. Checked the relative positions of the avatar, camera, title and status, absence of the header link, and opening the photo dialog through the camera.


## M15 · Admin question bank and form authoring

Use separate author and publisher accounts on a connected test backend. Record the actual response status and resulting version for writes. The Chromium run in the verification record covers the two example detail reads.

| Case | Action | Expected result |
|---|---|---|
| M15-01 | Open bookmarked question and form versions in new browser sessions using the shapes in `bank_detail_travel` and `form_get`. Include a parent on the second directory page. | Both editors show the correct scope and bilingual content. A parent directory read supplies the scope when the version detail omits it. |
| M15-02 | Create a category, add an existing published question, then copy the question into a draft form. Change the bank category and reopen the form. | The directory reflects the new membership. The form retains its placement and source edition. |
| M15-03 | Give the placement bilingual section titles and a required setting. Add a follow-up and eligibility comparison referencing one choice. Publish a bank revision without that choice, then update the placement explicitly. | The new wording appears. Section titles, required state and placement relationships survive. The editor flags the invalid comparison and requires repair before save. Preview both branches after repair. |
| M15-04 | Save and publish a form as an authorized publisher. Revise it, reload both versions, and try publishing with an author-only account. | The revision is a separate draft, the published edition retains its original wording, and the author-only account cannot publish. |


## M02 · Worker onboarding and profile

Use a dedicated verified worker, an empty registration and a second browser session for conflict checks. Paths are relative to the configured API base. Use only masked identity and bank values in evidence. These cases use the named exchanges in the supplied M02 API examples.

| Case | Browser steps and API checkpoints |
|---|---|
| M02-01 · First education and resume | Open Personal, enter valid personal, identity and health data, choose an active education level and continue. After profile creation expect one POST to `/workers/me/educations` with `education_level_id` (201), then a bodyless POST to `/onboarding/me/education/complete` (200). Interrupt the completion response, reload and continue. Confirm exactly one saved education row. Repeat with a worker who has multiple rows and verify every original row remains. Use `education_done` and `resume_to_payment` to verify the server's current step and progress indicators. |
| M02-02 · Languages and credentials | Under Work, add Arabic as fluent and native and English as working. Inspect each POST to `/workers/me/languages` for the reference ID, proficiency and native flag (201). Reload, update English to advanced, and verify the PATCH uses its worker row ID and version (200). Confirm Arabic remains native. Look for résumé, professional certification and qualification certificate when those types are active. Replace a résumé and verify the next action uses the successor ID from `file_replace`. |
| M02-03 · Cash and bank transfer | Start with `payment_read` returning a null method and version 27. Choose Cash, continue and inspect POST `/workers/me/payment-method` with `{"payment_method":"cash","row_version":27}` (201). Verify Review opens with no bank creation or upload. Revisit Payment, choose Bank transfer, confirm PATCH with version 28 (200), then leave before saving an account. Resume the bank form, save a certificate and account, refresh and check the masked values with `is_current:false` and `review_status:"pending_review"`. Correct only the holder and verify PATCH uses the existing bank ID and row version. Return to method selection and switch back to cash. |
| M02-04 · Final readiness and receipt | For a role with a required questionnaire, leave a required answer empty. On Review follow the issue back to that question, save, then record the outstanding policy and purpose decisions using `read_terms`, `accept_terms` and `record_choice`. Re-read review after each decision. Submit once when editable and ready. Interrupt the response and check progress before retry. Compare the receipt with `submit_replay` and open the saved profile after login. Worker form and policy actions remain pending frontend work. |

## M06 · Profile and role reviews

Use two separate browser sessions. Sign in as the submitted worker and as a reviewer with the matching scope, evidence-read grants, and document and bank review grants. Repeat the approval check with a reviewer who can read a profile but lacks one of the approval grants. Paths below are relative to the API base. Use fixture records for writes.

1. **M06-01 · Queue and profile revisions.** Open Admin → Profile & role reviews → Profile reviews. On page two filter by occupational role and worker name. Check GET `/admin/reviews` includes `scope`, `taxonomy_role_id`, `search`, `limit` and reset `offset=0`. Expect a 200 array as in `queue_filtered`. Open Noura, start the review and request separate corrections for the diploma year and degree specialization. Check each correction has its education row ID and that the request uses the inspected submission ID and request version. Open the worker notification, correct one field, refresh, correct the other and submit through onboarding. Under Changes only expect **2019 → 2020** and **Broadcast media → Broadcast production** on their respective records. Copy an older submission URL, reload, inspect its diploma, then return to latest. A stale decision must prompt a fresh read.
2. **M06-02 · Permissions and legacy evidence.** Open `legacy_profile` with `requires_resubmission:true`. Start if pending. Under Request changes select Profile review and enter an instruction. Compare the POST body with `request_combined_profile`: the correction uses `field_key:"profile"`, `target_record_id:null`, and the reviewer's words. Expect a 200 and the instruction on the worker's case. On a complete profile confirm the restricted reviewer can request changes and cannot approve without both `bank.review` and `document.review`. Check a 403 for unauthorized evidence leaves the case accessible.
3. **M06-03 · Additional role and evidence.** In My Reviews choose Add work role, select Sound Technician, enter 3.5 years and open the questionnaire. Check POST `/workers/me/roles/drafts`, then POST `/workers/me/forms/role/{taxonomy_role_id}/open` (200 array). Enter 18 shows, add a credit, select a saved certificate and upload the stage credit. Check `file_options`, `reuse_certificate` and `upload_show_credit`. Each answer PATCH or multipart upload uses the latest response version. Reload the draft URL and confirm the server restores saved answers and filenames. Explicitly submit the role and follow the returned case ID. Repeat with an empty forms array. On a lost final response inspect My Reviews before retrying.
4. **M06-04 · Notification and role correction.** Open the notification URL `/reviews/{id}` in a fresh worker tab. After sign-in and again after refresh, verify GET `/workers/me/reviews/{id}` (200) shows the venue instruction. Revise the same occupation and reopen its questionnaire without POSTing another role draft. Enter the corrected venue, save and explicitly resubmit. Compare the PATCH with `correct_role_credit` and the final POST with `resubmit_role` (review request version). As reviewer open the prior edition and download the questionnaire file through `/admin/form-responses/{response_id}/files/{document_id}`. Under Changes only confirm the question wording and both venue answers. Verify the older evidence still uses its own response ID. Repeat in Arabic.

## M07 · Event and job publishing

Use disposable event and job records. Sign in as a manager with `job.manage`, a publisher with both `job.manage` and `job.publish`, and a guest in separate sessions. Start at Admin → Events & jobs. Paths are relative to the API base.

1. **M07-01 · Drafts, filters and recovery.** Create the Production Expo and the two jobs from the examples. Verify POST to each directory (201) followed by GET of the saved detail (200). Enable Featured, save and refresh. Select multiple roles and an experience level in the global job directory, open a result, then go back. Verify repeated role parameters, preserved filters and server-filtered results. The guide specifies `experience_level_id`; the checked-in OpenAPI list omits it. In two tabs edit the same draft. Save the first, then the second. After 409 compare the fresh detail with unsaved fields, explicitly keep the intended changes, then save using the fresh revision.
2. **M07-02 · Shift plan, questions and worker preview.** Add two shift groups. Interrupt after the first successful POST and reopen the saved job before retrying. Verify the group occurs once. Edit one date and cancel another. Each write uses the previous job response version. In Application questions attach a required and optional library edition. Reopen the URL after login and confirm GET of that job’s forms. Compare admin detail with GET of its preview (200). Verify the private SAR 550 rate and cancelled night are absent, and visible pay renders for the other job.
3. **M07-03 · Publication.** Confirm publisher controls require the publishing grant. Publish the draft event and check POST to its publish endpoint with the displayed revision (200). Schedule one job, change its release and withdraw it using the returned revision each time. Confirm the job is draft with no release time and the shifts and attachments persist. Try past, deadline-equal and later release times. Publish the other job now and reschedule the first. Verify public results in the guest browser before and after the backend timer runs.
4. **M07-04 · Intake, withdrawal and history.** On a published job pause, close and resume applications. For each PATCH to application-control verify the control, revision, optional reason and the public Apply state. Open status history and paged record changes. Compare reason, time and changed fields with the API. Try cancelling a job with active assignments and verify the conflict leaves it intact. After resolving staffing on the test data, cancel and archive. Check event withdrawal lists affected jobs, public URLs disappear and terminal detail screens permit reading history without editing.

## Approved onboarding changes · 5 December 2026

1. **M02-05 · Review checklist and policy tabs.** On Review, select a checkbox, open each policy link, and confirm its localized content opens in a second browser tab. Return and check that selections persist. On a worker with outstanding terms and profile review consent, confirm submission and inspect the acceptance and consent decision requests. Check the exact document version, purpose revision and previous consent event. Re-read review before final submission. Opening a link alone must never record a decision. Repeat after a stale version or interrupted write.

Chromium preview check passed on 5 December 2026. A policy opened in a second tab and the registration checkbox remained selected. Connected acceptance is pending.

2. **M02-06 · Primary role and questionnaire.** From a saved role in Admin Taxonomy open Role questions and attach a published edition. Save that role in Work & skills. Check that the role preference saves before forms open, then save and reopen answers. Enter optional education and credentials on Work & skills before saving the role. Continue from Role questionnaire to Payment, then go back and verify the answers. Repeat with a role without attachments. In the preview, Data Entry Clerk demonstrates skipping directly to Payment.

Chromium preview passed for both role branches on 5 December 2026. The sampled answer survived returning from work preferences. Data Entry Clerk skipped the questionnaire.

3. **M02-07 · About you.** Select an identity type and enter a number. Confirm there are no identity date or scan fields and the identity request omits both dates. Leave education empty, complete Personal, and check the optional education level under Work & skills. Use residence country, region and city selectors and inspect requests for only the dedicated location endpoints. Health evidence and its upload requirements are independent of the identity fields.

Chromium preview passed on 5 December 2026 for the document number field and absence of identity expiry. The automated save test checks the exact identity request. Full connected worker submission is pending.

4. **M02-08 · Role questionnaire navigation and answers.** Open `/preview/work?role=event_coordinator` and continue to Role questionnaire. In both English and Arabic, check both sections and all nine questions. Continue with required answers blank and verify focus moves to the first missing answer. Enter zero for previous events, choose a task and continue. Go back from Payment and confirm both answers. Repeat with `/preview/work?role=data_entry_clerk` and verify that Payment follows Work & skills in both directions. On the authenticated route, edit a saved answer, check that the PATCH uses the response revision, then reopen the form and verify the edited value.
Chromium passed both preview branches in English and Arabic. A separate authenticated-route replay with API fixtures verified versioned answer saving, Payment navigation and restoration after reopening.

## Preview route isolation

1. Serve a production build. Open `/preview` with API requests blocked and an existing registration session in the browser. Open every directory link, the staff account detail, event detail, worker review and role review. Check that navigation stays under `/preview`, the browser makes zero API requests and the existing session is preserved.
2. Change the preview language. Check both text direction and the live language preference. From Work & skills, check both roles with and without a questionnaire, save answers and use Payment's Back button.
3. Open a draft event under `/preview/admin/events-jobs`, publish it, and look for it in `/preview/events` in the same tab. Open a staff account, change access and check its history. Open a policy link from Review in a new tab and check the URL begins with `/preview/policy/`.
4. Open the live `/admin` URL with an expired session and a 401 refresh response. Check that it leads to sign-in. With authorized API fixtures, check worker questionnaire saves, reviewer evidence, and publishing requests. Repeat connected verification when the test backend is open.

On 6 December 2026, Chromium traversed 47 directory links in the production build with backend requests blocked. The existing registration session survived, and both English and Arabic onboarding journeys passed. Fixture replays verified versioned saves on the live worker route, reviewer evidence and event publication. Connected acceptance remains pending.

### M07 · Experience level in the job directory

Open Job opportunities → Filters → Experience level and select Senior. Check that the list narrows and that removing the selection restores the full list. Repeat inside Jeddah Coast Festival using fresh preview data. One of its two jobs is Senior. For the live directory, select two levels and inspect GET /admin/jobs for repeated experience_level_id parameters and the parent event_id in the event view.

6 December 2026: all six publishing adapter tests passed, including sample filtering, clearing the selection, and serialization of multiple levels with a parent event. Deployed API results remain unverified.

### M02 · Interrupted role questionnaire

1. With worker progress at Payment and a missing required role answer, reopen onboarding. Confirm Role questionnaire opens before Payment. Type an answer, refresh before saving and verify the draft is restored without an answer PATCH.
2. Start a different session and check that the unsaved answer is absent. Enter an answer there, return via Payment, then save. Verify the versioned PATCH, draft removal for the saved form, and access to Payment. For multiple forms, interrupt the second save and reopen to check the first persisted on the server and the second retains its draft.
3. Change the response revision before reopening a local draft. Verify the current server answers take precedence. Also check zero, false, unanswered optional forms, and hidden follow-up questions. Repeat the refresh walkthrough under /preview/questionnaire using sample data.

6 December 2026: Chromium with intercepted worker API responses verified Payment resume, refresh before saving, isolation across sessions, successful save and reopening after a revision change. Connected backend acceptance remains pending.

The two-form failure replay also passed: after a successful first PATCH and a rejected second PATCH, IndexedDB retained only the second draft. Both language previews restored the typed answers after refresh.

## M08 · Public discovery tabs and card status

These checks supersede the earlier All/Open/Closed directory checks. Use the M08 example postings as a guest and as a worker with Sound Technician and Usher saved. The isolated Featured demo starts at `/preview/jobs?tab=featured` with two regular jobs per page.

1. **featured_page_1 through featured_page_3.** Open Featured and advance twice. Each GET to `/jobs` sends `view=all&include_featured=true` with the current page. Expect 200 with three featured postings on each page, two regular cards and six matches overall. Open the overnight crew from page three, inspect the overnight schedule, and use Find Jobs to return to page three. Repeat via Explore events and the event’s jobs list.
2. **guest_without_anchor and worker_roles.** Open Recommended without a browsing role as a guest and then choose Sound Technician. Expect the empty recommendation prompt followed by related roles. A signed-in worker’s `GET /workers/me/browse-roles` should return both active occupations, including a pending additional role. All my roles omits the browse ID. Both list and aggregate menus use worker access. Check that a failed role read offers Retry and signing out restores guest browsing.
3. **closing_soon and expired_link.** Switch to Closing soon. Inspect `GET /jobs?view=closing_soon` for open jobs within 72 hours, ordered by deadline. On other tabs verify Upcoming, Open, Paused and Closed appear at the physical top right of each corresponding card in both languages. Only open intake offers Apply. Open a withdrawn posting with a saved detail URL. Expect a 404 recovery message and working directory link.
4. **menus_after_zero and multi_select.** Select Photographer and Riyadh. Keep both removable chips when the list is empty. Add Jeddah, then Entry level and Experienced. Both GET requests should repeat bare city and experience keys. Expect Gallery photographer. Reload, remove one city, and clear filters. Verify URLs, checkboxes and matching results at each step. Sort, pagination and featured inclusion belong only to the listing request.
5. **eligible_worker and clear_feature.** With a worker session, open Apply on a Sound Technician job, then on a Photographer job. Check the eligibility GET returns the appropriate eligible or missing-role guidance. In a separate authorized staff session pause intake, resume, and clear the featured flag. On worker refresh compare both arrays and the current page against the new response. A matching regular posting may remain after leaving the featured section.

**2026-12-06 verification.** Chromium fixture runs passed for Featured page three and detail return, guest and worker recommendations, Closing soon, repeated city filters with exact role and reload, and top-right badge geometry in English desktop and Arabic mobile. On the main route with intercepted HTTP responses, all four statuses rendered and a 404 detail returned to the Featured tab. Connected-backend session, eligibility and cross-account publishing checks await backend availability.

## M09 · Worker applications and invitations

Use a worker with completed onboarding and the exact advertised occupation, an open dated job with its questionnaire attached, and a pending invitation. For an isolated walkthrough start at `/preview/invitations`. GET requests below require the worker’s access token.

1. **inbox / accept_interest.** Open the invitation from the inbox or its notification link in a fresh tab. Resolve the invitation through successive pages of `GET /workers/me/invitations?page=…&page_size=10` until found. Choose Accept invitation. Check the PATCH sends the invitation’s version and accepted status. The 200 response displays Interest confirmed. The application list must still exclude the unsubmitted draft. In a separate pending invitation try Decline, optionally enter a reason, and inspect the recorded response time. On stale/expired replies refresh the inbox.
2. **open_job / eligible_draft_on_return.** Choose Continue to job. Verify eligibility uses the job ID. Start application opens pinned form editions with a bodyless POST. Choose Yes for overnight availability, fill the required date, choose Crew shuttle, and enter the stop. Save and exit. Close the tab, open the same job and continue. Check each form PATCH used its own response ID, changed answers, and response version. In a second tab change an answer, save, and attempt the first tab’s stale save. Check that the conflict identifies changed questions and permits reviewing or discarding the pending edits.
3. **submit_missing_pickup / submit_job / recover_submission.** Try submitting with a required answer missing. Switch to Own transport, confirm the stop disappears, then submit. Expect one bodyless POST to `/jobs/{job_id}/applications`, HTTP 200, and a worker receipt with the original submission time. Repeat with an optional form blank and with no forms attached. Interrupt a successful submit response and verify the existing record opens on reconciliation. A response ID, job ID and application ID serve different endpoints.
4. **selected_shift_dates / withdraw / another_workers_link.** Open `/applications/{application_id}` after the public job disappears. Inspect confirmed periods in the returned timezone, including overnight end dates. For an awaiting-confirmation application, confirm withdrawal with an optional reason and its current application version. Expect withdrawn in detail and list. Retry Apply from the job to find the same record. Verify that a different signed-in worker cannot view the detail.

## M10 · Applicant review and selection

Use a saved job with three overnight occurrences of one place each. Have separate inviter, reviewer and selector accounts plus a combined staff account. Use a second applicant to test contested capacity. In preview choose Applicants & invitations and the Expo overnight sound crew job; the worker who submits from the preview invitation appears in this queue.

1. **find_candidates / sent_invitations.** As inviter, search by worker name, preferred cities and morning/night. Check repeated bare `city_ids` and `time_periods` on the candidates GET. Invite a worker using their profile ID. Inspect the pending invitation from the sent collection. Verify a duplicate 409 and a lost send response can be checked there before retry.
2. **applicant_queue / submitted_questionnaire / reserve.** As reviewer, filter by status and current approvals, page through records, and open a worker. Inspect the pinned form wording, answer labels and evidence. Open the linked M06 case if authorized. Save a shortlist or reserve decision with current application version, notes, reason, and optional positive reserve priority. Verify the transition in history and unchanged staffing. Reviewer-only inspection must issue no contact, confirmations or staffing requests.
3. **offer_two_nights / staffing_held / another_applicant_full.** As selector, use the reviewer handoff link or work within the combined staff record. Read staffing and contact, then choose two specific nights and propose SAR 550 per shift by phone. Expect updated applicant and two pending places. Check the latest confirmation’s saved pay and periods. Try offering one occupied night to another worker. On conflict verify the latest capacity is displayed. A selector-only session must not call review-only detail, history, forms or options.
4. **declined / revised_offer / accepted_terms / select_noura.** Record decline and verify that the holds release. Propose revised terms, record acceptance and reload. The application should still be awaiting confirmation. Finalize the accepted revision with its current application version and the exact two occurrence IDs. Expect two assigned slots, one distinct worker, and one available night. Check the worker’s own receipt. A missing approval, withdrawn posting, stale version or mismatched dates must not create an assignment.
5. **single_capacity / accept_new_terms_first.** For the single-period opening sound check job, offer the default terms, record acceptance, then revise pay to SAR 125/hour. Both proposal and selection omit occurrence IDs. Verify the amended pay requires another acceptance. A selector reconciling an uncertain finalization needs an authoritative applicant read from a reviewer.

**2026-12-06 verification.** Local Chromium exercised invitation acceptance, a conditional questionnaire saved across closing the tab, explicit submission, review of the submitted answers, proposal and acceptance of two overnight shifts, finalization, and confirmed dates on the worker receipt. Separate main-route HTTP-fixture runs verified the inviter, reviewer, and selector request boundaries. Automated contract and preview-state tests cover paging to an older invitation, row versions, withdrawal payloads, date holds and releases, competing proposals and revised single-period pay. Connected-backend and Codespaces verification remain pending while the test backend is closed.

## M11 · Assignments and event operations

Use two separate browser sessions, one for the selected worker and one for Operations with `assignment.manage`. Also prepare staff with `application.select` for confirmation recovery, `application.review` for applicant review, `job.manage` for cancelling an occurrence and `job.publish` for cancelling an entire job. Repeat permission checks with each additional grant removed. Use a disposable event in Asia/Riyadh with one sound technician required on each of three overnight shifts. Select Noura for Wednesday and Thursday through M10. Keep Friday open. Use a separate copy for each destructive branch and an independent event for the provisional offer case. Record actual versions from fresh reads.

The [M11 request and response examples](verification/M11_API_EXAMPLES.json) include the method, path, request body, response status and response body for each named checkpoint. IDs in those exchanges are illustrative. Match them in Network while checking that the interface shows the translated names, dates and locations in English and Arabic.

1. **upcoming / event_roster.** Open My assignments at `/assignments`. Inspect the assignments GET with upcoming=true, page=1 and page_size=10. Expand Noura’s booking. Verify Hall B, Gate 3 and the two periods, including the following day's 03:00 end in Riyadh time. Switch to All confirmed work and verify upcoming=false. Check a shift already underway, a past assignment, a single-period booking with no shift name and a booking with no venue directions. Open Assignments & rosters as Operations, select the event and inspect the roster GET. Expect one distinct confirmed worker across two assigned places and one vacancy. Check that provisional members and approval flags are distinguishable.
2. **propose_10 / record_declined / after_decline.** Open Propose change for Noura. Deselect Wednesday, keep Thursday and add Friday. Choose phone and submit. Check the revision POST contains the current member version and Thursday and Friday only. Leaving pay unchanged omits the negotiated pay override. Check Friday remains available pending acceptance. Record a decline with a reason and inspect the PATCH against this proposal. Reload both sessions. Wednesday and Thursday must remain assigned.
3. **propose_11 / resume_confirmation / record_accepted / after_accept.** Propose Thursday and Friday again. Close and reopen the staff tab. With confirmation access, inspect the application's confirmations GET and compare the exact dates and pay to the terms agreed with the worker. Record acceptance and inspect the PATCH. Verify Wednesday reopens and the worker now sees Thursday and Friday. Repeat with pay-only changes on a dated job and a single-period booking. Check that the request carries all retained dates or an empty set respectively. In a separate run fill Friday with another worker before accepting. Verify conflict recovery retains the original dates. With only assignment.manage, verify the operator can use a known receipt and receives recovery guidance if it is lost.
4. **release_one_date / remaining_date / alternate_release_all.** Release Thursday with a reason. Inspect the release POST, including the member version and Thursday occurrence. Verify Friday is retained, Thursday becomes available, and the worker sees a dated notice. From reserve applicants, offer the vacancy to another worker and complete M10 confirmation and selection. Check roster counts after selection. On a fresh booking release the whole assignment. Verify the occurrence field is omitted, the worker leaves confirmed work and the assignment history remains accessible.
5. **provisional_roster_before / release_provisional_friday / provisional_roster_after / provisional_applicant_after.** Start the independent event with Noura confirmed on Wednesday and Omar held for Thursday and Friday. Release Omar from Friday. Before committing, verify the impact explains that all his provisional holds will be released. Inspect the release receipt, then refresh coverage. Expect one assigned, zero pending and two available. Open Omar’s applicant record as an authorized reviewer and check the application returned to review. Both shifts can still run.
6. **review_impact / impact_changed / cancel_job / alternate_cancel_night.** Review a staffed job cancellation in one staff session. In a second session change an affected assignment before the first staff member confirms. Verify the first POST receives 409, refresh the impact, compare the revised names and dates, and confirm again. The body uses the job version, reason and one entry per impacted assignment with its member version. Expect 204 with an empty body. Refresh the roster and job publication status. For a lost response, inspect current status before retrying. In a fresh event cancel one occurrence while the worker needs reapproval. Verify other confirmed dates survive and the notice refers to the affected date. Verify permission visibility independently for shift and whole-job cancellation. Cancelling the last scheduled occurrence should close intake.
7. **worker_updates / cancelled_schedule / assignment_history.** Open Assignment updates and verify the paginated GET, localized titles, messages and timestamps. Open a notice for a booking beyond the first page. Fully cancelled work should show its notice even after disappearing from the confirmed schedule. Inspect staff history after the last release or cancellation. Verify ordering, actor, decision, reason and affected date when provided. Compare both languages, including directions, timestamps and overnight dates.

For unrestricted UI verification use `/preview/admin/assignments`, `/preview/assignments` and `/preview/assignments/updates` in the same browser context. For connected verification record the frontend and backend revisions, grants, locale, results and sanitized request IDs. Reset disposable backend fixtures between alternate paths.

## M12 · Private worker assessments

1. **still_working / layla_assesses / sami_assesses.** In Admin → Assignments, open a roster and follow Worker assessments from a confirmed worker. Check that both overnight periods appear with their timezone. Before the final period ends, submit scores and confirm a 409 retains the draft. After it ends, submit as two different supervisors with rating.write. Each POST to `/admin/assignments/{assignment_id}/ratings` sends numeric scores such as `{"performance_score":4,"behaviour_score":5}`. Expect 201 and a distinct rating for each assessor.
2. **latest_assessments / empty_worker / unknown_worker.** From an applicant detail, open Prior assessments with rating.read. Inspect the profile-specific GET to `/admin/workers/{worker_id}/ratings`, its pagination, periods, scores, author and original rating time. Go back and check the applicant and queue position. Check a worker with no records, an unavailable worker and a restricted session separately.
3. **correct_performance / stale_second_tab / audit_changes.** Open the same assessment in two tabs as its author. Change a score in the first. In the second clear the remark and save. Check PATCH to `/admin/ratings/{rating_id}` with the old row_version receives 409. Compare the reloaded record, confirm the intended edit, then inspect the chronological GET history. An explicit null clears the remark. Another writer cannot edit it. With a write-only session, save from a roster and edit the returned record. Verify the browser makes no private history reads.
4. **duplicate_after_timeout.** Interrupt the response after a successful create. Restore connectivity and reopen the worker assessments. Match the assignment and assessor before making another submission. Sign out and check a worker session cannot open private assessments.

## M13 · External payments

1. **search_workers / worker_work / record_transfer.** With payment.read and payment.record, open Payment records → Record external payment. Find the recipient by name. Inspect their work and select the Thursday night allocation. Change workers and confirm the work selection clears. With bank.read, open bank details and check review status. Repeat without bank.read and verify there is no bank request. Choose the actual method, date and currency. Review and save SAR 650.00. Confirm POST `/admin/finance/payments` sends amount as a decimal string, a calendar date and the selected assignment_shift_id. Expect 201. Repeat for a worker-only payment and verify all work identifiers are omitted.
2. **resume_detail / historical_preview.** Reopen the saved payment, upload a PDF under its current revision, and inspect the multipart file field and 201 response. Reload and download or preview from the same revision. Try a file exceeding 921600 bytes and an invalid file. Verify the payment remains saved. If upload confirmation is lost, inspect the current revision and existing filenames before retrying.
3. **correct_amount / stale_correction / void_duplicate.** Open the entry in two tabs. Correct SAR 650.00 to SAR 625.00 with a reason. Confirm the POST revisions payload includes all financial values and the original current_revision_id. The old receipt belongs to revision one. Try saving from tab two. Expect 409 and a fresh detail read. With payment.void, check recipient, work, amount and reference, enter a reason and confirm. Reopen the voided record and its historical PDF. Confirm write and upload actions disappear.
4. **ledger_page_1 / ledger_page_2 / export_csv.** Filter by worker, job, payment dates, method, currency and status. Use two rows per page. Compare both pages and verify currency totals cover the whole selection and exclude voided entries. Export CSV and XLSX with payment.export. Inspect GET `/admin/finance/payments/export` for matching filters, format and omitted pagination. Verify Payments and Totals. Read-only Finance can inspect revisions and download receipts. Recording, voiding and exporting require their respective permissions.
5. **Create recovery.** Interrupt a create response after Save. Inspect the ledger for the same worker and payment date. Compare candidate details including reference, amount, work and method. Confirm that the client sends no automatic second POST.

### M12 and M13 verification record · 7 December 2026

Chromium preview on the implementation based on 40c9eb4 passed roster → assessment creation → owner correction → change history and English/Arabic rendering. Finance passed recipient and authorized bank lookup, Thursday shift selection, create, receipt upload and reopen, payment correction, void, CSV and XLSX downloads. Automated tests cover numeric amounts, rating request paths, owner/version checks, revision-scoped downloads, historical evidence and totals after void. Live multi-account, server validation and interruption cases await a test backend session.

Fixture-backed Chromium sessions on the authenticated Admin routes also verified payment.read alone, rating.read alone and rating.write alone. The read-only Finance session could reopen a receipt without bank, export or currency requests. The read-only assessor could view history. The write-only assessor made no rating reads. All 256 automated tests passed.

### M04 · Occupational role details layout

1. Open Taxonomy → Occupational roles in English and select a named role. Confirm the breadcrumb, heading and Back to Roles control, followed by the role name, profile code and current status. Compare the description, category/subcategory, shift and guidance with the selected record.
2. Expand and collapse Role Attributes by keyboard. Confirm skills distinguish core and additional values, chips wrap for long names, and missing terms display a dash. Switch to Arabic and check translated values, alternative names and the direction of navigation arrows.
3. With management access open Edit, dismiss it, and open Remove from More actions. Dismiss without saving. Verify read-only access hides both management actions. Open a role from a subcategory and use Back to Roles to return to that branch.
4. Repeat at a narrow width. Check that guidance and attribute rows stack, the right panel scrolls to Role questions for authorized staff, and the sidebar retains its existing navigation.

**2026-12-07 preview run.** Chromium opened AV Technician (P001) from the occupational roles list in English at 1300px, Arabic at 1100px and English at 425px. The role header and localized status rendered, the attributes panel toggled by mouse and keyboard, Escape dismissed More actions, and Back to Roles restored the list. All three layouts fit the viewport horizontally.

**2026-12-07 badge and card spacing check.** On AV Technician, compare badges on each line in Role Attributes, including the Core and Additional skill labels. Check that adjacent badges align at both edges. Collapse and reopen Role Attributes and compare the space before Role questions with the gap between the other detail cards. Chromium verified equal badge heights per line, zero inherited badge margins and matching card gaps in English (1300px and 425px) and Arabic (1100px).

## M14 · Reporting and exports

1. Open Admin → Reports with operational_report.read. Open the event and job scopes from their respective detail pages. Compare GET `/admin/reports/operations` and its export request for identical scope. Select a job with a worker assigned on two dates. Verify the summary counts one person and both assigned slots. Inspect job and shift rows, timezone and empty scopes. Download CSV and XLSX with export permission and compare their totals with the screen.
2. Switch to Finance, filter the ledger by currency, dates and status, and change page. Confirm totals cover all matching pages and omit voided amounts. Download with payment.export and compare the filters on GET `/admin/finance/payments/export`. Repeat with read-only accounts and verify export controls and requests are permission-scoped.

## Notifications, policy evidence and privacy

1. Open a worker’s notifications, page through results, mark one unread item and follow its destination. Check PATCH `/workers/me/notifications/{id}/read` has no body. Reopen the inbox and verify read state. Check a cancelled assignment link and an unavailable destination.
2. Create a bilingual policy draft, save both translations, publish it and read the effective edition from the public catalogue. Create a revision and check catalogue titles stay fixed after publication. Schedule a future edition and check the effective version before and after its start time. Use a separate publish-only account to open the publisher handoff.
3. Open the worker policy page and accept the displayed version. Decline an optional purpose, grant it and withdraw it. Reopen history after a newer edition is published and check the wording and locale for each recorded decision. Open registration policy links in a new tab. Verify the registration draft and checkboxes in the original tab.
4. Submit a privacy request, reopen it by reference and inspect it as authorized staff. Assign a reviewer, confirm identity, extend the deadline, add an internal note and resolve with a worker-facing explanation. Check that the worker can see the explanation and status history and that internal actions stay private. Cancel a separate open request. Open a case in two tabs and attempt an update with an older row_version. Expect a 409, review the refreshed case and retry only the intended action.
5. Edit a retention rule, locate a target and place and release a hold with a reason. Repeat using an account with payment.read alone. Direct entry to the privacy case directory should be refused without issuing private reads. Verify backend enforcement of unauthorized requests with a restricted live account.

### Verification record · 7 December 2026

Chromium preview checks passed for inbox navigation, worker policy decisions and history, bilingual authoring and publication, privacy case submission and resolution, staff-note privacy, rule edits, hold release and scoped XLSX download. Reports switched between Operations and Finance and rendered in Arabic. Fixture-backed authenticated sessions verified operations-only, publisher-only, consent-history-only and unauthorized Finance access paths. The production build and 261 automated tests passed. Backend persistence, permission enforcement, scheduled transitions and multi-session conflicts still need a live test session.

### Admin sidebar visibility for governance pages

Open the Admin panel with all governance permissions. In English and Arabic, inspect the sidebar and confirm that Policies, Privacy cases, Retention rules and Record holds are absent. Open each corresponding direct route with the same account and check that its screen loads. Repeat with an account lacking the relevant permission and verify that direct navigation is denied.

### M08 · Jobs toolbar ordering

Open `/jobs` and `/preview/jobs` in English and Arabic. Switch between All jobs, Recommended, Closing soon and Featured. Verify the ordering dropdown is absent on each tab, Closing soon shows its deadline ordering, and Explore events remains accessible. Opening the directory without a sort parameter uses the default order.

Chromium preview verified all four tabs in English on 7 December 2026. The ordering menu was absent and Explore events was visible on each tab.

### M08 · Public event directory and event detail redesign

1. Open /preview/events and /events. Check a six-card page, opening counts, dates and venues. Submit a name search; apply an event type and city together, then clear them. Select a start month, change sort and move between pages. Verify filtering and sorting operate on the full search result, and returning from event details restores the originating URL. Counts on visible cards come from the event-scoped jobs collection.
2. Open Desert Craft Festival. Switch between Jobs, Event Details and Location. Check description and dates against the selected event, localize both languages, and reload each tab directly. On Location verify the venue-name/city search sent to the map; test interactive map rendering in a network that permits the map provider. The public event contract supplies no precise pin, external event site, directions or attachments.
3. On Jobs, search for an unmatched title and clear filters. Filter the event's roles, categories, schedule, pay basis and intake status. Open a job and follow its existing application gate. A shift-based job without a single start time can show the labelled event date range. Verify source context on return from the job. On a mobile viewport check stacked cards, tab keyboard access and Arabic layout without page overflow.

**Event detail response checkpoint.** Preview fixture from `src/development/fixtures/discovery.json`. GET `/api/v1/events/bd9be8d5-9bf7-41b2-9f0a-000000000041` → 200. The directory uses the same record shape in `items` with pagination. For the Jobs tab GET `/api/v1/jobs` with the selected event_id.

```json
{
  "id": "bd9be8d5-9bf7-41b2-9f0a-000000000041",
  "name_en": "Jeddah Arts Fair",
  "name_ar": "معرض جدة للفنون",
  "event_code": "EV-bd9be8d59bf741b29f0a000000000041",
  "industry": {
    "id": "bd9be8d5-9bf7-41b2-9f0a-000000000042",
    "name_en": "Arts and culture",
    "name_ar": "الفنون والثقافة"
  },
  "event_type": {
    "id": "71bb5603-ea80-4be9-81dd-000000000005",
    "name_en": "Exhibition",
    "name_ar": "معرض"
  },
  "country": {
    "id": "53fe9f0a-31f2-46d3-b473-000000000001",
    "name_en": "Saudi Arabia",
    "name_ar": "المملكة العربية السعودية"
  },
  "region": {
    "id": "bd9be8d5-9bf7-41b2-9f0a-000000000036",
    "name_en": "Makkah Region",
    "name_ar": "منطقة مكة المكرمة"
  },
  "city": {
    "id": "bd9be8d5-9bf7-41b2-9f0a-000000000035",
    "name_en": "Jeddah",
    "name_ar": "جدة"
  },
  "venue_name_en": "Jeddah Art Promenade",
  "venue_name_ar": "ممشى جدة الفني",
  "timezone": "Asia/Riyadh",
  "starts_on": "2027-01-21",
  "ends_on": "2027-01-23",
  "description_en": "A public exhibition of local art and photography.",
  "description_ar": "معرض عام للفنون المحلية والتصوير."
}
```

**Preview verification.** Chromium exercised English at 1440px and Arabic at 390px: directory entry, card navigation, About and Location tabs, map frame, Jobs tab, and return to directory. English checks also covered search, empty job results, event type filtering, clear and alphabetical sort. Connected API and third-party map tile delivery still require live verification.

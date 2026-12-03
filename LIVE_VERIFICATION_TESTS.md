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

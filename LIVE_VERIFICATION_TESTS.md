# Live verification test plan

This document is the running manual verification record for the Matloob frontend and its connected backend. Keep the full detail in this file. Add new tests, observations, request IDs, and fixes here after each verification response. Do not replace older test steps with a shortened summary.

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

## Future additions

Add every newly discovered backend response, browser observation, test account state, route, request sequence, and regression check here. Keep the original steps intact so this file remains the complete testing reference for the finished UI.

# Matloob frontend

React, Vite and strict TypeScript. Existing onboarding and supported authentication pages use the FastAPI backend. Backend source is unchanged.

## Run

```sh
npm install
npm run dev
```

### Browse in Codespaces

Run `npm ci` and `npm run dev -- --host 0.0.0.0`, then open forwarded port **5173** from the Codespaces Ports panel. Open **All pages** in the `/jobs` header to browse onboarding, OAuth, jobs, and Admin from the development server. The development previews at `/preview/jobs-signed-out` and `/preview/jobs-signed-in` show both header states without credentials. Sample onboarding and profile screens are available at `/preview/personal` and `/preview/profile`.

For Google and Apple, set `VITE_API_BASE_URL` to the browser-accessible API base (including `/api/v1`). Configure the provider credentials and provider callbacks on the backend. Set the backend’s frontend return URL to `/oauth/callback` on the frontend origin. The browser must be able to send the API’s HttpOnly exchange and refresh cookies. The callback accepts the one-time `code` in the query or fragment.

Open http://127.0.0.1:5173. `/language` selects `preferred_locale` (`en`/`ar`); `/register` handles account creation and inline verification. `/login`, `/phone-login`, `/forgot-password` and `/change-password` use the corresponding backend contracts. `/start` restores an access session and follows server progress.

The four profile forms are `/onboarding/personal`, `/onboarding/work`, `/onboarding/payment` and `/onboarding/review`. Saved data comes from GET endpoints; new and edited records use POST/PATCH with current versions. Work & skills has one combined save action. Submitted users view `/status` and `/profile`; editing is locked by server state.

Copy `.env.example` to `.env.local` for another checkout. Set `VITE_API_BASE_URL` and the backend's public password-length policy. Keep frontend/API hosts consistent (`127.0.0.1` locally) for credentialed cookies. Never put secrets in `VITE_*` settings. The preferred locale and unexpired verification-only registration token survive same-tab reloads. After verification, access tokens live in memory and the API restores the session using its HttpOnly refresh cookie. Passwords and OTPs stay in memory. Unsaved onboarding fields and files use IndexedDB scoped to the authenticated account and session. Saving the step or signing out clears its draft.

For a Codespaces preview, the frontend and API can share the forwarded frontend origin. Set `VITE_API_BASE_URL=/api/v1` and `MATLOOB_API_PROXY_TARGET` to the backend origin reachable **from the Codespace**, then restart Vite. For example, `http://127.0.0.1:8000` works when the API runs inside that Codespace. This lets the browser send the refresh cookie on reload. A backend running on your laptop needs a URL reachable from the Codespace to use this proxy.

## Verification

```sh
npm test
npm run check
npm run build
```

70 automated tests pass. Default tests use isolated transport adapters and never create backend records. Opt-in local smoke checks also exercised real CRUD, uploads, authentication, bank details, review/submission and submitted profile reads with synthetic data. The app has no fake API server. Development preview modules are excluded from production routes.

## Remaining dependencies

Registration SMS delivery/resend and Google/Apple sign-in lack provider/contracts. Recovery is integrated using the approved combined code/password form; successful reset using an actual emailed code still needs acceptance testing. Approved legal content/consent auditing and post-approval application/status contracts remain outstanding. Do not treat passing tests as authorization to deploy.

See [API_INTEGRATION_PLAN.md](API_INTEGRATION_PLAN.md), **sections 19–20**, for current contracts, implementation details, acceptance evidence and limitations. Earlier sections retain the historical integration decisions.

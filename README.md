# Matloob frontend

React, Vite and strict TypeScript. Existing onboarding and supported authentication pages use the FastAPI backend. Backend source is unchanged.

## Run

```sh
npm install
npm run dev
```

### Browse in Codespaces

Run `npm ci` and `npm run dev -- --host 0.0.0.0`, then open forwarded port **5173** from the Codespaces Ports panel. Development starts in guest preview mode. Use **Explore onboarding** or **My profile** on the jobs page to open the sample screens. Preview forms stay in the current browser session in memory and do not send API requests.

Set `VITE_GUEST_PREVIEW=false` in `.env.local` and restart Vite to test live authentication and onboarding. Production builds always use the live API routes.

Open http://127.0.0.1:5173. `/language` selects `preferred_locale` (`en`/`ar`); `/register` handles account creation and inline verification. `/login`, `/phone-login`, `/forgot-password` and `/change-password` use the corresponding backend contracts. `/start` restores an access session and follows server progress.

The four profile forms are `/onboarding/personal`, `/onboarding/work`, `/onboarding/payment` and `/onboarding/review`. Saved data comes from GET endpoints; new and edited records use POST/PATCH with current versions. Work & skills has one combined save action. Submitted users view `/status` and `/profile`; editing is locked by server state.

Copy `.env.example` to `.env.local` for another checkout. Set `VITE_API_BASE_URL` and the backend's public password-length policy. Keep frontend/API hosts consistent (`127.0.0.1` locally) for credentialed cookies. Never put secrets in `VITE_*` settings. Tokens, passwords, OTPs and profile drafts stay in memory; only appearance and locale preferences persist.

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

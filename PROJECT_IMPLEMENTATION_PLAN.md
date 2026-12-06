# Matloob frontend implementation plan

This is the central working document for the Matloob frontend. It translates the approved product scenarios and the frontend API integration guide into a guide to changes across screens, API adapters, and shared components.

The source documents remain authoritative for detailed scenarios and endpoint contracts:

- [Approved frontend scenarios](FRONTEND_FEATURE_SCENARIOS.md) describes user journeys, business decisions, permissions, and outcomes.
- [Frontend API integration guide](FRONTEND_API_INTEGRATION_GUIDE.md) describes request and response contracts, authentication, revisions, errors, pagination, uploads, and endpoint-specific rules.
- `openapi.json` is the generated API schema. Check it when a contract appears to differ from either guide.

This document is a coordination layer. It records module scope, dependencies, implementation status, and the definition of done. It does not replace the source documents.

## How to maintain this document

Every implementation commit must update the relevant module entry when the change affects scope, status, routes, API coverage, dependencies, or an open decision. A commit that changes only copy, styling, or tests may update the module's progress note when that clarifies the current state.

Before editing a module:

1. Pull the latest `main` and inspect the module entry here.
2. Read the matching scenario section and API guide section.
3. Confirm the endpoint shape in `openapi.json` if the guides and existing code disagree.
4. Preserve the shared session, request, error, revision, locale, and upload conventions below.
5. Run the relevant tests and a production build.

After editing a module:

1. Update this document with what is complete, what remains, and any new backend or design dependency.
2. Record unresolved contract questions instead of guessing silently.
3. Commit the implementation and documentation together when both changed.
4. Push the commit to `main` according to the repository workflow.

Statuses used below are deliberately conservative:

- **Foundation present** means the repository has a working implementation or preview, but the complete live API journey may still need verification.
- **Shell present** means navigation or a planned placeholder exists without the complete workflow.
- **Planned** means the module is described and bounded but implementation has not started.
- **Blocked** means implementation depends on a backend contract, permission, asset, or product decision that is not available yet.

## Product model and non-negotiable rules

### Actors

- A visitor can choose a language and browse published public opportunities without an account.
- A worker creates an account, verifies contacts, completes a profile, applies for work, responds to invitations, and views assignments, messages, and personal history.
- A Super Admin provisions staff and can perform the business actions allowed by its permissions.
- Profile Review Admins review worker profiles and evidence.
- Operations Admins manage events, jobs, applications, selection, rosters, and assignment changes according to their permissions.
- Finance users record and report external payments according to finance permissions.
- Policy and Compliance users manage the actions granted to their assigned role.
- The internal Developer role is an implementation role. It remains hidden from user-facing role selectors and navigation.

### State and decision boundaries

- A published event and a published job are required for public discovery. The job's application window independently controls whether a worker may apply. A published job remains visible when intake is paused or closed.
- Applying and final selection are different actions. A worker can apply with a completed profile and the exact advertised role even while profile or role approval is pending or corrections are requested. Final selection requires current approval of both, accepted proposed terms, and available capacity.
- Accepting an invitation records interest. It does not create an application and does not finalize a booking.
- A booking is date-specific. A worker booked for Friday and Sunday occupies one place on each date while counting as one person for event-level totals. Applicant lists, rosters, revisions, cancellations, payments, and reports must preserve this distinction.
- A worker's profile decision and each additional role decision have separate review lifecycles. The initial registration profile and its first role are reviewed together.
- A saved draft is not a submitted revision. Save operations update the current draft. Submission creates the reviewable revision.
- A role viewed for discovery does not modify the worker's active profile roles. Exact-role filtering and role-based ranking are separate interactions.

### Shared frontend behavior

- Arabic is the default locale. Language selection is available before registration and remains changeable after sign-in.
- Keep access tokens in memory. During contact verification alone, retain the restricted registration token until its expiry in tab session storage so a reload can resume verification. The refresh token stays in the backend-issued HttpOnly cookie. Never put tokens, passwords, OTPs, or personal drafts in URLs or logs.
- Send browser credentials on API calls so the HttpOnly refresh cookie works. Use one browser/API host consistently, either `localhost` or `127.0.0.1`.
- Restore progress from `GET /onboarding/me` after login, token exchange, refresh, and page reload. Local UI state cannot determine the current server step.
- Use the latest `row_version` for mutable records. A 409 conflict requires reloading the current record and showing the user what changed before retrying.
- Treat 401 as a session problem and refresh an access session once through the shared client. Do not retry mutations automatically.
- Treat field validation, permission, conflict, missing-record, rate-limit, and network errors as distinct user-facing states. Preserve entered draft values when a save fails.
- Use paginated responses as paginated data. Do not infer capacity, totals, or report amounts from the first page.
- Use server-provided localized labels and status values where available. Keep English and Arabic display values together when creating or editing records.
- Display uploads using the backend's allowed MIME types and size limits. Preview files in a modal where the file type permits it, and keep private evidence behind the relevant permission.

## Module map

The module IDs are stable planning identifiers. Each module can be implemented independently once its dependencies are met.

| ID | Module | Scenario area | Current state | Scope and dependencies |
| --- | --- | --- | --- | --- |
| M01 | Worker account and access | Foundation | Foundation present | Auth UI, session store, locale. Depends on `/auth` contracts and provider configuration for OAuth. |
| M02 | Worker onboarding and profile | Foundation | Foundation present | Onboarding, profile, documents, payment UI. Depends on M01 and reference data. |
| M03 | Staff access and permissions | Phase 1 | Frontend implemented · live acceptance pending | Admin dashboard, staff and worker account management. Depends on authenticated Admin session and permission-aware navigation. |
| M04 | Taxonomy | Phase 1 | Frontend complete · live acceptance pending | Admin taxonomy browser/editor. Depends on M03 and taxonomy lookups. |
| M05 | Master data | Phase 2 | Implemented · live acceptance pending | Seven Admin master-data directories. Depends on M03 and seeded reference-data behavior. Locations are read-only lookup data and are outside this Admin module. |
| M06 | Profile and role reviews | Phase 3 | Frontend implemented · live acceptance pending | Admin review queue, evidence, comparison, decisions. Depends on M02, M03, and review revision contracts. |
| M07 | Event and job publishing | Phase 4 | Implemented; connected acceptance pending | Drafts, shifts, worker preview, publication, application intake and audit. |
| M08 | Public opportunity discovery | Phase 4 | Implemented | Live public jobs, events, role-ranked browsing and worker eligibility. |
| M09 | Worker applications and invitations | Phase 5 | Implemented | Worker apply, invitations, tracking, withdrawal. Depends on M02, M06, M07, M08, and forms. |
| M10 | Applicant review and selection | Phase 5 | Implemented | Admin applicant review, proposals, confirmation, selection. Depends on M06, M07, and capacity-aware assignment contracts. |
| M11 | Assignments and event operations | Phase 6 | Frontend implemented · live acceptance pending | Worker schedule, event roster, revisions, releases, cancellations. Depends on M10 and dated occurrence rules. |
| M12 | Private worker assessments | Phase 7 | Implemented · live verification pending | Roster assessment entry, applicant history, owner corrections and private audit. |
| M13 | External payment records | Phase 7 | Implemented · live verification pending | Filtered ledger, worker and work selection, revision receipts, corrections, voids and exports. |
| M14 | Reporting and exports | Phase 7 | Implemented · live verification pending | Operations and Finance reports, scoped totals and permission-controlled CSV/XLSX downloads. |
| M15 | Dynamic forms and reusable questions | Phase 8 | Admin authoring implemented in guest preview | Form builder, versions, rules, worker renderer, reviewer views. Depends on M04, M07, M09, and form contracts. |

## Module specifications

### M01 · Worker account and access

**Purpose.** Let a visitor select a language, register, verify contact details, sign in, recover access, connect a provider, resume a pending account, and reach the correct saved destination.

**User and staff journeys.**

- Account and onboarding pages place copyright and help at opposite ends of the page footer. The ribbon spans the content and footer, with a translucent fade behind the footer text. Single-card account screens center the form between the header and footer when space allows.
- First visits to any route show the splash and language choice before opening the original URL. The tab retains preferred_locale. Registration sets the locale cookie and updates the account with its bearer before requesting the verification email.
- Email/password registration creates a pending account and a tab-scoped registration session.
- Email and phone verification support correction and resend cooldowns. A sent email is not treated as verified until the code is accepted.
- Google and Apple use browser authorization and a one-time callback-code exchange. A verified provider email satisfies email verification, but the worker still verifies a phone and completes onboarding.
- Login can return a registration session or an access session. The next destination comes from server progress and `must_change_password`.
- Phone-code login, password recovery, password change, sign-out, refresh, and session restoration have explicit loading, success, expired, rate-limit, and failure states.

**Primary API surface.** `GET/PATCH /auth/preferred-locale`, `POST /auth/register`, `POST /auth/login`, `POST /auth/registration/contacts`, `PATCH /auth/registration/contacts`, email and phone OTP endpoints, `POST /auth/registration/exchange`, OAuth authorize/callback/exchange/link endpoints, `GET /auth/me`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/password/forgot`, `POST /auth/password/reset`, and `POST /auth/change-password`.

**Definition of done.** A refreshed browser returns to the server-selected screen. A pending registration survives same-tab reloads until its restricted token expires. Only the backend can renew the session using its HttpOnly refresh cookie. OAuth cancellation and missing-email cases are recoverable. Provider buttons report backend unavailability without pretending to authenticate. Protected routes and Admin routes enforce the session and permission returned by the backend.

**Current repository coverage.** `src/features/auth`, `src/api/login.api.ts`, `src/api/auth.api.ts`, `src/stores/session.ts`, and both frontend OAuth callback paths are present. Password, phone-code and provider sign-in share account routing. The worker resumes at the saved onboarding step and can verify a previously requested phone code during the resend cooldown. Account entry restores the saved language and checks for outstanding policy documents. Live provider completion still requires backend credentials and callback configuration.

### M02 · Worker onboarding and profile

**Purpose.** Collect the profile data and evidence needed for review, allow workers to resume and correct it, and show the resulting profile state.

**Sections.** Personal details, identity, health declaration, first role and work preferences, education, languages, certifications and documents, payment preference, review, submission, confirmation, and My Profile.

**Important behavior.**

- Date of birth must reject dates that make the worker younger than 18. Use the project date format and a simple inline date picker.
- Identity numbers remain editable inputs on return. The worker identity contract returns `document_number_masked` for display. Registration can populate the editable field when the worker endpoint explicitly supplies the full number. Masked values are never submitted as replacements.
- Identity, health, education, language, certification, and bank evidence retain their row versions and file associations.
- Disability and chronic-condition reports are separate documents. If a required health type is missing from the initial catalogue, registration searches the authenticated worker endpoint `GET /documents/types?search=chronic` or `?search=disability` when the relevant answer is Yes. Registration resolves the report from this worker catalogue and uses its returned ID, allowed formats, size limit and expiry rules through upload and save. Bank transfer requires a bank, account holder details, IBAN, and the IBAN certificate. Cash does not.
- Education level is optional and belongs beside credentials in Work & skills. Preserve all previously saved records. The Work editor supports multiple languages and their native-language flags.
- Submission is one complete profile review. Corrections allow any editable profile field to be updated before resubmission.
- Files are listed with a preview action that opens a modal. Keep the upload area aligned with the surrounding fields.

**Primary API surface.** `GET /onboarding/me`, worker personal/identity/health endpoints, taxonomy and reference-data lookups, education/language endpoints, document upload/download/preview/delete actions, bank/payment endpoints, `GET /onboarding/me/review`, and `POST /onboarding/me/submit`.

**Definition of done.** A worker can leave and return on another device, see the server's current step, update a saved record without losing unrelated fields, preview private files, submit only when required evidence is present, and understand correction instructions in the selected language.

**Current repository coverage.** Preferred cities and work times are saved with the versioned work-preferences API. Unsaved personal, skills, role questionnaire, payment and review inputs are scoped to the authenticated session and cleared on successful save. The onboarding flow, profile preview/live profile, date picker, file preview modal, and responsive shell are present. Live backend validation and full evidence journeys require integration testing.

**M02 contract review (December 2026).** Payment reads the saved method and version, creates the first choice, and patches subsequent changes. Cash continues to review after the progress check. Transfer resumes the bank editor, including a sole account awaiting review. The live bank picker already uses the reference catalogue. Personal reads applicable identity types and collects the document number. Current resume routing supports all four documented step codes.

**Approved onboarding flow (5 December 2026).** About you collects the identity type and document number and existing health declarations. Work & skills saves the primary role, work preferences, optional education and credentials together. Roles with attached forms then open a separate Role questionnaire step before Payment. Each form uses the Admin form preview layout and restores saved answers. Unsaved edits survive refresh within the same worker session and response revision. Payment and Review check saved questionnaire answers before opening and return the worker to missing required answers. Roles without forms continue directly to Payment. Review keeps the submission checklist and opens each policy in a separate tab. Confirmation records applicable policy versions and profile review consent before checking server readiness. Use the dedicated country, region and city lookups throughout the application. The combined location search endpoint is excluded. Connected acceptance is pending for role saves, partial policy writes, transfer interruptions and submission.

### M03 · Staff access and permissions

Admin Overview and planned Admin sections use the standard content-panel margin and padding around their banners.

**Purpose.** Give the Super Admin a safe way to provision business Admin accounts and make every Admin workflow follow effective permissions.

**Rules.** Only a Super Admin can create an Admin, including another Super Admin. The form asks for email, initial password, and business roles. It asks for no worker name and creates no worker profile. Hide the internal Developer role. Staff can change their password after sign-in.

**Primary API surface.** Staff and worker directories, detail, access changes, access history, staff role lookup and replacement, staff provisioning, and the admin dashboard, plus `/auth/me`, refresh, logout, and change-password.

**Definition of done.** Navigation hides actions the current user cannot perform, direct URL access still receives backend permission errors, validation is field-specific, duplicate email and stale session states are clear, and the created role is shown with its localized name.

**Current repository coverage.** Staff access supports multi-role creation and replacement, status and role filters, versioned access changes, and paginated history. Worker accounts supports name or email search, status filters, detail, suspension, restoration and history. The overview displays returned metrics and links to the relevant workspaces. Dashboard links open filtered review and job lists, a job-based applicant directory, staffing coverage, payment records, and draft policies. These destinations provide read-only drill-downs for M03.

### M04 · Taxonomy

**Purpose.** Maintain the bilingual category → subcategory → role hierarchy and its searchable relationships.

**Capabilities.** Browse active entries, inspect inactive entries when permitted, search English/Arabic names, aliases and codes, filter by category, subcategory, skill, tag, event type, and engagement type, edit bilingual descriptions, move entries without changing identity, manage aliases and role associations, retire/reactivate entries, and resolve duplicate or stale edits.

**Primary API surface.** Taxonomy category, subcategory, role, alias, skill, tag, event-type, engagement-type, industry, credential, and role-association endpoints described in the taxonomy sections of the API guide.

**Definition of done.** Search results show hierarchy context, new ordered entries append after the highest existing order, inactive values are excluded from new worker selections, existing records retain retired labels, and 409 conflicts require reload before save.

**Current repository coverage.** The Admin panel includes the bilingual hierarchy and six shared lists. Categories show descriptions, subcategories show role totals, and role listings lead with the profile code. Each shared list displays English and Arabic names side by side. The role overview displays skills, event types, engagement types, tags and alternative names. Admins maintain these values in the main Add or Edit role form. Codes and slugs required for creation are generated internally. Only the occupational profile code appears in the UI. Codespaces supports an in-memory preview. Live backend acceptance remains pending.

The M04 editor preselects the current branch and restricts new assignments to active targets. Interrupted creates reuse stable internal identifiers; uncertain association writes are reconciled against the scoped list before replay. A manager can inspect a known child of a retired parent. Full enumeration of those hidden descendants requires backend support. See the [M04 walkthrough and API checkpoints](LIVE_VERIFICATION_TESTS.md#m04--occupational-taxonomy) for connected acceptance.

### M05 · Master data

**Purpose.** Maintain the bilingual choices used throughout worker, Admin, job, payment, and reporting workflows from the Admin Panel's **Master data** section.

**Managed data.** Banks, currencies, languages, education levels, experience levels, identity types, upload document types, and their active/retired state.

**Navigation.** Master data appears above Forms & question bank in the Admin sidebar and expands using the same nested navigation pattern as Taxonomy. Its child entries are Languages, Education levels, Experience levels, Banks, Currencies, Identity document types, and Upload document types. Location data is not an Admin-managed M05 screen.

Countries, regions, and cities are seeded lookup data used by worker and job workflows. They are outside the Master data management navigation and have no create, edit, retire, or delete controls for Admins.

**Rules.** The current create contracts require internal keys. The editor supplies canonical language, currency and identity keys from a labeled selection and generates a stable key for the other four resources. PATCH omits immutable keys. The frontend never asks Admins to enter them and never displays them in lists, forms, or detail views. New ordered records append automatically. Retired choices remain readable on existing records but do not appear in new selections. Upload document type lists, details and editors display the labels from `GET /reference-data/document-formats`. Create and edit requests send the corresponding MIME strings in `allowed_mime_types` along with the expiry rule. The backend owns the upload limit and currency minor-unit policy. Master-data lists do not expose active/inactive or include-deleted filters; they use the default management dataset and supported search/resource filters. Data tables use deliberate fixed column widths so headings and values remain aligned; wide tables scroll within their table container rather than reflowing columns unpredictably.

**Definition of done.** Each list supports permitted search/filtering, localized labels, active/inactive state, safe edits, conflict recovery, and preservation of historical values.

**Acceptance.** The [M05 verification plan](LIVE_VERIFICATION_TESTS.md#m05--master-data-and-reference-lookups) covers the seven directories, cross-account retirement, identity type configuration, upload restrictions, dependent country/region/city lookups, and uncertain writes. The location lookup can return cities without a region. WorkerCreate currently requires a region UUID, so saving a regionless worker address needs backend alignment. Live backend verification is pending.

### M06 · Profile and role reviews

**Purpose.** Let reviewers inspect submitted versions and evidence, compare revisions, approve, request corrections, and preserve decision history.

**Rules.** The initial profile, first role, documents, and applicable bank evidence form one Profile Review. An additional role has its own Role Review. Reviewers can view the full submission or changes only. Correction requests contain a specific field key and instruction. Approved profile or role edits create a new review while older approvals remain available.

**Primary API surface.** `GET /admin/reviews`, review detail/history/change views, evidence download/preview, start/approve/request-changes actions, worker review status and notifications, profile amend, additional-role draft/submit, and role resubmission endpoints.

**Definition of done.** A reviewer can identify the worker, scope, status, handler, submission version, evidence, differences, and decision history. A worker can see localized instructions and resubmit any editable correction. Bank evidence respects both review and finance permissions.

**Current repository coverage.** The Admin queues support revision-specific evidence, full and changes views, history, and versioned decisions. The queue retains its name, role, status, pagination, case and inspected submission in the URL. Submitted questionnaire wording, option labels and files come from the inspected response. Education comparisons follow the record ID through reordering. Combined profile approval uses the reviewer’s document and bank review grants. A legacy case with missing evidence supports a general profile correction. My Reviews opens worker notifications directly, including after sign-in. Additional-role submissions stage a new selection, open its pinned questionnaires, save answers or evidence, then explicitly submit. A correction to an existing role uses its review version. Live acceptance with reviewer, worker and finance permissions remains pending.

### M07 · Event and job publishing

**Purpose.** Author, preview, publish, schedule, pause, resume, cancel, and archive events and job opportunities.

**Job data.** Bilingual titles and descriptions, occupational role, skills, experience, credentials, optional gender/nationality requirements, location, full venue and directions, pay visibility, timezone, single-period or dated shifts, breaks, headcount, application window, and attached forms.

**Publication rules.** Both event and job must be published for discovery. Publication can be immediate or scheduled. Intake can be automatic, paused, or closed independently. A paused or closed published job remains visible. Publishing validation must identify missing bilingual content, dates, deadlines, shifts, or staffing values.

**Primary API surface.** Admin event/job CRUD, preview, publish/schedule/unschedule/cancel/archive, application-control, shift and occurrence management, history/changes, options/lookups, and form attachment endpoints.

**Definition of done.** Drafts resume safely, previews reflect public visibility and compensation settings, occurrence edits preserve omitted occurrences, publishing and intake transitions are auditable, and stale edits are rejected without overwriting newer work.

**Implemented authoring flow.** Under Events & jobs, open Events to create an event, then add and reopen jobs inside it. Job opportunities also lists jobs across events. Skills and nationalities are edited with the posting. The anonymous development preview starts with three events and six linked opportunities and keeps edits for the browser tab. Live authoring uses paginated directories, detail reads, draft creation and versioned patches. Event, job, and occupational role overviews display descriptions in the selected interface language. On the event overview, See jobs expands the event’s job directory. The job editor covers the JobCreate fields, including pay, schedule mode, single-period staffing, application dates and candidate criteria. Add and Edit job group gender and nationality eligibility together. Experience has its own section with a reference-data level and minimum and maximum years. Application opening and deadline are separate from the work schedule. In the dated-shift planner, Add shift creates a named shift on a chosen date. Each occurrence has its own times, break and worker count, and days can be left empty. Duplicate shift copies the selected occurrence’s hours, overnight duration, break and worker count to all remaining dates in the range or a chosen subset. Existing dates of the same shift are skipped. Saving writes the job first and chains shift creates, edits and occurrence cancellations using the returned job revision. Skills and nationalities use the onboarding searchable select menu. Selected values appear as single-line, removable badges sized to their labels. The list wraps whole badges onto the next line with equal spacing between badges and rows. Authorized publishers can save, publish immediately or schedule from the job editor. Publication checks the linked event, required posting details and the selected schedule mode. Confirming publication saves edits and shifts before submitting the latest job revision. Scheduling uses the current Riyadh date and time to disable past dates and require a future minute, including when the dialog stays open across midnight. The editor also supports featured jobs and blocks a release at or after the deadline. A version conflict keeps edits available for comparison with a fresh server copy. The job and event detail screens expose permission-based publication, withdrawal and archival actions. Job details include the worker-facing API preview, target-specific question attachments, intake controls, status history and paged field changes. Direct links reopen saved records. Directory search, filters and pagination survive navigation. Admin job directories support filtering by one or more experience levels, including within an event. Preview jobs demonstrate different levels. The frontend sends repeated experience_level_id parameters to the live jobs directory; connected verification of the deployed filter remains pending.

### M08 · Public opportunity discovery

The jobs directory has All jobs, Recommended, Closing soon and Featured tabs. The Featured tab shows the server’s featured selection above the paginated matching list. Closing soon uses deadline order. The other tabs offer Latest. Browsing for uses public role choices for guests and `GET /workers/me/browse-roles` for workers. Choosing All my roles uses the worker’s active occupations. An exact-role filter restricts the results.

The job detail page groups descriptions, skills and local shift schedules alongside public compensation, application deadline, eligibility actions and venue information. The venue map searches the published venue and locality. Save job is a browser-local bookmark.
The development sample at `/preview/job-detail` uses the public detail layout with bilingual descriptions and two dated shifts. All pay displays and currency selectors use currency codes in both locales. Public job details use one Work schedule section. Each table has a shaded caption with the shift name or “Single shift” for a single work period. Worker counts and shift instructions are omitted from public job details.

The jobs banner pairs a purple panel with a fine gold edge and layered wave lines with a Saudi festival scene. Browse Jobs focuses the job search and Explore Events opens the public event directory. Across modules, desktop typography and component dimensions use a shared 90% root-relative scale on fine-pointer screens at least 800 CSS pixels wide. Touch layouts retain their standard scale.

**Purpose.** Let visitors and workers discover opportunities, inspect job/event details, filter results, and understand whether applications are available.

**Discovery rules.** Public results require published event and job. Full venue is public. Compensation may be hidden by the publisher. An exact-role filter narrows results. Role browsing ranks exact matches first, then the worker's other active roles, similar roles, and remaining matching jobs. A role browse does not edit the profile.

**Primary API surface.** `GET /events`, `GET /events/{id}`, `GET /jobs`, `GET /jobs/{id}`, public filter lookups, and application-eligibility when the worker opens Apply.

**Current repository coverage.** The public jobs and events directories use the discovery API. Event pages list their published jobs. The directory reads the seven menus from `GET /jobs/filters` in the same search and session context as the list. Selected options repeat their query keys. The URL retains tab, sort, browse role, search, selections and page. Cards show the returned application status at the top right. Apply uses the separate intake and eligibility fields. The job page displays the public venue, advertised pay when supplied, and local schedules. Opening Apply checks worker eligibility and directs guests to sign in. Application submission belongs to M09. Sample listings are available through explicit development previews.

### M09 · Worker applications and invitations

**Frontend delivery.** My applications and Invitations share worker navigation. Notification links open worker-owned records after session restoration. Apply distinguishes a new job application, a resumable draft and a submitted record. Job questionnaires persist through the job form endpoints and reconcile version conflicts. Submission reads through to the worker receipt, including confirmed overnight periods. Withdrawal and invitation replies use their own record versions. The interactive preview starts at `/preview/invitations`.

**Purpose.** Let an eligible worker answer job-specific questions, apply, track applications, withdraw when allowed, and respond to invitations.

**Rules.** Eligibility requires a completed profile and the exact advertised role. Pending profile or role approval and requested corrections do not prevent application. A repeat application returns the existing application, including a withdrawn one. An invitation acceptance does not submit an application.

**Primary API surface.** Application eligibility, form answer save, application create/list/detail/withdraw, invitation list/respond, and worker review/status endpoints.

**Definition of done.** The UI explains missing profile or role prerequisites, preserves draft answers, displays application state and dates, handles closed/paused intake, and prevents duplicate submissions while allowing a valid retry after a recoverable error.

### M10 · Applicant review and selection

**Frontend delivery.** Applicants & invitations opens a job-scoped workspace. Candidate search and invitations, applicant review and questionnaire evidence, and staffing and selection each use their respective permission. A reviewer can copy a job/application/version handoff for a selector. A revised offer needs fresh acceptance. Finalization uses the exact periods of the latest accepted revision. Selection, queue, confirmation and staffing reads are refreshed after decisions. The preview uses the same screens and shares sample decisions with the worker history. Connected backend acceptance is pending for both M09 and M10.

**Purpose.** Give authorized staff the complete path from candidate discovery to final selection against dated capacity.

**Rules.** Staff can invite candidates, review profile and advertised-role approvals, shortlist or reserve applicants, record internal notes, propose exact dates and pay, record acceptance/decline, and finalize only after current approvals, accepted terms, and available capacity are confirmed. Reserve positions consume zero capacity. Changing terms requires fresh acceptance.

**Primary API surface.** Invitation candidates/invitations, admin applications and history, review/options, staffing availability, applicant contact, proposals, confirmations, and final selection endpoints.

**Definition of done.** Capacity is shown per occurrence, selection failures identify the reason, sensitive contact and notes are permission-protected, and every decision identifies the actor, version, dates, and terms.

### M11 · Assignments and event operations

**Purpose.** Show worker schedules and let Operations manage rosters, confirmed bookings, revisions, releases, and cancellations.

**Rules.** Match roster entries by `occurrence_id`. A single-period assignment has no occurrence ID. Date changes use the complete desired set of occurrences. A partial release cancels one date. Releasing the last date cancels the assignment. A provisional offer affected by cancellation returns to review and releases holds.

**Primary API surface.** Worker assignments and updates, event roster, assignment revision proposal/response/release, occurrence/job staffing cancellation, assignment history, and existing selection/proposal APIs.

**Definition of done.** Worker and staff views agree on dated commitments, capacity and holds remain correct after changes, conflicts preserve the original booking, and cancellations identify affected workers and dates.

**Implemented routes.** Workers open their schedule at `/assignments` and notices at `/assignments/updates`. Operations opens `/admin/assignments` or follows View roster from publishing. The roster supports revision proposals and responses, releases, shift and whole-job cancellation, assignment history, and reserve applicant handoff. Each route also has an unrestricted, fixture-backed counterpart under `/preview`. Connected acceptance includes capacity contention, authorization, cross-account notices and persistence. See the [M11 walkthrough](LIVE_VERIFICATION_TESTS.md#m11--assignments-and-event-operations).

### M12 · Private worker assessments

**Purpose.** Record authorized post-assignment performance and behaviour assessments and make prior assessments available during selection.

**Rules.** Scores are integers from 1–5. Only the original assessor can edit an assessment. Duplicate or early assessments are rejected. Comments are private and do not appear in worker or ordinary operational exports.

**Primary API surface.** Assignment rating create/update/history and worker rating history endpoints.

**Definition of done.** Empty history is explicit, dated work periods are shown, permissions are enforced, corrections retain history, and selection screens can consult prior assessments without exposing private remarks to unauthorized users.

### M13 · External payment records

**Purpose.** Record payments made outside Matloob, link them to a worker and work, attach receipts, correct or void records, and preserve financial history.

**Rules.** Amounts are positive with up to two decimal places. Currency and payment date are required. Link a payment to a job first, then optionally an assignment and shift. Corrections submit complete corrected financial values with a reason. Voiding requires the current revision and reason. Receipts belong to the payment revision.

**Primary API surface.** Finance lookups, worker assignments/payment preferences, bank details with permission, payment CRUD/list/report, revisions, void, receipt upload/download/preview, and finance export endpoints.

**Definition of done.** Totals exclude voided entries, rows can show voided state, revisions and receipts are traceable, currency totals remain separate, and stale revisions cannot overwrite a later financial correction.

### M14 · Reporting and exports

**Purpose.** Provide operational staffing and review reports plus financial totals and permission-controlled CSV/XLSX exports.

**Rules.** Screen filters and export filters are identical. Operational reports use shift slots for capacity and distinct workers for people. Financial reports return totals across all matching pages. Exports exclude private ratings, bank details, and payment evidence unless the contract explicitly authorizes them.

**Primary API surface.** Operational report and export endpoints, financial payment report and export endpoints, plus the lookup endpoints used by their filters.

**Definition of done.** Reports display loading/empty/error states, preserve filter values across pagination, distinguish totals from page rows, expose export progress/errors, and enforce report and export permissions.

**Implementation · 7 December 2026.** Admin → Reports offers Operations and Finance according to the account’s permissions. Event and job detail pages link to their operational scope. Operations shows application and staffing counts, job and shift coverage and distinct workers. Finance uses the external-payment ledger, its filters and per-currency totals. Both reports export the current scope. See LIVE_VERIFICATION_TESTS.md for the browser checks.

### Notifications, policies and privacy

- Workers can page through their inbox, mark individual notifications read and open supported destinations. Delivery-provider callbacks run on the backend.
- The public policy catalogue provides effective editions. Workers can inspect required actions, accept policies, make or withdraw purpose-specific decisions and revisit their evidence. Registration keeps its existing checkboxes and opens policy wording in a separate tab.
- Staff can author bilingual policy editions and manage consent purposes. Publication and consent-history access use their own permissions. Evidence links to the wording of the recorded edition.
- Workers can submit, track and cancel privacy requests. Authorized staff assign cases, verify identity, manage deadlines, record internal actions and provide a worker-visible resolution. Separate Admin directories cover retention rules and record holds.
- These workflows have fixture-backed equivalents under `/preview`. Deployed-backend verification remains pending.

### M15 · Dynamic forms and reusable questions

**Purpose.** Let Admins author bilingual question banks and reusable/versioned forms, attach forms to roles or jobs, and let workers complete them in registration, additional-role, and application journeys.

**Authoring.** Admins organize categories, create or reuse questions, configure answer formats, bilingual text, help, options, validation, required state, lookups, ordering, condition groups, eligibility rules, and form library membership. New items append automatically. Published edits create a new draft/version.

**Rendering.** The frontend loads questions, options, and follow-up rules together. It recalculates visible branches immediately. Hidden descendants stop being required and are excluded from submission. Draft answers save to the same response. Final submission revalidates visible required answers, types, permitted options, and files server-side.

**Review.** Reviewers see the exact question wording, options, answer, and file associated with the version the worker answered. Changes-only comparison identifies changed, added, removed, and replaced answers.

**Primary API surface.** Form lookups, question/category CRUD and versions, definition CRUD and versions, publish/revise/retire, library settings and attachments, worker form/answer endpoints for registration, additional roles, and job applications.

**Definition of done.** Draft and published versions are distinct, an in-progress worker keeps the version they started, form rules cannot publish with circular or incompatible dependencies, optional untouched forms can be skipped, and historical answers remain readable after later bank changes.

**Current repository coverage.** The Admin Question Bank opens on Categories, including Uncategorized, with an All Questions tab for browsing across categories. Category editors show their member questions and can create a question or add existing questions by search and category. Forms opens on All forms and includes a reusable library tab. Both directories group versions by parent. Category membership organizes the bank. Adding a question to a form copies its published version into an independently editable placement. Configure required answers, section headings, ordering and visibility on each placement. Use **Show this question when** for an existing question or **Add follow-up question** to create a child. The builder offers the comparisons returned for the source answer format, including numeric and date comparisons and answer presence. Eligibility rules have their own conditions, strict or preference mode, and bilingual failure messages. Preview the form, save a draft and publish the saved version with its current lock. Authoring uses `form.manage`; publishing and retiring use `form.publish`.

**Version details and bank updates.** A direct question or form version link can resolve its scope from the parent directory when the detail omits it. Updating a placement from the bank preserves its bilingual section titles, required state and visibility rules. When an updated bank choice invalidates a comparison, the author must repair the rule before saving.

**Remaining integration.** Verify the Admin API adapter with authenticated author and publisher accounts, especially response shapes for untyped lists and version actions and the supported operator payloads. Deleting drafts in live mode requires an API contract. Saved taxonomy roles and job postings expose their attachment managers. Registration and additional-role reviews render role questionnaires and save answers. Job application questionnaires remain part of M09.

## Cross-module dependency order

The recommended delivery order is:

1. Stabilize M01 session, locale, permissions, and error conventions.
2. Finish live M02 onboarding, profile, documents, and payment evidence.
3. Run M03 connected-backend acceptance for staff and worker access and permission-aware navigation.
4. M04 taxonomy frontend is complete. Later selectors depend on M04 taxonomy and M05 reference data.
5. Build M15 form authoring and rendering before attaching forms to jobs or applications.
6. Build M06 review workflows so submitted profiles and roles have a usable decision path.
7. Verify M07 publishing alongside M08 public discovery against a connected backend.
8. Build M09 applications and invitations, then M10 selection.
9. Verify M11 dated assignment operations against the connected backend using the M11 live verification cases.
10. Verify M12–M14, notifications, policy decisions and privacy case handling with separately permissioned accounts against the deployed API.

This order is a dependency guide, not a restriction on parallel work. A module can use fixtures or a contract stub while its dependency is being developed, as long as the fixture is clearly marked and the live adapter is not silently replaced by mock behavior.

## Current repository entry points

| Area | Main entry points |
| --- | --- |
| Application routing | `src/app/router.tsx` |
| API client and auth policy | `src/api/client.ts`, `src/stores/session.ts` |
| Worker auth and OAuth | `src/features/auth`, `src/api/auth.api.ts`, `src/api/login.api.ts` |
| Onboarding | `src/features/onboarding`, `src/layouts/OnboardingShell.tsx` |
| Worker profile | `src/features/profile`, `src/api/worker.api.ts` |
| Public discovery | `src/features/jobs`, `src/types/jobs.ts` |
| Admin shell | `src/features/admin/AdminPanel.tsx`, `src/features/admin/admin.css` |
| Admin module registry | `src/features/admin/sections.ts` |
| Development page directory | `src/development/PageMenu.tsx` |
| Shared fields and controls | `src/components/ui`, `src/components/forms` |
| Localization | `src/stores/preferences.tsx`, `src/i18n` |

## Open decisions and integration checks

These are concrete checks to resolve before the affected module is connected to live APIs:

- Confirm the deployed frontend return URL and provider configuration for Google and Apple OAuth.
- Confirm which Admin roles receive each permission in the running backend, then derive navigation and action visibility from permissions rather than role labels.
- Confirm whether the API deployment uses the same host and cookie settings in local, preview, and production environments.
- Confirm the final copy and display policy for private review notes, worker assessments, bank details, and payment evidence.
- Confirm which form answer formats and lookup-backed choices are enabled in the first dynamic-form release.

## Commit checklist

Before pushing a frontend change, check the following items.

- Did I pull the latest `main` first?
- Did I read the relevant scenario and API sections?
- Did I keep tokens and private data out of URLs and logs?
- Did I use the shared request, session, locale, error, upload, and revision helpers?
- Did I handle loading, empty, validation, permission, conflict, expired-session, and network states that apply to this workflow?
- Did I preserve historical values and exact dated records where the scenario requires it?
- Did I update this plan if module status, scope, dependencies, or open decisions changed?
- Did I run relevant tests and a production build?
- Did I commit and push the implementation and documentation together?

### Preview and live application entry points

Open `/preview` for the bilingual page directory in development or a production build. Its links, account examples, worker and reviewer screens, and Admin tools run under the preview router. Preview actions use sample records. Staff account examples last for the current document, while the publishing workspace saves example events and jobs for the browser tab. Publishing both an event and its job makes that sample job discoverable under `/preview/jobs`. The preview keeps its own language preference and never restores a backend session. Live URLs use the configured API, session restoration, and backend permissions.

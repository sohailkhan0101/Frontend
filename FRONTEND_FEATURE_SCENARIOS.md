# Matloob approved frontend scenarios

This guide describes what people can do in the completed Matloob phases, what they see, and how their actions affect other people. Use it when designing a journey or checking whether a screen covers the agreed behavior. For request fields, response structures, permissions and error codes, use the companion [Frontend API Integration Guide](FRONTEND_API_INTEGRATION_GUIDE.md).

| Module or phase | Main question for the user |
| --- | --- |
| [Foundation · Worker accounts and onboarding](#worker-accounts-and-onboarding) | How do I create an account, complete my profile and return to it? |
| [Phase 1 · Admin access and taxonomy](#admin-access-and-taxonomy) | Who can add staff, and how do we maintain the catalogue of work roles? |
| [Phase 2 · Admin master data](#admin-master-data) | Which shared choices can I maintain, and what happens to people already using them? |
| [Phase 3 · Profile Review and Role Review](#profile-review-and-role-review) | What am I approving, which version am I looking at, and what can the worker correct? |
| [Phase 4 · Events and Job Opportunities](#events-and-job-opportunities) | How do I publish work, and how does a worker discover it? |
| [Phase 5 · Applications, invitations and selection](#applications-invitations-and-selection) | Who can apply, who can be selected, and which dates have been staffed? |
| [Phase 6 · Assignment and event operations](#assignment-and-event-operations) | Who is booked for each date, and how does Operations record a change? |
| [Phase 7 · Private assessments, external payments and reporting](#private-assessments-external-payments-and-reporting) | How do staff record feedback, track payments and report on completed work? |
| [Phase 8 · Dynamic Forms](#dynamic-forms-and-reusable-questions) | How does an Admin design a form, and what happens as a worker answers it? |

## Worker accounts and onboarding

**Choose a language and create an account.** A visitor starts in Arabic and can switch to English before registering. The choice carries into the account and can be changed later. A worker can register with email and password, then return to unfinished registration. Google and Apple sign-in are supported when the provider is configured. A verified provider email satisfies the email check. The worker still verifies their phone and completes the profile.

**Verify contacts and correct mistakes.** The worker provides a phone number and verifies email and phone with codes. They can request another email code after the resend interval. If the worker notices a typo in their registration email, correcting it starts verification for the new address. They can also correct an unverified phone number. An immediate email delivery failure can prompt a retry or correction. An address can also bounce after the mail server accepts the message, so successful sending alone cannot mark an email verified. Phone verification and phone-code login currently use a development code.

**Complete the personal section.** The worker saves their name in Arabic and English, date of birth, gender, nationality, residence and relevant personal measurements. They choose a country, region and city from the location catalogue, and provide the applicable identity document. Returning workers see masked identity details. Reporting a disability or chronic condition requires the corresponding private medical report. Reporting both requires a separate report for each.

**Choose the first work role and preferences.** The worker searches the occupational catalogue, chooses one initial role and can record experience in that role. They can select multiple preferred cities and work times, then return to update the saved choices. The role selected here goes into the initial Profile Review. A preferred city or a role viewed while browsing jobs does not change that selection.

**Add optional qualifications and manage documents.** A worker can add education entries, supply details such as institution and specialization, and attach a certificate. They can add multiple languages and record a proficiency level for each. Both education and languages can be skipped. For a supported document type, the worker sees the permitted formats and expiry requirement. Where editing is allowed, they can inspect or download their private file, update its dates, replace it or remove it.

**Choose how to be paid.** Selecting cash completes the payment choice without bank details. Selecting bank transfer requires one bank account, account-holder details, an IBAN and its certificate. On return, the worker sees their saved bank and masked sensitive values. Changing payment details is separate from approving them.

**Review, submit and resume.** The worker can return to saved progress, inspect a summary, correct individual sections and address missing requirements. Submission sends one complete profile for review. On the next visit, the worker sees progress, review status or correction instructions appropriate to their account. The frontend should follow the saved state even if the worker signs in on another device.

**Sign in and manage access.** Returning users can sign in with email and password or the supported phone-code flow, change a password, recover a forgotten password and sign out. Repeated password-login attempts can require a timed retry. A successful new login replaces the previous active session. Role-specific navigation uses the signed-in account's current roles and permissions. Backend permission checks still govern each action.

## Admin access and taxonomy

**Provision staff accounts.** The first Super Admin is provisioned during setup. In the business Admin UI, only a Super Admin can create another Admin, including another Super Admin. They enter an email and initial password and choose a business Admin role by its localized name. The role list includes Super Admin, Profile Review Admin, Operations Admin, Finance Admin and Policy/Compliance Admin. The creator shares the credentials directly. Staff sign in, can change their password and keep their assigned email. Staff provisioning asks for no name and creates no worker profile. The internal Developer role stays hidden from all user-facing role lists and selectors.

**Browse or manage according to permission.** An Admin with `taxonomy.view` can browse the catalogue. An Admin with `taxonomy.manage` can inspect inactive entries and maintain the catalogue. The Super Admin currently has business management access. The editing controls follow the permission so an authorized account can act regardless of its role label.

**Find a role in context.** An Admin can browse category → subcategory → occupational role, or search by English or Arabic name, alternative name or role code. Filters include category, subcategory, skill, tag, event type and engagement type. Results show the category and subcategory names. Searching for “Audio Visual Technician” can lead to the same AV Technician role as searching by its usual name.

**Maintain the hierarchy and role descriptions.** An authorized Admin can add or edit categories, subcategories and roles, correct their placement, and maintain bilingual descriptions and alternative names. A role can include guidance on credentials, typical shifts, portfolios, equipment and physical demands. Moving a role preserves its identity for existing workers. Where display order applies, the backend appends new entries after the highest recorded order. The Admin has no ordering field to fill in.

**Maintain shared terms and role associations.** The Admin can maintain skills, tags, event types, engagement types, industries and credentials. They can associate applicable skills, tags, event types and engagement types with a role. For example, audio troubleshooting can simultaneously be a core skill for AV Technician and an additional or core skill for another role. Removing the AV Technician association affects that role alone.

**Retire a choice and handle conflicting edits.** An Admin can deactivate and reactivate entries. Hiding a category removes its branch from new selections while preserving each child's own availability. Existing records retain identifiable references. Removal uses soft deletion. A duplicate code, invalid parent or duplicate link needs correction. If another Admin saved a change first, the editor reloads the latest version before saving.

## Admin master data

| Scenario | Approved behavior |
| --- | --- |
| Find and maintain shared choices | An Admin with master-data management permission can search by name or code, inspect active, inactive and soft-deleted entries, and maintain bilingual names. Editable lists include languages, education levels, experience levels, banks, currencies, identity document types and upload document types. Codes stay stable after creation. Ordered lists append automatically. |
| Choose a location | Countries, regions and cities come from seeded data. People can search and select them in the relevant workflow. Location controls are read-only for Admins. Showing the region and country alongside a city distinguishes places with similar names. |
| Retire and restore a choice | A retired option disappears from new selections. A worker opening an existing record still sees the saved value and can choose an active replacement where editing is allowed. For example, retiring a bank preserves the bank name on an existing account. Reactivating an option makes it available again. |
| Maintain banks and currencies | A bank belongs to a seeded country and has Arabic and English names. Authorized Admins use currencies for job pay and finance records. Every currency uses two decimal places. Currency conversion is outside this workflow. |
| Define upload rules | The Admin sets bilingual details, permitted formats and whether expiry is required. They can select several formats for a single document type. For example, **PDF**, **JPEG** and **PNG** map to `application/pdf`, `image/jpeg` and `image/png`. The default limit is **900 KiB (921,600 bytes)** and has no Admin input. Types required for registration, such as the IBAN certificate, remain available. |
| Maintain identity document choices | The Admin maintains supported National ID, Iqama and passport labels, who each applies to and whether expiry is required. Workers see the supported choices relevant to their situation. |
| Preserve Admin corrections | A corrected Arabic label, a newly added bank or a retired value survives routine seeding. The database is authoritative. Routine seeding fills missing entries and preserves Admin edits. |

## Profile Review and Role Review

**Review a registration as one submission.** A Profile Review Admin can find work by scope, status or worker name, open the submitted version, inspect supporting evidence and start the review. The initial Profile Review covers the registration details, first work role and documents together. For bank transfer it also includes checking the bank details against the IBAN certificate. The worker receives one profile decision. There are no separate initial bank, document or registration-role review tasks.

**Respect the bank approval boundary.** A Profile Review Admin can view and approve the bank evidence as part of the profile decision. A Super Admin or another account inheriting those permissions can also decide it. Finance Admins can view bank details for their work. Their Finance role grants no approval action.

**Request corrections and compare revisions.** The reviewer identifies what needs attention and gives instructions. The worker can change **any editable profile field** before resubmitting. For example, someone asked for a clearer IBAN certificate can replace it and also correct an education entry. The reviewer can inspect the full resubmission or just the differences against the previous version, including both changes. Earlier submissions and their evidence remain available in history. A decision applies to the version reviewed.

**Follow a decision or amend an approved profile.** The worker can see the review status, instructions, submission history and in-app decision message in their preferred language. A worker who amends an approved profile can resubmit it for reapproval. The reviewer can compare it with the previously approved version.

**Review each additional occupational role.** An Event Usher who adds AV Technician gets a separate Role Review for AV Technician. The worker and authorized reviewer can see each role's status. The reviewer can approve the submitted role or request changes. A correction is resubmitted for review, and an approved additional role that is later revised needs review of its new details. An unrelated role's pending review leaves an existing approved role usable.

## Events and Job Opportunities

**Group work under an event.** An Operations Admin can draft a bilingual event with its industry, event type, dates and venue. For a Riyadh exhibition, they might create separate Usher and AV Technician opportunities. A visitor opening the published event sees its published jobs together.

**Draft and preview a job.** The Admin chooses one occupational role, saves an incomplete draft and returns to it. They can provide a bilingual title and overview, responsibilities, required abilities, preferred candidate details and credential guidance. Searchable lookups supply choices. The Admin can select multiple required skills and nationalities, set an experience level and years of experience, and distinguish a mandatory gender or nationality requirement from a preference. Preview shows what a visitor would see.

**Describe where, when and for how much.** The Admin chooses a Saudi location and enters the venue and directions. They can advertise an amount, currency and pay basis, such as SAR 250 per shift, or keep compensation hidden. The full venue remains visible. Hidden pay stays out of visitor and signed-in worker views. A single-period job has a start, end and total headcount. A shift-based job has named shifts with individual dates, times, breaks and staffing needs. Friday morning can require four people and Saturday morning six. Times are shown in the job's timezone.

**Publish now or schedule publication.** An authorized publisher can publish immediately, schedule publication, change the scheduled time or return the job to draft. Missing requirements are identified before publication, such as a missing Arabic venue name, deadline or headcount. Both event and job must be published for public display. The automatic publisher checks every **10 minutes**. A job scheduled for 09:02 normally appears on the 09:10 run.

**Control applications independently of visibility.** A published job can be visible on Sunday, open on Monday and close on Thursday. The Admin can pause intake, resume it inside the application window or close early. Reopening after the deadline requires extending it. The listing can remain visible, and staff can still review existing applications.

**Discover jobs as a visitor or worker.** Visitors can browse without an account, search in either language and filter by role, category, industry, event, region, city or application availability. Choosing an exact-role filter narrows the list. Browsing a role ranks the available jobs in this order:

1. Jobs for the role being browsed.
2. Jobs for the worker's other active profile roles, if any.
3. Similar jobs, first by shared subcategory and then by shared skills.
4. Other available jobs.

Each opportunity appears once. Guests and workers with no other active roles still see similar jobs. Browsing a different role leaves the worker's profile unchanged.

**Maintain a posting.** Staff can find drafts, scheduled and published jobs, correct details, cancel one dated shift, cancel a job or archive a finished posting. They can see who changed publication or intake status and when. A conflicting edit prompts a reload. Changes to a schedule with existing staffing commitments must account for the affected workers.

## Applications, invitations and selection

**Apply from the job.** For an open job, the worker needs a completed profile and the exact advertised role active on that profile. The job supplies the role. A worker browsing a related opportunity can see it even when they cannot yet apply. If AV Technician is missing, the application directs them to add AV Technician. Once the role is added, they can apply immediately. They can return to an existing application to see its status.

| Worker's situation | Can submit an application? | Can the Admin finalize selection? |
| --- | --- | --- |
| Profile incomplete, or advertised role missing | No. Direct the worker to complete the profile or add the named role. | No. |
| Profile completed and role present, with either awaiting review or changes requested | Yes, including before the worker resubmits corrections. | No. Both approvals must be current. |
| Profile and advertised role approved, another role pending | Yes. | Yes, once the worker has accepted the proposed terms and capacity is available. |

**Invite a worker.** An authorized Admin can find a candidate for a job, send an in-app invitation and see the response. The worker can accept or decline. Accepting an invitation expresses interest. The worker still applies through the job, and selection requires a separate Admin decision.

**Review the applicant list.** For each applicant, the Admin can see the worker's name, relevant role experience, application status, profile approval and the advertised role's approval. Labels such as *Profile Approval Pending* and *Role Approval Pending* explain the outstanding review. When time is short, the Admin can filter to workers with both approvals. A reviewer with the appropriate permission can open the relevant Profile or Role Review. A job application decision applies to that opportunity alone.

**Shortlist, reserve or withdraw.** The reviewer can place an application under review, shortlist the worker, give them a ranked reserve position or mark them as not selected. Internal notes remain visible only to authorized staff. A reserve position consumes no staffing capacity. Workers can track their applications and withdraw before a final decision. A withdrawal remains in history and releases any held places.

**Confirm the proposed work.** An authorized Admin proposes the work period or selects the exact dated shifts and records the pay to be discussed by phone or video call. Proposed places are held while awaiting confirmation. The Admin records acceptance or decline. A decline releases the holds and returns the application to review, allowing staff to approach someone on reserve. Changing dates or pay requires fresh acceptance. Negotiated pay and internal notes stay private to authorized staff.

**Finalize and verify coverage.** At final selection the backend checks the current approvals for the profile and the advertised role again. The Admin specifies the exact days and shifts covered by the accepted proposal. Full shifts and overlapping allocations cannot be booked. The worker sees the confirmed schedule. Staff can trace the confirmation and final decision.

For example, one worker selected for **Friday morning and Sunday morning** fills one place on each of those dates. Saturday morning remains available. The Admin sees **required, held, selected and available** places for each dated shift, including shifts with zero selections. The event team counts this person once when reporting distinct workers across those dates.

## Assignment and event operations

**Read the roster.** An Operations Admin opens an event to see its jobs, dated shifts, workers and remaining places. Confirmed workers and people holding places pending confirmation are identified separately. Each worker counts once in the event's distinct-worker total. An existing booking stays visible if the worker's profile or the advertised role later needs review.

**Find my schedule.** The worker can open their upcoming assignments to see the event, role, venue, directions and confirmed dates in the job's timezone. An assignment update identifies the affected job and dates. Workers contact Operations externally by call or message.

**Record an agreed change.** Suppose a worker can move from Friday morning to Friday evening. The Admin checks availability and records the proposed terms. Friday morning remains booked during the discussion. A decline keeps it booked. When the Admin records acceptance and finalizes the change, Matloob checks the new time, capacity and current approvals again. The worker then sees the revised booking.

**Release a date or a whole booking.** If the worker calls to give up Sunday, the Admin records the reason and releases Sunday. Friday remains booked, including when the worker's profile or role is back under review. The Admin can offer the vacancy to a reserve candidate through the usual confirmation and selection workflow.

**Cancel staffed work.** When an organizer cancels a dated shift or an entire job, the Admin reviews the affected bookings and confirms the cancellation. If staffing has changed since that review, the Admin reloads the roster. Each affected worker receives a one-way update. The Admin can trace changes by date, actor and reason.

## Private assessments, external payments and reporting

**Assess a worker after the assignment.** Once the worker’s last confirmed period ends, each authorized Operations Admin can score performance and behaviour separately from 1 to 5 and add a remark. Two assessors can give different accounts of the same assignment. Each can correct their own assessment, and the history identifies the person and time of each change.

**Use past experience during selection.** An authorized reviewer can open a worker’s assessments from the applicant list and see the jobs, dates, assessors, scores and remarks. Show “No prior assessments” when the history is empty. The reviewer makes the selection decision. Ratings are private and independent of payment.

**Record an external payment.** Finance can find the recipient by name, check their payment preference and view bank details with bank-read access. They can link a payment to the worker alone, their job, their assignment or an individual dated shift. Finance enters the actual amount, currency, method and payment date, with optional transaction reference and notes. A Sunday transfer can pay for Friday’s shift.

**Keep evidence with the entry it supports.** Finance can attach several receipts to the current revision and open or download them later. Correcting SAR 205 to SAR 250 creates a new revision with a reason. Voiding a duplicate preserves its history. Finance can see who recorded each revision, when it changed and which receipts accompanied it.

**Review payment totals before the rows.** Finance can filter payment history by worker, job, payment date, method, currency and status. Show the page information and then the payment count and amount for each currency above the records. Paging through the same results keeps those totals consistent. A corrected SAR 250 payment counts once. A voided payment remains available for inspection and contributes nothing to the totals.

**Review and export activity.** Operations can review profile and role review queues, application and invitation outcomes, selections and staffing. A worker assigned on Friday and Sunday counts once in the event’s people total and fills two dated places. Authorized Admins can export the financial or operational report to CSV or Excel using the same filters.

## Dynamic forms and reusable questions

**Create a role or job form.** An authorized Admin can write a one-off question or select several questions from the bilingual Question Bank. Categories can be shared across roles and jobs. Adding a bank question copies its wording, type, choices and validation into the draft. The Admin can customize that copy and explicitly save a variation to the bank. Complete forms can also be reused. The Admin previews the branches, publishes a version and chooses which roles or jobs use it.

**Choose how the worker answers.** The Admin can ask for short text, a paragraph, one choice, multiple choices, yes/no, a whole number, a decimal, a date or a file. For example, an AV Technician can select several kinds of equipment and enter a whole number for years of experience. The Admin sees the conditions that apply to each format and can show a follow-up when all or any of its conditions match.

**Reveal follow-ups immediately.** Selecting wireless microphones can reveal both a systems question and an experience question. Several choices, dates, numeric thresholds and answered/unanswered conditions can drive branches. If the worker deselects wireless microphones, its follow-ups and their answers drop out of the draft immediately, including any nested follow-ups.

**Complete the right workflow.** First-role answers go into the single registration Profile Review. An additional role has its own form answers and Role Review. A job can ask its own questions when the worker applies. Workers answer each context separately. Optional forms can be skipped. Private uploads remain associated with the answers they support.

**Save and come back.** Saving a job form leaves the application in draft. If the Admin publishes and attaches a replacement while the worker is away, the worker resumes their original questions and answers. A new applicant sees the replacement. A worker can skip an untouched optional form. If they keep answers in it, they must complete its visible required questions before submitting.

**Provide a supporting file.** For a visible file question the worker can select an eligible document they already uploaded or upload a file in an allowed format within the displayed size limit. When reviewing the submission, authorized staff can open the file associated with that answer.

**Explain eligibility.** A required yes/no question accepts either answer. A preference can flag night availability for the reviewer. A strict rule explicitly requiring night availability gives the worker the Admin’s explanation and blocks submission when the worker answers No. Existing profile and role approval rules continue to govern selection.

**Review the submitted version.** Authorized reviewers see the wording, choices, files and answers associated with the submission. A correction preserves the earlier response and appears in the review’s changes view. Retiring a bank item or adopting a new form version preserves the earlier evidence.

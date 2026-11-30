# Matloob approved frontend scenarios

The foundation section summarizes the worker journeys already in place when Admin development began. Phases 1–11 follow the scenario lists reviewed in the project chat. Where a later clarification changed a scenario, the entry gives the final decision. Use it when designing a journey or checking whether a screen covers the agreed behavior. For request fields, response structures, permissions and error codes, use the companion [Frontend API Integration Guide](FRONTEND_API_INTEGRATION_GUIDE.md).

Defer frontend work on privacy requests, retention rules, and record holds until explicitly requested.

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
| [Phase 9 · Policy and consent management](#policy-and-consent-management) | Which terms has the worker accepted, and what consent choices have they made? |
| [Phase 10 · Notifications, email and WhatsApp](#notifications-email-and-whatsapp) | When will I receive a code, receipt or decision, and where can I read my updates? |
| [Phase 11 · Admin access management and overview](#admin-access-management-and-overview) | Who has access, who changed it, and what needs my attention? |

## Worker accounts and onboarding

**Choose a language and create an account.** A visitor starts in Arabic and can switch to English before registering. The choice carries into the account and can be changed later. A worker can register with email and password, then return to unfinished registration. Google and Apple sign-in are supported when the provider is configured. A verified provider email satisfies the email check. The worker still verifies their phone and completes the profile.

**Verify contacts and correct mistakes.** The worker provides a phone number and verifies email and phone with codes. They can request another email code after the resend interval. If the worker notices a typo in their registration email, correcting it starts verification for the new address. They can also correct an unverified phone number. An immediate email delivery failure can prompt a retry or correction. An address can also bounce after the mail server accepts the message, so successful sending alone cannot mark an email verified. Phone verification and phone-code login each send a separate WhatsApp Authentication code.

**Complete the personal section.** The worker saves their name in Arabic and English, date of birth, gender, nationality, residence and relevant personal measurements. They choose a country, region and city from the location catalogue, and provide the applicable identity document. Returning workers see masked identity details. Reporting a disability or chronic condition requires the corresponding private medical report. Reporting both requires a separate report for each.

**Choose the first work role and preferences.** The worker searches the occupational catalogue, chooses one initial role and can record experience in that role. They can select multiple preferred cities and work times, then return to update the saved choices. The role selected here goes into the initial Profile Review. A preferred city or a role viewed while browsing jobs does not change that selection.

**Add optional qualifications and manage documents.** A worker can add education entries, supply details such as institution and specialization, and attach a certificate. They can add multiple languages and record a proficiency level for each. Both education and languages can be skipped. For a supported document type, the worker sees the permitted formats and expiry requirement. Where editing is allowed, they can inspect or download their private file, update its dates, replace it or remove it.

**Choose how to be paid.** Selecting cash completes the payment choice without bank details. Selecting bank transfer requires one bank account, account-holder details, an IBAN and its certificate. On return, the worker sees their saved bank and masked sensitive values. Changing payment details is separate from approving them.

**Review, submit and resume.** The worker can return to saved progress, inspect a summary, correct individual sections and address missing requirements. Submission sends one complete profile for review. On the next visit, the worker sees progress, review status or correction instructions appropriate to their account. The frontend should follow the saved state even if the worker signs in on another device.

**Sign in and manage access.** Returning users can sign in with email and password or the supported phone-code flow, change a password, recover a forgotten password and sign out. Repeated password-login attempts can require a timed retry. A successful new login replaces the previous active session. Role-specific navigation uses the signed-in account's current roles and permissions. Backend permission checks still govern each action.

## Admin access and taxonomy

**Provision staff accounts.** The first Super Admin is provisioned during setup. In the business Admin UI, only a Super Admin can create another Admin, including another Super Admin. They enter an email and initial password and choose one or more business Admin roles by their localized names. The role list includes Super Admin, Profile Review Admin, Operations Admin, Finance Admin and Policy/Compliance Admin. The creator shares the credentials directly. Staff sign in, can change their password and keep their assigned email. Staff provisioning asks for no name and creates no worker profile. The internal Developer role stays hidden from all user-facing role lists and selectors.

| Scenario | What happens |
| --- | --- |
| **1. Access the catalogue according to permission** | An Admin with **View taxonomy** can browse the active catalogue. An Admin with **Manage taxonomy** can also inspect inactive entries and make changes. Under the current role assignments, the Super Admin can manage taxonomy, while Profile Review and Operations Admins can consult it. The internal Developer role stays hidden from Admin-facing lists and choices. |
| **2. Browse and search the hierarchy** | Follow a category to its subcategories and then to its worker roles. Search by English or Arabic name, role code, or alternative name. Narrow role results by category, subcategory, skill, tag, event type, or engagement type. Each result shows its category and subcategory names so the Admin can distinguish similarly named roles. |
| **3. Create and organize categories and subcategories** | Add a category, add a subcategory under it, edit their English and Arabic names and descriptions. The Admin can correct a subcategory’s placement while keeping its roles attached. New entries automatically follow the highest sort order, including retired entries. If the highest is 357, the next is 358. |
| **4. Create and maintain worker roles** | Create a role under a subcategory or edit an existing role. Maintain its bilingual title and description, credential guidance, typical shift, portfolio expectations, equipment notes, and physical demands. The Admin can also move a role to the correct subcategory while preserving its identity and existing worker references. |
| **5. Manage alternative role names** | Add or remove English and Arabic search terms for the same role. For example, searching for “Audio Visual Technician” could return **AV Technician**. Workers selecting either term would select the same role. |
| **6. Maintain the supporting taxonomy lists** | Create, rename, activate, and deactivate **skills, tags, event types, engagement types, industries, and credentials**. Each value has English and Arabic names. A correction to a shared skill name applies wherever that skill is displayed. Industries and credentials remain available to the workflows that use them. |
| **7. Define what applies to each role** | Associate skills, tags, event types, and engagement types with a role. Mark a skill as **core** or **additional**. For example, the Admin could make audio troubleshooting a core skill for AV Technician. Removing that association affects only that role and leaves the skill available to others. The same skill can be core for several roles, or core for one and additional for another. |
| **8. Control availability and preserve existing records** | Deactivate an entry to stop new selections and reactivate it when appropriate. Deactivating a category hides its entire branch from new selections while preserving each child’s own status. Reactivating the category brings back only the previously active children. Existing worker selections remain identifiable throughout. Removing a record uses soft deletion. |
| **9. Catch mistakes before changes take effect** | Require English and Arabic names, a valid parent where applicable, and unique codes and role links. Show a clear message if a value conflicts or another Admin has edited the same record. For example, if two Admins edit one role, the second is asked to reload the latest version before saving over the first Admin’s change. |

Catalogue management follows the effective `taxonomy.manage` permission, including for the internal Developer. The staff-account selector displays localized business role names and submits the selected role code.

## Admin master data

| Scenario | What the Admin can do | Example |
| --- | --- | --- |
| **1. Browse and find records** | Open each master list, search by English name, Arabic name, or code, and filter by status. See identifying context such as a bank’s country or a city’s region and country. | An Admin searches for a bank by its Arabic name and checks its country before editing it. |
| **2. Find countries, regions, and cities** | Locations are loaded by seeding. Admins and workers can search and select locations in the relevant workflows. Location data is read-only in the application. | An Admin distinguishes two similarly named cities by their region and country. |
| **3. Maintain languages, education levels, and experience levels** | Add an option, correct its English or Arabic label, or retire it from future selections. The existing approved seed lists are the starting point. | An Admin corrects the Arabic label for an education level. Workers who previously selected that level keep their selection, and new registrations see the corrected wording. |
| **4. Maintain banks** | Add a bank under an existing country, update its bilingual name, and control whether it is available for new bank details. | A bank is no longer accepting new accounts. The Admin deactivates it. Workers can still see the bank on their saved payment details, while someone adding a new account selects from the active banks. |
| **5. Maintain currencies** | Add a currency using its code and bilingual name, and activate or retire it for future use. The backend sets **two minor-unit digits** for every currency, following the project decision. Authorized Admins use currencies for job pay and finance records. Currency conversion is outside this workflow. | An Admin adds a supported currency by entering its code and names. The application applies two decimal places automatically. |
| **6. Maintain upload document types** | Manage the bilingual name, description and expiry requirement. Select one or more supported formats from a lookup. The backend sets the size limit to 921,600 bytes (900 KiB). | For a licence, select PDF, JPEG and PNG. The backend stores `application/pdf`, `image/jpeg` and `image/png`. The Admin has no size field to fill in. |
| **7. Maintain identity document types** | Review and edit the supported identity types, their bilingual labels, who they apply to, and whether an expiry date is required. Workers see the supported National ID, Iqama or passport choices that apply to them. | An Admin corrects the Arabic label for an identity type. If they also make expiry mandatory, a worker using that type must provide the date before submitting their profile. |

| Scenario | What happens |
| --- | --- |
| **Access the management lists** | Accounts with `reference_data.manage` can inspect active, inactive and soft-deleted entries. Workers see the active choices applicable to their workflow. |
| **Assign display order** | For ordered lists, the backend appends each new entry after the highest existing order. |
| **Retire and restore a choice** | Retirement removes an option from new selections. Its label remains available on existing records. Reactivating it makes it selectable again. |
| **Protect shared records** | Codes stay stable after creation. A duplicate code, invalid parent or stale edit prompts a correction. A document type required for registration, such as the IBAN certificate, must remain available. |
| **Preserve Admin corrections during routine seeding** | Seeding inserts missing entries. An edited bank name, a new option and a retired value survive a rerun. Admin edits are saved in the database; the seed CSVs are maintained separately. |

## Profile Review and Role Review

| Scenario | What happens |
| --- | --- |
| **1. Initial Profile Review** | The Profile Review Admin opens the worker’s submitted profile and reviews the information and supporting documents together. For a worker receiving bank transfers, this includes checking the bank details against the IBAN certificate. The Admin can approve the profile or request changes. The worker receives one profile decision. The role added during registration and its answers are part of this Profile Review. Initial submission creates one request covering the profile, role, documents and applicable bank evidence. |
| **2. Changes requested** | The Admin explains what needs attention. The worker can update **any editable profile field** before resubmitting. For example, if the Admin asks for a clearer IBAN certificate, the worker can replace it and also correct their education details in the same submission. |
| **3. Review a resubmission** | The Admin can choose **Full profile** or **Changes only**. In the example above, Changes only shows both the replaced certificate and the education correction, alongside the original instruction. The Admin can see what was added, edited, removed, or replaced before deciding on the new version. The same two views apply when an approved profile is later edited and sent for reapproval. |
| **4. Role Review** | The Admin reviews each additional work role individually, using the information and evidence relevant to that role. For example, a worker with an approved *Event Usher* role can add *AV Technician*. The new role starts pending review, and the worker can see the status of each role separately. |

| Scenario | What happens |
| --- | --- |
| **Find work awaiting review** | A reviewer selects AV Technician to see Profile Reviews submitted with AV Technician as the registration role and Role Reviews submitted for AV Technician. The same worker’s unrelated Role Reviews stay out of the results. The reviewer can combine the role with worker-name search, review type or status, clear it to broaden the queue, and open a submission to see who is handling it. |
| **Inspect submitted evidence** | The reviewer can open the submitted documents and check their legibility and expiry. For a partly cropped certificate, the reviewer can ask for a replacement in the same review. |
| **Bank approval and Finance access** | The Profile Review Admin assesses bank details and the IBAN certificate within Profile Review. Super Admin and accounts inheriting those permissions can also decide it. Finance can view bank details for payroll. |
| **Read the decision and its history** | The worker sees the outcome, correction instructions and an in-app message in their preferred language. Staff can identify the decision and the version reviewed. A stale decision requires reloading the review. |
| **Amend an approved profile or role** | Amending an approved profile opens it for reapproval. Revising an approved additional role requires a new review of that role. Earlier evidence and unrelated role approvals remain available. Job application decisions are independent. |

## Events and Job Opportunities

| Scenario | What happens |
| --- | --- |
| **1. Create an event and group its jobs** | An Operations Admin creates a “Riyadh Exhibition” event with Arabic and English names, industry, event type, dates and venue. They can add separate Usher and AV Technician opportunities under it. A visitor opening the published event sees its published opportunities together. |
| **2. Draft a job opportunity** | The Admin selects an occupational role from the existing taxonomy, then adds the job title, overview, responsibilities, required abilities and candidate description. They can save an incomplete draft, return to it later and preview what visitors will see. |
| **3. Define candidate requirements** | The Admin selects searchable skills, sets an experience level and job-specific years of experience, and describes required credentials. Where applicable, they can mark a gender or nationality criterion as mandatory or preferred. For example, “two years of AV experience preferred” should read as a preference. The Admin can select several skills and applicable nationalities from bilingual lookups. Job-specific language questions go in the job form. |
| **4. Set the work schedule and staffing requirement** | For a single-period job, the Admin enters the start, end and total workers needed. For shift-based work, they can define a morning shift across three dates, with four workers on Friday and six on Saturday. Each occurrence has its own times, break and headcount. Visitors see times in the job location’s timezone. |
| **5. Set the location and advertised pay** | The Admin selects a Saudi location from the seeded catalogue and enters the venue and directions. They can advertise, for example, **SAR 250 per shift**, or hide compensation. The full venue remains visible. Hidden pay is omitted from both public and signed-in worker responses. |
| **6. Publish now or schedule publication** | An Admin with publishing permission can publish immediately or choose a future publication time. Before either action, the backend identifies anything missing, such as an Arabic venue name, an application deadline or staffing numbers. A visitor sees the opportunity once both the event and the job are published. The publisher checks every 10 minutes. A job scheduled for 09:02 normally goes live on the 09:10 run. If the Admin reschedules it or returns it to draft beforehand, the next run uses that change. After downtime, the publisher rechecks overdue jobs. |
| **7. Control when applications are open** | A job can be visible on Sunday, open for applications on Monday and close on Thursday. The Admin can pause intake while keeping the listing visible, resume it within the application window, or close it early. If the deadline has passed, reopening requires a new deadline. Existing applications remain available to staff. |
| **8. Browse and discover opportunities** | Visitors can browse without registering, open an event or job, and filter by role, category, industry, location or application availability. An exact-role filter narrows the list. When browsing a role, the order is exact matches, the worker’s other active roles, similar roles by shared subcategory then shared skills, and finally other matching jobs. Each opportunity appears once. Browsing another role leaves the worker’s profile unchanged. |
| **9. Maintain published opportunities** | An authorized Admin can find drafts, scheduled and published jobs, correct details, cancel an individual shift occurrence, cancel a job or archive a finished posting. Staff can see who changed publication or application status and when. If two Admins edit the same posting, the second is prompted to reload before overwriting the first change. |

**Lookup example.** An Admin can select audio setup, sound checks and troubleshooting for one AV Technician job. Reopening the draft displays their names. Clearing a mandatory nationality list prompts the Admin to supply a nationality or change the requirement.

**Discovery example.** A worker with Usher and AV Technician who browses Usher sees Usher jobs first, then AV Technician, then similar roles. Guests and workers with no other active roles go directly from exact matches to similar roles.

## Applications, invitations and selection

| Scenario | What happens |
| --- | --- |
| **1. Apply for a job** | A worker opens a published job, sees whether they can apply and submits while applications are open. The advertised role is fixed by the job. The worker must have completed their profile and added that exact role. If AV Technician is missing, direct the worker to add it first. If they return to the same job, they see their existing application and status. |
| **2. Track or withdraw an application** | A worker can view their applications and withdraw while withdrawal is allowed. The Admin sees the withdrawal, and the application history is preserved. A withdrawal before a final decision releases any held places. |
| **3. Invite a worker** | Operations can find workers with the job’s occupational role. For a night shift in Riyadh, they can select Riyadh and Night to find workers who listed both preferences. Either filter works alone. Selecting several cities includes workers who prefer any of them, once each. Clearing a filter broadens the search. A worker can accept or decline an invitation and still applies through the job. Preference filters only affect the candidate list. Application and final selection follow their existing eligibility rules. |
| **4. Review and shortlist applicants** | An authorized Admin can open a job’s applicant list, review each candidate against that opportunity, and shortlist them, place them on a ranked reserve list, or mark them as not selected. Internal review notes are visible only to authorized Admins. This decision applies to the job and leaves existing Profile Review and Role Review decisions intact. Staff see both the profile and advertised role status and can filter for applicants ready for selection. Authorized reviewers can open the relevant review. A reserve position uses no capacity. |
| **5. Confirm shifts and pay** | Before final selection, the Admin can record the exact shifts and pay discussed with a candidate by phone or video call, then record whether the candidate accepted or declined. If the candidate declines, the Admin can approach someone on the reserve list. The offer holds the proposed places. A decline releases those holds; changing dates or pay requires fresh acceptance. Negotiated pay and internal notes are private to authorized staff. |
| **6. Finalize selection** | After the candidate accepts the proposed terms, the Admin can finalize selection against the available places. The worker sees the outcome, and the Admin can trace who recorded the confirmation and who made the final decision. The Admin selects the exact shift and dates. The backend rechecks both approvals and prevents overlapping or full bookings. |

| Worker's situation | Can submit an application? | Can the Admin finalize selection? |
| --- | --- | --- |
| Profile incomplete, or advertised role missing | No. Direct the worker to complete the profile or add the named role. | No. |
| Profile completed and role present, with either awaiting review or changes requested | Yes, including before the worker resubmits corrections. | No. Both approvals must be current. |
| Profile and advertised role approved, another role pending | Yes. | Yes, once the worker has accepted the proposed terms and capacity is available. |

For example, one worker selected for **Friday morning and Sunday morning** fills one place on each of those dates. Saturday morning remains available. The Admin sees **required, held, selected and available** places for each dated shift, including shifts with zero selections. The event team counts this person once when reporting distinct workers across those dates.

## Assignment and event operations

| Scenario | What happens |
| --- | --- |
| **1. Open the event staffing roster** | An Operations Admin opens an event, chooses a job, and sees who is assigned to each date and shift. For example, **Friday Morning · 6 required · 4 selected · 1 held for confirmation · 1 available**. The Admin can open that shift to see the four selected workers and the person awaiting confirmation. The event total counts a worker once even if they cover several dates. |
| **2. View my assignments** | A worker can open their upcoming assignments across events and see the event, job, role, venue, directions, and exact dates and times in the job’s timezone. Someone assigned to Friday and Sunday morning sees those two commitments. Their view contains only their own schedule. |
| **3. Change a confirmed assignment** | If the Admin wants to move a worker from Friday morning to Friday evening, they can see whether the evening shift has space and whether it overlaps another commitment. The Admin records the worker’s response to the revised dates or pay using the existing confirmation process. The original booking stays in force until the replacement is accepted and finalized. If the worker declines, the Admin can keep the original arrangement or explicitly cancel it. |
| **4. Cancel one date, an assignment, or a staffed shift** | If a worker can cover Friday but has to give up Sunday, the Admin can release Sunday alone and record why. Friday stays confirmed, and Sunday immediately shows the vacancy. If the organizer cancels the entire Sunday shift, the Admin sees everyone affected before confirming. The cancelled shift stays in history and drops out of staffing demand. Cancelling a whole job shows the same impact across all its shifts. The worker contacts Operations externally by call or message. The Admin can release Sunday and keep Friday even if the profile or advertised role is back under review. If the roster has changed, the Admin reloads the affected bookings before cancelling. |
| **5. Fill a vacancy from reserve** | From the Sunday vacancy, the Admin can open the job’s reserve list, check a candidate’s availability, and offer that specific shift. The existing selection rules apply: the candidate accepts the terms, both the profile and advertised role have current approval, and capacity is checked at finalization. The roster then shows who filled the vacancy. |
| **6. See when an assigned worker’s approval changes** | If a selected worker later amends their profile or the role used for the assignment, the Admin sees which approval needs attention alongside the affected booking. The booking remains visible so the Admin can follow up or arrange cover. A pending review for an unrelated occupational role has no effect on this assignment. |
| **7. Communicate changes and trace decisions** | An affected worker receives an in-app update identifying the exact event, date, shift and change. For example, “Your Sunday morning shift was cancelled” leaves no ambiguity about Friday. Authorized staff can see who recorded the change, when, why, and which terms the worker confirmed. |

This phase tracks scheduled assignments. Attendance, check-in/check-out and timesheets are excluded.

## Private assessments, external payments and reporting

### Private post-assignment ratings

| Scenario | What happens |
| --- | --- |
| **Record an assessment** | After an assignment’s last confirmed work period has ended, an authorized Operations Admin can give separate **performance** and **behaviour** scores from 1 to 5 and add remarks. For example, “Resolved an AV issue independently and explained the delay clearly to the event lead.” This uses the assignment’s scheduled end and requires no attendance or completion form. |
| **Consult past experience during selection** | When the same worker applies for another job, an authorized Admin can open their assessment history from the applicant record. Each entry shows the job, assignment dates, scores, remarks, assessor and assessment date. A worker with no history shows **No prior assessments**. The hiring decision stays with the Admin. |
| **Correct an assessment** | Each authorized Admin can record one assessment per assignment and correct their own entry. A correction preserves who changed it and when. If two Admins assessed the same worker, their observations remain separately attributed. Scores and remarks are private to authorized staff. |

### External payment records

| Scenario | What happens |
| --- | --- |
| **Find the recipient and the work** | Finance searches for a worker and can inspect their payment preference and relevant bank details. When linking a payment to work, Finance chooses from the worker’s jobs, assignments or dated shifts. For example, Finance can distinguish Friday morning from Sunday morning on the same job. Bank approval remains with Profile Review. |
| **Record a payment made externally** | After paying the worker, Finance enters the actual amount, currency, payment date and method, with an optional transaction reference and notes. For example, Finance records **SAR 250.00 paid by bank transfer on Sunday for Friday’s shift**. The payment date and work date remain distinct. Matloob records the transaction; the transfer and any wage calculation happen externally. |
| **Attach supporting evidence** | Finance can attach one or more receipts or supporting files. Authorized staff can open or download them from the payment record. Each attachment stays linked to the version it supports, so a reviewer can tell which receipt accompanied the original entry or a later correction. |
| **Correct an entry or void a duplicate** | If Finance entered SAR 205 instead of SAR 250, they record the corrected amount and a reason. If the same payment was entered twice, an Admin with void permission can void the duplicate. Both actions preserve the original entry, its evidence, the responsible Admin and the date of the change. |

A payment can be recorded independently of a rating.

### Reports and exports

| Scenario | What happens |
| --- | --- |
| **Trace and total recorded payments** | Finance can open a worker’s chronological payment history or filter across workers by job, payment date range, method, currency and status. Totals use the latest recorded amount, exclude voided entries, and are shown separately for each currency. In the correction example, the total includes **SAR 250 once**. The financial report shows pagination and totals before the payment rows. Totals cover all matching pages. |
| **Review operational activity** | An authorized Admin can see profile and role review statuses, job applications and selections, invitation outcomes, and job or shift staffing coverage. For a three-day event, the report distinguishes **people** from **places filled**: one worker selected for Friday and Sunday counts as one person and two filled places. |
| **Export the filtered result** | An authorized Admin can export the report they are viewing to Excel or CSV using the same filters and totals. A payment export for one job and month contains that job and month. Ordinary operational exports omit private rating remarks, bank details and payment evidence. |

## Dynamic forms and reusable questions

### A. The Admin prepares a role or job form

| Scenario | What the Admin can do |
|---|---|
| **1. Organize the Question Bank** | Create bilingual questions and optional categories such as *General Questions*, *Usher Experience* or *Event Availability*. Questions and categories can be available for occupational roles, job applications or both. The picker shows items appropriate to the form being built. The current database allows a question to appear in several categories or remain uncategorized. A category called *Usher Experience* helps the Admin find questions without restricting them to the Usher role. |
| **2. Add and customize questions** | Search the bank, select several questions and insert them into a draft. For example, a bank question asks “Which language do you use most often?” with one permitted answer. For an exhibition, the Admin changes the copy to “Which languages can you use with visitors?” and allows multiple answers. They can also write a one-off question directly in the form. Either variation enters the bank only if the Admin chooses **Save as new bank question**. |
| **3. Set the answer format and instructions** | Choose short text, paragraph, single choice, multiple choice, yes/no, whole number, decimal, date or file upload. Set Arabic and English wording, help text, options, validation and whether an answer is required **on this form**. Use searchable lookups where appropriate, such as languages or credentials. New questions are appended automatically. The Admin can arrange the reading order without entering sequence numbers. |
| **4. Build a one-off form or reuse a complete form** | While configuring a role or job, the Admin can create a form there or select a published form from the Form Library. A reusable form includes its questions, options and follow-up rules together. A role or job can have several forms, each marked required or optional. The same published version can be attached to several roles or jobs. |
| **5. Preview, publish and revise** | An Admin with form-management access prepares the draft and previews it in either language. An Admin with publishing access makes it available. Later edits to a published form start a new draft. If a bank question has changed, the Admin can deliberately bring the updated question into that draft and review its effects. Each role or job adopts the new form version explicitly. Retired items remain available in historical submissions. |

### B. The Admin decides when follow-up questions appear

| Scenario | What happens |
|---|---|
| **6. One answer reveals several questions** | The Admin chooses the triggering answer and all the follow-ups it reveals. For example, selecting *Heavy vehicle* can reveal both “How many years have you driven this vehicle?” and “Upload the relevant licence.” A different choice can reveal a different set. Either *Yes* or *No* can trigger a branch. |
| **7. Combine conditions or nest follow-ups** | A rule can require **all** conditions or **any** condition. Multiple-choice rules can test whether selected options include any, all or none of a specified set. Numbers and dates support comparisons or ranges. Text and file questions can trigger a follow-up based on whether an answer or upload exists. A visible follow-up can itself reveal another question. |
| **8. Keep branches valid as answers change** | When a worker changes an earlier answer, the form immediately recalculates the visible questions. Hidden descendants stop being required, and their previous answers are excluded from submission. If the Admin removes an option used by a rule, changes its question type incompatibly, or creates a circular dependency, the preview identifies the affected rule and publication waits for a correction. |

### C. The worker completes the form in the relevant workflow

| Scenario | What the worker and Admin experience |
|---|---|
| **9. First role during registration** | Selecting an occupational role displays its attached forms. The worker can save progress and return. The visible required answers are submitted with the completed profile, and the Profile Review Admin reviews them alongside the registration details in the **same Profile Review**. |
| **10. Additional role after registration** | Adding another role displays that role’s forms. Its submitted answers accompany its **Role Review**. Other approved roles retain their answers and approval status. A role with no attached form continues through the existing workflow. |
| **11. Job-specific questions when applying** | A worker who has completed their profile and added the advertised role can start the application, including while profile or role approval is pending. They answer the job’s questions, can skip optional forms, and must submit before applications close. Even if the same bank question appeared during registration, the worker answers it for this job. The application reviewer sees those job-specific answers. Final selection still requires current approval of both the profile and the advertised role. |
| **12. Save, resume and submit** | Each save updates the same unfinished response. A worker can change a choice, correct a date or replace their own supporting document without creating a submission history entry on every save. At final submission, the backend checks the visible required questions, permitted options, answer types and files. If something needs attention, the worker sees the specific question and keeps their other draft answers. |

### D. The reviewer can see exactly what was submitted

| Scenario | What the reviewer can do |
|---|---|
| **13. Read the original questions and answers** | Open the answers inside the relevant Profile Review, Role Review or job application. The reviewer sees the wording, option labels and files associated with the version the worker answered. A later change from single-select to multiselect, or the retirement of an option, leaves that earlier submission readable. Sensitive answers and documents are available through the authorized review workflow. |
| **14. Review a correction in context** | When changes are requested during Profile or Role Review, the worker can update any editable detail and resubmit. **View changes** identifies added, changed or removed answers and replaced files. **View full submission** shows the complete resubmitted information. The prior submission remains available so the reviewer can see what informed the earlier decision. |

### Decisions approved with these scenarios

| Scenario | What happens |
| --- | --- |
| **Keep a draft on the version the worker started** | If an Admin attaches version 2 on Tuesday, someone who started version 1 on Monday can finish it before the applicable deadline. Someone starting afterward receives version 2. |
| **Distinguish a required answer from a strict requirement** | For “Can you work overnight?”, either Yes or No completes a required question. A preference may flag No for the reviewer and the worker can still submit. Only an explicit strict eligibility rule on a required form can disqualify that answer. The Admin supplies a bilingual explanation that the worker sees. Missing required answers must still be completed. |
| **Load follow-up rules with the form** | Opening the form returns its questions, choices and the rules that reveal follow-ups. The frontend can show and hide them immediately while the worker types or selects an answer. The backend validates the saved answers and checks the rules again on submission. |
| **Use lookups in the builder** | The answer-format lookup supplies bilingual labels and the operators valid for each format. Other lookups supply usage scopes, all/any conditions, eligibility modes, version statuses and reference-backed choices. |

A worker may skip an untouched optional form. If they keep answers in it, they complete its visible required questions. For a file answer, they can choose one of their eligible existing documents or upload a permitted file within the displayed limit.

## Policy and consent management

### A. The Admin prepares and publishes policies

| # | Scenario | What happens |
|---|---|---|
| 1 | **Create a policy** | An authorized Admin creates Terms of Use, a Privacy Notice, a consent notice or another declaration. They give it a recognizable title and identify whether workers need to take an action. An informational policy can simply be published for reading. |
| 2 | **Save a draft and continue later** | The Admin can save incomplete work, close the editor and return to the same draft. For example, they can finish the English text today and add the Arabic text tomorrow. If they are revising a live policy, workers continue seeing the published version throughout. |
| 3 | **Preview and publish** | The Admin previews both languages as workers will see them. I recommend allowing incomplete translations in drafts and requiring both before publication. An Admin with publishing permission can make the version effective immediately or on a future date. |
| 4 | **Revise or retire a policy** | To change published wording, the Admin creates a new draft and records a short change summary. A retired policy drops out of future prompts. Earlier versions remain available to verify what a worker saw and accepted. |

### B. Visitors and workers read policies and respond

| # | Scenario | What happens |
|---|---|---|
| 5 | **Read policies before registering** | A visitor can open the current public policies in Arabic or English and see the version and effective date. Simply opening a page records no acceptance. |
| 6 | **Complete the required policy step** | During registration, the worker reads the current documents and explicitly accepts the Terms or acknowledges the Privacy Notice, as applicable. If they leave before finishing, they can sign back in and resume. Their saved registration remains available. |
| 7 | **See an update on the next use** | A worker accepted Terms v1 on Monday. Version 2 becomes effective on Thursday. The next time they use Matloob, even with an existing session, they see the updated Terms and change summary. Their v1 acceptance remains in history. Once they accept v2, the prompt clears across devices. |
| 8 | **Respond only to outstanding documents** | If the Terms change and the Privacy Notice stays the same, the worker sees only the new Terms. A draft or future-effective version creates no prompt. If a newer version takes effect while the worker is reading, Matloob shows that wording before asking them to confirm it. |

### C. Consent is managed separately for each purpose

| # | Scenario | What happens |
|---|---|---|
| 9 | **Manage consent purposes** | The Admin maintains a bilingual name and explanation for each client-approved purpose. The database can identify whether a purpose is presented as required during onboarding and whether consent can be withdrawn. Retiring a purpose removes it from new choices while preserving its history. |
| 10 | **Grant or decline each choice** | The worker sees what they are being asked to permit and makes a separate choice for each purpose. Accepting the Terms never silently grants consent. Declining an optional purpose leaves the account active and allows the worker to continue. |
| 11 | **Review and withdraw consent** | From their account, the worker can see what they granted, when they granted it and which choices can be withdrawn. A withdrawal becomes the current decision while preserving the original grant. A later grant is recorded as a new event. |
| 12 | **Obtain a fresh decision when the purpose changes** | If Matloob introduces a materially different optional use, the Admin can define it as a distinct purpose and present its explanation. A worker who agreed to the earlier use can decide independently about the new one. This fits the existing database without treating every policy edit as fresh consent to every purpose. |

### D. Authorized staff can verify the record

| # | Scenario | What happens |
|---|---|---|
| 13 | **Look up a worker’s policy history** | An Admin with consent-history permission can see which version the worker accepted or acknowledged, in which language, when and through which interaction. They can reopen the exact wording. A retry or double tap should produce one acceptance for that worker and version. |
| 14 | **Review decisions by purpose or version** | Authorized staff can find the history for a particular policy version or consent purpose. For example, they can establish that a worker granted a purpose in March and withdrew it in June. When checking current acceptance, Matloob distinguishes **“hasn’t responded yet”** from an explicit decline. |

**Returning workers.** The frontend checks for outstanding documents when the worker opens or resumes Matloob. It presents them before continuing to ordinary screens. The worker can still authenticate and the backend keeps their existing account, roles, review decisions, applications and assignments intact. Initial registration submission checks this worker’s own outstanding required decisions.

## Notifications, email and WhatsApp

### A. Account verification and sign-in

| # | Scenario | What the user experiences |
|---|---|---|
| 1 | **Verify an email address · T01** | The worker receives a code at the email address being verified. If they correct a typo or request another code, they use the latest code. The email shows the actual expiry. Verification accepts only the issued code. |
| 2 | **Verify a mobile number · T02** | During registration, the worker receives a WhatsApp authentication code at the number they entered. Entering it verifies that number. If delivery fails, the worker can check the number and retry after the resend interval. An email cannot verify ownership of the phone. |
| 3 | **Sign in by phone · T03** | A worker choosing the existing phone-code sign-in receives a WhatsApp code. Email-and-password sign-in continues as it does today. The document also suggests email-code sign-in, which would be a separate authentication feature. |
| 4 | **Recover or change a password · T04, O01** | Password recovery continues to send its code by email. A security email is sent **after** a successful password reset or password change. Someone merely requesting a reset does not trigger a “password changed” message. |

### B. Profile and occupational-role reviews

| # | Scenario | What the worker experiences |
|---|---|---|
| 5 | **Submit or resubmit a profile · T05, T07** | The first submission produces the existing profile-submitted email. After corrections, resubmission produces the revised-profile receipt instead. Saving a draft or retrying a successful submission produces no extra receipt. |
| 6 | **Receive a Profile Review decision · T06, T08** | When the reviewer requests changes or approves the profile, the worker receives the existing in-app notice plus an email linking to the review. If the IBAN certificate is blurred, the email asks them to open their Profile Review. The private correction instructions stay inside Matloob. This produces one profile decision, including the registration role and bank evidence. |
| 7 | **Submit and review an additional role · T09–T11** | Submitting an additional role or its revision produces an email naming that role. A request for corrections or approval produces an email and an in-app notice linking to its Role Review. Adding AV Technician as an unfinished draft sends nothing. Approval of AV Technician does not imply selection for a job. |

### C. Applications, invitations and assignments

| # | Scenario | What the worker experiences |
|---|---|---|
| 8 | **Apply for or withdraw from a job · T15, T18** | The worker receives an email receipt when they actually submit an application, and a withdrawal confirmation if they later withdraw it. Opening a job’s dynamic form or saving its answers does not trigger an application receipt. |
| 9 | **Receive an applicant decision · T16, T17, O06** | Moving an applicant to the shortlist, placing them on reserve, or marking them as not selected can send the corresponding email. A shortlist or reserve email makes clear that selection is pending. Internal notes, reserve rank and private ratings stay out of the message. Editing a note or changing the reserve rank alone sends nothing. |
| 10 | **Receive and respond to an invitation · T19, O05a, O05b** | The invited worker gets the existing in-app invitation plus an email opening that invitation. The worker receives an email receipt for accepting or declining. Accepting expresses interest; the worker still applies through the job. Invitations use email and in-app. |
| 11 | **Receive final selection · T21** | Once the Admin finalizes selection, the worker receives an in-app notice and an email with the event, job, venue, confirmed dates, shifts and timezone. For someone assigned Friday and Sunday morning, the notice lists those two mornings. Shortlisting, holding a place or recording a call does not send this confirmation. |
| 12 | **Receive a confirmed assignment change · T23** | If Operations proposes moving a worker from Friday morning to Friday evening, Friday morning remains their booking during the discussion. Once Operations records acceptance and finalizes the change, the worker receives the revised schedule. The worker receives the confirmed revision. The agreed workflow uses external contact and an Admin records the response. |
| 13 | **Receive a cancellation that identifies exactly what changed · T24, T25** | Releasing Sunday alone tells the worker that **Sunday** was cancelled and Friday remains booked. Cancelling the entire job sends affected assigned workers an assignment cancellation. Applicants whose applications can no longer proceed receive the job-cancellation email. One person should not receive both alerts for the same cancellation. Pausing intake or reaching the application deadline sends neither. |

### D. Notification centre and delivery

| # | Scenario | What happens |
|---|---|---|
| 14 | **Open one notification centre** | A signed-in worker sees their review decisions, invitations and assignment updates together, newest first, with read/unread status. Each entry opens the relevant record. Reading an invitation notice marks the notice as read; accepting the invitation is a separate action. Authentication codes stay out of the notification centre. |
| 15 | **Receive a message in the preferred language** | Matloob uses the worker’s preferred Arabic or English and the relevant role, job, event and shift names. Dates and times use the job’s timezone. Links to private records require sign-in and open only for the recipient. |
| 16 | **Handle delayed or failed delivery** | A saved approval, selection or cancellation remains valid if an external message fails. Matloob tracks delivery per channel, retries temporary failures and avoids duplicate sends when a request or delivery update is repeated. For authentication, a failed or expired code leaves the verification step pending. |

## Admin access management and overview

| # | Approved scenario | What the user experiences |
|---|---|---|
| 1 | **Find an existing Admin** | The Super Admin searches by email or filters by role and access status. A person appears once with all their business roles. The internal Developer account and role stay hidden from lists, search and role selectors. |
| 2 | **Assign and edit multiple Admin roles** | A Super Admin can assign Profile Review and Finance to one person during creation or later. The person signs in once and can perform both duties. Removing Finance revokes Finance permissions on the next request while Profile Review remains available. Their email and password stay the same. |
| 3 | **Deactivate and restore staff access** | The Super Admin records why a colleague is leaving and deactivates access. Existing sessions end. Reviews and selections retain their attribution. On return, the Super Admin can check the roles and restore access with a reason. The colleague signs in again. |
| 4 | **Keep a Super Admin available** | The sole active Super Admin grants the role to a successor before stepping down. Matloob protects the last active Super Admin even when two managers attempt handovers simultaneously. |
| 5 | **Suspend or restore a worker** | An authorized Admin finds the worker and records a reason. Suspension ends account access. Profile and role reviews, applications, confirmed shifts and payments keep their state. Operations handles any booking cancellation separately. Restoration returns the worker to their prior verification state and requires a new sign-in. |
| 6 | **See who changed access and why** | An authorized manager opens the account history and sees the actor, time, previous and resulting access, and the reason for suspension or restoration. Policy acceptance and consent do not trigger these actions. |
| 7 | **Open an overview tailored to assigned duties** | Profile Review sees separate pending profile and role queues. Operations sees published jobs, applications and staffing coverage and can inspect individual shifts. Finance sees payment records and Policy sees draft versions. A Super Admin also sees worker registrations. Multi-role staff see their combined overview. |

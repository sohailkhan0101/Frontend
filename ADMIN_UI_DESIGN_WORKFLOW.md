# Matloob UI design and approval workflow

## Start a design session

Ask which module and screen to start with when the user has not already chosen one. Pull the latest branch and inspect the current screen, its live and preview routes, permission checks, API client, OpenAPI contract and supplied module examples. Identify the task the user needs to complete and the actions and fields the screen already supports.

### Present the image and data together

1. Name the screen, actor, entry path and destination of Back. Provide an actual UI mockup image before changing the screen. Show representative records and the intended button, filter, footer and menu placement. Include a second state or viewport when it changes a decision, such as a destructive confirmation or an Arabic layout with long labels.
2. In the same review, show each relevant HTTP method, route, query, status and sanitized JSON response. For an action also show the request and success response, including an empty 204 where applicable. Distinguish a captured response from a module fixture or an example derived from the schema. Preserve nested fields, nulls, version fields and pagination so reviewers can see their options. Use synthetic identities and redact credentials, private documents and financial details. For a screen with no API, say where its data comes from.
3. Map response fields to proposed columns, filters, summaries, detail sections and actions. Identify fields kept internal or currently omitted. Explain localization, derived values and whether an aggregate covers the whole dataset or only the filtered results. Show technical identifiers in the sanitized contract example only. A user-facing profile code such as P001 is allowed.
4. Ask which fields to add, move or omit and whether the visual design is approved. Update the image and field mapping together after requested changes. Approval is specific to the named screen and revision. A list, its detail and its Create/Edit dialog each receive their own review. Shared component changes affecting other screens also need their affected designs approved before rollout.
5. After explicit approval, pull again, implement the approved scope, preserve routes, access, requests, mutations and recovery behavior, verify English and Arabic at desktop and mobile widths, record checks in LIVE_VERIFICATION_TESTS.md, commit and push. Provide the preview route and commit for review.

## Design references

- **Primary actions.** Use the shared Button used by New question and New form in [FormsAdmin.tsx](src/features/admin/forms/FormsAdmin.tsx). Its [theme](src/styles/theme.css) uses a 110-degree gradient from #D50C8B through #8D278E at 52% to #5C2D90. The existing style already includes a 1px translucent white inset top edge and soft violet shadow. Start with that finish. The proposed mild shine is a static highlight along the upper edge. Keep white text legible across the fill, visible keyboard focus, and subdued disabled styling. Reserve the gradient for the main action in a task region. Secondary controls use white or quiet surfaces. Avoid animated sweeps.
- **Lists.** Page title and short description, optional small summary cards with faint pastel surfaces and compact icons, then search and filters at the logical start and Create at the end. Show plain-text emails, full role names and statuses. Use stable column widths, square table header edges, sticky headers and a footer anchored to the directory panel. Reuse occupational-role pagination with up to three page numbers, first/previous/next/last and a supported page-size selector. For unknown totals offer only supported navigation.
- **Navigation and details.** Use localized breadcrumbs. A sidebar landing starts a new path. A drill-down has Back to its immediate source, restoring search, page and branch. Direct record links fall back to their parent list. Role Details is the reference for a record summary, labelled facts and grouped attributes. Mirror navigation in Arabic. Dialogs return focus to their opener.
- **Visual system.** Keep Montserrat and Noto Naskh Arabic. White surfaces, pearl lilac canvas, pale orchid selection, cool lavender headings and subtle ice blue or mint summaries. Use semantic status colors with text. Keep the existing sidebar grouping and hidden governance items. Reuse shared fields, non-searchable Admin Select by default, document preview, dialogs and pagination.
- **Dashboard.** Use the supplied right-panel reference: heading and scoped actions, compact metrics, recruitment activity/status, upcoming staffing and pending reviews. Label date scope and use verified data for comparisons. Each clickable metric leads to its relevant list.
- **Sequence.** Start with Staff access and its Create dialog, then Dashboard, then the category → subcategory → roles → detail journey. Continue through worker accounts, shared taxonomy, master data and form authoring; reviews, publishing, hiring and rosters; assessments, payments, reports and governance; then public and worker journeys including onboarding, discovery, profile, applications and schedules. The user may select a different starting module.

## Worked review · Staff access primary action · proposed

![Staff access with subtle summary cards and the Forms gradient on Create admin](docs/design/staff-access-primary-action.png)

This image is a button and layout study. List implementation and the Create dialog await their respective approvals. The data below comes from the repository's M03 verification examples, not a live account request.

`GET /api/v1/auth/admins?page=1&page_size=20` → HTTP 200, fixture `staff_before`.

```json
{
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
```

`GET /api/v1/auth/admins/roles` → HTTP 200, fixture `role_options`.

```json
[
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
```

| Response or existing control | Proposed use and review decision |
|---|---|
| email | First column in plain text. Open the existing account detail from the email. |
| roles and role options | Resolve each code to the configured name in the active locale. Display multiple roles as comma-separated text. Role options also populate the filter. |
| pagination | The unfiltered fixture has two admins. Filtered totals belong in the footer; a global summary needs an unfiltered total. Five business roles is the number of configured options. The paginated list alone cannot establish a global multi-role count. |
| account_status | Currently a column and filter. The simplified button study omits them. Include both in the full screen proposal unless the reviewer approves moving them elsewhere. |
| full_name_en / full_name_ar | Optional in the frontend contract, absent from this fixture. Possible additional localized column if requested. |
| id / row_version | Internal detail navigation and concurrency control. |
| Row menu and pager | Show the menu only for applicable actions. The full design uses first and last controls as well as previous and next, including disabled boundary states. |

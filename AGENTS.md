# Repository workflow

Use GitHub Codespaces to preview UI changes. Before editing, pull the latest changes from the target GitHub branch and integrate them while preserving local work. For every repository change, verify the result, commit the task's changes, and push the commit to GitHub before handing it back. Use the branch requested for the task. If no branch is specified and the checkout is a temporary cloud branch based on main, push to the repository's main branch. Preserve unrelated local changes and follow any GitHub branch protections.

For Admin panel dropdowns, use the shared onboarding Select with search disabled by default. Enable search when explicitly requested.

## UI redesign approval

Follow [the UI design and approval workflow](ADMIN_UI_DESIGN_WORKFLOW.md) for screen redesigns. Present the mockup, sanitized API responses and field mapping together, and obtain approval for that screen before implementation.

## Admin directory layout

Use the Taxonomy screens in `src/features/admin/taxonomy/Taxonomy.tsx` as the reference for Admin lists and record details. Reuse the shared styles in `src/features/admin/admin.css`. Keep the heading separate, group search and optional filters beside Create, and place a square-edged, fixed-layout table directly below the toolbar. Keep row actions at the trailing edge and keep column headers visible while the records area scrolls within the panel.

For directories with a known total, use `AdminPagination` in the bottom footer alongside the record range and rows-per-page Select. For record details, keep the same sidebar section active and use the Taxonomy Back link, breadcrumbs, heading actions and labeled detail grid. Check both English and Arabic layouts.

## Maintaining live verification tests

Use [LIVE_VERIFICATION_TESTS.md](LIVE_VERIFICATION_TESTS.md) as the shared manual test plan and run history. When a module, API contract, or user workflow changes, add its detailed browser checks in the same change. After verification, append the observed result. Follow [How to contribute verification cases](LIVE_VERIFICATION_TESTS.md#how-to-contribute-verification-cases) for the case format, API examples, and evidence to record. Preserve earlier walkthroughs and run records in full.

# ECCU Engineering Exhibition 2026 Judging Portal

Existing single-page application built with HTML5, CSS3, vanilla JavaScript, Firebase Authentication and Firebase Realtime Database.

## Assessment structure
- **Part A — Technical Report Assessment (50 marks):** Phase 1, assessed using 12 consolidated criteria.
- **Part B — Oral Presentation and Practical Demonstration (30 marks):** Phase 2, assessed using 8 criteria.
- **Total: 80 marks.** No shortlisting threshold or capacity limit applies. All submitted projects proceed to Phase 2.

The current rubric is `ECCU-2026-RUBRIC-V3-2026-12-01`. Previous evaluation records under `/evaluations` and `/evaluationsV2` are preserved untouched. New assessments use `/evaluationsV3`, so historic marks are not reinterpreted under the revised criteria.

## Repository structure
- `index.html` — application shell and role-specific navigation
- `css/styles.css` — institutional responsive styling
- `js/firebase-config.js` — Firebase initialisation
- `js/rubric.js` — two-part criteria, descriptions, scoring scale
- `js/utils.js` — score averaging, final totals, ranking and exports
- `js/app.js` — judge/admin workflows
- `firebase/database.rules.json` — Realtime Database access rules
- `docs/` — setup and database documentation

## Phase operation
1. Admin sets `currentStage` to `A` for Phase 1. Judges assess and submit Part A.
2. Admin changes `currentStage` to `AB` to activate Phase 2. Judges submit Part B.
3. Part A submissions remain locked. Judges may submit only their own score records; administrative corrections remain subject to audit logging.

## Important deployment note
Deploy the updated `firebase/database.rules.json` to the existing Firebase Realtime Database before opening Phase 2. Do not replace the Firebase project or delete existing database data. See `docs/SETUP_AND_DEPLOYMENT.md`.


### Judge panel allocation (Rubric V3)

Administrators configure Part A and Part B panels independently under **Judges → Assessment Panel Allocation**. Each active judge may be assigned to either component, both, or neither. At least three active judges are required for each component. Judges cannot submit a component unless assigned to it. Phase 2 cannot be activated until every active project has a submitted Part A assessment from every judge assigned to Part A.

New Rubric V3 assessments are stored under `/evaluationsV3`; `/evaluations` and `/evaluationsV2` remain untouched. The Part A and Part B averages are calculated independently from valid submitted assessments. An unassigned judge is not counted as a zero.

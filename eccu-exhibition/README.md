# ECCU Engineering Exhibition 2026 Judging Portal

Existing single-page application built with HTML5, CSS3, vanilla JavaScript, Firebase Authentication and Firebase Realtime Database.

## Assessment structure
- **Part A — Technical Report Assessment (50 marks):** Phase 1. It retains all 13 original report criteria (30 marks) and adds six complete engineering-merit criteria (20 marks).
- **Part B — Oral Presentation and Practical Demonstration (30 marks):** Phase 2. It retains all 10 original oral-assessment criteria (15 marks) and adds five complete implementation/demo criteria (15 marks).
- **Total: 80 marks.** No shortlisting threshold or capacity limit applies. All active submitted projects can proceed to Phase 2.

The transferred criteria retain their original maximum marks and are assessed once. All previous evaluation records are retained untouched under `/evaluations`. New two-part submissions use `/evaluationsV2`, so old Part A/B marks are not reinterpreted against the revised rubric.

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

# Firebase Realtime Database Schema & Security Architecture

**Database:** `https://eccu-exhibition-default-rtdb.firebaseio.com`  
**Backend:** Firebase Authentication + Firebase Realtime Database.

## Active assessment model

`/evaluationsV3/{projectId}/{judgeUid}/partA` stores Part A scores (50 marks).  
`/evaluationsV3/{projectId}/{judgeUid}/partB` stores Part B scores (30 marks).

Each component stores `scores`, `total`, feedback fields, `status`, and submission timestamp. Criterion IDs are local to each part. The current rubric is defined in `js/rubric.js`.

Settings use:
- `currentStage: "A"` — Phase 1, Part A open.
- `currentStage: "AB"` — Phase 2 enabled, Part B open.
- `assessmentOpen` — global scoring lock.
- `resultsVisible` — judge visibility of results.
- `panelAssignments` — independently configured judge membership for Part A and Part B.

There are no active shortlisting threshold or capacity settings.

## Historical data preservation

The legacy `/evaluations` tree (including all old Part A, Part B and Part C scores) remains untouched. New assessments use `/evaluationsV3` so old Part A/Part B scores are not misinterpreted under the revised rubric. The new application reads and writes only `/evaluationsV3`; it does not migrate, delete, or redistribute legacy scores. Do not delete them as part of deployment. Existing Part A and Part B scores are also retained in place; because their original rubric weights differ, review existing records before using them as results under the new rubric.

## Security requirements

1. Default root read/write access remains denied.
2. Only authenticated, active users may access authorised records.
3. Judges may create their own submitted Part A and Part B records only when explicitly allocated to the relevant component; they cannot overwrite a submitted component.
4. Part A is available in Phase 1 and remains immutable after submission.
5. Part B judge submissions are permitted only when `currentStage === "AB"`, `assessmentOpen === true`, and the judge is allocated to Part B.
6. Administrators retain project/settings management and audited score correction privileges.

Deploy `firebase/database.rules.json` to the existing RTDB. Preserve users, projects, evaluations, settings, and audit logs.


## Judge panel allocation

`/settings/exhibition/panelAssignments` stores `{ configured, partA: { judgeUid: true }, partB: { judgeUid: true }, updatedAt, updatedBy }`. The administrator manages these independent panels in the Judges page. At least three active judges must be allocated to each component. Realtime Database rules require an explicit assignment for judge submissions to `/evaluationsV3`, and require Part A submissions in stage `A` and Part B submissions in stage `AB`.

The app averages each component independently using only submitted scores. Judges not assigned to a component do not contribute a zero or appear as pending for that component. The admin must complete all assigned Part A submissions for all active projects before activating Phase 2.

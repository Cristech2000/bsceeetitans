/**
 * Optional Server-Side Bootstrap Script (Node.js + firebase-admin)
 * Use this script locally with a Firebase Service Account JSON to provision
 * the initial Administrator account, batch-create Judge accounts, and initialize
 * default exhibition settings in Firebase Realtime Database.
 *
 * Usage:
 *   npm install firebase-admin
 *   export GOOGLE_APPLICATION_CREDENTIALS="./serviceAccountKey.json"
 *   node scripts/provision-users.js
 */

const admin = require("firebase-admin");

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  databaseURL: "https://eccu-exhibition-default-rtdb.firebaseio.com"
});

const auth = admin.auth();
const db = admin.database();

const USERS_TO_PROVISION = [
  {
    email: "admin@eccu.ac.ke",
    password: "ChangeMeImmediately#2026",
    name: "ECCU Chief Administrator",
    role: "admin",
    specialization: "Exhibition Secretariat",
    institution: "Chuka University"
  }
  // Add judge entries below as needed:
  // {
  //   email: "judge1@chuka.ac.ke",
  //   password: "TempPassword#2026",
  //   name: "Dr. Jane Doe",
  //   role: "judge",
  //   specialization: "Electrical & Electronic Engineering",
  //   institution: "Chuka University"
  // }
];

async function bootstrap() {
  for (const u of USERS_TO_PROVISION) {
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(u.email);
      console.log(`Found existing Auth user: ${u.email} (${userRecord.uid})`);
    } catch {
      userRecord = await auth.createUser({
        email: u.email,
        password: u.password,
        displayName: u.name
      });
      console.log(`Created Auth user: ${u.email} (${userRecord.uid})`);
    }

    await db.ref(`users/${userRecord.uid}`).set({
      name: u.name,
      email: u.email,
      role: u.role,
      specialization: u.specialization,
      institution: u.institution,
      active: true,
      createdAt: admin.database.ServerValue.TIMESTAMP
    });
    console.log(`Wrote RTDB profile at /users/${userRecord.uid} [${u.role}]`);
  }

  const settingsRef = db.ref("settings/exhibition");
  const snap = await settingsRef.get();
  if (!snap.exists()) {
    await settingsRef.set({
      exhibitionName: "ECCU Engineering Exhibition 2026",
      eventDate: "2026-12-04",
      venue: "BSL003, Chuka University",
      currentStage: "A",
      assessmentOpen: true,
      submissionsOpen: true,
      resultsVisible: true,
      assessmentDeadline: "2026-12-01T23:59",
      updatedAt: admin.database.ServerValue.TIMESTAMP
    });
    console.log("Initialized default /settings/exhibition node.");
  }

  process.exit(0);
}

bootstrap().catch((err) => {
  console.error("Bootstrap failed:", err);
  process.exit(1);
});

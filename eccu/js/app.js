// ECCU Engineering Exhibition 2026 – Main Application Controller
import {
  auth,
  database,
  provisionJudgeAuthAccount,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  ref,
  get,
  set,
  update,
  push,
  remove,
  onValue,
  serverTimestamp,
  runTransaction
} from "./firebase-config.js";

import {
  EVENT_METADATA,
  DEVELOPMENT_STAGES,
  RUBRIC,
  RUBRIC_VERSION,
  isValidCriterionScore
} from "./rubric.js";

import {
  safe,
  formatDate,
  formatDateTime,
  countWords,
  parseDrivePdfUrl,
  computeProjectMetrics,
  compareProvisionalPartA,
  compareFinalExhibition,
  downloadCSV,
  downloadExcelWorkbook
} from "./utils.js";

// ============================================================================
// APPLICATION STATE
// ============================================================================
const state = {
  user: null,
  profile: null,
  loginIntent: "judge", // "judge" | "admin"
  activeNav: null,
  analysisSub: "awaiting", // "awaiting" | "assessed"
  analysisViewMode: "cards", // "cards" | "table"
  projectsSub: "list", // "list" | "add"
  judgeProvisionMode: "direct", // "direct" | "uid"
  activeProjectId: null,
  activeRubricPart: "partA", // "partA" | "partB"
  pdfZoom: 100,

  // Live Realtime Database collections
  projects: {},
  evaluations: {},
  panelAssignmentsDraft: null,
  users: {},
  announcements: {},
  auditLogs: {},
  settings: {
    exhibitionName: EVENT_METADATA.eventName,
    eventDate: "2026-12-04",
    venue: EVENT_METADATA.venue,
    currentStage: "A",
    assessmentOpen: true,
    submissionsOpen: true,
    resultsVisible: true,
    assessmentDeadline: "",
    panelAssignments: { configured: false, partA: {}, partB: {} }
  },
  unsubscribers: []
};

const $ = (id) => document.getElementById(id);
const isAdmin = () => state.profile?.role === "admin";
const isJudge = () => state.profile?.role === "judge";

// ============================================================================
// TOAST & UI HELPERS
// ============================================================================
function showToast(message, type = "info") {
  const host = $("toastHost");
  if (!host) return;
  const el = document.createElement("div");
  el.className = `toast ${type === "error" ? "error" : type === "success" ? "success" : ""}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 4200);
}

function setBanner(id, text, type = "info") {
  const el = $(id);
  if (!el) return;
  if (!text) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.className = `banner banner-${type}`;
  el.textContent = text;
  el.classList.remove("hidden");
}

function setButtonLoading(btn, loading, defaultText, loadingText = "Processing…") {
  if (!btn) return;
  btn.disabled = loading;
  if (loading) {
    btn.dataset.origText = btn.innerHTML;
    btn.innerHTML = `<span class="spinner-sm"></span>${safe(loadingText)}`;
  } else if (btn.dataset.origText) {
    btn.innerHTML = btn.dataset.origText;
  } else if (defaultText) {
    btn.textContent = defaultText;
  }
}

async function writeAuditLog(entry) {
  try {
    const logRef = push(ref(database, "auditLogs"));
    await set(logRef, {
      ...entry,
      adminUid: state.user?.uid || "system",
      adminName: state.profile?.name || state.user?.email || "Administrator",
      timestamp: serverTimestamp()
    });
  } catch (err) {
    console.warn("Audit log write skipped:", err.message);
  }
}

function clearListeners() {
  while (state.unsubscribers.length) {
    const unsub = state.unsubscribers.pop();
    try {
      if (typeof unsub === "function") unsub();
    } catch (_) {}
  }
}

// ============================================================================
// INITIAL STATIC SELECT POPULATIONS
// ============================================================================
function populateStaticControls() {
  const stageSelects = [$("pStage"), $("editProjStage")];
  for (const sel of stageSelects) {
    if (!sel) continue;
    sel.innerHTML = DEVELOPMENT_STAGES.map(
      (s) => `<option value="${safe(s)}">${safe(s)}</option>`
    ).join("");
  }
  const filterStage = $("analysisStageFilter");
  if (filterStage) {
    filterStage.innerHTML =
      `<option value="">All Development Stages</option>` +
      DEVELOPMENT_STAGES.map(
        (s) => `<option value="${safe(s)}">${safe(s)}</option>`
      ).join("");
  }
}

// ============================================================================
// LOGIN PORTAL & AUTHENTICATION FLOW
// ============================================================================
function setLoginMode(mode) {
  state.loginIntent = mode;
  const isAdm = mode === "admin";
  $("roleTabJudge").classList.toggle("active", !isAdm);
  $("roleTabJudge").setAttribute("aria-selected", String(!isAdm));
  $("roleTabAdmin").classList.toggle("active", isAdm);
  $("roleTabAdmin").setAttribute("aria-selected", String(isAdm));

  $("loginHeading").textContent = isAdm
    ? "Administrator Control Sign-In"
    : "Judge Panel Sign-In";
  $("loginSubtitle").textContent = isAdm
    ? "Sign in with authorised ECCU Executive / Exhibition Administrator credentials to manage projects, judges, and stages."
    : "Sign in with your assigned ECCU judge email and password to review project reports and submit official evaluations.";
  $("loginEmail").placeholder = isAdm ? "admin@eccu.ac.ke" : "judge@chuka.ac.ke";
  $("loginSubmitBtn").textContent = isAdm
    ? "Sign In to Administrator Console"
    : "Sign In to Judging Workspace";
  setBanner("loginErrorBox", "");
}

$("roleTabJudge").onclick = () => setLoginMode("judge");
$("roleTabAdmin").onclick = () => setLoginMode("admin");

$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  setBanner("loginErrorBox", "");
  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;
  if (!email || !password) {
    setBanner("loginErrorBox", "Please enter both your email address and password.", "danger");
    return;
  }

  const btn = $("loginSubmitBtn");
  setButtonLoading(btn, true, "", "Authenticating…");
  try {
    await signInWithEmailAndPassword(auth, email, password);
    // onAuthStateChanged handles role verification and routing
  } catch (err) {
    let friendly = err.message;
    if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password" || err.code === "auth/user-not-found") {
      friendly = "Invalid email address or password. Contact the ECCU Secretariat if you require credential reset.";
    } else if (err.code === "auth/too-many-requests") {
      friendly = "Too many unsuccessful sign-in attempts. Please wait briefly before trying again.";
    }
    setBanner("loginErrorBox", friendly, "danger");
  } finally {
    setButtonLoading(btn, false);
  }
};

$("logoutBtn").onclick = async () => {
  clearListeners();
  await signOut(auth);
  showToast("Signed out of ECCU Judging Portal.");
};

onAuthStateChanged(auth, async (firebaseUser) => {
  const loader = $("authLoader");
  if (!firebaseUser) {
    clearListeners();
    state.user = null;
    state.profile = null;
    $("appShell").classList.add("hidden");
    $("loginView").classList.remove("hidden");
    if (loader) loader.classList.add("hidden");
    return;
  }

  try {
    const userSnap = await get(ref(database, `users/${firebaseUser.uid}`));
    if (!userSnap.exists()) {
      throw new Error(
        "No ECCU portal role profile is linked to this account. Ask the Exhibition Administrator to register your UID."
      );
    }

    const profile = userSnap.val();
    if (profile.active === false) {
      throw new Error(
        "Your ECCU Judging Portal access has been deactivated by the Exhibition Administrator."
      );
    }

    if (!["admin", "judge"].includes(profile.role)) {
      throw new Error("Unauthorised account role. Access restricted to ECCU Judges and Administrators.");
    }

    // Enforce distinct login portal intent if user explicitly selected Admin Sign-In
    if (state.loginIntent === "admin" && profile.role !== "admin") {
      throw new Error(
        "Access Denied: Your account holds a Judge role and cannot sign into the Administrator Console. Switch to Judge Portal Sign-In."
      );
    }

    state.user = firebaseUser;
    state.profile = profile;

    // Record lastLoginAt timestamp quietly
    update(ref(database, `users/${firebaseUser.uid}`), {
      lastLoginAt: serverTimestamp()
    }).catch(() => {});

    bootAuthenticatedSession();
  } catch (err) {
    clearListeners();
    await signOut(auth);
    $("appShell").classList.add("hidden");
    $("loginView").classList.remove("hidden");
    setBanner("loginErrorBox", err.message, "danger");
  } finally {
    if (loader) loader.classList.add("hidden");
  }
});

// ============================================================================
// SESSION BOOTSTRAP & REAL-TIME LISTENERS
// ============================================================================
function bootAuthenticatedSession() {
  $("loginView").classList.add("hidden");
  $("appShell").classList.remove("hidden");

  const adminRole = isAdmin();
  $("sidebarRoleLabel").textContent = adminRole ? "ADMINISTRATOR" : "JUDGE PANEL";
  $("topUserPill").textContent = `${state.profile.name || state.user.email} · ${adminRole ? "Admin" : "Judge"}`;
  $("sideUserName").textContent = state.profile.name || "ECCU Member";
  $("sideUserEmail").textContent = state.profile.email || state.user.email;

  $("judgeNavList").classList.toggle("hidden", adminRole);
  $("adminNavList").classList.toggle("hidden", !adminRole);

  // Attach live RTDB listeners
  clearListeners();

  // 1. Connection status
  const unsubConn = onValue(ref(database, ".info/connected"), (snap) => {
    const connected = snap.val() === true;
    const badge = $("connBadge");
    if (badge) {
      badge.textContent = connected ? "Live Sync" : "Reconnecting…";
      badge.classList.toggle("offline", !connected);
    }
  });
  state.unsubscribers.push(unsubConn);

  // 2. Exhibition settings
  const unsubSettings = onValue(ref(database, "settings/exhibition"), (snap) => {
    if (snap.exists()) {
      state.settings = { ...state.settings, ...snap.val() };
    }
    syncSettingsUI();
    renderAllViews();
  });
  state.unsubscribers.push(unsubSettings);

  // 3. Projects
  const unsubProjects = onValue(ref(database, "projects"), (snap) => {
    state.projects = snap.exists() ? snap.val() : {};
    renderAllViews();
  });
  state.unsubscribers.push(unsubProjects);

  // 4. Evaluations
  const unsubEvals = onValue(ref(database, "evaluationsV3"), (snap) => {
    state.evaluations = snap.exists() ? snap.val() : {};
    renderAllViews();
  });
  state.unsubscribers.push(unsubEvals);

  // 5. Announcements
  const unsubAnn = onValue(ref(database, "announcements"), (snap) => {
    state.announcements = snap.exists() ? snap.val() : {};
    renderAllViews();
  });
  state.unsubscribers.push(unsubAnn);

  // 6. Admin-only collections (users & auditLogs)
  if (adminRole) {
    const unsubUsers = onValue(ref(database, "users"), (snap) => {
      state.users = snap.exists() ? snap.val() : {};
      renderAllViews();
    });
    state.unsubscribers.push(unsubUsers);

    const unsubAudit = onValue(ref(database, "auditLogs"), (snap) => {
      state.auditLogs = snap.exists() ? snap.val() : {};
      renderAuditLogs();
    });
    state.unsubscribers.push(unsubAudit);
  }

  navigateTo(adminRole ? "admin-dashboard" : "judge-dashboard");
}

// ============================================================================
// NAVIGATION & RESPONSIVE DRAWER
// ============================================================================
const PAGE_TITLES = {
  "judge-dashboard": ["Judge Dashboard", "Overview of assigned technical reports and exhibition evaluations"],
  "admin-dashboard": ["Administrator Dashboard", "ECCU Engineering Exhibition 2026 live control & progress"],
  "analysis": ["Project Analysis", "Review technical submissions and complete official scoring rubrics"],
  "assess": ["Project Assessment Workspace", "Side-by-side technical report review and official ECCU score sheet"],
  "projects": ["Projects Management", "Register, edit, and manage exhibition project submissions"],
  "judges": ["Judges Management", "Provision judge credentials and monitor panel assignments"],
  "monitoring": ["Assessment Monitoring", "Real-time completion matrix and audited administrative corrections"],
  "results": ["Results & Rankings", "Aggregated panel averages and data exports"],
  "guidelines": ["Judging Guidelines", "Official two-part criteria, scoring scale and impartiality guidance"],
  "settings": ["System Settings", "Control assessment stages, submission windows, and panel notices"],
  "audit": ["Audit Logs", "Immutable governance record of administrative actions and score corrections"],
  "profile": ["My Profile", "Account credentials, evaluation progress, and password security"]
};

function renderJudgingGuidelines() {
  const host = $("guidelinesCriteria");
  if (!host) return;
  host.innerHTML = ["partA", "partB"].map(key => {
    const part = RUBRIC[key];
    return `<h2>${safe(part.code)} — ${safe(part.title)} (${part.maxMarks} marks)</h2>
      <p>${safe(part.description)}</p>
      <div class="table-wrap"><table><thead><tr><th>No.</th><th>Criterion</th><th>Description</th><th>Max</th></tr></thead>
      <tbody>${part.criteria.map(c => `<tr><td>${c.no}</td><td><strong>${safe(c.title)}</strong></td><td>${safe(c.description)}</td><td class="tabular">${c.max}</td></tr>`).join("")}
      <tr><td colspan="3"><strong>Part total</strong></td><td><strong>${part.maxMarks}</strong></td></tr></tbody></table></div>`;
  }).join("");
}

function navigateTo(pageKey, subKey = null) {
  if (subKey && pageKey === "analysis") {
    state.analysisSub = subKey;
  }
  if (subKey && pageKey === "projects") {
    state.projectsSub = subKey;
  }

  state.activeNav = pageKey;

  document.querySelectorAll(".page-view").forEach((el) => el.classList.remove("active"));
  const target = $(`page-${pageKey}`);
  if (target) target.classList.add("active");
  if (pageKey === "guidelines") renderJudgingGuidelines();

  // Highlight active sidebar items
  document.querySelectorAll(".nav-item").forEach((btn) => {
    const match = btn.dataset.nav === pageKey || (pageKey === "assess" && btn.dataset.nav === "analysis");
    btn.classList.toggle("active", match);
  });

  document.querySelectorAll(".nav-sub-item").forEach((btn) => {
    const match =
      (pageKey === "analysis" && btn.dataset.nav === "analysis" && btn.dataset.sub === state.analysisSub) ||
      (pageKey === "projects" && btn.dataset.nav === "projects" && btn.dataset.sub === state.projectsSub);
    btn.classList.toggle("active", match);
  });

  const [title, sub] = PAGE_TITLES[pageKey] || ["ECCU Judging Portal", ""];
  $("topPageTitle").textContent = title;
  $("topPageSub").textContent = `${state.settings.exhibitionName || EVENT_METADATA.eventName} · ${sub}`;
  $("mobilePageTitle").textContent = title;

  closeMobileSidebar();
  renderAllViews();
}

document.querySelectorAll("[data-nav]").forEach((btn) => {
  btn.addEventListener("click", () => {
    navigateTo(btn.dataset.nav, btn.dataset.sub || null);
  });
});

function closeMobileSidebar() {
  $("sidebar").classList.remove("open");
  $("sidebarBackdrop").classList.remove("show");
}

$("hamburgerBtn").onclick = () => {
  $("sidebar").classList.add("open");
  $("sidebarBackdrop").classList.add("show");
};
$("sidebarBackdrop").onclick = closeMobileSidebar;

// ============================================================================
// HELPER SELECTORS FOR ACTIVE PROJECTS, JUDGES & COMPLETION STATUS
// ============================================================================
function getAllProjectsList() {
  return Object.values(state.projects || {}).sort((a, b) =>
    String(a.projectId || "").localeCompare(String(b.projectId || ""))
  );
}

function getActiveProjectsList() {
  return getAllProjectsList().filter((p) => p.active !== false);
}

function getActiveJudgesList() {
  return Object.entries(state.users || {})
    .map(([uid, u]) => ({ uid, ...u }))
    .filter((u) => u.role === "judge" && u.active !== false)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

function getJudgeProjectEval(projectId, judgeUid) {
  return state.evaluations?.[projectId]?.[judgeUid] || {};
}

function getCurrentStagePartKeys() {
  return state.settings.currentStage === "AB" ? ["partA", "partB"] : ["partA"];
}

function isJudgeAssignedToPart(judgeUid, partKey) {
  const panel = state.settings.panelAssignments;
  // Scoring is unavailable until the administrator explicitly saves both panels.
  // This prevents unintended submissions before judge allocation is configured.
  return panel?.configured === true && panel?.[partKey]?.[judgeUid] === true;
}

function getAssignedPartsForCurrentStage(judgeUid) {
  return getCurrentStagePartKeys().filter((partKey) => isJudgeAssignedToPart(judgeUid, partKey));
}

function getAssignedJudgesForPart(partKey) {
  return getActiveJudgesList().filter((judge) => isJudgeAssignedToPart(judge.uid, partKey));
}

function getJudgePartProgress(projectId, judgeUid, partKeys = getAssignedPartsForCurrentStage(judgeUid)) {
  const ev = getJudgeProjectEval(projectId, judgeUid);
  const submitted = partKeys.filter((partKey) => ev[partKey]?.status === "submitted");
  return { required: partKeys.length, submitted: submitted.length, complete: partKeys.length === 0 || submitted.length === partKeys.length };
}

/** A judge is complete when every component assigned to them in the active phase is submitted. */
function isJudgeCompleteForCurrentStage(projectId, judgeUid) {
  return getJudgePartProgress(projectId, judgeUid).complete;
}

// ============================================================================
// RENDER ORCHESTRATOR
// ============================================================================
function renderAllViews() {
  if (!state.user || !state.profile) return;

  updateHeaderIndicators();
  updateSidebarBadges();

  if (isJudge()) {
    renderJudgeDashboard();
    renderJudgeProfile();
  }
  if (isAdmin()) {
    renderAdminDashboard();
    renderAdminProjects();
    renderAdminJudges();
    renderMonitoringMatrix();
    renderAdminAnnouncements();
  }

  renderProjectAnalysis();
  renderResultsAndRankings();

  if (state.activeNav === "assess" && state.activeProjectId) {
    renderAssessmentRubric();
  }
}

function updateHeaderIndicators() {
  const isStage2 = state.settings.currentStage === "AB";
  const pill = $("stagePill");
  const mobBadge = $("mobileStageBadge");

  if (isStage2) {
    pill.textContent = "Phase 2: Oral Presentation and Demonstration (Part B · 30 Marks)";
    pill.classList.add("stage-2");
    mobBadge.textContent = "Stage 2 (80)";
    mobBadge.className = "badge badge-green";
  } else {
    pill.textContent = "Phase 1: Technical Report Assessment (Part A · 50 Marks)";
    pill.classList.remove("stage-2");
    mobBadge.textContent = "Phase 1 (50)";
    mobBadge.className = "badge badge-amber";
  }

  const dl = state.settings.assessmentDeadline;
  $("deadlinePill").textContent = dl
    ? `Deadline: ${dl.replace("T", " ")}`
    : `Event: ${state.settings.eventDate || "2026-12-04"}`;
}

function updateSidebarBadges() {
  const activeProjs = getActiveProjectsList();
  if (isJudge()) {
    const done = activeProjs.filter((p) =>
      isJudgeCompleteForCurrentStage(p.projectId, state.user.uid)
    ).length;
    const awaiting = activeProjs.length - done;
    $("badgeAwaiting").textContent = awaiting;
    $("badgeAwaitingSub").textContent = awaiting;
    $("badgeAssessedSub").textContent = done;
  }
  if (isAdmin()) {
    $("badgeAdminProjects").textContent = activeProjs.length;
    $("badgeAdminJudges").textContent = getActiveJudgesList().length;
  }
}

function renderAnnouncementsMarkup() {
  const list = Object.entries(state.announcements || {})
    .map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (!list.length) return "";
  return list
    .slice(0, 3)
    .map(
      (a) => `
      <div class="banner ${a.priority === "urgent" ? "banner-danger" : "banner-gold"}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong>${a.priority === "urgent" ? "URGENT NOTICE: " : "ANNOUNCEMENT: "}${safe(a.title)}</strong>
          <span style="font-size:11.5px;opacity:0.85;">${formatDateTime(a.createdAt)}</span>
        </div>
        <div style="margin-top:4px;">${safe(a.message)}</div>
      </div>`
    )
    .join("");
}

// ============================================================================
// 1. JUDGE DASHBOARD
// ============================================================================
function renderJudgeDashboard() {
  const activeProjs = getActiveProjectsList();
  const uid = state.user.uid;
  const assignedParts = getAssignedPartsForCurrentStage(uid);
  const hasAssignment = assignedParts.length > 0;
  const assignedText = assignedParts.map((key) => RUBRIC[key].code).join(" + ");

  const assessedList = hasAssignment
    ? activeProjs.filter((p) => isJudgeCompleteForCurrentStage(p.projectId, uid))
    : [];
  const awaitingList = hasAssignment
    ? activeProjs.filter((p) => !isJudgeCompleteForCurrentStage(p.projectId, uid))
    : [];

  const total = hasAssignment ? activeProjs.length : 0;
  const done = assessedList.length;
  const pending = awaitingList.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  $("jKpiTotal").textContent = total;
  $("jKpiAssessed").textContent = done;
  $("jKpiAssessedFoot").textContent = hasAssignment ? `Assigned component(s): ${assignedText}` : "No component assigned in the active phase";
  $("jKpiPending").textContent = pending;
  $("jKpiPercent").textContent = `${pct}%`;
  $("jProgressFill").style.width = `${pct}%`;
  $("jProgressLabel").textContent = hasAssignment ? `${done} of ${total} projects completed` : "No active assessment assignments";

  $("jAnnouncementsBox").innerHTML = renderAnnouncementsMarkup();

  if (!hasAssignment) {
    $("jRecentProjects").innerHTML = `<div class="banner banner-info" style="margin:0;">You do not have an assessment component assigned for the current phase. ${state.settings.currentStage === "A" ? "You may be assigned to Part B when Phase 2 is activated." : "Please contact the administrator if you expected an assignment."}</div>`;
  } else {
    $("jRecentProjects").innerHTML = awaitingList.length === 0
      ? `<div class="banner banner-success" style="margin:0;">All active projects assigned to you have been assessed for ${safe(assignedText)}.</div>`
      : `<div class="table-wrap"><table>
          <thead><tr><th>ID</th><th>Project Title</th><th>Stage</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${awaitingList.slice(0, 6).map((p) => {
              const ev = getJudgeProjectEval(p.projectId, uid);
              const missingParts = assignedParts.filter((key) => ev[key]?.status !== "submitted");
              const status = missingParts.map((key) => `${RUBRIC[key].code} pending`).join(" · ");
              return `<tr>
                <td class="mono"><strong>${safe(p.projectId)}</strong></td>
                <td><div style="font-weight:600;color:var(--navy);">${safe(p.title)}</div><div style="font-size:12px;color:var(--muted);">${safe(p.students)}</div></td>
                <td><span class="badge badge-muted">${safe(p.developmentStage || "Project")}</span></td>
                <td><span class="badge badge-amber">${safe(status)}</span></td>
                <td><button type="button" class="btn btn-primary btn-sm" data-open-project="${safe(p.projectId)}">Assess ${safe(missingParts.map((key) => RUBRIC[key].code).join(" + "))}</button></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table></div>`;
  }

  $("jRecentAssessed").innerHTML = assessedList.length === 0
    ? `<p style="color:var(--muted);font-size:13.5px;margin:0;">${hasAssignment ? "No completed evaluations submitted yet." : "No projects are currently assigned to you in this phase."}</p>`
    : `<div class="table-wrap"><table>
        <thead><tr><th>ID</th><th>Project</th><th>Your Score</th><th>Action</th></tr></thead>
        <tbody>
          ${assessedList.slice(0, 6).map((p) => {
            const ev = getJudgeProjectEval(p.projectId, uid);
            const score = assignedParts.reduce((sum, key) => sum + Number(ev[key]?.total || 0), 0);
            const max = assignedParts.reduce((sum, key) => sum + RUBRIC[key].maxMarks, 0);
            return `<tr><td class="mono">${safe(p.projectId)}</td><td style="font-weight:600;">${safe(p.title)}</td>
              <td class="tabular"><span class="badge badge-green">${score.toFixed(1)} / ${max}</span></td>
              <td><button type="button" class="btn btn-outline btn-sm" data-open-project="${safe(p.projectId)}">View</button></td></tr>`;
          }).join("")}
        </tbody>
      </table></div>`;

  bindOpenProjectButtons();
}

// ============================================================================
// 2. ADMINISTRATOR DASHBOARD
// ============================================================================
function renderAdminDashboard() {
  const activeProjs = getActiveProjectsList();
  const activeJudges = getActiveJudgesList();
  const activeParts = getCurrentStagePartKeys();
  let expectedPairs = 0;
  let completedPairs = 0;

  for (const partKey of activeParts) {
    const assigned = getAssignedJudgesForPart(partKey);
    expectedPairs += activeProjs.length * assigned.length;
    for (const project of activeProjs) {
      for (const judge of assigned) {
        if (getJudgeProjectEval(project.projectId, judge.uid)[partKey]?.status === "submitted") completedPairs++;
      }
    }
  }

  const pendingPairs = Math.max(0, expectedPairs - completedPairs);
  const pct = expectedPairs ? Math.round((completedPairs / expectedPairs) * 100) : 0;
  $("aKpiProjects").textContent = activeProjs.length;
  $("aKpiJudges").textContent = activeJudges.length;
  $("aKpiCompleted").textContent = completedPairs;
  $("aKpiCompletedFoot").textContent = state.settings.panelAssignments?.configured === true
    ? `${activeParts.map((key) => RUBRIC[key].code).join(" + ")} assigned submissions`
    : "Save judge allocations in Judges Management to begin scoring";
  $("aKpiPending").textContent = pendingPairs;
  $("aKpiPercent").textContent = `${pct}%`;
  $("aProgressFill").style.width = `${pct}%`;

  const statusBadge = $("aSystemStatusBadge");
  statusBadge.textContent = state.settings.assessmentOpen ? "Scoring Open" : "Scoring Locked";
  statusBadge.className = `badge ${state.settings.assessmentOpen ? "badge-green" : "badge-red"}`;
  $("aAnnouncementsBox").innerHTML = renderAnnouncementsMarkup();

  $("aProjectProgressChart").innerHTML = activeProjs.length === 0
    ? `<p style="color:var(--muted);margin:0;">No active projects registered yet.</p>`
    : activeProjs.map((project) => {
        let required = 0, submitted = 0;
        for (const partKey of activeParts) {
          const assigned = getAssignedJudgesForPart(partKey);
          required += assigned.length;
          submitted += assigned.filter((judge) => getJudgeProjectEval(project.projectId, judge.uid)[partKey]?.status === "submitted").length;
        }
        const pPct = required ? Math.round((submitted / required) * 100) : 0;
        return `<div><div class="bar-item-head"><span><strong class="mono">${safe(project.projectId)}</strong> — ${safe(project.title)}</span>
          <span class="tabular" style="font-weight:700;color:var(--navy);">${submitted}/${required} component assessments (${pPct}%)</span></div>
          <div class="progress-track" style="margin:3px 0 0;"><div class="progress-fill ${pPct === 100 ? "" : "gold"}" style="width:${pPct}%"></div></div></div>`;
      }).join("");

  $("aJudgeActivityList").innerHTML = activeJudges.length === 0
    ? `<p style="color:var(--muted);margin:0;">No active judges registered yet.</p>`
    : `<div class="table-wrap"><table><thead><tr><th>Judge</th><th>Assigned Parts</th><th>Completed</th><th>Progress</th></tr></thead><tbody>
        ${activeJudges.map((judge) => {
          const judgeParts = activeParts.filter((key) => isJudgeAssignedToPart(judge.uid, key));
          const required = judgeParts.length * activeProjs.length;
          let completed = 0;
          for (const project of activeProjs) for (const key of judgeParts) {
            if (getJudgeProjectEval(project.projectId, judge.uid)[key]?.status === "submitted") completed++;
          }
          const jPct = required ? Math.round((completed / required) * 100) : 0;
          return `<tr><td><div style="font-weight:600;">${safe(judge.name)}</div><div style="font-size:11.5px;color:var(--muted);">${safe(judge.email)}</div></td>
            <td>${safe(judgeParts.map((key) => RUBRIC[key].code).join(" + ") || "No current assignment")}</td>
            <td class="tabular">${completed} / ${required}</td><td><span class="badge ${required && jPct === 100 ? "badge-green" : "badge-amber"}">${required ? `${jPct}%` : "—"}</span></td></tr>`;
        }).join("")}
      </tbody></table></div>`;
}

// ============================================================================
// 3. PROJECT ANALYSIS (AWAITING & ASSESSED SUB-VIEWS)
// ============================================================================
$("analysisTabAwaiting").onclick = () => {
  state.analysisSub = "awaiting";
  renderProjectAnalysis();
};
$("analysisTabAssessed").onclick = () => {
  state.analysisSub = "assessed";
  renderProjectAnalysis();
};
$("viewToggleCards").onclick = () => {
  state.analysisViewMode = "cards";
  renderProjectAnalysis();
};
$("viewToggleTable").onclick = () => {
  state.analysisViewMode = "table";
  renderProjectAnalysis();
};
$("analysisSearch").oninput = renderProjectAnalysis;
$("analysisFacultyFilter").onchange = renderProjectAnalysis;
$("analysisStageFilter").onchange = renderProjectAnalysis;

function renderProjectAnalysis() {
  const isAwaiting = state.analysisSub === "awaiting";
  $("analysisTabAwaiting").classList.toggle("active", isAwaiting);
  $("analysisTabAssessed").classList.toggle("active", !isAwaiting);

  $("viewToggleCards").className = `btn btn-sm ${state.analysisViewMode === "cards" ? "btn-primary" : "btn-outline"}`;
  $("viewToggleTable").className = `btn btn-sm ${state.analysisViewMode === "table" ? "btn-primary" : "btn-outline"}`;

  const activeProjs = getActiveProjectsList();
  if (isJudge() && getAssignedPartsForCurrentStage(state.user.uid).length === 0) {
    $("analysisContainer").innerHTML = `<div class="card"><div class="banner banner-info" style="margin:0;">You have no assessment component assigned for the active phase. Please contact the administrator if you expected an assignment.</div></div>`;
    return;
  }

  // Populate dynamic faculty dropdown preserving selection
  const facSelect = $("analysisFacultyFilter");
  const curFac = facSelect.value;
  const faculties = [...new Set(activeProjs.map((p) => p.faculty).filter(Boolean))];
  facSelect.innerHTML =
    `<option value="">All Faculties</option>` +
    faculties.map((f) => `<option value="${safe(f)}" ${f === curFac ? "selected" : ""}>${safe(f)}</option>`).join("");

  const q = ($("analysisSearch").value || "").toLowerCase().trim();
  const stageF = $("analysisStageFilter").value;
  const uid = state.user.uid;
  const isStage2 = state.settings.currentStage === "AB";
  const judgePartsForStage = isJudge() ? getAssignedPartsForCurrentStage(uid) : [];

  const filtered = activeProjs.filter((p) => {
    // For Judges: filter by awaiting vs assessed for active stage
    if (isJudge()) {
      const complete = isJudgeCompleteForCurrentStage(p.projectId, uid);
      if (isAwaiting && complete) return false;
      if (!isAwaiting && !complete) return false;
    } else {
      // For Admins: awaiting = fewer than all active judges complete; assessed = >= 1 evaluation
      const evalCount = Object.keys(state.evaluations?.[p.projectId] || {}).length;
      if (!isAwaiting && evalCount === 0) return false;
    }

    if (curFac && p.faculty !== curFac) return false;
    if (stageF && p.developmentStage !== stageF) return false;
    if (q) {
      const hay = `${p.projectId} ${p.title} ${p.students} ${p.department}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const container = $("analysisContainer");
  if (filtered.length === 0) {
    container.innerHTML = `<div class="card"><p style="margin:0;color:var(--muted);">No projects match the current filter criteria.</p></div>`;
    return;
  }

  if (state.analysisViewMode === "table") {
    container.innerHTML = `<div class="table-wrap"><table>
      <thead>
        <tr>
          <th>Project ID</th>
          <th>Project Title &amp; Team</th>
          <th>Faculty / Dept</th>
          <th>Development Stage</th>
          <th>Submitted</th>
          <th>Status / Score</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${filtered
          .map((p) => {
            const ev = getJudgeProjectEval(p.projectId, uid);
            const partADone = ev.partA?.status === "submitted";
            const allDone = isJudge() && isJudgeCompleteForCurrentStage(p.projectId, uid);
            let statusHtml = `<span class="badge badge-amber">Awaiting Assessment</span>`;
            if (isAdmin()) {
              const cnt = Object.keys(state.evaluations?.[p.projectId] || {}).length;
              statusHtml = `<span class="badge badge-blue">${cnt} Judge(s) Scored</span>`;
            } else if (allDone) {
              const assignedSingle = judgePartsForStage.length === 1 ? judgePartsForStage[0] : null;
              const tot = assignedSingle
                ? (ev[assignedSingle]?.total ?? 0)
                : (ev.partA?.total ?? 0) + (ev.partB?.total ?? 0);
              const max = assignedSingle ? RUBRIC[assignedSingle].maxMarks : 80;
              const label = assignedSingle ? `${RUBRIC[assignedSingle].code} submitted` : "Submitted";
              statusHtml = `<span class="badge badge-green">${label} (${tot.toFixed(1)} / ${max})</span>`;
            } else if (partADone && isStage2 && judgePartsForStage.includes("partB")) {
              statusHtml = `<span class="badge badge-blue">Part A: ${ev.partA.total}/50 · Part B pending</span>`;
            }

            return `<tr>
              <td class="mono"><strong>${safe(p.projectId)}</strong></td>
              <td>
                <div style="font-weight:700;color:var(--navy);">${safe(p.title)}</div>
                <div style="font-size:12px;color:var(--muted);">${safe(p.students)}</div>
              </td>
              <td>
                <div>${safe(p.faculty)}</div>
                <div style="font-size:12px;color:var(--muted);">${safe(p.department)}</div>
              </td>
              <td><span class="badge badge-muted">${safe(p.developmentStage || "—")}</span></td>
              <td>${formatDate(p.createdAt)}</td>
              <td>${statusHtml}</td>
              <td>
                <button type="button" class="btn ${allDone ? "btn-outline" : "btn-primary"} btn-sm" data-open-project="${safe(p.projectId)}">
                  ${isAdmin() ? "Inspect Report" : allDone ? "View Evaluation" : partADone && isStage2 ? "Score Part B" : "Assess Project"}
                </button>
              </td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table></div>`;
  } else {
    container.innerHTML = `<div class="project-grid">
      ${filtered
        .map((p) => {
          const ev = getJudgeProjectEval(p.projectId, uid);
          const partADone = ev.partA?.status === "submitted";
          const allDone = isJudge() && isJudgeCompleteForCurrentStage(p.projectId, uid);

          let badgeHtml = `<span class="badge badge-amber">Awaiting Assessment</span>`;
          if (isAdmin()) {
            const cnt = Object.keys(state.evaluations?.[p.projectId] || {}).length;
            badgeHtml = `<span class="badge badge-blue">${cnt} Evaluation(s)</span>`;
          } else if (allDone) {
            const assignedSingle = judgePartsForStage.length === 1 ? judgePartsForStage[0] : null;
            const tot = assignedSingle
              ? (ev[assignedSingle]?.total ?? 0)
              : (ev.partA?.total ?? 0) + (ev.partB?.total ?? 0);
            const max = assignedSingle ? RUBRIC[assignedSingle].maxMarks : 80;
            const label = assignedSingle ? `${RUBRIC[assignedSingle].code} assessed` : "Assessed";
            badgeHtml = `<span class="badge badge-green">${label} · ${tot.toFixed(1)}/${max}</span>`;
          } else if (partADone && isStage2 && judgePartsForStage.includes("partB")) {
            badgeHtml = `<span class="badge badge-blue">Part A Done · Part B Pending</span>`;
          }

          return `<div class="project-card">
            <div>
              <div class="project-card-top">
                <span class="badge badge-navy mono">${safe(p.projectId)}</span>
                ${badgeHtml}
              </div>
              <h3>${safe(p.title)}</h3>
              <div class="project-meta-list">
                <div><strong>Team:</strong> ${safe(p.students)}</div>
                <div><strong>Faculty:</strong> ${safe(p.faculty)}</div>
                <div><strong>Department:</strong> ${safe(p.department || "—")}</div>
                <div><strong>Stage:</strong> ${safe(p.developmentStage || "—")}</div>
              </div>
            </div>
            <div class="project-card-actions">
              <span style="font-size:12px;color:var(--muted);">Added ${formatDate(p.createdAt)}</span>
              <button type="button" class="btn ${allDone ? "btn-outline" : "btn-primary"} btn-sm" data-open-project="${safe(p.projectId)}">
                ${isAdmin() ? "Open Report" : allDone ? "View Evaluation" : partADone && isStage2 ? "Score Part B" : "Assess Project"}
              </button>
            </div>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  bindOpenProjectButtons();
}

function bindOpenProjectButtons() {
  document.querySelectorAll("[data-open-project]").forEach((btn) => {
    btn.onclick = () => openAssessmentWorkspace(btn.dataset.openProject);
  });
}

// ============================================================================
// 4. SPLIT-SCREEN PROJECT ASSESSMENT WORKSPACE
// ============================================================================
function openAssessmentWorkspace(projectId) {
  const project = state.projects?.[projectId];
  if (!project) {
    showToast("Project record not found.", "error");
    return;
  }

  state.activeProjectId = projectId;
  state.pdfZoom = 100;

  // Choose the first assigned component that remains to be assessed.
  const ev = getJudgeProjectEval(projectId, state.user.uid);
  if (isJudge()) {
    const assignedParts = getAssignedPartsForCurrentStage(state.user.uid);
    if (!assignedParts.length) {
      showToast("You do not have an assessment component assigned in the active phase.", "error");
      return;
    }
    state.activeRubricPart = assignedParts.find((key) => ev[key]?.status !== "submitted") || assignedParts[0];
  } else {
    state.activeRubricPart = "partA";
  }

  $("assessProjectId").textContent = project.projectId;
  $("assessStageBadge").textContent = project.developmentStage || "Declared Stage";
  $("assessTitle").textContent = project.title;
  $("assessStudents").textContent = project.regNumbers
    ? `${project.students} (${project.regNumbers})`
    : project.students || "—";
  $("assessFaculty").textContent = project.faculty || "—";
  $("assessDept").textContent = project.department || "—";

  if (project.teamRepContact && isAdmin()) {
    $("assessRepContact").textContent = project.teamRepContact;
    $("assessRepWrap").classList.remove("hidden");
  } else {
    $("assessRepWrap").classList.add("hidden");
  }

  $("assessAbstractBox").textContent = project.abstract || "No abstract recorded.";
  $("assessAbstractBox").classList.add("hidden");
  $("toggleAbstractBtn").textContent = "Show Abstract";

  // Configure PDF iframe preview
  const parsedUrl = parseDrivePdfUrl(project.reportUrl);
  $("pdfFrame").src = parsedUrl.valid ? parsedUrl.previewUrl : "";
  $("pdfOpenExt").href = parsedUrl.valid ? parsedUrl.viewUrl : project.reportUrl || "#";
  applyPdfZoom();

  // Reset mobile tabs
  $("mobTabPdf").classList.add("active");
  $("mobTabScore").classList.remove("active");
  $("pdfPanel").classList.remove("mobile-hide");
  $("scorePanel").classList.remove("mobile-hide");

  navigateTo("assess");
}

$("assessBackBtn").onclick = () => navigateTo("analysis");

$("toggleAbstractBtn").onclick = () => {
  const box = $("assessAbstractBox");
  const hidden = box.classList.toggle("hidden");
  $("toggleAbstractBtn").textContent = hidden ? "Show Abstract" : "Hide Abstract";
};

$("toggleScaleBtn").onclick = () => {
  $("scaleDrawer").classList.toggle("hidden");
};

function applyPdfZoom() {
  const frame = $("pdfFrame");
  const z = state.pdfZoom;
  $("pdfZoomLabel").textContent = `${z}%`;
  frame.style.width = `${z}%`;
  frame.style.height = `${z}%`;
}

$("pdfZoomIn").onclick = () => {
  state.pdfZoom = Math.min(160, state.pdfZoom + 15);
  applyPdfZoom();
};
$("pdfZoomOut").onclick = () => {
  state.pdfZoom = Math.max(85, state.pdfZoom - 15);
  applyPdfZoom();
};
$("pdfZoomReset").onclick = () => {
  state.pdfZoom = 100;
  applyPdfZoom();
};
$("pdfReloadBtn").onclick = () => {
  const frame = $("pdfFrame");
  const src = frame.src;
  frame.src = "";
  setTimeout(() => { frame.src = src; }, 80);
};

// Mobile workspace tabs
$("mobTabPdf").onclick = () => {
  $("mobTabPdf").classList.add("active");
  $("mobTabScore").classList.remove("active");
  $("pdfPanel").classList.remove("mobile-hide");
  $("scorePanel").classList.add("mobile-hide");
};
$("mobTabScore").onclick = () => {
  $("mobTabScore").classList.add("active");
  $("mobTabPdf").classList.remove("active");
  $("scorePanel").classList.remove("mobile-hide");
  $("pdfPanel").classList.add("mobile-hide");
};

document.querySelectorAll(".part-tab").forEach((tabBtn) => {
  tabBtn.onclick = () => {
    state.activeRubricPart = tabBtn.dataset.part;
    renderAssessmentRubric();
  };
});

function renderAssessmentRubric() {
  const project = state.projects?.[state.activeProjectId];
  if (!project) return;

  const partKey = state.activeRubricPart;
  const rubricPart = RUBRIC[partKey];
  const isStage2 = state.settings.currentStage === "AB";
  const judgeAssigned = !isJudge() || isJudgeAssignedToPart(state.user.uid, partKey);
  const stageLocked = partKey === "partB" && !isStage2;
  const scoringClosed = state.settings.assessmentOpen === false;

  const evRecord = getJudgeProjectEval(project.projectId, state.user.uid);
  const existingPart = evRecord?.[partKey];
  const alreadySubmitted = existingPart?.status === "submitted";

  // Update Part tab active & locked states
  document.querySelectorAll(".part-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.part === partKey);
    const pLocked = (t.dataset.part === "partB" && !isStage2) || (isJudge() && !isJudgeAssignedToPart(state.user.uid, t.dataset.part));
    t.classList.toggle("locked", pLocked);
    t.style.display = isJudge() && !isJudgeAssignedToPart(state.user.uid, t.dataset.part) ? "none" : "";
  });

  // Top status badge
  const statusBadge = $("assessStatusBadge");
  if (alreadySubmitted) {
    statusBadge.textContent = `${rubricPart.code} Submitted (${existingPart.total} / ${rubricPart.maxMarks})`;
    statusBadge.className = "badge badge-green";
  } else if (!judgeAssigned) {
    statusBadge.textContent = `${rubricPart.code} Not Assigned to You`;
    statusBadge.className = "badge badge-muted";
  } else if (stageLocked) {
    statusBadge.textContent = `${rubricPart.code} Locked Until Phase 2`;
    statusBadge.className = "badge badge-muted";
  } else {
    statusBadge.textContent = `${rubricPart.code} Awaiting Submission`;
    statusBadge.className = "badge badge-amber";
  }

  $("rubricPartHeader").innerHTML = `
    <strong>${safe(rubricPart.code)} — ${safe(rubricPart.title)} (${rubricPart.maxMarks} Marks)</strong>
    <div style="margin-top:3px;">${safe(rubricPart.description)}</div>
  `;

  // Lock banner
  const lockBanner = $("evalLockBanner");
  if (isAdmin()) {
    lockBanner.className = "banner banner-info";
    lockBanner.innerHTML = `<strong>Administrator Inspection Mode:</strong> You are viewing the official rubric and report preview. To modify a submitted judge score sheet with an audit trail, use <strong>Assessment Monitoring</strong>.`;
    lockBanner.classList.remove("hidden");
  } else if (alreadySubmitted) {
    lockBanner.className = "banner banner-success";
    lockBanner.innerHTML = `<strong>Official Evaluation Locked:</strong> You submitted ${safe(rubricPart.code)} on ${formatDateTime(existingPart.submittedAt)} with a total of <strong>${existingPart.total} / ${rubricPart.maxMarks}</strong>. Contact the Exhibition Administrator if a panel moderation correction is required.`;
    lockBanner.classList.remove("hidden");
  } else if (!judgeAssigned) {
    lockBanner.className = "banner banner-info";
    lockBanner.innerHTML = `<strong>Not Assigned:</strong> You are not allocated to assess ${safe(rubricPart.code)}. The administrator manages Part A and Part B panel assignments.`;
    lockBanner.classList.remove("hidden");
  } else if (stageLocked) {
    lockBanner.className = "banner banner-gold";
    lockBanner.innerHTML = `<strong>Phase 2 Lock:</strong> ${safe(rubricPart.code)} is locked until the administrator activates Phase 2.`;
    lockBanner.classList.remove("hidden");
  } else if (scoringClosed) {
    lockBanner.className = "banner banner-danger";
    lockBanner.innerHTML = `<strong>Scoring Window Closed:</strong> The Exhibition Administrator has temporarily closed evaluation submissions.`;
    lockBanner.classList.remove("hidden");
  } else {
    lockBanner.classList.add("hidden");
  }

  const readOnly = isAdmin() || alreadySubmitted || stageLocked || scoringClosed || !judgeAssigned;

  $("criteriaContainer").innerHTML = rubricPart.criteria
    .map((c) => {
      const savedVal = existingPart?.scores?.[c.id];
      const options = [];
      for (let v = 0; v <= c.max + 1e-6; v += 0.5) {
        const rounded = Number(v.toFixed(1));
        const selected = savedVal !== undefined && Math.abs(Number(savedVal) - rounded) < 1e-6 ? "selected" : "";
        options.push(`<option value="${rounded}" ${selected}>${rounded.toFixed(1)}</option>`);
      }

      return `
        <div class="criterion-row">
          <div class="criterion-head">
            <div>
              <div class="criterion-title">${c.no}. ${safe(c.title)} <span class="badge badge-muted">Max: ${c.max}</span></div>
              <div class="criterion-desc">${safe(c.description)}</div>
            </div>
            <select class="criterion-select tabular" data-crit-id="${c.id}" data-crit-max="${c.max}" ${readOnly ? "disabled" : ""}>
              <option value="">Select</option>
              ${options.join("")}
            </select>
          </div>
        </div>
      `;
    })
    .join("");

  $("evalStrengths").value = existingPart?.strengths || "";
  $("evalRecommendations").value = existingPart?.recommendations || "";
  $("evalNotes").value = existingPart?.notes || "";

  $("evalStrengths").disabled = readOnly;
  $("evalRecommendations").disabled = readOnly;
  $("evalNotes").disabled = readOnly;
  $("submitEvalBtn").classList.toggle("hidden", readOnly);
  setBanner("evalInlineMsg", "");

  document.querySelectorAll("[data-crit-id]").forEach((sel) => {
    sel.onchange = updateRunningRubricTotal;
  });

  updateRunningRubricTotal();
}

function updateRunningRubricTotal() {
  const partKey = state.activeRubricPart;
  const rubricPart = RUBRIC[partKey];
  if (!isAdmin() && (!isJudgeAssignedToPart(state.user.uid, partKey) || (partKey === "partA" && state.settings.currentStage !== "A") || (partKey === "partB" && state.settings.currentStage !== "AB"))) {
    setBanner("evalInlineMsg", "You are not allocated to submit this component in the active assessment phase.", "danger");
    return;
  }
  const selects = [...document.querySelectorAll("[data-crit-id]")];

  let sum = 0;
  let scoredCount = 0;
  for (const s of selects) {
    if (s.value !== "") {
      sum += Number(s.value);
      scoredCount++;
    }
  }

  $("runningTotalLabel").textContent = `${rubricPart.code} Running Total`;
  $("runningTotalSub").textContent = `${scoredCount} of ${rubricPart.criteria.length} criteria scored`;
  $("runningTotalValue").textContent = `${sum.toFixed(1)} / ${rubricPart.maxMarks}`;
}

let pendingEvaluationPayload = null;

$("submitEvalBtn").onclick = () => {
  setBanner("evalInlineMsg", "");
  const project = state.projects?.[state.activeProjectId];
  if (!project) return;

  const partKey = state.activeRubricPart;
  const rubricPart = RUBRIC[partKey];
  const selects = [...document.querySelectorAll("[data-crit-id]")];

  const scores = {};
  const missing = [];
  let total = 0;

  for (const sel of selects) {
    const cid = sel.dataset.critId;
    const max = Number(sel.dataset.critMax);
    const critObj = rubricPart.criteria.find((c) => c.id === cid);
    if (sel.value === "" || !isValidCriterionScore(sel.value, max)) {
      missing.push(`${critObj.no}. ${critObj.title}`);
    } else {
      const val = Number(sel.value);
      scores[cid] = val;
      total += val;
    }
  }

  if (missing.length > 0) {
    setBanner(
      "evalInlineMsg",
      `Complete all ${rubricPart.criteria.length} criteria before submitting. Missing: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` (+${missing.length - 3} more)` : ""}.`,
      "danger"
    );
    return;
  }

  total = Number(total.toFixed(2));
  const strengths = $("evalStrengths").value.trim();
  const recommendations = $("evalRecommendations").value.trim();
  const notes = $("evalNotes").value.trim();

  pendingEvaluationPayload = {
    projectId: project.projectId,
    projectTitle: project.title,
    partKey,
    rubricPart,
    scores,
    total,
    strengths,
    recommendations,
    notes
  };

  $("confirmSubmitTitle").textContent = `Confirm ${rubricPart.code} Submission — ${project.projectId}`;
  $("confirmSubmitBody").innerHTML = `
    <div class="banner banner-gold">
      <strong>Finality Notice:</strong> Once confirmed, your <strong>${safe(rubricPart.code)}</strong> evaluation is permanently recorded and locked. Only the Exhibition Administrator can apply audited panel moderation corrections.
    </div>
    <p style="margin:0 0 10px;"><strong>Project:</strong> ${safe(project.title)} (<span class="mono">${safe(project.projectId)}</span>)</p>
    <div class="table-wrap" style="margin-bottom:12px;">
      <table>
        <thead><tr><th>Criterion</th><th>Awarded</th><th>Max</th></tr></thead>
        <tbody>
          ${rubricPart.criteria
            .map(
              (c) => `<tr>
                <td>${c.no}. ${safe(c.title)}</td>
                <td class="tabular"><strong>${scores[c.id].toFixed(1)}</strong></td>
                <td class="tabular">${c.max}</td>
              </tr>`
            )
            .join("")}
          <tr style="background:#f3f6fa;">
            <td><strong>${safe(rubricPart.code)} TOTAL</strong></td>
            <td class="tabular"><strong style="color:var(--navy);font-size:15px;">${total.toFixed(1)}</strong></td>
            <td class="tabular"><strong>${rubricPart.maxMarks}</strong></td>
          </tr>
        </tbody>
      </table>
    </div>
    ${strengths ? `<p style="font-size:13px;margin:4px 0;"><strong>Strengths:</strong> ${safe(strengths)}</p>` : ""}
    ${recommendations ? `<p style="font-size:13px;margin:4px 0;"><strong>Recommendations:</strong> ${safe(recommendations)}</p>` : ""}
  `;

  $("confirmSubmitModal").classList.add("show");
};

function closeConfirmModal() {
  $("confirmSubmitModal").classList.remove("show");
  pendingEvaluationPayload = null;
}

$("confirmCancelBtn").onclick = closeConfirmModal;
$("confirmCancelTop").onclick = closeConfirmModal;

$("confirmProceedBtn").onclick = async () => {
  if (!pendingEvaluationPayload) return;
  const payload = pendingEvaluationPayload;
  const btn = $("confirmProceedBtn");
  setButtonLoading(btn, true, "", "Submitting…");

  try {
    const baseEvalRef = ref(database, `evaluationsV3/${payload.projectId}/${state.user.uid}`);
    await update(baseEvalRef, {
      projectId: payload.projectId,
      judgeUid: state.user.uid,
      judgeName: state.profile.name || state.user.email,
      [payload.partKey]: {
        rubricVersion: RUBRIC_VERSION,
        scores: payload.scores,
        total: payload.total,
        strengths: payload.strengths,
        recommendations: payload.recommendations,
        notes: payload.notes,
        status: "submitted",
        submittedAt: serverTimestamp()
      }
    });

    closeConfirmModal();
    showToast(`${payload.rubricPart.code} evaluation saved (${payload.total}/${payload.rubricPart.maxMarks}).`, "success");
    renderAssessmentRubric();
  } catch (err) {
    showToast(`Submission failed: ${err.message}`, "error");
  } finally {
    setButtonLoading(btn, false);
  }
};

// ============================================================================
// 5. ADMIN: PROJECTS MANAGEMENT (UPLOAD, EDIT, ARCHIVE)
// ============================================================================
$("projTabList").onclick = () => {
  state.projectsSub = "list";
  renderAdminProjects();
};
$("projTabAdd").onclick = () => {
  state.projectsSub = "add";
  renderAdminProjects();
};
$("projSearch").oninput = renderAdminProjects;
$("projFacultyFilter").onchange = renderAdminProjects;
$("projStatusFilter").onchange = renderAdminProjects;

$("pAbstract").oninput = () => {
  const words = countWords($("pAbstract").value);
  const el = $("abstractWordCount");
  el.textContent = `${words} / 250 words`;
  el.style.color = words > 250 ? "var(--danger-ink)" : "var(--muted)";
};

$("addProjectForm").onsubmit = async (e) => {
  e.preventDefault();
  setBanner("addProjectMsg", "");

  const title = $("pTitle").value.trim();
  const manualCode = $("pCode").value.trim().toUpperCase();
  const students = $("pStudents").value.trim();
  const regNumbers = $("pRegNumbers").value.trim();
  const faculty = $("pFaculty").value.trim();
  const department = $("pDept").value.trim();
  const teamRepContact = $("pRepContact").value.trim();
  const developmentStage = $("pStage").value;
  const abstract = $("pAbstract").value.trim();
  const rawUrl = $("pReportUrl").value.trim();

  if (countWords(abstract) > 250) {
    setBanner("addProjectMsg", "Per §5 of the ECCU Judging Framework, the abstract must not exceed 250 words.", "danger");
    return;
  }

  const urlCheck = parseDrivePdfUrl(rawUrl);
  if (!urlCheck.valid) {
    setBanner("addProjectMsg", urlCheck.reason, "danger");
    return;
  }

  const btn = $("addProjectBtn");
  setButtonLoading(btn, true, "", "Registering Project…");

  try {
    let projectId = manualCode;
    if (!projectId) {
      const tx = await runTransaction(ref(database, "counters/projectSeq"), (cur) => (cur || 0) + 1);
      const seq = tx.snapshot.val() || Object.keys(state.projects || {}).length + 1;
      projectId = `ECCU-${String(seq).padStart(3, "0")}`;
    } else if (state.projects?.[projectId]) {
      throw new Error(`Project ID "${projectId}" already exists. Choose a unique ID or leave blank for auto-generation.`);
    }

    const record = {
      projectId,
      title,
      students,
      regNumbers,
      teamRepContact,
      faculty,
      department,
      developmentStage,
      abstract,
      reportUrl: urlCheck.viewUrl,
      driveFileId: urlCheck.fileId || "",
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: state.user.uid
    };

    await set(ref(database, `projects/${projectId}`), record);
    await writeAuditLog({
      action: "PROJECT_CREATED",
      targetType: "project",
      projectId,
      summary: `Registered project "${title}" (${projectId})`
    });

    $("addProjectForm").reset();
    $("abstractWordCount").textContent = "0 / 250 words";
    setBanner("addProjectMsg", `Project ${projectId} ("${title}") registered successfully.`, "success");
    showToast(`Project ${projectId} registered.`, "success");
  } catch (err) {
    setBanner("addProjectMsg", err.message, "danger");
  } finally {
    setButtonLoading(btn, false);
  }
};

function renderAdminProjects() {
  if (!isAdmin()) return;
  const isList = state.projectsSub === "list";
  $("projTabList").classList.toggle("active", isList);
  $("projTabAdd").classList.toggle("active", !isList);
  $("projListSection").classList.toggle("hidden", !isList);
  $("projAddSection").classList.toggle("hidden", isList);

  const all = getAllProjectsList();
  const facSel = $("projFacultyFilter");
  const curFac = facSel.value;
  const faculties = [...new Set(all.map((p) => p.faculty).filter(Boolean))];
  facSel.innerHTML =
    `<option value="">All Faculties</option>` +
    faculties.map((f) => `<option value="${safe(f)}" ${f === curFac ? "selected" : ""}>${safe(f)}</option>`).join("");

  const q = ($("projSearch").value || "").toLowerCase().trim();
  const statusF = $("projStatusFilter").value;

  const list = all.filter((p) => {
    if (statusF === "active" && p.active === false) return false;
    if (statusF === "archived" && p.active !== false) return false;
    if (curFac && p.faculty !== curFac) return false;
    if (q) {
      const hay = `${p.projectId} ${p.title} ${p.students} ${p.regNumbers} ${p.department}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  $("adminProjectsTableWrap").innerHTML =
    list.length === 0
      ? `<div class="card"><p style="margin:0;color:var(--muted);">No projects match the selected filter.</p></div>`
      : `<div class="table-wrap"><table>
          <thead>
            <tr>
              <th>Project ID</th>
              <th>Title &amp; Participants</th>
              <th>Faculty / Dept</th>
              <th>Stage</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${list
              .map(
                (p) => `<tr>
                  <td class="mono"><strong>${safe(p.projectId)}</strong></td>
                  <td>
                    <div style="font-weight:700;color:var(--navy);">${safe(p.title)}</div>
                    <div style="font-size:12px;color:var(--muted);">${safe(p.students)} ${p.regNumbers ? `(${safe(p.regNumbers)})` : ""}</div>
                  </td>
                  <td>
                    <div>${safe(p.faculty)}</div>
                    <div style="font-size:12px;color:var(--muted);">${safe(p.department || "—")}</div>
                  </td>
                  <td><span class="badge badge-muted">${safe(p.developmentStage || "—")}</span></td>
                  <td>${
                    p.active === false
                      ? `<span class="badge badge-red">Archived</span>`
                      : `<span class="badge badge-green">Active</span>`
                  }</td>
                  <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-outline btn-sm" data-open-project="${safe(p.projectId)}">Report</button>
                      <button type="button" class="btn btn-blue btn-sm" data-edit-project="${safe(p.projectId)}">Edit</button>
                    </div>
                  </td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table></div>`;

  bindOpenProjectButtons();
  document.querySelectorAll("[data-edit-project]").forEach((btn) => {
    btn.onclick = () => openEditProjectModal(btn.dataset.editProject);
  });
}

function openEditProjectModal(projectId) {
  const p = state.projects?.[projectId];
  if (!p) return;
  $("editProjId").value = p.projectId;
  $("editProjTitle").value = p.title || "";
  $("editProjActive").value = p.active === false ? "false" : "true";
  $("editProjStudents").value = p.students || "";
  $("editProjReg").value = p.regNumbers || "";
  $("editProjFaculty").value = p.faculty || "";
  $("editProjDept").value = p.department || "";
  $("editProjContact").value = p.teamRepContact || "";
  $("editProjStage").value = p.developmentStage || DEVELOPMENT_STAGES[0];
  $("editProjAbstract").value = p.abstract || "";
  $("editProjReportUrl").value = p.reportUrl || "";
  $("editProjectModal").classList.add("show");
}

function closeEditProjectModal() {
  $("editProjectModal").classList.remove("show");
}
$("editProjectClose").onclick = closeEditProjectModal;
$("editProjectCancel").onclick = closeEditProjectModal;

$("editProjectForm").onsubmit = async (e) => {
  e.preventDefault();
  const projectId = $("editProjId").value;
  const rawUrl = $("editProjReportUrl").value.trim();
  const urlCheck = parseDrivePdfUrl(rawUrl);
  if (!urlCheck.valid) {
    showToast(urlCheck.reason, "error");
    return;
  }

  const active = $("editProjActive").value === "true";
  const updates = {
    title: $("editProjTitle").value.trim(),
    active,
    students: $("editProjStudents").value.trim(),
    regNumbers: $("editProjReg").value.trim(),
    faculty: $("editProjFaculty").value.trim(),
    department: $("editProjDept").value.trim(),
    teamRepContact: $("editProjContact").value.trim(),
    developmentStage: $("editProjStage").value,
    abstract: $("editProjAbstract").value.trim(),
    reportUrl: urlCheck.viewUrl,
    driveFileId: urlCheck.fileId || "",
    updatedAt: serverTimestamp()
  };

  const btn = $("editProjectSaveBtn");
  setButtonLoading(btn, true, "", "Saving…");
  try {
    await update(ref(database, `projects/${projectId}`), updates);
    await writeAuditLog({
      action: "PROJECT_UPDATED",
      targetType: "project",
      projectId,
      summary: `Updated project ${projectId} (Status: ${active ? "Active" : "Archived"})`
    });
    closeEditProjectModal();
    showToast(`Project ${projectId} updated.`, "success");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setButtonLoading(btn, false);
  }
};

// ============================================================================
// 6. ADMIN: JUDGES MANAGEMENT
// ============================================================================
$("judgeProvisionTabDirect").onclick = () => {
  state.judgeProvisionMode = "direct";
  $("judgeProvisionTabDirect").classList.add("active");
  $("judgeProvisionTabUid").classList.remove("active");
  $("directProvisionFields").classList.remove("hidden");
  $("uidProvisionFields").classList.add("hidden");
};

$("judgeProvisionTabUid").onclick = () => {
  state.judgeProvisionMode = "uid";
  $("judgeProvisionTabUid").classList.add("active");
  $("judgeProvisionTabDirect").classList.remove("active");
  $("uidProvisionFields").classList.remove("hidden");
  $("directProvisionFields").classList.add("hidden");
};

$("registerJudgeForm").onsubmit = async (e) => {
  e.preventDefault();
  setBanner("registerJudgeMsg", "");
  $("provisionedCredsBox").classList.add("hidden");

  const name = $("jName").value.trim();
  const email = $("jEmail").value.trim();
  const specialization = $("jSpec").value.trim();
  const institution = $("jInstitution").value.trim() || "Chuka University";

  const btn = $("registerJudgeBtn");
  setButtonLoading(btn, true, "", "Provisioning Judge…");

  try {
    let uid = "";
    let createdPass = "";

    if (state.judgeProvisionMode === "direct") {
      createdPass = $("jTempPass").value.trim();
      if (createdPass.length < 8) {
        throw new Error("Temporary password must be at least 8 characters long.");
      }
      uid = await provisionJudgeAuthAccount(email, createdPass);
    } else {
      uid = $("jExistingUid").value.trim();
      if (!uid) {
        throw new Error("Paste the Firebase Authentication UID from Firebase Console.");
      }
    }

    await set(ref(database, `users/${uid}`), {
      name,
      email,
      role: "judge",
      specialization,
      institution,
      active: true,
      createdAt: serverTimestamp(),
      createdBy: state.user.uid
    });

    await writeAuditLog({
      action: "JUDGE_REGISTERED",
      targetType: "user",
      judgeUid: uid,
      judgeName: name,
      summary: `Registered judge ${name} (${email})`
    });

    $("registerJudgeForm").reset();
    setBanner("registerJudgeMsg", `Judge ${name} registered and authorised in Realtime Database.`, "success");

    if (createdPass) {
      $("provisionedCredsBox").innerHTML = `
        <strong>Share One-Time Judge Credentials Securely:</strong><br />
        • <strong>Judge Name:</strong> ${safe(name)}<br />
        • <strong>Login Email:</strong> <span class="mono">${safe(email)}</span><br />
        • <strong>Temporary Password:</strong> <span class="mono">${safe(createdPass)}</span><br />
        • <strong>Firebase UID:</strong> <span class="mono">${safe(uid)}</span>
      `;
      $("provisionedCredsBox").classList.remove("hidden");
    }

    showToast(`Judge ${name} added to panel.`, "success");
  } catch (err) {
    let msgText = err.message;
    if (err.code === "auth/email-already-in-use") {
      msgText = "This email already has a Firebase Authentication account. Switch to 'Link Existing Firebase Auth UID' tab to register their UID.";
    }
    setBanner("registerJudgeMsg", msgText, "danger");
  } finally {
    setButtonLoading(btn, false);
  }
};

function getPanelAssignmentDraft() {
  const saved = state.settings.panelAssignments;
  if (!state.panelAssignmentsDraft) {
    if (saved?.configured === true) {
      state.panelAssignmentsDraft = {
        partA: { ...(saved.partA || {}) },
        partB: { ...(saved.partB || {}) }
      };
    } else {
      state.panelAssignmentsDraft = { partA: {}, partB: {} };
    }
  }
  // If the administrator page rendered before the users listener completed,
  // add newly discovered active judges to the initial unsaved draft.
  if (saved?.configured !== true) {
    for (const judge of getActiveJudgesList()) {
      if (!Object.prototype.hasOwnProperty.call(state.panelAssignmentsDraft.partA, judge.uid)) state.panelAssignmentsDraft.partA[judge.uid] = false;
      if (!Object.prototype.hasOwnProperty.call(state.panelAssignmentsDraft.partB, judge.uid)) state.panelAssignmentsDraft.partB[judge.uid] = false;
    }
  }
  return state.panelAssignmentsDraft;
}

function updatePanelAllocationCounts() {
  const countA = document.querySelectorAll(".panel-assignment-a:checked:not(:disabled)").length;
  const countB = document.querySelectorAll(".panel-assignment-b:checked:not(:disabled)").length;
  const a = $("panelACount");
  const b = $("panelBCount");
  if (a) a.textContent = countA;
  if (b) b.textContent = countB;
  const save = $("savePanelAllocationBtn");
  if (save) save.disabled = countA < 3 || countB < 3;
  const msg = $("panelAllocationStatus");
  if (msg) msg.textContent = countA < 3 || countB < 3
    ? "Select at least three active judges for each part. This is the minimum required for a valid panel average."
    : `Ready to save: ${countA} judge(s) for Part A and ${countB} judge(s) for Part B.`;
}

function renderPanelAllocation(allJudges) {
  const host = $("panelAllocationTable");
  if (!host) return;
  const draft = getPanelAssignmentDraft();
  host.innerHTML = allJudges.length === 0
    ? `<p style="color:var(--muted);margin:0;">Register at least three judges before allocating assessment panels.</p>`
    : `<div class="table-wrap"><table><thead><tr>
        <th>Judge</th><th>Email</th><th style="text-align:center;">Part A · /50</th><th style="text-align:center;">Part B · /30</th><th>Status</th>
      </tr></thead><tbody>${allJudges.map((judge) => {
        const active = judge.active !== false;
        return `<tr>
          <td><strong>${safe(judge.name || "Unnamed Judge")}</strong></td><td>${safe(judge.email || "—")}</td>
          <td style="text-align:center;"><input type="checkbox" class="panel-assignment-a" data-panel-uid="${safe(judge.uid)}" aria-label="Assign ${safe(judge.name)} to Part A" ${draft.partA[judge.uid] === true ? "checked" : ""} ${active ? "" : "disabled"} /></td>
          <td style="text-align:center;"><input type="checkbox" class="panel-assignment-b" data-panel-uid="${safe(judge.uid)}" aria-label="Assign ${safe(judge.name)} to Part B" ${draft.partB[judge.uid] === true ? "checked" : ""} ${active ? "" : "disabled"} /></td>
          <td>${active ? `<span class="badge badge-green">Active</span>` : `<span class="badge badge-red">Inactive</span>`}</td>
        </tr>`;
      }).join("")}</tbody></table></div>`;

  document.querySelectorAll(".panel-assignment-a, .panel-assignment-b").forEach((input) => {
    input.addEventListener("change", () => {
      const uid = input.dataset.panelUid;
      const key = input.classList.contains("panel-assignment-a") ? "partA" : "partB";
      state.panelAssignmentsDraft[key][uid] = input.checked;
      updatePanelAllocationCounts();
    });
  });
  updatePanelAllocationCounts();
}

function renderAdminJudges() {
  if (!isAdmin()) return;
  const allJudges = Object.entries(state.users || {})
    .map(([uid, user]) => ({ uid, ...user }))
    .filter((user) => user.role === "judge")
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  const activeProjs = getActiveProjectsList();

  $("adminJudgesTableWrap").innerHTML = allJudges.length === 0
    ? `<p style="color:var(--muted);margin:0;">No judges registered yet.</p>`
    : `<div class="table-wrap"><table><thead><tr>
        <th>Judge Name &amp; Specialization</th><th>Email</th><th>Firebase UID</th><th>Assigned Parts</th><th>Completed</th><th>Pending</th><th>Status</th><th>Access Control</th>
      </tr></thead><tbody>${allJudges.map((judge) => {
        const active = judge.active !== false;
        const allocatedParts = ["partA", "partB"].filter((key) => isJudgeAssignedToPart(judge.uid, key));
        const currentParts = getCurrentStagePartKeys().filter((key) => isJudgeAssignedToPart(judge.uid, key));
        const required = activeProjs.length * currentParts.length;
        let done = 0;
        for (const project of activeProjs) for (const key of currentParts) {
          if (getJudgeProjectEval(project.projectId, judge.uid)[key]?.status === "submitted") done++;
        }
        return `<tr>
          <td><div style="font-weight:700;color:var(--navy);">${safe(judge.name)}</div><div style="font-size:12px;color:var(--muted);">${safe(judge.specialization || judge.institution || "Panel Judge")}</div></td>
          <td>${safe(judge.email)}</td><td class="mono" style="font-size:11.5px;">${safe(judge.uid)}</td>
          <td>${safe(allocatedParts.map((key) => RUBRIC[key].code).join(" + ") || "None allocated")}</td>
          <td class="tabular"><strong>${done}</strong> / ${required}</td><td class="tabular">${Math.max(0, required - done)}</td>
          <td>${active ? `<span class="badge badge-green">Active</span>` : `<span class="badge badge-red">Deactivated</span>`}</td>
          <td><button type="button" class="btn ${active ? "btn-danger" : "btn-outline"} btn-sm" data-toggle-judge="${safe(judge.uid)}" data-next-active="${!active}">${active ? "Revoke Access" : "Restore Access"}</button></td>
        </tr>`;
      }).join("")}</tbody></table></div>`;

  renderPanelAllocation(allJudges);

  document.querySelectorAll("[data-toggle-judge]").forEach((btn) => {
    btn.onclick = async () => {
      const uid = btn.dataset.toggleJudge;
      const nextActive = btn.dataset.nextActive === "true";
      const judgeName = state.users?.[uid]?.name || uid;
      try {
        await update(ref(database, `users/${uid}`), { active: nextActive });
        await writeAuditLog({ action: "JUDGE_STATUS_CHANGED", targetType: "user", judgeUid: uid, judgeName,
          summary: `${nextActive ? "Activated" : "Revoked"} portal access for ${judgeName}` });
        showToast(`${judgeName} access ${nextActive ? "restored" : "revoked"}.`, "success");
      } catch (err) { showToast(err.message, "error"); }
    };
  });
}

$("selectAllPartA").onclick = () => {
  document.querySelectorAll(".panel-assignment-a:not(:disabled)").forEach((input) => { input.checked = true; state.panelAssignmentsDraft.partA[input.dataset.panelUid] = true; });
  updatePanelAllocationCounts();
};
$("selectAllPartB").onclick = () => {
  document.querySelectorAll(".panel-assignment-b:not(:disabled)").forEach((input) => { input.checked = true; state.panelAssignmentsDraft.partB[input.dataset.panelUid] = true; });
  updatePanelAllocationCounts();
};
$("clearPartA").onclick = () => {
  document.querySelectorAll(".panel-assignment-a:not(:disabled)").forEach((input) => { input.checked = false; state.panelAssignmentsDraft.partA[input.dataset.panelUid] = false; });
  updatePanelAllocationCounts();
};
$("clearPartB").onclick = () => {
  document.querySelectorAll(".panel-assignment-b:not(:disabled)").forEach((input) => { input.checked = false; state.panelAssignmentsDraft.partB[input.dataset.panelUid] = false; });
  updatePanelAllocationCounts();
};

$("savePanelAllocationBtn").onclick = async () => {
  const btn = $("savePanelAllocationBtn");
  const partA = {};
  const partB = {};
  document.querySelectorAll(".panel-assignment-a:checked:not(:disabled)").forEach((input) => { partA[input.dataset.panelUid] = true; });
  document.querySelectorAll(".panel-assignment-b:checked:not(:disabled)").forEach((input) => { partB[input.dataset.panelUid] = true; });
  if (Object.keys(partA).length < 3 || Object.keys(partB).length < 3) {
    showToast("At least three judges must be assigned to each part.", "error");
    return;
  }
  const previousA = state.settings.panelAssignments?.partA || {};
  const previousB = state.settings.panelAssignments?.partB || {};
  const previousActiveA = Object.keys(previousA).filter((uid) => previousA[uid] === true && state.users?.[uid]?.active !== false).sort();
  const previousActiveB = Object.keys(previousB).filter((uid) => previousB[uid] === true && state.users?.[uid]?.active !== false).sort();
  const changedA = JSON.stringify(Object.keys(partA).sort()) !== JSON.stringify(previousActiveA);
  const changedB = JSON.stringify(Object.keys(partB).sort()) !== JSON.stringify(previousActiveB);
  const changed = changedA || changedB;
  if (state.settings.currentStage === "AB" && changedA) {
    showToast("Part A panel allocation is locked after Phase 2 begins. You may still adjust Part B allocations.", "error");
    return;
  }
  const submittedCount = Object.values(state.evaluations || {}).reduce((sum, projectEvals) =>
    sum + Object.values(projectEvals || {}).reduce((n, entry) => n + (entry?.partA?.status === "submitted" ? 1 : 0) + (entry?.partB?.status === "submitted" ? 1 : 0), 0), 0);
  const caution = changed && submittedCount > 0
    ? `\n\nThere are already ${submittedCount} submitted component evaluations. Existing submitted scores remain in the results. The revised allocation governs which judges may submit any remaining assessments.`
    : "";
  if (!confirm(`Save panel allocation?\n\nPart A: ${Object.keys(partA).length} judge(s)\nPart B: ${Object.keys(partB).length} judge(s)${caution}`)) return;

  setButtonLoading(btn, true, "Save Panel Allocation", "Saving Allocation…");
  try {
    const allocation = { configured: true, partA, partB, updatedAt: serverTimestamp(), updatedBy: state.user.uid };
    await set(ref(database, "settings/exhibition/panelAssignments"), allocation);
    state.settings.panelAssignments = allocation;
    state.panelAssignmentsDraft = { partA: { ...partA }, partB: { ...partB } };
    renderAllViews();
    await writeAuditLog({
      action: "PANEL_ALLOCATION_UPDATED",
      targetType: "settings",
      summary: `Updated judging panel allocation: Part A ${Object.keys(partA).length} judge(s); Part B ${Object.keys(partB).length} judge(s).`,
      partAJudges: Object.keys(partA),
      partBJudges: Object.keys(partB)
    });
    setBanner("panelAllocationMsg", `Panel allocation saved. Part A: ${Object.keys(partA).length} judges; Part B: ${Object.keys(partB).length} judges.`, "success");
    showToast("Panel allocation saved and broadcast.", "success");
  } catch (err) {
    setBanner("panelAllocationMsg", err.message, "danger");
  } finally {
    setButtonLoading(btn, false, "Save Panel Allocation");
  }
};

// ============================================================================
// 7. ADMIN: ASSESSMENT MONITORING MATRIX & AUDITED SCORE CORRECTIONS
// ============================================================================
$("monSearch").oninput = renderMonitoringMatrix;
$("monStageFilter").onchange = renderMonitoringMatrix;

function renderMonitoringMatrix() {
  if (!isAdmin()) return;
  const activeProjs = getActiveProjectsList();
  const activeJudges = getActiveJudgesList();
  const q = ($("monSearch").value || "").toLowerCase().trim();
  const mode = $("monStageFilter").value;
  const visibleParts = mode === "partA" ? ["partA"] : mode === "partB" ? ["partB"] : getCurrentStagePartKeys();
  const filteredProjs = activeProjs.filter((project) => !q || `${project.projectId} ${project.title}`.toLowerCase().includes(q));

  let totalCells = 0, completedCells = 0;
  for (const project of activeProjs) for (const partKey of visibleParts) {
    for (const judge of getAssignedJudgesForPart(partKey)) {
      totalCells++;
      if (getJudgeProjectEval(project.projectId, judge.uid)[partKey]?.status === "submitted") completedCells++;
    }
  }
  const pct = totalCells ? Math.round((completedCells / totalCells) * 100) : 0;
  $("monOverallText").textContent = `${completedCells} / ${totalCells} assigned component assessments (${pct}%)`;
  $("monOverallBar").style.width = `${pct}%`;

  if (!filteredProjs.length || !activeJudges.length) {
    $("monitoringMatrixWrap").innerHTML = `<div class="card"><p style="margin:0;color:var(--muted);">Register active projects and judges to populate the monitoring matrix.</p></div>`;
    return;
  }
  $("monitoringMatrixWrap").innerHTML = `<div class="table-wrap"><table><thead><tr>
    <th style="min-width:230px;">Project</th>${activeJudges.map((judge) => `<th style="text-align:center;min-width:130px;">${safe(judge.name)}</th>`).join("")}<th style="text-align:center;">Progress</th>
  </tr></thead><tbody>${filteredProjs.map((project) => {
    let rowRequired = 0, rowDone = 0;
    const cells = activeJudges.map((judge) => {
      const ev = getJudgeProjectEval(project.projectId, judge.uid);
      const applicable = visibleParts.filter((key) => isJudgeAssignedToPart(judge.uid, key));
      if (!applicable.length) return `<td><span class="badge badge-muted">N/A</span></td>`;
      rowRequired += applicable.length;
      const doneParts = applicable.filter((key) => ev[key]?.status === "submitted");
      rowDone += doneParts.length;
      const complete = doneParts.length === applicable.length;
      const label = complete ? applicable.map((key) => `${RUBRIC[key].code} DONE`).join(" · ") : applicable.map((key) => ev[key]?.status === "submitted" ? `${RUBRIC[key].code} DONE` : `${RUBRIC[key].code} PENDING`).join(" · ");
      return `<td><button type="button" class="matrix-cell-btn ${complete ? "completed" : doneParts.length ? "partial" : "pending"}" data-inspect-proj="${safe(project.projectId)}" data-inspect-judge="${safe(judge.uid)}">${safe(label)}</button></td>`;
    }).join("");
    const rowPct = rowRequired ? Math.round((rowDone / rowRequired) * 100) : 0;
    return `<tr><td><div class="mono" style="font-size:11.5px;color:var(--muted);">${safe(project.projectId)}</div><div style="font-weight:700;color:var(--navy);">${safe(project.title)}</div></td>${cells}
      <td style="text-align:center;" class="tabular"><span class="badge ${rowRequired && rowDone === rowRequired ? "badge-green" : "badge-muted"}">${rowDone}/${rowRequired}</span><div class="field-hint">${rowPct}%</div></td></tr>`;
  }).join("")}</tbody></table></div>`;

  document.querySelectorAll("[data-inspect-proj]").forEach((btn) => {
    btn.onclick = () => openEvaluationInspectModal(btn.dataset.inspectProj, btn.dataset.inspectJudge, false);
  });
}

function openEvaluationInspectModal(projectId, judgeUid, correctionMode = false) {
  const project = state.projects?.[projectId];
  const judgeName = state.users?.[judgeUid]?.name || judgeUid;
  const ev = getJudgeProjectEval(projectId, judgeUid);

  $("inspectModalTitle").textContent = `${project?.title || projectId} — ${judgeName}`;
  $("inspectModalSub").textContent = `Project ID: ${projectId} · Judge UID: ${judgeUid}`;

  const submittedParts = ["partA", "partB"].filter(
    (pk) => ev[pk]?.status === "submitted"
  );

  if (submittedParts.length === 0) {
    $("inspectModalBody").innerHTML = `<div class="banner banner-gold">This judge has not yet submitted any evaluation parts for <strong>${safe(project?.title || projectId)}</strong>.</div>`;
    $("inspectModalFoot").innerHTML = `<button type="button" class="btn btn-outline" id="closeInspectFoot">Close</button>`;
    $("closeInspectFoot").onclick = () => $("evalInspectModal").classList.remove("show");
    $("evalInspectModal").classList.add("show");
    return;
  }

  if (!correctionMode) {
    $("inspectModalBody").innerHTML = submittedParts
      .map((pk) => {
        const rp = RUBRIC[pk];
        const data = ev[pk];
        return `
          <div style="margin-bottom:20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <h3 style="margin:0;">${safe(rp.code)} — ${safe(rp.title)}</h3>
              <span class="badge badge-green tabular">${data.total} / ${rp.maxMarks}</span>
            </div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:8px;">Submitted: ${formatDateTime(data.submittedAt)}</div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Criterion</th><th>Score</th><th>Max</th></tr></thead>
                <tbody>
                  ${rp.criteria
                    .map(
                      (c) => `<tr>
                        <td>${c.no}. ${safe(c.title)}</td>
                        <td class="tabular"><strong>${Number(data.scores?.[c.id] ?? 0).toFixed(1)}</strong></td>
                        <td class="tabular">${c.max}</td>
                      </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
            <div style="margin-top:8px;font-size:13px;">
              ${data.strengths ? `<div><strong>Strengths:</strong> ${safe(data.strengths)}</div>` : ""}
              ${data.recommendations ? `<div><strong>Recommendations:</strong> ${safe(data.recommendations)}</div>` : ""}
              ${data.notes ? `<div><strong>Notes:</strong> ${safe(data.notes)}</div>` : ""}
            </div>
          </div>
        `;
      })
      .join("");

    $("inspectModalFoot").innerHTML = `
      <button type="button" class="btn btn-outline" id="closeInspectFoot">Close</button>
      ${
        isAdmin()
          ? `<button type="button" class="btn btn-gold" id="enableCorrectionBtn">✎ Audited Score Correction</button>`
          : ""
      }
    `;
    $("closeInspectFoot").onclick = () => $("evalInspectModal").classList.remove("show");
    if ($("enableCorrectionBtn")) {
      $("enableCorrectionBtn").onclick = () =>
        openEvaluationInspectModal(projectId, judgeUid, true);
    }
  } else {
    // Audited Admin Correction Form
    const defaultPart = submittedParts[0];
    $("inspectModalBody").innerHTML = `
      <div class="banner banner-danger">
        <strong>Audited Administrative Score Correction (§6 Moderation):</strong> All changes are permanently recorded in the Audit Trail with original marks, corrected marks, administrator identity, and written justification.
      </div>
      <div class="field">
        <label for="corrPartSelect">Select Evaluation Component to Correct</label>
        <select id="corrPartSelect">
          ${submittedParts
            .map(
              (pk) => `<option value="${pk}">${RUBRIC[pk].code} — ${RUBRIC[pk].title} (Current: ${ev[pk].total}/${RUBRIC[pk].maxMarks})</option>`
            )
            .join("")}
        </select>
      </div>
      <div id="corrCriteriaFields"></div>
      <div class="field" style="margin-top:14px;">
        <label for="corrReason">Mandatory Panel Moderation / Correction Reason *</label>
        <textarea id="corrReason" required placeholder="State the verified arithmetic or panel moderation basis per Section 6…"></textarea>
      </div>
    `;

    const renderCorrectionCriteria = (pk) => {
      const rp = RUBRIC[pk];
      const data = ev[pk];
      $("corrCriteriaFields").innerHTML = `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Criterion</th><th>Original</th><th>Corrected Mark</th></tr></thead>
            <tbody>
              ${rp.criteria
                .map((c) => {
                  const orig = Number(data.scores?.[c.id] ?? 0);
                  const opts = [];
                  for (let v = 0; v <= c.max + 1e-6; v += 0.5) {
                    const r = Number(v.toFixed(1));
                    opts.push(`<option value="${r}" ${Math.abs(orig - r) < 1e-6 ? "selected" : ""}>${r.toFixed(1)}</option>`);
                  }
                  return `<tr>
                    <td>${c.no}. ${safe(c.title)} (Max ${c.max})</td>
                    <td class="tabular">${orig.toFixed(1)}</td>
                    <td><select class="corr-mark-input" data-cid="${c.id}" data-max="${c.max}" style="width:96px;">${opts.join("")}</select></td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    };

    renderCorrectionCriteria(defaultPart);
    $("corrPartSelect").onchange = (e) => renderCorrectionCriteria(e.target.value);

    $("inspectModalFoot").innerHTML = `
      <button type="button" class="btn btn-outline" id="cancelCorrBtn">Cancel</button>
      <button type="button" class="btn btn-primary" id="saveCorrBtn">Save Audited Correction</button>
    `;
    $("cancelCorrBtn").onclick = () => openEvaluationInspectModal(projectId, judgeUid, false);
    $("saveCorrBtn").onclick = async () => {
      const pk = $("corrPartSelect").value;
      const reason = $("corrReason").value.trim();
      if (reason.length < 6) {
        showToast("Please enter a clear justification reason for this audited correction.", "error");
        return;
      }

      const origData = ev[pk];
      const newScores = {};
      let newTotal = 0;
      document.querySelectorAll(".corr-mark-input").forEach((sel) => {
        const val = Number(sel.value);
        newScores[sel.dataset.cid] = val;
        newTotal += val;
      });
      newTotal = Number(newTotal.toFixed(2));

      const btn = $("saveCorrBtn");
      setButtonLoading(btn, true, "", "Recording Audit…");
      try {
        await update(ref(database, `evaluationsV3/${projectId}/${judgeUid}/${pk}`), {
          scores: newScores,
          total: newTotal,
          correctedAt: serverTimestamp(),
          correctedBy: state.user.uid,
          correctionReason: reason
        });

        await writeAuditLog({
          action: "SCORE_CORRECTION",
          targetType: "evaluation",
          projectId,
          judgeUid,
          judgeName,
          part: pk,
          originalScores: origData.scores,
          originalTotal: origData.total,
          correctedScores: newScores,
          correctedTotal: newTotal,
          reason,
          summary: `Corrected ${RUBRIC[pk].code} for ${projectId} (${judgeName}): ${origData.total} → ${newTotal}`
        });

        showToast("Audited score correction saved and logged.", "success");
        $("evalInspectModal").classList.remove("show");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        setButtonLoading(btn, false);
      }
    };
  }

  $("evalInspectModal").classList.add("show");
}

$("inspectModalClose").onclick = () => $("evalInspectModal").classList.remove("show");

// ============================================================================
// 8. RESULTS & RANKINGS + CSV / EXCEL EXPORT
// ============================================================================
function renderResultsAndRankings() {
  const phase2 = state.settings.currentStage === "AB";
  const hiddenForJudges = isJudge() && state.settings.resultsVisible === false;
  $("resultsHiddenNotice").classList.toggle("hidden", !hiddenForJudges);
  $("resultsMainContent").classList.toggle("hidden", hiddenForJudges);
  if (hiddenForJudges) return;
  $("resultsStageNotice").innerHTML = phase2
    ? "<strong>Phase 2 active:</strong> Final scores combine Part A (/50) and Part B (/30). Final rankings require at least three valid judges for each component of every project."
    : "<strong>Phase 1:</strong> Provisional rankings are based on Part A — Technical Report Assessment (/50). Every submitted project proceeds to Phase 2; there is no qualification cutoff or capacity limit.";
  const projects=getActiveProjectsList();
  const metrics=projects.map(p=>computeProjectMetrics(p,state.evaluations?.[p.projectId],state.settings));
  $("resultsSummaryWrap").innerHTML=metrics.length?`<div class="table-wrap"><table><thead><tr>
    <th>Project ID</th><th>Project Title</th><th>Judges (A / B)</th><th>Part A (/50)</th><th>Part B (/30)</th><th>Final (/80)</th><th>Breakdown</th>
    </tr></thead><tbody>${metrics.map(m=>`<tr><td class="mono"><strong>${safe(m.project.projectId)}</strong></td>
    <td><strong>${safe(m.project.title)}</strong><div style="font-size:12px;color:var(--muted)">${safe(m.project.students)}</div></td>
    <td class="tabular">${m.partA.count} / ${m.partB.count}</td>
    <td class="tabular">${m.partA.roundedTotal===null?"—":m.partA.roundedTotal.toFixed(2)}</td>
    <td class="tabular">${m.partB.roundedTotal===null?"—":m.partB.roundedTotal.toFixed(2)}</td>
    <td class="tabular"><strong>${m.finalScore===null?"—":`${m.finalScore.toFixed(2)} (${m.finalPercent.toFixed(2)}%)`}</strong></td>
    <td><span class="badge ${m.allPartsAvailable ? "badge-green" : "badge-amber"}">${m.allPartsAvailable ? "Fully assessed" : `A: ${m.partA.count}/3 · B: ${m.partB.count}/3`}</span> <button type="button" class="btn btn-outline btn-sm" data-result-detail="${safe(m.project.projectId)}">View Details</button></td></tr>`).join("")}</tbody></table></div>`:
    `<p style="color:var(--muted)">No active projects available.</p>`;
  const hasFinal=phase2 && metrics.length > 0 && metrics.every(m=>m.allPartsAvailable);
  $("rankingsTitle").textContent=hasFinal?"Final Exhibition Ranking — /80":"Provisional Ranking — Part A /50";
  $("rankingsRuleNote").textContent=hasFinal
    ?"Ranked by final average (/80). Criterion averages are calculated before totals are added; final reported scores are rounded to two decimals."
    :"Ranked provisionally by Part A average (/50). Final rankings appear only after every project has at least three valid judges for both Part A and Part B.";
  const ranked=hasFinal?metrics.filter(m=>m.allPartsAvailable).sort(compareFinalExhibition):
    metrics.filter(m=>m.partA.count >= 3 && m.partA.roundedTotal!==null).sort(compareProvisionalPartA);
  $("rankingsTableWrap").innerHTML=ranked.length?`<div class="table-wrap"><table><thead><tr>
    <th>Pos</th><th>Project ID</th><th>Project Title</th><th>Part A (/50)</th><th>Part B (/30)</th><th>${hasFinal?"Final (/80)":"Provisional (/50)"}</th><th>Percentage</th><th>Judges</th><th>Status</th>
    </tr></thead><tbody>${ranked.map((m,i)=>`<tr><td><strong>#${i+1}</strong></td><td class="mono">${safe(m.project.projectId)}</td>
    <td>${safe(m.project.title)}</td><td class="tabular">${m.partA.roundedTotal?.toFixed(2)??"—"}</td>
    <td class="tabular">${m.partB.roundedTotal?.toFixed(2)??"—"}</td>
    <td class="tabular"><strong>${hasFinal?m.finalScore.toFixed(2):m.partA.roundedTotal.toFixed(2)}</strong></td>
    <td class="tabular">${hasFinal?m.finalPercent.toFixed(2):((m.partA.rawTotal/50)*100).toFixed(2)}%</td>
    <td class="tabular">${hasFinal?m.partB.count:m.partA.count}</td>
    <td><span class="badge ${hasFinal?"badge-green":"badge-amber"}">${hasFinal?"Final ranked":"Provisional"}</span></td></tr>`).join("")}</tbody></table></div>`:
    `<p style="color:var(--muted)">No submitted evaluations available for ranking yet.</p>`;
  document.querySelectorAll("[data-result-detail]").forEach(btn=>btn.onclick=()=>openResultDetailModal(btn.dataset.resultDetail));
}

function openResultDetailModal(projectId) {
  const project = state.projects?.[projectId];
  if (!project) return;
  const m = computeProjectMetrics(project, state.evaluations?.[projectId], state.settings);

  $("resultModalTitle").textContent = `${project.projectId} — ${project.title}`;
  $("resultModalSub").textContent = `${project.students} · ${project.faculty}`;

  const renderCriterionAvgTable = (rubricPart, statsObj) => `
    <h3 style="margin:18px 0 8px;">${safe(rubricPart.code)} — ${safe(rubricPart.title)} (Max ${rubricPart.maxMarks})</h3>
    <div class="table-wrap">
      <table>
        <thead><tr><th>No.</th><th>Criterion</th><th>Panel Mean</th><th>Max</th></tr></thead>
        <tbody>
          ${rubricPart.criteria
            .map((c) => {
              const val = statsObj.criterionAverages[c.id];
              return `<tr>
                <td class="tabular">${c.no}</td>
                <td>${safe(c.title)}</td>
                <td class="tabular"><strong>${val !== null ? val.toFixed(2) : "—"}</strong></td>
                <td class="tabular">${c.max}</td>
              </tr>`;
            })
            .join("")}
          <tr style="background:#f3f6fa;">
            <td colspan="2"><strong>${safe(rubricPart.code)} PANEL AVERAGE</strong></td>
            <td class="tabular"><strong>${statsObj.roundedTotal !== null ? statsObj.roundedTotal.toFixed(2) : "—"}</strong></td>
            <td class="tabular"><strong>${rubricPart.maxMarks}</strong></td>
          </tr>
        </tbody>
      </table>
    </div>
  `;

  $("resultModalBody").innerHTML = `
    <h3 style="margin:0 0 8px;">Individual Judge Scores</h3>
    <div class="table-wrap"><table><thead><tr><th>Judge</th><th>Part A (/50)</th><th>Part B (/30)</th><th>Combined (/80)</th><th>Feedback</th></tr></thead>
    <tbody>${m.judgeEntries.length ? m.judgeEntries.map(je=>{
      const av=je.partA?.total??null, bv=je.partB?.total??null;
      const combined=av!==null&&bv!==null?(av+bv).toFixed(2):"—";
      const feedback=[je.partA?.strengths,je.partB?.strengths,je.partA?.recommendations,je.partB?.recommendations].filter(Boolean).join(" | ");
      return `<tr><td><strong>${safe(je.judgeName)}</strong></td><td class="tabular">${av===null?"—":av.toFixed(1)}</td><td class="tabular">${bv===null?"—":bv.toFixed(1)}</td><td class="tabular"><strong>${combined}</strong></td><td>${safe(feedback||"—")}</td></tr>`;
    }).join(""):`<tr><td colspan="5">No submitted evaluations for this project yet.</td></tr>`}</tbody></table></div>
    ${renderCriterionAvgTable(RUBRIC.partA,m.partA)}
    ${renderCriterionAvgTable(RUBRIC.partB,m.partB)}
  `;

  $("resultDetailModal").classList.add("show");
}

$("resultModalClose").onclick = () => $("resultDetailModal").classList.remove("show");

// CSV & Excel Exports
function buildExportDatasets() {
  const activeProjs = getActiveProjectsList();
  const metricsList = activeProjs.map((p) =>
    computeProjectMetrics(p, state.evaluations?.[p.projectId], state.settings)
  );

  const summaryRows = [
    [
      "Project ID",
      "Project Title",
      "Participants",
      "Registration Numbers",
      "Faculty",
      "Department",
      "Development Stage",
      "Part A Judges",
      "Part B Judges",
      "Avg Part A (50)",
      "Avg Part B (30)",
      "Final Score (80)",
      "Final Percentage (%)",
      "Assessment Status"
    ]
  ];

  for (const m of metricsList) {
    summaryRows.push([
      m.project.projectId,
      m.project.title,
      m.project.students,
      m.project.regNumbers || "",
      m.project.faculty,
      m.project.department || "",
      m.project.developmentStage || "",
      m.partA.count,
      m.partB.count,
      m.partA.roundedTotal ?? "",
      m.partB.roundedTotal ?? "",
      m.finalScore ?? "",
      m.finalPercent ?? "",
      m.allPartsAvailable ? "Fully assessed" : m.partA.roundedTotal !== null ? "Part A submitted" : "Pending"
    ]);
  }

  const judgeDetailRows = [
    [
      "Project ID",
      "Project Title",
      "Judge Name",
      "Part A Total (50)",
      "Part B Total (30)",
      "Combined Total (80)",
      "Part A Strengths",
      "Part A Recommendations",
      "Part B Strengths",
      "Part B Recommendations"
    ]
  ];

  for (const m of metricsList) {
    for (const je of m.judgeEntries) {
      const a = je.partA?.total ?? "";
      const b = je.partB?.total ?? "";
      const comb = typeof a === "number" && typeof b === "number" ? Number((a + b).toFixed(2)) : "";
      judgeDetailRows.push([
        m.project.projectId,
        m.project.title,
        je.judgeName,
        a,
        b,
        comb,
        je.partA?.strengths || "",
        je.partA?.recommendations || "",
        je.partB?.strengths || "",
        je.partB?.recommendations || ""
      ]);
    }
  }

  return { summaryRows, judgeDetailRows };
}

$("exportCsvBtn").onclick = () => {
  const { summaryRows } = buildExportDatasets();
  downloadCSV("ECCU_Exhibition_2026_Results.csv", summaryRows);
  showToast("Exported ECCU_Exhibition_2026_Results.csv", "success");
};

$("exportExcelBtn").onclick = () => {
  const { summaryRows, judgeDetailRows } = buildExportDatasets();
  downloadExcelWorkbook("ECCU_Exhibition_2026_Official_Workbook.xls", [
    { name: "Project Summary & Rankings", rows: summaryRows },
    { name: "Individual Judge Scores", rows: judgeDetailRows }
  ]);
  showToast("Exported ECCU_Exhibition_2026_Official_Workbook.xls", "success");
};

// ============================================================================
// 9. ADMIN: SYSTEM SETTINGS & ANNOUNCEMENTS
// ============================================================================
function syncSettingsUI() {
  if (!isAdmin()) return;
  const s = state.settings;
  $("setExhibitionName").value = s.exhibitionName || EVENT_METADATA.eventName;
  $("setEventDate").value = s.eventDate || "2026-12-04";
  $("setVenue").value = s.venue || EVENT_METADATA.venue;
  $("setStage").value = s.currentStage || "A";
  $("setAssessmentOpen").value = String(s.assessmentOpen !== false);
  $("setSubmissionsOpen").value = String(s.submissionsOpen !== false);
  $("setResultsVisible").value = String(s.resultsVisible !== false);
  $("setDeadline").value = s.assessmentDeadline || "";
}

$("settingsForm").onsubmit = async (e) => {
  e.preventDefault();
  setBanner("settingsMsg", "");
  const btn = $("saveSettingsBtn");
  setButtonLoading(btn, true, "", "Saving Settings…");

  const payload = {
    exhibitionName: $("setExhibitionName").value.trim(),
    eventDate: $("setEventDate").value,
    venue: $("setVenue").value.trim(),
    currentStage: $("setStage").value,
    assessmentOpen: $("setAssessmentOpen").value === "true",
    submissionsOpen: $("setSubmissionsOpen").value === "true",
    resultsVisible: $("setResultsVisible").value === "true",
    assessmentDeadline: $("setDeadline").value,
    updatedAt: serverTimestamp(),
    updatedBy: state.user.uid
  };

  try {
    const panel = state.settings.panelAssignments;
    if (payload.currentStage !== state.settings.currentStage && panel?.configured !== true) {
      throw new Error("Save the Part A and Part B judge allocations before changing the assessment stage.");
    }
    if (payload.currentStage === "AB" && state.settings.currentStage !== "AB") {
      const assignedA = getAssignedJudgesForPart("partA");
      const assignedB = getAssignedJudgesForPart("partB");
      const activeProjects = getActiveProjectsList();
      if (assignedA.length < 3 || assignedB.length < 3 || activeProjects.length === 0) {
        throw new Error("Phase 2 cannot be activated until at least three active judges are allocated to each part and active projects are registered.");
      }
      const pendingA = [];
      for (const project of activeProjects) {
        for (const judge of assignedA) {
          if (getJudgeProjectEval(project.projectId, judge.uid).partA?.status !== "submitted") {
            pendingA.push(`${project.projectId} — ${judge.name}`);
          }
        }
      }
      if (pendingA.length) {
        const preview = pendingA.slice(0, 8).join("\n");
        const more = pendingA.length > 8 ? `\n…and ${pendingA.length - 8} more.` : "";
        throw new Error(`Phase 2 is not ready. ${pendingA.length} assigned Part A assessment(s) are still pending:\n${preview}${more}`);
      }
    }
    await update(ref(database, "settings/exhibition"), payload);
    await writeAuditLog({
      action: "SETTINGS_UPDATE",
      targetType: "settings",
      summary: `Updated exhibition stage to ${payload.currentStage} (Scoring: ${payload.assessmentOpen ? "Open" : "Closed"})`
    });
    setBanner("settingsMsg", "Exhibition settings updated and broadcast to all connected sessions.", "success");
    showToast("Exhibition settings saved.", "success");
  } catch (err) {
    setBanner("settingsMsg", err.message, "danger");
  } finally {
    setButtonLoading(btn, false);
  }
};

$("announcementForm").onsubmit = async (e) => {
  e.preventDefault();
  const title = $("annTitle").value.trim();
  const priority = $("annPriority").value;
  const message = $("annMessage").value.trim();
  if (!title || !message) return;

  const btn = $("postAnnouncementBtn");
  setButtonLoading(btn, true, "", "Publishing…");
  try {
    const newRef = push(ref(database, "announcements"));
    await set(newRef, {
      title,
      priority,
      message,
      createdAt: serverTimestamp(),
      createdBy: state.user.uid,
      createdByName: state.profile.name || state.user.email
    });
    $("announcementForm").reset();
    showToast("Announcement published to judging panel.", "success");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setButtonLoading(btn, false);
  }
};

function renderAdminAnnouncements() {
  if (!isAdmin()) return;
  const list = Object.entries(state.announcements || {})
    .map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  $("adminAnnouncementsList").innerHTML =
    list.length === 0
      ? `<p style="color:var(--muted);font-size:13px;">No active announcements.</p>`
      : list
          .map(
            (a) => `
            <div style="border:1px solid var(--line);border-radius:var(--radius-sm);padding:11px 13px;margin-bottom:9px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div>
                <div style="font-weight:700;color:var(--navy);">${safe(a.title)} <span class="badge ${a.priority === "urgent" ? "badge-red" : "badge-muted"}">${safe(a.priority)}</span></div>
                <div style="font-size:13px;margin-top:3px;">${safe(a.message)}</div>
                <div style="font-size:11.5px;color:var(--muted);margin-top:4px;">Posted ${formatDateTime(a.createdAt)}</div>
              </div>
              <button type="button" class="btn btn-danger btn-sm" data-del-ann="${safe(a.id)}">Remove</button>
            </div>`
          )
          .join("");

  document.querySelectorAll("[data-del-ann]").forEach((btn) => {
    btn.onclick = async () => {
      try {
        await remove(ref(database, `announcements/${btn.dataset.delAnn}`));
        showToast("Announcement removed.");
      } catch (err) {
        showToast(err.message, "error");
      }
    };
  });
}

// ============================================================================
// 10. ADMIN: AUDIT LOGS
// ============================================================================
$("auditSearch").oninput = renderAuditLogs;
$("auditActionFilter").onchange = renderAuditLogs;

function renderAuditLogs() {
  if (!isAdmin()) return;
  const q = ($("auditSearch").value || "").toLowerCase().trim();
  const actF = $("auditActionFilter").value;

  const logs = Object.entries(state.auditLogs || {})
    .map(([id, l]) => ({ id, ...l }))
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
    .filter((l) => {
      if (actF && l.action !== actF) return false;
      if (q) {
        const hay = `${l.action} ${l.projectId} ${l.judgeName} ${l.adminName} ${l.reason} ${l.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  $("auditLogsTableWrap").innerHTML =
    logs.length === 0
      ? `<p style="color:var(--muted);margin:0;">No audit events recorded yet.</p>`
      : `<div class="table-wrap"><table>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Event Type</th>
              <th>Administrator</th>
              <th>Details &amp; Moderation Reason</th>
            </tr>
          </thead>
          <tbody>
            ${logs
              .map(
                (l) => `<tr>
                  <td style="white-space:nowrap;">${formatDateTime(l.timestamp)}</td>
                  <td><span class="badge ${l.action === "SCORE_CORRECTION" ? "badge-amber" : "badge-navy"}">${safe(l.action)}</span></td>
                  <td>${safe(l.adminName || l.adminUid)}</td>
                  <td>
                    <div style="font-weight:600;color:var(--navy);">${safe(l.summary || "")}</div>
                    ${l.reason ? `<div style="font-size:12.5px;color:var(--danger-ink);margin-top:2px;"><strong>Reason:</strong> ${safe(l.reason)}</div>` : ""}
                  </td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table></div>`;
}

// ============================================================================
// 11. JUDGE: MY PROFILE & PASSWORD UPDATE
// ============================================================================
function renderJudgeProfile() {
  if (!isJudge()) return;
  const p = state.profile;
  $("profName").textContent = p.name || "—";
  $("profEmail").textContent = p.email || state.user.email || "—";
  $("profRole").textContent = "ECCU Official Exhibition Judge";
  $("profSpec").textContent = p.specialization || p.institution || "Engineering Panel";
  $("profUid").textContent = state.user.uid;
  $("profStatus").textContent = p.active === false ? "Deactivated" : "Active";

  const activeProjs = getActiveProjectsList();
  const assignedParts = getAssignedPartsForCurrentStage(state.user.uid);
  if (!assignedParts.length) {
    $("profProgressSummary").textContent = "No assessment component assigned in the active phase";
    return;
  }
  const done = activeProjs.filter((pr) =>
    isJudgeCompleteForCurrentStage(pr.projectId, state.user.uid)
  ).length;
  $("profProgressSummary").textContent = `${done} of ${activeProjs.length} active projects completed`;
}

$("changePassForm").onsubmit = async (e) => {
  e.preventDefault();
  setBanner("changePassMsg", "");
  const curPass = $("curPass").value;
  const newPass = $("newPass").value;
  const confirmPass = $("confirmNewPass").value;

  if (newPass !== confirmPass) {
    setBanner("changePassMsg", "New password and confirmation do not match.", "danger");
    return;
  }

  const btn = $("changePassBtn");
  setButtonLoading(btn, true, "", "Updating Password…");
  try {
    const cred = EmailAuthProvider.credential(state.user.email, curPass);
    await reauthenticateWithCredential(state.user, cred);
    await updatePassword(state.user, newPass);
    $("changePassForm").reset();
    setBanner("changePassMsg", "Your password has been updated successfully.", "success");
    showToast("Password updated.", "success");
  } catch (err) {
    setBanner("changePassMsg", err.message, "danger");
  } finally {
    setButtonLoading(btn, false);
  }
};

// Bootstrap static dropdowns immediately
populateStaticControls();

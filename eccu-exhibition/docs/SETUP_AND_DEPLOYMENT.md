# Setup, Administration & GitHub Pages Deployment Guide

## 1. Firebase Console Setup
1. Open the Firebase Console for project **`eccu-exhibition`**.
2. **Authentication:** Enable **Email/Password** sign-in provider (`Authentication → Sign-in method → Email/Password`).
3. **Realtime Database:** Ensure the Realtime Database instance `https://eccu-exhibition-default-rtdb.firebaseio.com` is active.
4. **Deploy Security Rules:**
   - Go to **Realtime Database → Rules**.
   - Copy the entire contents of `firebase/database.rules.json` and click **Publish**.

## 2. Bootstrap the Initial Administrator Account
Because Realtime Database rules prevent self-assignment of admin privileges, bootstrap the first administrator account in the Firebase Console:
1. In **Authentication → Users**, click **Add user** and create the administrator email and strong password. Copy the generated **User UID**.
2. In **Realtime Database → Data**, add the node `/users/<ADMIN_UID>`:
   ```json
   {
     "name": "ECCU Chief Administrator",
     "email": "admin@eccu.ac.ke",
     "role": "admin",
     "specialization": "Exhibition Secretariat",
     "institution": "Chuka University",
     "active": true
   }
   ```
3. *(Alternative CLI Method)* Run `node scripts/provision-users.js` using a local Firebase Service Account JSON.

## 3. Provisioning Judge Accounts
Once signed in as Administrator:
- Navigate to **Judges Management**.
- Use **Create New Judge Credentials (Isolated Auth)** to create the judge's Firebase Authentication account and Realtime Database profile in one step without signing out your Administrator session.
- Alternatively, create the judge in Firebase Console Authentication and link their UID via **Link Existing Firebase Auth UID**.

## 4. Google Drive PDF Permissions Policy
- Create a restricted folder in Google Drive (e.g., `ECCU_Exhibition_2026_Submissions`).
- Upload student technical reports in PDF format (`ProjectID_Title.pdf`).
- Share the folder strictly with the specific email addresses of the **Exhibition Administrators** and **Authorised Judges** (Viewer access).
- **Do not** set link sharing to *"Anyone with the link"*.
- Paste the file's Drive link (`https://drive.google.com/file/d/<FILE_ID>/view`) when registering the project in **Projects Management**.

## 5. GitHub Pages Deployment
1. Push all files from this repository root (`index.html`, `css/`, `js/`, `assets/`, `firebase/`, `docs/`, `README.md`) to a GitHub repository.
2. In GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` (or `master`) and `/ (root)`, and click **Save**.
4. In Firebase Console (**Authentication → Settings → Authorized domains**), add your GitHub Pages domain (`<username>.github.io`).
5. Open `https://<username>.github.io/<repository-name>/` and verify Administrator and Judge sign-in using dummy test records before loading live student entries.

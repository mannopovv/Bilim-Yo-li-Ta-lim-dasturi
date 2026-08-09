/**
 * cloud-sync.js — OPTIONAL cloud backend bridge for Bilim Yo'li
 * =================================================================
 * By default this app stores everything in the browser's localStorage
 * (see the `ls` helper + `by_*` keys in index.js). That means progress
 * is per-device and is lost if the user clears their browser data.
 *
 * This file is a ready-made bridge to a real backend (Firebase or
 * Supabase) so that login, points, streak, forum, and group data can
 * be synced across devices. It is NOT wired up by default — nothing
 * changes in the app until you follow the steps below.
 *
 * ------------------------------------------------------------------
 * HOW TO ENABLE (Firebase example)
 * ------------------------------------------------------------------
 * 1. Create a free project at https://console.firebase.google.com
 * 2. Enable "Authentication" (Email/Password or Google sign-in) and
 *    "Firestore Database" in the Firebase console.
 * 3. In index.html, add these two script tags BEFORE index.js:
 *
 *      <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js"></script>
 *      <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js"></script>
 *      <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js"></script>
 *      <script src="cloud-sync.js"></script>
 *
 * 4. Paste your project's config into FIREBASE_CONFIG below (found in
 *    Firebase console → Project settings → General → Your apps).
 * 5. Set CLOUD_SYNC_ENABLED to true.
 * 6. In index.js, anywhere the app writes to localStorage via
 *    `ls.set(key, value)`, you can additionally call
 *    `CloudSync.push(key, value)` to mirror that write to Firestore.
 *    On app load, call `CloudSync.pullAll()` to hydrate state from
 *    the cloud before rendering.
 *
 * A Supabase version works the same way — swap the Firebase SDK calls
 * inside push()/pull()/signIn() for `supabase-js` calls instead.
 * ------------------------------------------------------------------
 */

const CLOUD_SYNC_ENABLED = false; // <-- flip to true once configured

const FIREBASE_CONFIG = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    projectId: "YOUR_PROJECT",
    storageBucket: "YOUR_PROJECT.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID",
};

const CloudSync = (function () {
    let app = null, auth = null, db = null, currentUser = null;

    function init() {
        if (!CLOUD_SYNC_ENABLED) return false;
        if (typeof firebase === 'undefined') {
            console.warn('[cloud-sync] Firebase SDK not loaded — check your <script> tags in index.html');
            return false;
        }
        app = firebase.initializeApp(FIREBASE_CONFIG);
        auth = firebase.auth();
        db = firebase.firestore();
        auth.onAuthStateChanged((user) => { currentUser = user; });
        return true;
    }

    async function signInWithEmail(email, password) {
        if (!auth) return { ok: false, error: 'Cloud sync not initialized' };
        try {
            const cred = await auth.signInWithEmailAndPassword(email, password);
            currentUser = cred.user;
            return { ok: true, user: cred.user };
        } catch (e) {
            try {
                const cred = await auth.createUserWithEmailAndPassword(email, password);
                currentUser = cred.user;
                return { ok: true, user: cred.user, created: true };
            } catch (e2) {
                return { ok: false, error: e2.message };
            }
        }
    }

    async function push(key, value) {
        if (!db || !currentUser) return;
        try {
            await db.collection('users').doc(currentUser.uid).collection('data').doc(key).set({ value, updatedAt: Date.now() });
        } catch (e) { console.warn('[cloud-sync] push failed', key, e); }
    }

    async function pullAll() {
        if (!db || !currentUser) return {};
        const out = {};
        try {
            const snap = await db.collection('users').doc(currentUser.uid).collection('data').get();
            snap.forEach(doc => { out[doc.id] = doc.data().value; });
        } catch (e) { console.warn('[cloud-sync] pullAll failed', e); }
        return out;
    }

    function isReady() { return !!(CLOUD_SYNC_ENABLED && db && currentUser); }

    return { init, signInWithEmail, push, pullAll, isReady };
})();

if (CLOUD_SYNC_ENABLED) CloudSync.init();
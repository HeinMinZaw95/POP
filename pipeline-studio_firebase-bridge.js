import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, collection, addDoc, getDocs, query, orderBy, serverTimestamp, updateDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const VERCEL_BACKEND_URL = "https://ai-project-beta-red.vercel.app/api/chat";

const firebaseConfig = {
    apiKey: "AIzaSyC5U2QwKBo8TiyN_wZ912hdEYhgtLpoTOA",
    authDomain: "heinpop-ai.firebaseapp.com",
    projectId: "heinpop-ai",
    storageBucket: "heinpop-ai.firebasestorage.app",
    messagingSenderId: "1015505581879",
    appId: "1:1015505581879:web:2e40a4a1f65e046f9bccb2",
    measurementId: "G-KW5B79LGV4"
};

let app = null, auth = null, db = null, provider = null;
let currentFirebaseUser = null;
let currentFirestoreChatId = null;
let firestoreChatHistory = [];

try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    provider = new GoogleAuthProvider();
} catch (err) {
    if (typeof window.logMessage === 'function') {
        window.logMessage(`> [FIREBASE] Init notice: ${err.message}`);
    }
}

function setCreditsDisplayText(val) {
    const txt = val !== null && val !== undefined ? `${val} CR` : '-- CR';
    const d1 = document.getElementById('creditDisplay');
    const d2 = document.getElementById('drawer-credits-badge');
    const d3 = document.getElementById('modal-credits-badge');
    if (d1) d1.textContent = txt;
    if (d2) d2.textContent = txt;
    if (d3) d3.textContent = txt;
}

window.openLoginModal = function () {
    document.getElementById('loginModal')?.classList.add('active');
};

window.closeLoginModal = function () {
    document.getElementById('loginModal')?.classList.remove('active');
};

window.loginWithGoogle = async function () {
    try {
        if (!auth || !provider) {
            if (typeof window.logMessage === 'function') window.logMessage('> [AUTH] Firebase Auth not initialized.');
            return;
        }
        await signInWithPopup(auth, provider);
        window.closeLoginModal();
    } catch (e) {
        if (typeof window.logMessage === 'function') {
            window.logMessage(`> [AUTH ERROR] ${e?.message || 'Sign-in failed'}`);
        }
    }
};

window.logoutUser = async function () {
    try {
        if (auth) await signOut(auth);
        currentFirebaseUser = null;
        currentFirestoreChatId = null;
        firestoreChatHistory = [];
        setCreditsDisplayText('--');
        const authBox = document.getElementById('authContainer');
        if (authBox) {
            authBox.innerHTML = `<button type="button" class="cta-login-btn" onclick="openLoginModal()">Sign In</button>`;
        }
        if (typeof window.onStudioAuthChanged === 'function') {
            window.onStudioAuthChanged(null);
        }
        if (typeof window.logMessage === 'function') {
            window.logMessage('> [AUTH] Signed out of Google account.');
        }
    } catch (e) {
        if (typeof window.logMessage === 'function') {
            window.logMessage(`> [AUTH ERROR] ${e?.message || 'Logout failed'}`);
        }
    }
};

async function saveFirestoreChatSession(firstPrompt) {
    if (!db || !currentFirebaseUser) return;
    try {
        if (!currentFirestoreChatId) {
            const safeTitle = `${String(firstPrompt || 'Workflow Chat').substring(0, 26)}...`;
            const ref = await addDoc(collection(db, "users", currentFirebaseUser.uid, "chats"), {
                title: safeTitle,
                messages: firestoreChatHistory,
                pinned: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });
            currentFirestoreChatId = ref.id;
        } else {
            const ref = doc(db, "users", currentFirebaseUser.uid, "chats", currentFirestoreChatId);
            await updateDoc(ref, {
                messages: firestoreChatHistory,
                updatedAt: serverTimestamp()
            });
        }
    } catch (_e) { /* keep local history intact */ }
}

window.HeinPopFirebaseBridge = {
    getCurrentUser: () => currentFirebaseUser,
    getHistory: () => firestoreChatHistory,
    clearHistory: () => { firestoreChatHistory = []; currentFirestoreChatId = null; },
    async syncStudioBundle(customNodeGroups, customUserPresets) {
        if (!db || !currentFirebaseUser) return false;
        try {
            await setDoc(doc(db, "users", currentFirebaseUser.uid), {
                customNodeGroups: Array.isArray(customNodeGroups) ? customNodeGroups : [],
                customUserPresets: Array.isArray(customUserPresets) ? customUserPresets : [],
                updatedAt: serverTimestamp()
            }, { merge: true });
            return true;
        } catch (_e) {
            return false;
        }
    },
    async queryVercelAI(userMsg, options = {}) {
        const cleanMsg = String(userMsg || '').trim();
        if (!cleanMsg) return null;

        firestoreChatHistory.push({
            role: "user",
            content: cleanMsg,
            file_export: null
        });

        let parsedReply = '';
        let fileExportObj = null;

        try {
            const response = await fetch(VERCEL_BACKEND_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: firestoreChatHistory.map((m) => ({
                        role: m.role === 'ai' ? 'assistant' : 'user',
                        content: m.content || ''
                    })),
                    userMsg: cleanMsg,
                    isExportRequest: Boolean(options.isExportRequest),
                    isCVRequest: Boolean(options.isCVRequest),
                    hasPhoto: false
                })
            });

            const data = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(data?.error || `HTTP ${response.status}`);
            }

            const rawContent = data?.choices?.[0]?.message?.content ?? '';

            if (typeof rawContent === 'string' && rawContent.trim()) {
                let cleanJson = rawContent.trim();
                if (cleanJson.startsWith("```")) {
                    cleanJson = cleanJson.replace(/^```(json)?/i, "").replace(/```$/, "").trim();
                }
                const jStart = cleanJson.indexOf('{');
                const jEnd = cleanJson.lastIndexOf('}');
                if (jStart !== -1 && jEnd !== -1 && jEnd > jStart) {
                    try {
                        const parsed = JSON.parse(cleanJson.substring(jStart, jEnd + 1));
                        parsedReply = String(parsed?.reply || cleanJson).replace(/[#*`>]/g, '').trim();
                        fileExportObj = parsed?.file_export || null;
                    } catch (_jsonErr) {
                        parsedReply = cleanJson.replace(/[#*`>]/g, '').trim();
                    }
                } else {
                    parsedReply = cleanJson.replace(/[#*`>]/g, '').trim();
                }
            }
        } catch (netErr) {
            if (typeof window.logMessage === 'function') {
                window.logMessage(`> [AI NOTICE] Offline/Proxy fallback (${netErr.message}).`);
            }
            parsedReply = '';
        }

        const aiMsgIndex = firestoreChatHistory.length;
        firestoreChatHistory.push({
            role: "ai",
            content: parsedReply || `Prepared image workflow steps for "${cleanMsg}".`,
            file_export: fileExportObj || null,
            historyIndex: aiMsgIndex
        });

        await saveFirestoreChatSession(cleanMsg);

        return {
            reply: parsedReply,
            fileExport: fileExportObj,
            historyIndex: aiMsgIndex
        };
    }
};

if (auth) {
    onAuthStateChanged(auth, async (user) => {
        currentFirebaseUser = user || null;
        if (user) {
            let userCredits = 10;
            let remoteBundle = null;
            if (db) {
                try {
                    const snap = await getDoc(doc(db, "users", user.uid));
                    if (snap.exists()) {
                        const d = snap.data();
                        if (typeof d?.credits === 'number') userCredits = d.credits;
                        remoteBundle = d;
                    } else {
                        await setDoc(doc(db, "users", user.uid), {
                            displayName: user.displayName || 'Creator',
                            email: user.email || '',
                            credits: userCredits,
                            updatedAt: serverTimestamp()
                        }, { merge: true });
                    }

                    const q = query(collection(db, "users", user.uid, "chats"), orderBy("updatedAt", "desc"));
                    const chatSnap = await getDocs(q);
                    if (!chatSnap.empty) {
                        const latest = chatSnap.docs[0].data();
                        currentFirestoreChatId = chatSnap.docs[0].id;
                        if (Array.isArray(latest?.messages)) {
                            firestoreChatHistory = latest.messages;
                        }
                    }
                } catch (_e) { /* keep defaults */ }
            }

            setCreditsDisplayText(userCredits);
            const authBox = document.getElementById('authContainer');
            if (authBox) {
                const safeName = String(user.displayName || user.email || 'Account').replace(/</g, '&lt;');
                authBox.innerHTML = `
                    <div style="display:flex; align-items:center; gap:6px;">
                        <span style="font-size:0.7rem; color:var(--text-main); font-weight:700; max-width:110px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${safeName}</span>
                        <button type="button" onclick="logoutUser()" class="toolbar-btn" style="padding:0.26rem 0.5rem; font-size:0.65rem; border-color:var(--accent); color:var(--accent);">Log Out</button>
                    </div>
                `;
            }
            if (typeof window.onStudioAuthChanged === 'function') {
                await window.onStudioAuthChanged(user, remoteBundle);
            }
        } else {
            setCreditsDisplayText('--');
            if (typeof window.onStudioAuthChanged === 'function') {
                await window.onStudioAuthChanged(null, null);
            }
        }
    });
}
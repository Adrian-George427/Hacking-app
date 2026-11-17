import { initializeApp } from "https://gstatic.com";
import { getDatabase, ref, onValue, off } from "https://gstatic.com";
import { getAuth, signInWithEmailAndPassword, signOut } from "https://gstatic.com";

// ==========================================
// 1. KONFIGURATION (BEREITS EINGETRAGEN)
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyCfxjYDwUWu-y7nCflCEFsdiC3rQpDVvNs",
    authDomain: "fake-hack-3671d.firebaseapp.com",
    databaseURL: "https://firebasedatabase.app",
    projectId: "fake-hack-3671d",
    storageBucket: "fake-hack-3671d.firebasestorage.app",
    messagingSenderId: "825995175758",
    appId: "1:825995175758:web:88c5e07015e49a2f55601f",
    measurementId: "G-GWG4LW9XJN"
};

// HIER NOCH DEINEN EIGENEN SHA-512 HASH EINTRAGEN
const MASTER_SHA512_HASH = "7fcf4ba300fb68d1272262a490ae73afda44d8418830f803b3d66b0deddcc564ec8694fbf642f121408ee518d5b4cfa5b631497512f43b22529907d3ccf3f8fb6ade4af691c48784edde599889d6e3f1e47a27db36ecc050cc92f259bfac38afad2c68a1ae804d77075e8fb722503f3eca2b2c1006ee6f6c7b7628cb45fffd1d";

// DEINE PERSÖNLICHE FIREBASE USER UID (BEREITS EINGETRAGEN)
const ALLOWED_UID = "gfsfP8xCnNMFbsffyOA5IcZRd693";

// ==========================================
// 2. INITIALISIERUNG & SICHERHEITSLOGIK
// ==========================================
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

let isPinUnlocked = false;
let failedAttempts = 0;
let lockoutUntil = 0;
let activeDbRef = null;

// UI Elemente
const pinScreen = document.getElementById('pin-screen');
const fbLoginScreen = document.getElementById('firebase-login-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const deviceList = document.getElementById('device-list');

// SHA-512 Hash Funktion
async function computeSha512(text) {
    const buffer = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-512', buffer);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// AUTO-LOCK: Wenn die App minimiert oder geschlossen wird
document.addEventListener("visibilitychange", () => {
    if (document.hidden && isPinUnlocked) {
        lockApp();
    }
});

function lockApp() {
    isPinUnlocked = false;
    deviceList.innerHTML = ''; 
    if (activeDbRef) {
        off(activeDbRef); 
    }
    dashboardScreen.style.display = 'none';
    fbLoginScreen.style.display = 'none';
    pinScreen.style.display = 'flex';
}

// STUFE 1: SHA-512 Master-Passwort prüfen
document.getElementById('pin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('pin-error');
    const inputEl = document.getElementById('pin-input');

    if (Date.now() < lockoutUntil) {
        const sec = Math.ceil((lockoutUntil - Date.now()) / 1000);
        errorEl.textContent = `Gesperrt! Bitte ${sec}s warten.`;
        return;
    }

    const hash = await computeSha512(inputEl.value);
    inputEl.value = '';

    if (hash === MASTER_SHA512_HASH) {
        failedAttempts = 0;
        errorEl.textContent = '';
        isPinUnlocked = true;
        pinScreen.style.display = 'none';
        checkFirebaseAuth();
    } else {
        failedAttempts++;
        if (failedAttempts >= 3) {
            lockoutUntil = Date.now() + 60000; 
            errorEl.textContent = "Zu viele Fehlversuche! Für 60s gesperrt.";
        } else {
            errorEl.textContent = `Falscher Code (${failedAttempts}/3)`;
        }
    }
});

// STUFE 2: Prüfen, ob Firebase-Sitzung aktiv ist
function checkFirebaseAuth() {
    const user = auth.currentUser;
    if (user && user.uid === ALLOWED_UID) {
        openDashboard();
    } else {
        fbLoginScreen.style.display = 'flex';
    }
}

// Firebase Login Formular
document.getElementById('fb-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email-input').value;
    const pass = document.getElementById('fb-pass-input').value;
    const errorEl = document.getElementById('fb-error');
    const btn = document.getElementById('fb-btn');

    btn.disabled = true;
    errorEl.textContent = 'Verbinde...';

    try {
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        if (cred.user.uid !== ALLOWED_UID) {
            await signOut(auth);
            throw new Error("Nicht autorisierte UID.");
        }
        document.getElementById('fb-pass-input').value = '';
        errorEl.textContent = '';
        fbLoginScreen.style.display = 'none';
        openDashboard();
    } catch (err) {
        errorEl.textContent = "Zugriff verweigert: Ungültige Daten.";
    } finally {
        btn.disabled = false;
    }
});

// STUFE 3: Dashboard laden
function openDashboard() {
    if (!isPinUnlocked) return;
    dashboardScreen.style.display = 'block';
    deviceList.innerHTML = '<p style="color: var(--text-muted);">Lade verschlüsselte Daten...</p>';

    activeDbRef = ref(db, 'devices');
    onValue(activeDbRef, (snapshot) => {
        if (!isPinUnlocked) return;
        deviceList.innerHTML = '';
        const data = snapshot.val();

        if (!data) {
            deviceList.innerHTML = '<p style="color: var(--text-muted);">Keine Geräte vorhanden.</p>';
            return;
        }

        Object.keys(data).forEach(key => {
            const dev = data[key];
            const isOnline = (dev.status || '').toLowerCase() === 'online';

            const card = document.createElement('div');
            card.className = 'device-card';
            card.innerHTML = `
                <div class="card-top">
                    <span class="device-name">${escapeHTML(dev.name || 'Gerät')}</span>
                    <span class="badge ${isOnline ? 'online' : 'offline'}">${escapeHTML(dev.status || 'Offline')}</span>
                </div>
                <div class="meta">
                    <div>Typ: ${escapeHTML(dev.type || '-')}</div>
                    <div>System: ${escapeHTML(dev.os || '-')}</div>
                    <div>Letztes Signal: ${escapeHTML(dev.lastSeen || '-')}</div>
                </div>
            `;
            deviceList.appendChild(card);
        });
    }, () => {
        deviceList.innerHTML = `<p style="color: var(--danger);">Server-Blockade: Keine Berechtigung.</p>`;
    });
}

// Buttons für Sperren & komplettes Abmelden
document.getElementById('lock-btn').addEventListener('click', lockApp);

document.getElementById('logout-btn').addEventListener('click', async () => {
    await signOut(auth);
    lockApp();
});

function escapeHTML(str) {
    return String(str).replace(/[&<>'"]/g, tag => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[tag]));
}

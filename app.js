import { initializeApp } from "https://gstatic.com";
import { getDatabase, ref, onValue, off, push, set, remove } from "https://gstatic.com";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://gstatic.com";

// ==========================================
// 1. KONFIGURATION
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyCfxjYDwUWu-y7nCflCEFsdiC3rQpDVvNs",
    authDomain: "://firebaseapp.com",
    databaseURL: "https://firebasedatabase.app",
    projectId: "fake-hack-3671d",
    storageBucket: "fake-hack-3671d.firebasestorage.app",
    messagingSenderId: "825995175758",
    appId: "1:825995175758:web:88c5e07015e49a2f55601f",
    measurementId: "G-GWG4LW9XJN"
};

// DEINE PERSÖNLICHE FIREBASE USER UID
const ALLOWED_UID = "gfsfP8xCnNMFbsffyOA5IcZRd693";

// ==========================================
// 2. INITIALISIERUNG & AUTH-STATUS
// ==========================================
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

let activeDbRef = null;
let cachedDevices = [];
let currentFilter = 'all';

// UI Elemente
const fbLoginScreen = document.getElementById('firebase-login-screen');
const loginBox = document.getElementById('login-box');
const dashboardScreen = document.getElementById('dashboard-screen');
const deviceList = document.getElementById('device-list');
const searchInput = document.getElementById('search-input');
const addModal = document.getElementById('add-modal');

// Automatisch prüfen, ob Firebase-Sitzung aktiv ist
onAuthStateChanged(auth, async (user) => {
    if (user && user.uid === ALLOWED_UID) {
        fbLoginScreen.style.display = 'none';
        openDashboard();
    } else {
        if (user) await signOut(auth);
        if (activeDbRef) off(activeDbRef);
        cachedDevices = [];
        deviceList.innerHTML = '';
        addModal.style.display = 'none';
        dashboardScreen.style.display = 'none';
        fbLoginScreen.style.display = 'flex';
    }
});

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
    } catch (err) {
        loginBox.classList.remove('shake');
        void loginBox.offsetWidth;
        loginBox.classList.add('shake');
        errorEl.textContent = "Zugriff verweigert: Ungültige Daten.";
    } finally {
        btn.disabled = false;
    }
});

// ==========================================
// 3. DASHBOARD & ECHTZEIT-DATENBANK
// ==========================================
function openDashboard() {
    dashboardScreen.style.display = 'block';
    deviceList.innerHTML = '<p style="color: var(--text-muted); text-align: center;">Lade Geräte...</p>';

    onValue(ref(db, '.info/connected'), (snap) => {
        const dot = document.getElementById('conn-dot');
        if (snap.val() === true) {
            dot.classList.remove('disconnected');
        } else {
            dot.classList.add('disconnected');
        }
    });

    activeDbRef = ref(db, 'devices');
    onValue(activeDbRef, (snapshot) => {
        const data = snapshot.val();
        const now = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        document.getElementById('last-sync').textContent = `Live-Sync: ${now}`;

        cachedDevices = data ? Object.keys(data).map(key => ({ id: key, ...data[key] })) : [];
        updateStats();
        renderDevices();
    }, () => {
        deviceList.innerHTML = `<p style="color: var(--danger); text-align: center;">Server-Blockade: Keine Berechtigung.</p>`;
    });
}

// ==========================================
// 4. GERÄTE HINZUFÜGEN & LÖSCHEN
// ==========================================
document.getElementById('add-device-btn').addEventListener('click', () => {
    addModal.style.display = 'flex';
});

document.getElementById('close-modal-btn').addEventListener('click', () => {
    addModal.style.display = 'none';
});

document.getElementById('add-device-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const saveBtn = document.getElementById('save-device-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Speichere...';

    const name = document.getElementById('dev-name').value.trim();
    const type = document.getElementById('dev-type').value;
    const os = document.getElementById('dev-os').value.trim();
    const status = document.getElementById('dev-status').value;
    const nowStr = new Date().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });

    try {
        const newDeviceRef = push(ref(db, 'devices'));
        await set(newDeviceRef, {
            name: name,
            type: type,
            os: os,
            status: status,
            lastSeen: nowStr
        });

        document.getElementById('add-device-form').reset();
        addModal.style.display = 'none';
    } catch (err) {
        alert("Fehler beim Speichern: " + err.message);
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'In Datenbank speichern';
    }
});

async function deleteDevice(id, name) {
    if (confirm(`Gerät "${name}" wirklich löschen?`)) {
        try {
            await remove(ref(db, `devices/${id}`));
        } catch (err) {
            alert("Fehler beim Löschen: " + err.message);
        }
    }
}

// ==========================================
// 5. ANZEIGE & FILTER
// ==========================================
function updateStats() {
    const total = cachedDevices.length;
    const online = cachedDevices.filter(d => (d.status || '').toLowerCase() === 'online').length;
    const offline = total - online;

    document.getElementById('stat-total').textContent = total;
    document.getElementById('stat-online').textContent = online;
    document.getElementById('stat-offline').textContent = offline;
}

function getDeviceIcon(type) {
    const t = (type || '').toLowerCase();
    if (t.includes('handy') || t.includes('phone') || t.includes('smartphone')) return '📱';
    if (t.includes('tablet') || t.includes('ipad')) return '📟';
    if (t.includes('pc') || t.includes('laptop') || t.includes('mac') || t.includes('windows')) return '💻';
    return '📡';
}

function renderDevices() {
    deviceList.innerHTML = '';
    const query = searchInput.value.toLowerCase().trim();

    const filtered = cachedDevices.filter(dev => {
        const isOnline = (dev.status || '').toLowerCase() === 'online';
        if (currentFilter === 'online' && !isOnline) return false;
        if (currentFilter === 'offline' && isOnline) return false;

        if (query) {
            const text = `${dev.name || ''} ${dev.type || ''} ${dev.os || ''}`.toLowerCase();
            return text.includes(query);
        }
        return true;
    });

    if (filtered.length === 0) {
        deviceList.innerHTML = '<p style="color: var(--text-muted); text-align: center; padding: 2rem 0;">Keine Geräte gefunden. Tippe oben auf "+ Gerät".</p>';
        return;
    }

    filtered.sort((a, b) => {
        const aOn = (a.status || '').toLowerCase() === 'online' ? 1 : 0;
        const bOn = (b.status || '').toLowerCase() === 'online' ? 1 : 0;
        return bOn - aOn;
    });

    filtered.forEach(dev => {
        const isOnline = (dev.status || '').toLowerCase() === 'online';
        const card = document.createElement('div');
        card.className = 'device-card';
        card.innerHTML = `
            <div class="card-top">
                <div class="device-title">
                    <span>${getDeviceIcon(dev.type)}</span>
                    <span>${escapeHTML(dev.name || 'Unbekanntes Gerät')}</span>
                </div>
                <div class="card-actions">
                    <span class="badge ${isOnline ? 'online' : 'offline'}">${escapeHTML(dev.status || 'Offline')}</span>
                    <button class="delete-btn" title="Löschen">🗑️</button>
                </div>
            </div>
            <div class="meta">
                <div><strong>Typ:</strong> ${escapeHTML(dev.type || '-')}</div>
                <div><strong>System:</strong> ${escapeHTML(dev.os || '-')}</div>
                <div class="meta-full"><strong>Letztes Signal:</strong> ${escapeHTML(dev.lastSeen || '-')}</div>
            </div>
        `;

        card.querySelector('.delete-btn').addEventListener('click', () => {
            deleteDevice(dev.id, dev.name || 'Gerät');
        });

        deviceList.appendChild(card);
    });
}

// Suche & Filter-Buttons
searchInput.addEventListener('input', renderDevices);

document.querySelectorAll('.pill').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        renderDevices();
    });
});

// Abmelden
document.getElementById('logout-btn').addEventListener('click', async () => {
    await signOut(auth)
});

function escapeHTML(str) {
    return String(str).replace(/[&<>'"]/g, tag => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
    }[tag]));
}

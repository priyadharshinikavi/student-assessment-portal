// js/admin.js

let allScores = [];
let allLogs = [];
let loginModal = null;

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function showFirebaseBanner(error) {
    const banner = document.getElementById('firebaseStatusBanner');
    if (!banner) return;

    const isPermissionError = error && (error.code === 'permission-denied' || (error.message && error.message.toLowerCase().includes('permission')));
    if (isPermissionError) {
        banner.innerHTML = `
            <div class="d-flex align-items-start gap-2">
                <i class="bi bi-exclamation-triangle-fill fs-5 mt-1"></i>
                <div>
                    <strong>Firebase Firestore Permission Denied (Rules Expired)</strong> — Firebase Test Mode security rules automatically expire after 30 days, blocking cloud sync.
                    Showing locally saved browser data below. To restore live Firebase sync across devices, update your Firestore Rules in the
                    <a href="https://console.firebase.google.com/project/priya-developer/firestore/rules" target="_blank" rel="noopener noreferrer" class="alert-link">Firebase Console</a>.
                </div>
            </div>
        `;
    } else {
        banner.innerHTML = `
            <div class="d-flex align-items-start gap-2">
                <i class="bi bi-wifi-off fs-5 mt-1"></i>
                <div>
                    <strong>Firebase Offline / Unavailable</strong> — Could not reach Firebase Cloud Firestore. Showing locally saved browser data below.
                </div>
            </div>
        `;
    }
    banner.classList.remove('d-none');
}

function hideFirebaseBanner() {
    const banner = document.getElementById('firebaseStatusBanner');
    if (banner) banner.classList.add('d-none');
}

function getFallbackLocalScores() {
    const saved = typeof getLocalAdminRecords === 'function' ? getLocalAdminRecords('local_studentScores') : [];
    const seen = new Set(saved.map(s => `${s.rollNumber}_${s.subject}_${s.percentage}_${s.status}`));
    const merged = [...saved];

    // Also include any completed assessments stored in student progress keys on this browser
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith('student_') || !key.endsWith('_progress')) continue;
        try {
            const prog = JSON.parse(localStorage.getItem(key));
            if (!prog || !prog.subjects) continue;
            Object.entries(prog.subjects).forEach(([subject, info]) => {
                if (info && (info.status === 'passed' || info.status === 'failed')) {
                    const sig = `${prog.rollNumber}_${subject}_${info.percentage}_${info.status}`;
                    if (!seen.has(sig)) {
                        seen.add(sig);
                        merged.push({
                            rollNumber: prog.rollNumber,
                            studentName: prog.name || `Student ${prog.rollNumber}`,
                            subject: subject,
                            score: info.score || 0,
                            percentage: info.percentage || 0,
                            status: info.status
                        });
                    }
                }
            });
        } catch (e) {
            console.error('Error parsing local progress:', e);
        }
    }
    return merged;
}

function getFallbackLocalLogs() {
    return typeof getLocalAdminRecords === 'function' ? getLocalAdminRecords('local_proctorLogs') : [];
}

document.addEventListener('DOMContentLoaded', () => {
    // Initialize Login Modal
    loginModal = new bootstrap.Modal(document.getElementById('adminLoginModal'));
    
    // Check if already authenticated in this session
    if (sessionStorage.getItem('adminAuth') === 'true') {
        document.getElementById('dashboardUI').style.display = 'block';
        initDashboard();
    } else {
        loginModal.show();
    }

    // Login Form Submit Handler
    document.getElementById('adminLoginForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const pwd = document.getElementById('adminPassword').value;
        const errorEl = document.getElementById('loginError');
        
        if (pwd === 'admin123') { // Default password
            sessionStorage.setItem('adminAuth', 'true');
            errorEl.style.display = 'none';
            loginModal.hide();
            document.getElementById('dashboardUI').style.display = 'block';
            initDashboard();
        } else {
            errorEl.style.display = 'block';
        }
    });

    // Search functionality
    document.getElementById('searchInput').addEventListener('input', (e) => {
        const term = e.target.value.toLowerCase();
        renderScores(term);
        renderLogs(term);
    });

    // Clear history
    document.getElementById('btnClearHistory').addEventListener('click', async () => {
        if (!confirm("Are you sure you want to permanently delete all assessments and security logs? This action cannot be undone.")) {
            return;
        }

        const btn = document.getElementById('btnClearHistory');
        const originalText = btn.innerHTML;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Clearing...';
        btn.disabled = true;

        try {
            localStorage.removeItem('local_studentScores');
            localStorage.removeItem('local_proctorLogs');

            if (typeof db !== 'undefined' && db) {
                const scoresSnapshot = await db.collection("studentScores").get();
                const scoreDeletions = scoresSnapshot.docs.map(doc => doc.ref.delete());

                const logsSnapshot = await db.collection("proctorLogs").get();
                const logDeletions = logsSnapshot.docs.map(doc => doc.ref.delete());

                await Promise.all([...scoreDeletions, ...logDeletions]);
            }

            allScores = [];
            allLogs = [];
            renderScores(document.getElementById('searchInput').value.toLowerCase());
            renderLogs(document.getElementById('searchInput').value.toLowerCase());
            alert("Dashboard history successfully cleared.");
        } catch (err) {
            console.error("Error clearing Firebase history:", err);
            allScores = [];
            allLogs = [];
            renderScores(document.getElementById('searchInput').value.toLowerCase());
            renderLogs(document.getElementById('searchInput').value.toLowerCase());
            alert("Local dashboard history cleared. Cloud Firebase records could not be deleted due to Firestore permissions.");
        } finally {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    });
});

function initDashboard() {
    if (typeof db === 'undefined' || !db) {
        showFirebaseBanner(new Error('Firebase not configured'));
        allScores = getFallbackLocalScores();
        allLogs = getFallbackLocalLogs();
        renderScores();
        renderLogs();
        return;
    }
    loadScores();
    loadProctorLogs();
}

function loadScores() {
    db.collection("studentScores")
      .orderBy("timestamp", "desc")
      .onSnapshot((querySnapshot) => {
        hideFirebaseBanner();
        allScores = [];
        querySnapshot.forEach((doc) => {
            allScores.push(doc.data());
        });
        const term = document.getElementById('searchInput').value.toLowerCase();
        renderScores(term);
    }, (error) => {
        console.error("Error fetching scores: ", error);
        showFirebaseBanner(error);
        allScores = getFallbackLocalScores();
        const term = document.getElementById('searchInput').value.toLowerCase();
        renderScores(term);
    });
}

function renderScores(searchTerm = "") {
    const tbody = document.getElementById('scoresTableBody');
    tbody.innerHTML = '';
    
    const filtered = allScores.filter(s => 
        (s.rollNumber && s.rollNumber.toString().toLowerCase().includes(searchTerm)) || 
        (s.studentName && s.studentName.toLowerCase().includes(searchTerm))
    );

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">No assessments found.</td></tr>';
        return;
    }

    filtered.forEach((data) => {
        const isPassed = data.status === 'passed';
        const badgeClass = isPassed ? 'bg-success bg-opacity-10 text-success border border-success' : 'bg-danger bg-opacity-10 text-danger border border-danger';
        const statusText = (data.status || 'unknown').toUpperCase();
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="ps-4 text-muted">${escapeHtml(data.rollNumber)}</td>
            <td class="fw-bold">${escapeHtml(data.studentName)}</td>
            <td class="text-capitalize">${escapeHtml(data.subject)}</td>
            <td class="fw-bold">${escapeHtml(data.percentage)}%</td>
            <td class="pe-4"><span class="badge ${badgeClass} fw-bold" style="font-size: 0.7rem;">${escapeHtml(statusText)}</span></td>
        `;
        tbody.appendChild(tr);
    });
}

function loadProctorLogs() {
    db.collection("proctorLogs")
      .orderBy("timestamp", "desc")
      .onSnapshot((querySnapshot) => {
        hideFirebaseBanner();
        allLogs = [];
        querySnapshot.forEach((doc) => {
            allLogs.push(doc.data());
        });
        const term = document.getElementById('searchInput').value.toLowerCase();
        renderLogs(term);
    }, (error) => {
        console.error("Error fetching logs: ", error);
        showFirebaseBanner(error);
        allLogs = getFallbackLocalLogs();
        const term = document.getElementById('searchInput').value.toLowerCase();
        renderLogs(term);
    });
}

function renderLogs(searchTerm = "") {
    const tbody = document.getElementById('logsTableBody');
    tbody.innerHTML = '';
    
    const filtered = allLogs.filter(l => 
        (l.rollNumber && l.rollNumber.toString().toLowerCase().includes(searchTerm)) || 
        (l.studentName && l.studentName.toLowerCase().includes(searchTerm))
    );

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-muted">No security infractions found.</td></tr>';
        return;
    }

    filtered.forEach((data) => {
        let timeStr = 'Just now';
        if (data.timestamp) {
            const dateObj = data.timestamp.toDate ? data.timestamp.toDate() : new Date(data.timestamp);
            if (!isNaN(dateObj.getTime())) {
                timeStr = dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            }
        }
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="ps-4 text-muted small">${escapeHtml(timeStr)}</td>
            <td class="fw-bold text-danger">${escapeHtml(data.rollNumber)}</td>
            <td class="fw-bold">${escapeHtml(data.studentName)}</td>
            <td class="pe-4">
                <div class="d-flex align-items-start">
                    <i class="bi bi-shield-exclamation text-danger me-2 mt-1"></i>
                    <div>
                        <div class="violation-title">${escapeHtml(data.eventType)}</div>
                        <div class="violation-desc">${escapeHtml(data.description)}</div>
                    </div>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

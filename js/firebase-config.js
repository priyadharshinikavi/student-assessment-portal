// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCdN-vcFza46CdSWTizokpV-4c2mPdaEyc",
  authDomain: "priya-developer.firebaseapp.com",
  projectId: "priya-developer",
  storageBucket: "priya-developer.firebasestorage.app",
  messagingSenderId: "283917047303",
  appId: "1:283917047303:web:20d3f6ac0a5780fdb0fca2",
  measurementId: "G-CV4B8W93BC"
};

// Initialize Firebase safely
let db = null;
try {
    if (typeof firebase !== 'undefined') {
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }
        db = firebase.firestore();
    }
} catch (err) {
    console.error("Firebase initialization failed:", err);
}

function saveLocalAdminRecord(storageKey, record) {
    try {
        const existing = JSON.parse(localStorage.getItem(storageKey) || "[]");
        existing.unshift({
            ...record,
            timestamp: new Date().toISOString()
        });
        localStorage.setItem(storageKey, JSON.stringify(existing.slice(0, 500)));
    } catch (e) {
        console.error("Error saving local admin record:", e);
    }
}

function getLocalAdminRecords(storageKey) {
    try {
        return JSON.parse(localStorage.getItem(storageKey) || "[]");
    } catch (e) {
        console.error("Error reading local admin records:", e);
        return [];
    }
}

// Global utility to save proctor logs to Firebase (with localStorage backup)
async function logProctorEvent(rollNumber, studentName, eventType, description) {
    const payload = {
        rollNumber: rollNumber,
        studentName: studentName,
        eventType: eventType,
        description: description
    };
    saveLocalAdminRecord("local_proctorLogs", payload);

    if (!db) return;
    try {
        await db.collection("proctorLogs").add({
            ...payload,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        console.log("Proctor event logged to Firebase.");
    } catch (e) {
        console.error("Error logging proctor event: ", e);
    }
}

// Global utility to save student scores to Firebase (with localStorage backup)
async function saveScoreToFirebase(rollNumber, studentName, subject, score, percentage, status) {
    const payload = {
        rollNumber: rollNumber,
        studentName: studentName,
        subject: subject,
        score: score,
        percentage: percentage,
        status: status
    };
    saveLocalAdminRecord("local_studentScores", payload);

    if (!db) return;
    try {
        await db.collection("studentScores").add({
            ...payload,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        console.log("Score saved to Firebase.");
    } catch (e) {
        console.error("Error saving score: ", e);
    }
}

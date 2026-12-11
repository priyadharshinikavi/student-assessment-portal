// js/practical.js

let currentUser = null;
let currentSubject = null;
let taskData = null;
let timer = null;
let submitModal = null;
let isPracticalSubmitting = false;

const PRACTICAL_DURATION_MINS = 90;

document.addEventListener('DOMContentLoaded', () => {
    currentUser = checkAuth();
    if (!currentUser) return;

    const urlParams = new URLSearchParams(window.location.search);
    currentSubject = urlParams.get('subject');
    
    if (!currentSubject) {
        window.location.href = 'dashboard.html';
        return;
    }

    const progress = StorageUtils.getProgress(currentUser.rollNumber);
    if (!progress || !progress.subjects[currentSubject] || progress.subjects[currentSubject].practical !== 'unlocked') {
        alert("This practical task is not unlocked yet.");
        window.location.href = 'dashboard.html';
        return;
    }

    initPracticalSetup();
});

function initPracticalSetup() {
    submitModal = new bootstrap.Modal(document.getElementById('submitPracticalModal'));
    
    document.getElementById('navBrand').textContent = `${currentSubject} Practical Task`;
    document.getElementById('studentInfo').textContent = `${currentUser.name} (Roll: ${currentUser.rollNumber})`;
    
    // Load Data (supports per-set objects like Frontend, or single task object like Data Analyst)
    const dataObjName = currentSubject.toLowerCase() + 'Practical';
    const practicalSource = window[dataObjName];
    if (practicalSource && practicalSource[`set${currentUser.assignedSet}`]) {
        taskData = practicalSource[`set${currentUser.assignedSet}`];
        renderTaskDetails();
    } else if (practicalSource && practicalSource.title) {
        taskData = practicalSource;
        renderTaskDetails();
    } else {
        alert("Practical task data missing for " + currentSubject + " Set " + currentUser.assignedSet);
        window.location.href = 'dashboard.html';
        return;
    }

    // Auto load previous code if any
    const savedCode = localStorage.getItem(`student_${currentUser.rollNumber}_practical_${currentSubject}`);
    if (savedCode) {
        const parsed = JSON.parse(savedCode);
        document.getElementById('htmlEditor').value = parsed.html || '';
        document.getElementById('cssEditor').value = parsed.css || '';
        document.getElementById('jsEditor').value = parsed.js || '';
    } else {
        document.getElementById('htmlEditor').value = taskData.starterHtml || '';
        document.getElementById('cssEditor').value = taskData.starterCss || '';
        document.getElementById('jsEditor').value = taskData.starterJs || '';
    }

    runPreview();

    // Show Intro Modal
    const pModal = new bootstrap.Modal(document.getElementById('practicalIntroModal'));
    pModal.show();
    
    document.getElementById('btnStartPractical').addEventListener('click', () => {
        pModal.hide();
        document.getElementById('mainPracticalUI').style.display = 'flex';
        
        // Fullscreen
        const elem = document.documentElement;
        if (elem.requestFullscreen) elem.requestFullscreen().catch(e=>console.log(e));
        else if (elem.webkitRequestFullscreen) elem.webkitRequestFullscreen();
        
        // Timer
        const timerDisplay = document.getElementById('practicalTimer');
        timer = new TestTimer(PRACTICAL_DURATION_MINS, (remaining, display) => {
            timerDisplay.textContent = display;
        }, () => {
            submitModal.hide();
            alert("Time is up! Submitting task automatically.");
            submitPractical();
        });
        timer.start();
    });

    // Fullscreen exit detection
    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && document.getElementById('mainPracticalUI').style.display === 'flex') {
            alert("Security Violation: You exited full screen mode! Your assessment will now be submitted automatically.");
            submitPractical();
        }
    });

    // Event Listeners
    document.getElementById('btnRunCode').addEventListener('click', runPreview);
    
    // Auto run and save on keyup (debounced)
    let timeout = null;
    const editors = document.querySelectorAll('.code-textarea');
    editors.forEach(editor => {
        editor.addEventListener('keyup', () => {
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                runPreview();
                saveCodeLocally();
            }, 1000);
        });
    });

    document.getElementById('btnSubmitPractical').addEventListener('click', () => submitModal.show());
    document.getElementById('confirmSubmitPractical').addEventListener('click', submitPractical);
}

function renderTaskDetails() {
    document.getElementById('taskTitle').textContent = taskData.title;
    document.getElementById('taskDescription').innerHTML = taskData.description;
    
    const reqList = document.getElementById('reqList');
    reqList.innerHTML = '';
    
    const reqs = taskData.requirements || taskData.tasks || [];
    reqs.forEach(req => {
        const li = document.createElement('li');
        li.className = 'list-group-item px-0 text-sm';
        li.innerHTML = `<i class="bi bi-square text-muted me-2"></i> ${req}`;
        reqList.appendChild(li);
    });
}

function runPreview() {
    const html = document.getElementById('htmlEditor').value;
    const css = `<style>${document.getElementById('cssEditor').value}</style>`;
    const js = `<script>${document.getElementById('jsEditor').value}<\/script>`;
    
    const iframe = document.getElementById('previewFrame');
    iframe.srcdoc = html + css + js;
}

function saveCodeLocally() {
    const code = {
        html: document.getElementById('htmlEditor').value,
        css: document.getElementById('cssEditor').value,
        js: document.getElementById('jsEditor').value
    };
    localStorage.setItem(`student_${currentUser.rollNumber}_practical_${currentSubject}`, JSON.stringify(code));
}

function submitPractical() {
    if (isPracticalSubmitting) return;
    isPracticalSubmitting = true;

    if (timer) timer.stop();
    if (submitModal) submitModal.hide();
    saveCodeLocally();
    
    // Update progress
    const progress = StorageUtils.getProgress(currentUser.rollNumber);
    progress.subjects[currentSubject].practical = 'completed';
    
    // Unlock next subject
    let subjectOrder = ['html', 'css', 'bootstrap', 'javascript', 'jquery'];
    if (currentUser.course === 'data_analyst') {
        subjectOrder = ['numpy', 'pandas'];
    }
    const currentIndex = subjectOrder.indexOf(currentSubject);
    
    if (currentIndex >= 0 && currentIndex < subjectOrder.length - 1) {
        const nextSubj = subjectOrder[currentIndex + 1];
        progress.subjects[nextSubj].status = 'unlocked';
    } else if (currentIndex === subjectOrder.length - 1) {
        progress.courseCompleted = true;
    }
    
    StorageUtils.saveProgress(currentUser.rollNumber, progress);
    
    alert("Practical Task submitted successfully!");
    
    if (progress.courseCompleted) {
        window.location.href = 'completion.html';
    } else {
        window.location.href = 'dashboard.html';
    }
}

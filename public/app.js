const dropArea = document.getElementById('drop-area');
const browseBtn = document.getElementById('browse-btn');
const fileInput = document.getElementById('fileElem');
const loader = document.getElementById('loader');
const resultsSection = document.getElementById('results');

// Views
const gridViewDiv = document.getElementById('grid-view');
const timetableGrid = document.getElementById('timetable-grid');
const trackerGrid = document.getElementById('tracker-grid');

// Modal Elements
const courseModal = document.getElementById('course-modal');
const closeModalBtn = document.getElementById('close-modal');
const modalTitle = document.getElementById('modal-title');
const modalTbody = document.getElementById('modal-tbody');

const targetDateInput = document.getElementById('target-date');
const predictBtn = document.getElementById('predict-btn');

const holidayInput = document.getElementById('holiday-input');
const addHolidayBtn = document.getElementById('add-holiday-btn');
const holidaysListEl = document.getElementById('holidays-list');
const attendanceToggle = document.getElementById('attendance-toggle');

let globalData = [];
window.currentCourseStats = {};
let latestRecordedDate = null;
let canonicalWeek = {};
let holidaysArray = [];

// Toggle State
let currentSchedule = {};
let currentSlotStats = {};
let currentCourseStatsObj = {};
let isCourseAttendanceDefault = true;

const daysConfig = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const timeSlotsConfig = [
    { id: '8_9', label: '8:00-9:00', start: '8:00', end: '9:00' },
    { id: '9_10', label: '9:00-10:00', start: '9:00', end: '10:00' },
    { id: '10_11', label: '10:00-11:00', start: '10:00', end: '11:00' },
    { id: '11_12', label: '11:00-12:00', start: '11:00', end: '12:00', isBreak: true },
    { id: '12_1', label: '12:00-1:00', start: '12:00', end: '1:00' },
    { id: '1_2', label: '1:00-2:00', start: '1:00', end: '2:00' },
    { id: '2_3', label: '2:00-3:00', start: '2:00', end: '3:00' },
    { id: '3_4', label: '3:00-4:00', start: '3:00', end: '4:00', isBreak: true },
    { id: '4_5', label: '4:00-5:00', start: '4:00', end: '5:00' },
    { id: '5_6', label: '5:00-6:00', start: '5:00', end: '6:00' }
];

attendanceToggle.addEventListener('change', (e) => {
    isCourseAttendanceDefault = (e.target.value === 'course');
    if (Object.keys(currentSchedule).length > 0) {
        drawTimetableGrid();
    }
});

closeModalBtn.addEventListener('click', () => {
    courseModal.classList.add('hidden');
});


// Handle drag and drop events
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropArea.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

['dragenter', 'dragover'].forEach(eventName => {
    dropArea.addEventListener(eventName, () => dropArea.classList.add('dragover'), false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropArea.addEventListener(eventName, () => dropArea.classList.remove('dragover'), false);
});

dropArea.addEventListener('drop', handleDrop, false);
dropArea.addEventListener('click', () => fileInput.click());
browseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
});

fileInput.addEventListener('change', function(e) {
    if (this.files.length) {
        handleFiles(this.files);
    }
});

function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles(files);
}

function handleFiles(files) {
    const file = files[0];
    if (file && file.type === 'application/pdf') {
        uploadFile(file);
    } else {
        alert('Please upload a valid PDF file.');
    }
}

async function uploadFile(file) {
    const url = '/api/upload';
    const formData = new FormData();
    formData.append('pdfFile', file);

    dropArea.classList.add('hidden');
    resultsSection.classList.add('hidden');
    loader.classList.remove('hidden');

    try {
        const response = await fetch(url, {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            globalData = data.timetable;
            displayResults(globalData);
        } else {
            alert('Error mapping dataset: ' + data.error);
            resetUI();
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Network or server error occurred.');
        resetUI();
    }
}

function displayResults(timetable) {
    loader.classList.add('hidden');
    resultsSection.classList.remove('hidden');
    
    // Render grid
    renderGrid(timetable);
}

function renderGrid(timetable) {
    timetableGrid.innerHTML = '';
    
    // Build schedule map and calculate course attendance stats
    const schedule = {};
    timeSlotsConfig.forEach(t => {
        schedule[t.id] = { Monday: null, Tuesday: null, Wednesday: null, Thursday: null, Friday: null, Saturday: null };
    });

    const courseStats = {};
    const slotStats = {};

    timetable.forEach(row => {
        // Core course name logic
        let rawName = row.courseName;
        let cName = rawName;
        let cVenue = '';
        const match = rawName.match(/^(.*?)([TUP])\s?-?\s*(D\d.*)$/);
        if (match) {
            cName = match[1].trim() + ' ' + match[2].trim();
            cVenue = match[3].trim();
        }

        // Attendance stats
        if (!courseStats[cName]) {
            courseStats[cName] = { total: 0, attended: 0, history: [] };
        }
        
        // Push the full row into history
        courseStats[cName].history.push(row);
        
        const attStatus = row.attendance.toUpperCase();
        if (attStatus !== 'NU') {
            courseStats[cName].total++;
            if (attStatus === 'P' || attStatus === 'PR') {
                courseStats[cName].attended++;
            }
        }

        const d = new Date(row.date);
        const dayIdx = d.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
        if (dayIdx >= 1 && dayIdx <= 6) {
            const dayName = daysConfig[dayIdx - 1];
            
            // Approximate Match timeslot
            const sTime = row.startTime.replace(/:\d{2} /, ' '); // simplify '8:00:00 AM' -> '8:00 AM'
            let hour = parseInt(sTime.split(':')[0]);
            const amPm = sTime.split(' ')[1];
            
            if (hour === 12 && amPm === 'PM') hour = 12;
            else if (amPm === 'PM' && hour !== 12) hour += 12;
            else if (hour === 12 && amPm === 'AM') hour = 0;
            
            let slotId = null;
            if (hour === 8) slotId = '8_9';
            if (hour === 9) slotId = '9_10';
            if (hour === 10) slotId = '10_11';
            if (hour === 11) slotId = '11_12';
            if (hour === 12) slotId = '12_1';
            if (hour === 13) slotId = '1_2';
            if (hour === 14) slotId = '2_3';
            if (hour === 15) slotId = '3_4';
            if (hour === 16) slotId = '4_5';
            if (hour === 17) slotId = '5_6';
            
            if (slotId) {
                if (!schedule[slotId][dayName]) {
                    schedule[slotId][dayName] = { 
                        name: cName,
                        venue: cVenue
                    };
                }

                const slotKey = slotId + '_' + dayName;
                if (!slotStats[slotKey]) {
                    slotStats[slotKey] = { total: 0, attended: 0 };
                }
                if (attStatus !== 'NU') {
                    slotStats[slotKey].total++;
                    if (attStatus === 'P' || attStatus === 'PR') {
                        slotStats[slotKey].attended++;
                    }
                }
            }
        }
    });

    currentSchedule = schedule;
    currentSlotStats = slotStats;
    currentCourseStatsObj = courseStats;
    
    drawTimetableGrid();

    // Detect latest recorded date in timetable
    let maxTime = 0;
    timetable.forEach(row => {
        const t = new Date(row.date).getTime();
        if (t > maxTime) maxTime = t;
    });
    if (maxTime > 0) latestRecordedDate = new Date(maxTime);

    // Build canonical week template (filter out extra lectures)
    canonicalWeek = { 'Monday': [], 'Tuesday': [], 'Wednesday': [], 'Thursday': [], 'Friday': [], 'Saturday': [] };
    const tSlots = ['8_9', '9_10', '10_11', '11_12', '12_1', '1_2', '2_3', '3_4', '4_5', '5_6'];
    tSlots.forEach(sId => {
        daysConfig.forEach(dayName => {
            if (schedule[sId] && schedule[sId][dayName]) {
                const sKey = sId + '_' + dayName;
                if (slotStats[sKey] && slotStats[sKey].total > 2) {
                    canonicalWeek[dayName].push(schedule[sId][dayName].name);
                }
            }
        });
    });

    // Call renderTracker with courseStats
    renderTracker(courseStats);
}

function drawTimetableGrid() {
    timetableGrid.innerHTML = '';
    
    // Draw header row
    timetableGrid.innerHTML += `<div class="grid-cell grid-header">Time</div>`;
    daysConfig.forEach(d => {
        timetableGrid.innerHTML += `<div class="grid-cell grid-header">${d}</div>`;
    });

    // Draw rows
    timeSlotsConfig.forEach(slot => {
        timetableGrid.innerHTML += `<div class="grid-cell time-col">${slot.label}</div>`;
        
        if (slot.isBreak && Object.values(currentSchedule[slot.id]).every(v => v === null)) {
            const breakEl = document.createElement('div');
            breakEl.className = 'grid-cell class-card class-break';
            breakEl.style.gridColumn = 'span 7';
            breakEl.innerText = 'BREAK';
            timetableGrid.appendChild(breakEl);
        } else {
            daysConfig.forEach(day => {
                const cellClass = currentSchedule[slot.id][day];
                if (cellClass) {
                    const slotKey = slot.id + '_' + day;
                    const stats = isCourseAttendanceDefault ? currentCourseStatsObj[cellClass.name] : currentSlotStats[slotKey];
                    let percentText = 'N/A';
                    let percentClass = '';
                    
                    if (stats && stats.total > 0) {
                        const pct = Math.round((stats.attended / stats.total) * 100);
                        percentText = pct + '%';
                        percentClass = pct < 75 ? 'low-attendance' : 'good-attendance';
                    }

                    timetableGrid.innerHTML += `
                        <div class="grid-cell class-card">
                            <div class="class-title">${cellClass.name}</div>
                            <div class="class-venue">${cellClass.venue}</div>
                            <div class="class-percent ${percentClass}">${percentText}</div>
                        </div>
                    `;
                } else {
                    timetableGrid.innerHTML += `<div class="grid-cell"></div>`;
                }
            });
        }
    });
}

function renderTracker(courseStats) {
    window.currentCourseStats = courseStats;
    trackerGrid.innerHTML = '';
    
    // Sort courses by attendance percentage, lowest first
    const courses = Object.keys(courseStats).sort((a, b) => {
        const statsA = courseStats[a];
        const statsB = courseStats[b];
        const pctA = statsA.total > 0 ? (statsA.attended / statsA.total) : 0;
        const pctB = statsB.total > 0 ? (statsB.attended / statsB.total) : 0;
        return pctA - pctB;
    });
    
    courses.forEach(courseName => {
        const stats = courseStats[courseName];
        if (stats.total === 0) return;
        
        const pct = Math.round((stats.attended / stats.total) * 100);
        let colorClass = '#7bed9f'; // good
        let percentClass = 'good-attendance';
        if (pct < 75) {
            colorClass = '#ff6b81'; // low
            percentClass = 'low-attendance';
        }

        const card = document.createElement('div');
        card.className = 'tracker-card';
        card.style.cursor = 'pointer';
        card.innerHTML = `
            <div class="tracker-title">${courseName}</div>
            <div class="tracker-stats">
                <div class="tracker-percent ${percentClass}" style="background:transparent; padding:0;">${pct}%</div>
                <div class="tracker-numbers">${stats.attended} / ${stats.total} Classes</div>
            </div>
            <div class="progress-bar">
                <div class="progress-fill" style="width: ${pct}%; background: ${colorClass};"></div>
            </div>
        `;
        
        card.addEventListener('click', () => openCourseModal(courseName));
        trackerGrid.appendChild(card);
    });
}

// Holiday Logic
addHolidayBtn.addEventListener('click', () => {
    const dVal = holidayInput.value;
    if (!dVal) return;
    const dStr = new Date(dVal).toDateString();
    if (!holidaysArray.includes(dStr)) {
        holidaysArray.push(dStr);
        renderHolidays();
    }
    holidayInput.value = '';
});

window.removeHoliday = function(dStr) {
    holidaysArray = holidaysArray.filter(h => h !== dStr);
    renderHolidays();
};

function renderHolidays() {
    holidaysListEl.innerHTML = '';
    holidaysArray.forEach(h => {
        const tag = document.createElement('span');
        tag.className = 'holiday-tag';
        // Only show shortened date e.g. "Mon Apr 05"
        const shortDate = h.split(' ').slice(0, 3).join(' ');
        tag.innerHTML = `${shortDate} <span style="cursor:pointer; margin-left:8px; color:#ff6b81; font-weight:bold;" onclick="removeHoliday('${h}')">&times;</span>`;
        holidaysListEl.appendChild(tag);
    });
}

predictBtn.addEventListener('click', () => {
    if (!targetDateInput.value) return alert('Please select a target date to predict attendance.');
    if (!latestRecordedDate) return alert('No recorded data found in the dataset.');
    
    const targetD = new Date(targetDateInput.value);
    if (targetD <= latestRecordedDate) {
        return alert(`Target date must be in the future. Last recorded class was on ${latestRecordedDate.toDateString()}.`);
    }

    const projected = {};
    Object.keys(window.currentCourseStats).forEach(cName => {
        projected[cName] = { future: 0 };
    });

    let loopD = new Date(latestRecordedDate);
    loopD.setDate(loopD.getDate() + 1);

    const daysArr = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    // Extrapolate daily classes up to target date
    while (loopD <= targetD) {
        if (!holidaysArray.includes(loopD.toDateString())) {
            const dIdx = loopD.getDay(); // 0=Sun
            if (dIdx >= 1 && dIdx <= 6) {
                const dayName = daysArr[dIdx - 1];
                const classesToday = canonicalWeek[dayName] || [];
                classesToday.forEach(cName => {
                    if (projected[cName]) {
                        projected[cName].future++;
                    }
                });
            }
        }
        loopD.setDate(loopD.getDate() + 1);
    }

    renderPredictions(projected);
});

function renderPredictions(projected) {
    const cards = document.querySelectorAll('.tracker-card');
    cards.forEach(card => {
        const titleEl = card.querySelector('.tracker-title');
        if (!titleEl) return;
        const courseName = titleEl.textContent;
        const currentStats = window.currentCourseStats[courseName];
        if (!currentStats) return;

        const f = projected[courseName]? projected[courseName].future : 0;
        const totalNow = currentStats.total;
        const attendedNow = currentStats.attended;
        
        const newTotal = totalNow + f;
        if (newTotal === 0) return;
        
        const reqAtt = Math.ceil(0.75 * newTotal);
        const remAtt = reqAtt - attendedNow;
        let safeBunks = f - Math.max(0, remAtt);
        
        let bunkText = safeBunks;
        let bunkClass = 'bunk-safe';

        if (remAtt > f) {
            bunkText = 'IMPOSSIBLE';
            bunkClass = 'bunk-danger';
        } else if (safeBunks <= 0) {
            bunkClass = 'bunk-danger';
        }

        let statsDiv = card.querySelector('.prediction-stats');
        if (!statsDiv) {
            statsDiv = document.createElement('div');
            statsDiv.className = 'prediction-stats active';
            card.appendChild(statsDiv);
        } else {
            statsDiv.classList.add('active');
        }

        // Catch clicks on stats to prevent modal popping up, although not strictly necessary 
        statsDiv.onclick = (e) => e.stopPropagation();

        statsDiv.innerHTML = `
            <div class="stat-box">Need to Attend<span>${Math.max(0, remAtt)}</span></div>
            <div class="stat-box">Safe to Bunk<span class="${bunkClass}">${bunkText}</span></div>
            <div class="stat-box" style="grid-column: span 2; font-size: 0.95rem; font-weight: normal;">Future Classes: ${f} &nbsp;&bull;&nbsp; Target Total: ${newTotal}</div>
        `;
    });
}

function openCourseModal(courseName) {
    const stats = window.currentCourseStats[courseName];
    if (!stats) return;
    
    modalTitle.textContent = courseName;
    modalTbody.innerHTML = '';
    
    stats.history.forEach(row => {
        let statusClass = 'status-other';
        const att = row.attendance.toUpperCase();
        if (att === 'A') statusClass = 'status-a';
        else if (att === 'P' || att === 'PR') statusClass = 'status-p';
        
        modalTbody.innerHTML += `
            <tr>
                <td>${row.date}</td>
                <td>${row.startTime.replace(/:\d{2} /, ' ')} - ${row.endTime.replace(/:\d{2} /, ' ')}</td>
                <td><span class="status ${statusClass}">${row.attendance}</span></td>
            </tr>
        `;
    });
    
    courseModal.classList.remove('hidden');
}

function resetUI() {
    loader.classList.add('hidden');
    dropArea.classList.remove('hidden');
}

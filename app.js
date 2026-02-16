// CONFIG
const DB_NAME = 'DSA_TRACKER_DB';
const DB_VERSION = 1;

// STATE
let db;
let questions = [];
let currentFilter = {
    difficulty: 'all',
    status: 'all',
    topic: 'all',
    starredOnly: false,
    search: ''
};
let charts = {};

// --- DATABASE LAYER ---

const initDB = () => {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('questions')) {
                const store = db.createObjectStore('questions', { keyPath: 'id', autoIncrement: true });
                store.createIndex('lcNo', 'lcNo', { unique: false });
                store.createIndex('difficulty', 'difficulty', { unique: false });
                store.createIndex('topic', 'topic', { unique: false });
                store.createIndex('done', 'done', { unique: false });
                store.createIndex('starred', 'starred', { unique: false });
                store.createIndex('createdAt', 'createdAt', { unique: false });
            }
        };

        request.onsuccess = (e) => {
            db = e.target.result;
            resolve(db);
        };

        request.onerror = (e) => reject('DB Error');
    });
};

const dbActions = {
    async add(question) {
        return new Promise((resolve, reject) => {
            const tx = db.transaction('questions', 'readwrite');
            const store = tx.objectStore('questions');
            question.createdAt = new Date();
            question.updatedAt = new Date();
            question.done = question.done || false;
            question.starred = question.starred || false;
            store.add(question);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject();
        });
    },

    async getAll() {
        return new Promise((resolve) => {
            const tx = db.transaction('questions', 'readonly');
            const store = tx.objectStore('questions');
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
        });
    },

    async update(id, updates) {
        return new Promise((resolve, reject) => {
            const tx = db.transaction('questions', 'readwrite');
            const store = tx.objectStore('questions');
            
            // First get the item
            store.get(id).onsuccess = (e) => {
                const data = e.target.result;
                const updatedData = { ...data, ...updates, updatedAt: new Date() };
                store.put(updatedData);
            };

            tx.oncomplete = () => resolve();
            tx.onerror = () => reject();
        });
    },

    async delete(id) {
        return new Promise((resolve, reject) => {
            const tx = db.transaction('questions', 'readwrite');
            const store = tx.objectStore('questions');
            store.delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject();
        });
    },

    async clear() {
        return new Promise((resolve) => {
            const tx = db.transaction('questions', 'readwrite');
            tx.objectStore('questions').clear();
            tx.oncomplete = () => resolve();
        });
    }
};

// --- UI HELPERS ---

const showToast = (message, type = 'info') => {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="fa-solid fa-info-circle"></i> <span>${message}</span>`;
    
    if (type === 'success') toast.querySelector('i').className = 'fa-solid fa-check-circle';
    if (type === 'error') toast.querySelector('i').className = 'fa-solid fa-exclamation-circle';

    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
};

// --- APP LOGIC ---

const loadData = async () => {
    questions = await dbActions.getAll();
    // Sort by createdAt desc by default
    questions.sort((a, b) => b.createdAt - a.createdAt);
    
    updateUI();
};

const calculateStreak = () => {
    // Simple streak calculation based on "done" timestamps
    // In a real optimized app, we might store this separately
    const completedDates = questions
        .filter(q => q.done)
        .map(q => new Date(q.updatedAt ? q.updatedAt : q.createdAt).toDateString());
    
    if (completedDates.length === 0) return 0;
    
    const uniqueDates = [...new Set(completedDates)];
    // This is a simplified streak (count of total unique days active)
    // A real consecutive streak logic is more complex, keeping it simple for this scope as requested
    // or we can just show "Questions Solved Today" if preferred.
    // Let's do simple consecutive check for now.
    
    // Placeholder logic for visual requirement
    return uniqueDates.length; 
};

const updateUI = () => {
    renderTopics();
    renderStats();
    renderCharts();
    renderTable();
    document.getElementById('streak-count').innerText = calculateStreak();
};

const renderTopics = () => {
    const topicsMap = {};
    questions.forEach(q => {
        const t = q.topic || 'Uncategorized';
        topicsMap[t] = (topicsMap[t] || 0) + 1;
    });

    const list = document.getElementById('topics-list');
    const filterSelect = document.getElementById('filter-topic');
    const datalist = document.getElementById('topics-datalist');
    
    // Clear existing
    list.innerHTML = `<div class="topic-item ${currentFilter.topic === 'all' ? 'active' : ''}" onclick="setTopicFilter('all')">
                        <span>All Topics</span>
                        <span class="topic-count">${questions.length}</span>
                      </div>`;
    
    // Important: Keep 'all' option in select
    filterSelect.innerHTML = '<option value="all">All Topics</option>';
    datalist.innerHTML = '';

    Object.keys(topicsMap).sort().forEach(t => {
        // Sidebar list
        const item = document.createElement('div');
        item.className = `topic-item ${currentFilter.topic === t ? 'active' : ''}`;
        item.onclick = () => setTopicFilter(t);
        item.innerHTML = `<span>${t}</span><span class="topic-count">${topicsMap[t]}</span>`;
        list.appendChild(item);

        // Dropdown
        const option = document.createElement('option');
        option.value = t;
        option.textContent = t;
        filterSelect.appendChild(option);

        // Datalist
        const dlOption = document.createElement('option');
        dlOption.value = t;
        datalist.appendChild(dlOption);
    });

    filterSelect.value = currentFilter.topic;
};

const renderStats = () => {
    const total = questions.length;
    const done = questions.filter(q => q.done).length;
    const starred = questions.filter(q => q.starred).length;
    
    document.getElementById('stat-total').innerText = total;
    document.getElementById('stat-solved').innerText = done;
    document.getElementById('stat-remaining').innerText = total - done;
    document.getElementById('stat-starred').innerText = starred;

    const percentage = total === 0 ? 0 : Math.round((done / total) * 100);
    document.getElementById('total-progress-bar').style.width = `${percentage}%`;
    document.getElementById('total-progress-text').innerText = `${percentage}%`;
};

const renderTable = () => {
    const tbody = document.getElementById('questions-list');
    tbody.innerHTML = '';

    const filtered = questions.filter(q => {
        const matchSearch = q.name.toLowerCase().includes(currentFilter.search.toLowerCase()) || 
                          q.lcNo.toString().includes(currentFilter.search);
        const matchDiff = currentFilter.difficulty === 'all' || q.difficulty === currentFilter.difficulty;
        const matchTopic = currentFilter.topic === 'all' || q.topic === currentFilter.topic;
        const matchStatus = currentFilter.status === 'all' || 
                            (currentFilter.status === 'done' ? q.done : !q.done);
        const matchStar = !currentFilter.starredOnly || q.starred;

        return matchSearch && matchDiff && matchTopic && matchStatus && matchStar;
    });

    if (filtered.length === 0) {
        document.getElementById('no-data-message').classList.remove('hidden');
    } else {
        document.getElementById('no-data-message').classList.add('hidden');
    }

    filtered.forEach(q => {
        const tr = document.createElement('tr');
        const validLink = q.link && q.link !== 'url' && q.link !== '#' ? q.link : '';
        const linkHtml = validLink 
            ? `<a href="${validLink}" target="_blank" rel="noopener noreferrer">
                ${q.name} <i class="fa-solid fa-external-link-alt" style="font-size:0.75rem; color:#666; margin-left:5px;"></i>
               </a>`
            : q.name;
        
        tr.innerHTML = `
            <td>${q.lcNo}</td>
            <td>${linkHtml}</td>
            <td><span class="difficulty-badge difficulty-${q.difficulty}">${q.difficulty}</span></td>
            <td><span class="topic-tag">${q.topic}</span></td>
            <td>
                <i class="status-check fas ${q.done ? 'fa-check-circle done' : 'fa-circle'}" 
                   onclick="toggleDone(${q.id})"></i>
            </td>
            <td>
                <button class="icon-btn star-btn ${q.starred ? 'active' : ''}" onclick="toggleStar(${q.id})">
                    <i class="fa-${q.starred ? 'solid' : 'regular'} fa-star"></i>
                </button>
                <button class="icon-btn" onclick="openNotes(${q.id})"><i class="fa-regular fa-file-alt"></i></button>
                <button class="icon-btn delete-btn" onclick="deleteQuestion(${q.id})"><i class="fa-regular fa-trash-alt"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
};

// --- CHARTS ---

const renderCharts = () => {
    const ctxDiff = document.getElementById('chart-difficulty').getContext('2d');
    const ctxTopic = document.getElementById('chart-topics').getContext('2d');
    const ctxStatus = document.getElementById('chart-status').getContext('2d');
    const ctxTrend = document.getElementById('chart-trend').getContext('2d');

    const commonOptions = {
        responsive: true,
        plugins: {
            legend: { 
                position: 'bottom', 
                labels: { 
                    color: '#a1a1aa',
                    padding: 15,
                    font: {
                        size: 12
                    },
                    boxWidth: 20,
                    boxHeight: 12
                } 
            }
        },
        maintainAspectRatio: false,
        layout: {
            padding: {
                bottom: 10
            }
        }
    };

    // Helper functions for data aggregation
    const countBy = (key) => {
        const counts = {};
        questions.forEach(q => counts[q[key]] = (counts[q[key]] || 0) + 1);
        return counts;
    };

    // 1. Difficulty
    const diffCounts = { Easy: 0, Medium: 0, Hard: 0 };
    questions.forEach(q => diffCounts[q.difficulty] = (diffCounts[q.difficulty] || 0) + 1);

    if (charts.diff) charts.diff.destroy();
    charts.diff = new Chart(ctxDiff, {
        type: 'doughnut',
        data: {
            labels: ['Easy', 'Medium', 'Hard'],
            datasets: [{
                data: [diffCounts.Easy, diffCounts.Medium, diffCounts.Hard],
                backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
                borderWidth: 0
            }]
        },
        options: commonOptions
    });

    // 2. Topics (Top 5)
    const topicCounts = countBy('topic');
    const sortedTopics = Object.entries(topicCounts).sort((a,b) => b[1] - a[1]).slice(0, 5);
    
    if (charts.topic) charts.topic.destroy();
    charts.topic = new Chart(ctxTopic, {
        type: 'bar',
        data: {
            labels: sortedTopics.map(x => x[0]),
            datasets: [{
                label: 'Count',
                data: sortedTopics.map(x => x[1]),
                backgroundColor: 'rgba(59, 130, 246, 0.5)',
                borderColor: '#3b82f6',
                borderWidth: 1
            }]
        },
        options: {
            ...commonOptions,
            scales: {
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a1a1aa' } },
                x: { grid: { display: false }, ticks: { color: '#a1a1aa' } }
            }
        }
    });

    // 3. Status
    const doneCount = questions.filter(q => q.done).length;
    if (charts.status) charts.status.destroy();
    charts.status = new Chart(ctxStatus, {
        type: 'pie',
        data: {
            labels: ['Solved', 'Remaining'],
            datasets: [{
                data: [doneCount, questions.length - doneCount],
                backgroundColor: ['#10b981', '#333'],
                borderWidth: 0
            }]
        },
        options: commonOptions
    });

    // 4. Trend (Mock Data for last 7 days since we don't store daily history yet)
    // A real app would aggregate updates by date.
    // For now, let's just make it a static line showing cumulative adds.
    const dates = {};
    questions.forEach(q => {
        const d = new Date(q.createdAt).toLocaleDateString();
        dates[d] = (dates[d] || 0) + 1;
    });
    const sortedDates = Object.keys(dates).sort((a,b) => new Date(a) - new Date(b)).slice(-7);
    
    if (charts.trend) charts.trend.destroy();
    charts.trend = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: sortedDates,
            datasets: [{
                label: 'Questions Added',
                data: sortedDates.map(d => dates[d]),
                borderColor: '#fff',
                tension: 0.4
            }]
        },
        options: {
            ...commonOptions,
            scales: {
                y: { grid: { color: 'rgba(255,255,255,0.05)' } },
                x: { grid: { display: false } }
            }
        }
    });
};

// --- ACTION HANDLERS ---

window.setTopicFilter = (topic) => {
    currentFilter.topic = topic;
    renderTopics(); // Update sidebar active state
    renderTable();
};

window.toggleDone = async (id) => {
    const q = questions.find(x => x.id === id);
    if (!q) return;
    await dbActions.update(id, { done: !q.done });
    showToast(`Marked as ${!q.done ? 'Solved' : 'Pending'}`, 'success');
    loadData();
};

window.toggleStar = async (id) => {
    const q = questions.find(x => x.id === id);
    if (!q) return;
    await dbActions.update(id, { starred: !q.starred });
    loadData();
};

window.deleteQuestion = async (id) => {
    if (confirm('Are you sure you want to delete this question?')) {
        await dbActions.delete(id);
        showToast('Question deleted', 'info');
        loadData();
    }
};

// --- NOTES MODAL ---
let currentNoteId = null;

window.openNotes = (id) => {
    const q = questions.find(x => x.id === id);
    if (!q) return;

    currentNoteId = id;
    const modal = document.getElementById('notes-modal');
    modal.classList.remove('hidden');
    document.getElementById('modal-title').innerText = `Notes: ${q.name}`;
    
    const preview = document.getElementById('modal-markdown-preview');
    const edit = document.getElementById('modal-markdown-edit');
    const btnEdit = document.getElementById('btn-edit-note');
    const btnSave = document.getElementById('btn-save-note');

    preview.innerHTML = marked.parse(q.notes || '*No notes added yet.*');
    edit.value = q.notes || '';
    
    // Reset to view mode
    preview.classList.remove('hidden');
    document.getElementById('modal-editor-container').classList.add('hidden');
    btnEdit.classList.remove('hidden');
    btnSave.classList.add('hidden');
};

// Markdown insertion helper for modal
window.insertModalMd = (before, after) => {
    const textarea = document.getElementById('modal-markdown-edit');
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);
    
    const newText = text.substring(0, start) + before + selectedText + after + text.substring(end);
    textarea.value = newText;
    
    // Set cursor position
    const newCursorPos = start + before.length + selectedText.length;
    textarea.focus();
    textarea.setSelectionRange(newCursorPos, newCursorPos);
};

document.getElementById('btn-edit-note').onclick = () => {
    document.getElementById('modal-markdown-preview').classList.add('hidden');
    document.getElementById('modal-editor-container').classList.remove('hidden');
    document.getElementById('btn-edit-note').classList.add('hidden');
    document.getElementById('btn-save-note').classList.remove('hidden');
};

document.getElementById('btn-save-note').onclick = async () => {
    const newNotes = document.getElementById('modal-markdown-edit').value;
    await dbActions.update(currentNoteId, { notes: newNotes });
    
    // Update preview
    document.getElementById('modal-markdown-preview').innerHTML = marked.parse(newNotes);
    
    // Switch back
    document.getElementById('modal-markdown-preview').classList.remove('hidden');
    document.getElementById('modal-editor-container').classList.add('hidden');
    document.getElementById('btn-edit-note').classList.remove('hidden');
    document.getElementById('btn-save-note').classList.add('hidden');
    
    showToast('Notes saved successfully', 'success');
    loadData(); // To update cache if needed
};

document.querySelector('.close-modal').onclick = () => {
    document.getElementById('notes-modal').classList.add('hidden');
};

// --- EVENT LISTENERS ---

// Navigation
document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const viewId = btn.dataset.view;
        document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
        document.getElementById(`view-${viewId}`).classList.add('active');

        // Toggle Topics Section content visibility based on view (keep container visible for spacing)
        const topicsList = document.getElementById('topics-list');
        const topicsHeading = document.querySelector('.topics-section h3');
        if (viewId === 'questions') {
            if (topicsList) topicsList.style.display = 'flex';
            if (topicsHeading) topicsHeading.style.display = 'block';
        } else {
            if (topicsList) topicsList.style.display = 'none';
            if (topicsHeading) topicsHeading.style.display = 'none';
        }
    });
});

// Initial Visibility Check
const activeView = document.querySelector('.view-section.active');
const topicsList = document.getElementById('topics-list');
const topicsHeading = document.querySelector('.topics-section h3');
if (activeView && activeView.id === 'view-questions') {
    if (topicsList) topicsList.style.display = 'flex';
    if (topicsHeading) topicsHeading.style.display = 'block';
} else {
    if (topicsList) topicsList.style.display = 'none';
    if (topicsHeading) topicsHeading.style.display = 'none';
}

// Add Form
document.getElementById('add-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const linkValue = document.getElementById('inp-link').value.trim();
    const q = {
        lcNo: parseInt(document.getElementById('inp-lc').value),
        name: document.getElementById('inp-name').value,
        link: linkValue || '#',
        difficulty: document.getElementById('inp-difficulty').value,
        topic: document.getElementById('inp-topic').value,
        notes: document.getElementById('inp-notes').value,
        done: false,
        starred: false
    };

    await dbActions.add(q);
    showToast('Question added successfully', 'success');
    e.target.reset();
    loadData();
});

// CSV Import
document.getElementById('btn-parse-csv').addEventListener('click', async () => {
    const txt = document.getElementById('csv-input').value;
    if (!txt.trim()) return;
    
    const lines = txt.split('\n');
    let count = 0;
    
    for (let line of lines) {
        const parts = line.split(',');
        if (parts.length >= 2) {
            // Primitive CSV parsing
            const [lcNo, name, link, difficulty, topic] = parts.map(s => s.trim());
            
            await dbActions.add({
                lcNo: parseInt(lcNo) || 0,
                name: name || 'Unknown',
                link: (link && link !== 'url') ? link : '#',
                difficulty: difficulty || 'Medium',
                topic: topic || 'Uncategorized',
                notes: '',
                done: false, 
                starred: false
            });
            count++;
        }
    }
    
    showToast(`Imported ${count} questions`, 'success');
    document.getElementById('csv-input').value = '';
    loadData();
});

// Filters
document.getElementById('search-input').addEventListener('input', (e) => {
    currentFilter.search = e.target.value;
    renderTable();
});
document.getElementById('filter-difficulty').addEventListener('change', (e) => {
    currentFilter.difficulty = e.target.value;
    renderTable();
});
document.getElementById('filter-status').addEventListener('change', (e) => {
    currentFilter.status = e.target.value;
    renderTable();
});
document.getElementById('filter-topic').addEventListener('change', (e) => {
    currentFilter.topic = e.target.value;
    renderTopics(); // Update sidebar visual
    renderTable();
});
document.getElementById('toggle-star-filter').addEventListener('click', (e) => {
    currentFilter.starredOnly = !currentFilter.starredOnly;
    e.currentTarget.classList.toggle('active');
    if (e.currentTarget.classList.contains('active')) {
        e.currentTarget.querySelector('i').classList.replace('fa-regular', 'fa-solid');
        e.currentTarget.style.color = 'var(--warning)';
    } else {
        e.currentTarget.querySelector('i').classList.replace('fa-solid', 'fa-regular');
        e.currentTarget.style.color = 'var(--text-muted)';
    }
    renderTable();
});

// Data Settings
document.getElementById('btn-clear-db').addEventListener('click', async () => {
    if(confirm('WARNING: ALL DATA WILL BE LOST. Continue?')) {
        await dbActions.clear();
        loadData();
        showToast('Database wiped', 'error');
    }
});

// Full Data Backup (everything)
document.getElementById('btn-backup-json').addEventListener('click', () => {
    const json = JSON.stringify(questions, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dsa-tracker-backup.json`;
    a.click();
});

document.getElementById('btn-restore-json').addEventListener('click', () => {
    document.getElementById('file-restore-json').click();
});

document.getElementById('file-restore-json').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (Array.isArray(data)) {
                await dbActions.clear();
                for (let q of data) {
                    delete q.id; // Let DB re-assign IDs to avoid keys
                    await dbActions.add(q);
                }
                loadData();
                showToast('Data restored successfully', 'success');
            }
        } catch (err) {
            showToast('Invalid JSON file', 'error');
        }
    };
    reader.readAsText(file);
});

// Question Templates Export (only basic details)
document.getElementById('btn-export-templates').addEventListener('click', () => {
    const templates = questions.map(q => ({
        lcNo: q.lcNo,
        name: q.name,
        link: q.link,
        difficulty: q.difficulty,
        topic: q.topic
    }));
    
    const json = JSON.stringify(templates, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dsa-questions-templates-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    showToast('Question templates exported', 'success');
});

// Question Templates Import
document.getElementById('btn-import-templates').addEventListener('click', () => {
    document.getElementById('file-import-templates').click();
});

document.getElementById('file-import-templates').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const templates = JSON.parse(e.target.result);
            if (Array.isArray(templates)) {
                let count = 0;
                for (let tmpl of templates) {
                    // Add with default progress values
                    await dbActions.add({
                        lcNo: tmpl.lcNo || 0,
                        name: tmpl.name || 'Unknown',
                        link: (tmpl.link && tmpl.link !== 'url') ? tmpl.link : '#',
                        difficulty: tmpl.difficulty || 'Medium',
                        topic: tmpl.topic || 'Uncategorized',
                        notes: '',
                        done: false,
                        starred: false
                    });
                    count++;
                }
                loadData();
                showToast(`Imported ${count} question templates`, 'success');
            }
        } catch (err) {
            showToast('Invalid JSON file', 'error');
        }
    };
    reader.readAsText(file);
});


// Initialization
initDB().then(() => {
    loadData();
});

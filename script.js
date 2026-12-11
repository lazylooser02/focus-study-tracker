(function () {
  'use strict';

  const STORAGE_KEY = 'focus-study-tracker-v1';
  const MODES = {
    focus: { label: 'Focus', setting: 'focusMinutes' },
    shortBreak: { label: 'Short break', setting: 'shortBreakMinutes' },
    longBreak: { label: 'Long break', setting: 'longBreakMinutes' }
  };
  const defaultSettings = {
    focusMinutes: 0,
    shortBreakMinutes: 0,
    longBreakMinutes: 0,
    dailyGoalMinutes: 0,
    subjects: []
  };
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const localDate = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };
  const today = () => localDate(new Date());
  const formatMinutes = (value) => {
    const minutes = Math.max(0, Math.round(Number(value) || 0));
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return hours ? `${hours}h ${remainder}m` : `${remainder}m`;
  };
  const readState = () => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (error) {
      console.error('Could not read the saved tracker state.', error);
      return {};
    }
  };
  const saved = readState();
  const settings = Object.assign({}, defaultSettings, saved.settings || {});
  settings.subjects = Array.isArray(settings.subjects) ? settings.subjects : [];
  let sessions = Array.isArray(saved.sessions) ? saved.sessions : [];
  let timer = Object.assign({
    mode: 'focus',
    remainingSeconds: 0,
    endAt: null,
    running: false,
    subjectId: ''
  }, saved.timer || {});
  if (!MODES[timer.mode]) timer.mode = 'focus';
  if (timer.running && !timer.endAt) timer.running = false;
  if (!timer.running) timer.remainingSeconds = Math.max(0, Number(timer.remainingSeconds) || 0);

  let activeTab = 'focus';
  let toastTimeout = null;
  let ticker = null;

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings, sessions, timer }));
    } catch (error) {
      console.error('Could not save tracker data on this device.', error);
      showToast('Could not save data on this device. Check available storage.', true);
    }
  }

  function showToast(message, isError) {
    const element = $('#toast');
    element.textContent = message;
    element.classList.toggle('error', !!isError);
    element.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { element.hidden = true; }, 3200);
  }

  function subjectById(id) {
    return settings.subjects.find((subject) => subject.id === id) || null;
  }

  function subjectName(id, snapshot) {
    const subject = subjectById(id);
    return subject ? subject.name : (snapshot || 'Independent study');
  }

  function modeDurationSeconds(mode) {
    const setting = MODES[mode].setting;
    return Math.max(0, Math.round(Number(settings[setting]) || 0)) * 60;
  }

  function remainingSeconds() {
    if (timer.running && timer.endAt) return Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
    return Math.max(0, Number(timer.remainingSeconds) || 0);
  }

  function displayTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  function createSession({ date, minutes, subjectId, type, notes }) {
    const subject = subjectById(subjectId);
    return {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      date: date,
      minutes: Math.round(minutes),
      subjectId: subjectId || '',
      subjectName: subject ? subject.name : '',
      type: type,
      notes: notes || '',
      createdAt: new Date().toISOString()
    };
  }

  function completeTimer() {
    const completedMode = timer.mode;
    timer.running = false;
    timer.endAt = null;
    timer.remainingSeconds = 0;
    if (completedMode === 'focus') {
      const duration = Number(settings.focusMinutes) || 0;
      if (duration > 0) {
        sessions.push(createSession({
          date: today(),
          minutes: duration,
          subjectId: timer.subjectId,
          type: 'Focus timer'
        }));
        showToast('Focus session complete. Nice work!');
      } else {
        showToast('Timer complete.');
      }
    } else {
      showToast('Break complete.');
    }
    persist();
    render();
  }

  function checkTimer() {
    if (!timer.running) return;
    const left = remainingSeconds();
    if (left <= 0) {
      completeTimer();
      return;
    }
    timer.remainingSeconds = left;
    renderTimer();
  }

  function todaySessions() {
    return sessions.filter((session) => session.date === today());
  }

  function minutesForDay(date) {
    return sessions.reduce((total, session) => total + (session.date === date ? Number(session.minutes) || 0 : 0), 0);
  }

  function renderHeaderStats() {
    const todays = todaySessions();
    const total = todays.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
    $('#todayStats').innerHTML =
      `<div class="mini-stat"><strong>${formatMinutes(total)}</strong><span>studied today</span></div>` +
      `<div class="mini-stat"><strong>${todays.length}</strong><span>sessions today</span></div>`;
  }

  function renderTimer() {
    const display = $('#timerDisplay');
    if (!display) return;
    const remaining = remainingSeconds();
    display.textContent = displayTime(remaining);
    $('#timerSubtitle').textContent = timer.running
      ? `${MODES[timer.mode].label} session in progress`
      : (remaining === 0 ? 'Choose a mode and set its duration in Settings.' : 'Ready when you are.');
    $('#startTimer').disabled = timer.running || remaining === 0;
    $('#startTimer').textContent = `Start ${MODES[timer.mode].label.toLowerCase()}`;
    $('#pauseTimer').disabled = !timer.running;
    $('#resetTimer').disabled = remaining === modeDurationSeconds(timer.mode) && !timer.running;
    $('#focusSubject').disabled = timer.running;
    $$('[data-mode]').forEach((button) => {
      const selected = button.dataset.mode === timer.mode;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    $('#focusSubject').value = timer.subjectId || '';
  }

  function renderFocus() {
    const subjectOptions = settings.subjects.map((subject) =>
      `<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.name)}</option>`
    ).join('');
    $('#focusView').innerHTML =
      '<div class="section-heading"><h2>Focus timer</h2><button class="button secondary" type="button" data-action="open-settings">Set up tracker</button></div>' +
      '<div class="card timer-card">' +
      '<div class="mode-switch" role="group" aria-label="Timer mode">' +
      Object.keys(MODES).map((mode) => `<button class="mode-button${mode === timer.mode ? ' active' : ''}" type="button" data-mode="${mode}" aria-pressed="${mode === timer.mode}">${MODES[mode].label}</button>`).join('') +
      '</div>' +
      '<div class="timer-display" id="timerDisplay" aria-live="off">00:00</div>' +
      '<p class="timer-subtitle" id="timerSubtitle"></p>' +
      '<label class="subject-select">Study subject<select id="focusSubject"><option value="">No subject</option>${subjectOptions}</select></label>' +
      '<div class="timer-controls">' +
      '<button class="button primary" id="startTimer" type="button" data-action="start-timer">Start focus</button>' +
      '<button class="button secondary" id="pauseTimer" type="button" data-action="pause-timer">Pause</button>' +
      '<button class="button secondary" id="resetTimer" type="button" data-action="reset-timer">Reset</button>' +
      '</div>' +
      '<p class="timer-settings-hint">Timer durations and your subject list are managed in Settings.</p>' +
      '</div>';
    renderTimer();
  }

  function renderStudy() {
    const entries = sessions.slice().sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
    const list = entries.length ? entries.slice(0, 40).map((session) =>
      `<li class="session-item"><div class="session-main"><strong>${escapeHtml(subjectName(session.subjectId, session.subjectName))} · ${escapeHtml(session.type)}</strong>` +
      `<small>${escapeHtml(session.date)}${session.notes ? ` · ${escapeHtml(session.notes)}` : ''}</small></div>` +
      `<span class="session-time">${formatMinutes(session.minutes)}</span>` +
      `<button class="icon-button" type="button" data-action="delete-session" data-id="${escapeHtml(session.id)}" aria-label="Delete session">×</button></li>`
    ).join('') : '<li class="empty-state">No study sessions yet. Start a focus timer or log a session.</li>';
    $('#studyView').innerHTML =
      '<div class="section-heading"><h2>Study sessions</h2><button class="button primary" type="button" data-action="open-study-form">+ Log session</button></div>' +
      '<div class="card panel-card"><ul class="session-list">' + list + '</ul></div>';
  }

  function renderProgress() {
    const goal = Math.max(0, Number(settings.dailyGoalMinutes) || 0);
    const minutes = minutesForDay(today());
    const percent = goal > 0 ? Math.min(100, Math.round(minutes / goal * 100)) : 0;
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      const key = localDate(date);
      const value = minutesForDay(key);
      return { key, value, label: date.toLocaleDateString(undefined, { weekday: 'short' }) };
    });
    const max = Math.max(1, ...days.map((day) => day.value));
    $('#progressView').innerHTML =
      '<div class="section-heading"><h2>Your progress</h2><button class="button secondary" type="button" data-action="open-settings">Edit daily goal</button></div>' +
      '<div class="card panel-card">' +
      `<h3>Today’s study goal</h3><div class="progress-grid"><div class="progress-metric"><strong>${formatMinutes(minutes)}</strong><span>studied today</span></div>` +
      `<div class="progress-metric"><strong>${goal ? `${percent}%` : 'Not set'}</strong><span>${goal ? `${formatMinutes(goal)} daily goal` : 'Set a goal in Settings'}</span></div></div>` +
      (goal ? `<div class="goal-track" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${percent}%"></i></div>` : '') +
      '</div>' +
      '<div class="card panel-card"><h3>Last seven days</h3><div class="week-bars">' +
      days.map((day) => `<div class="week-day"><div class="week-bar-track"><i style="height:${Math.round(day.value / max * 100)}%"></i></div><strong>${formatMinutes(day.value)}</strong><span>${day.label}</span></div>`).join('') +
      '</div></div>' +
      '<div class="card panel-card"><h3>By subject</h3>' + renderSubjectProgress(days) + '</div>';
  }

  function renderSubjectProgress(days) {
    if (!settings.subjects.length) return '<p class="empty-state">Add subjects in Settings to see a subject breakdown.</p>';
    const dates = days.map((day) => day.key);
    return '<ul class="session-list">' + settings.subjects.map((subject) => {
      const total = sessions.reduce((sum, session) => sum + (
        session.subjectId === subject.id && dates.includes(session.date) ? Number(session.minutes) || 0 : 0
      ), 0);
      return `<li class="session-item"><div class="session-main"><strong>${escapeHtml(subject.name)}</strong><small>Last seven days</small></div><span class="session-time">${formatMinutes(total)}</span></li>`;
    }).join('') + '</ul>';
  }

  function renderSubjectManager() {
    $('#subjectList').innerHTML = settings.subjects.length ? settings.subjects.map((subject) =>
      `<li class="subject-item"><span>${escapeHtml(subject.name)}</span><button class="button danger" type="button" data-action="remove-subject" data-id="${escapeHtml(subject.id)}">Remove</button></li>`
    ).join('') : '<li class="empty-state">No subjects added yet.</li>';
  }

  function render() {
    renderHeaderStats();
    renderFocus();
    renderStudy();
    renderProgress();
    $$('.tab').forEach((button) => {
      const active = button.dataset.tab === activeTab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
    $$('.view').forEach((view) => view.classList.toggle('active', view.id === `${activeTab}View`));
  }

  function openSettings() {
    const form = $('#settingsForm');
    form.elements.focusMinutes.value = settings.focusMinutes;
    form.elements.shortBreakMinutes.value = settings.shortBreakMinutes;
    form.elements.longBreakMinutes.value = settings.longBreakMinutes;
    form.elements.dailyGoalMinutes.value = settings.dailyGoalMinutes;
    renderSubjectManager();
    $('#settingsDialog').showModal();
  }

  function openStudyForm() {
    const select = $('#studySubject');
    select.innerHTML = '<option value="">No subject</option>' + settings.subjects.map((subject) =>
      `<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.name)}</option>`
    ).join('');
    $('#studyForm').elements.date.value = today();
    $('#studyDialog').showModal();
  }

  document.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      activeTab = tab.dataset.tab;
      render();
      return;
    }
    const mode = event.target.closest('[data-mode]');
    if (mode && !timer.running) {
      timer.mode = mode.dataset.mode;
      timer.remainingSeconds = modeDurationSeconds(timer.mode);
      timer.endAt = null;
      persist();
      renderTimer();
      return;
    }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    switch (action.dataset.action) {
      case 'open-settings':
        openSettings();
        break;
      case 'start-timer': {
        const remaining = remainingSeconds();
        if (remaining <= 0) {
          showToast('Set a duration for this timer mode in Settings.', true);
          return;
        }
        timer.subjectId = $('#focusSubject').value;
        timer.running = true;
        timer.endAt = Date.now() + remaining * 1000;
        persist();
        renderTimer();
        break;
      }
      case 'pause-timer':
        timer.remainingSeconds = remainingSeconds();
        timer.running = false;
        timer.endAt = null;
        persist();
        renderTimer();
        break;
      case 'reset-timer':
        timer.running = false;
        timer.endAt = null;
        timer.remainingSeconds = modeDurationSeconds(timer.mode);
        persist();
        renderTimer();
        break;
      case 'open-study-form':
        openStudyForm();
        break;
      case 'delete-session':
        sessions = sessions.filter((session) => session.id !== action.dataset.id);
        persist();
        render();
        showToast('Session deleted.');
        break;
      case 'remove-subject':
        settings.subjects = settings.subjects.filter((subject) => subject.id !== action.dataset.id);
        if (timer.subjectId === action.dataset.id) timer.subjectId = '';
        persist();
        renderSubjectManager();
        render();
        break;
    }
  });

  document.addEventListener('change', (event) => {
    if (event.target.id === 'focusSubject' && !timer.running) {
      timer.subjectId = event.target.value;
      persist();
    }
  });

  $('#settingsForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const focusMinutes = Number(form.elements.focusMinutes.value);
    const shortBreakMinutes = Number(form.elements.shortBreakMinutes.value);
    const longBreakMinutes = Number(form.elements.longBreakMinutes.value);
    const dailyGoalMinutes = Number(form.elements.dailyGoalMinutes.value);
    if (!Number.isInteger(focusMinutes) || focusMinutes < 1) {
      showToast('Set a focus session duration of at least one minute.', true);
      form.elements.focusMinutes.focus();
      return;
    }
    if (![shortBreakMinutes, longBreakMinutes, dailyGoalMinutes].every((value) => Number.isInteger(value) && value >= 0)) {
      showToast('Break lengths and daily goal must be zero or a whole number of minutes.', true);
      return;
    }
    Object.assign(settings, { focusMinutes, shortBreakMinutes, longBreakMinutes, dailyGoalMinutes });
    if (!timer.running) timer.remainingSeconds = modeDurationSeconds(timer.mode);
    persist();
    render();
    showToast('Settings saved.');
  });

  $('#subjectForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.name;
    const name = input.value.trim();
    if (!name) {
      showToast('Enter a subject name.', true);
      input.focus();
      return;
    }
    if (settings.subjects.some((subject) => subject.name.toLowerCase() === name.toLowerCase())) {
      showToast('That subject is already on your list.', true);
      input.focus();
      return;
    }
    settings.subjects.push({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: name
    });
    input.value = '';
    persist();
    renderSubjectManager();
    render();
    input.focus();
  });

  $('#studyForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const minutes = Number(form.elements.minutes.value);
    if (!form.elements.date.value || !Number.isInteger(minutes) || minutes < 1) {
      showToast('Choose a date and enter a duration of at least one minute.', true);
      return;
    }
    sessions.push(createSession({
      date: form.elements.date.value,
      minutes,
      subjectId: form.elements.subjectId.value,
      type: 'Study log',
      notes: form.elements.notes.value.trim()
    }));
    persist();
    $('#studyDialog').close();
    form.reset();
    render();
    showToast('Study session saved.');
  });

  $$('[data-close-dialog]').forEach((button) => {
    button.addEventListener('click', () => $(`#${button.dataset.closeDialog}`).close());
  });
  $('#closeSettings').addEventListener('click', () => $('#settingsDialog').close());
  $('#openSettings').addEventListener('click', openSettings);
  $('#footerSettings').addEventListener('click', openSettings);

  function restoreTimer() {
    if (timer.running && timer.endAt) {
      if (timer.endAt <= Date.now()) completeTimer();
      else {
        timer.remainingSeconds = remainingSeconds();
        ticker = setInterval(checkTimer, 1000);
      }
    } else if (timer.remainingSeconds === 0) {
      timer.remainingSeconds = modeDurationSeconds(timer.mode);
    }
  }

  render();
  restoreTimer();
  if (timer.running && !ticker) ticker = setInterval(checkTimer, 1000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./service-worker.js').catch((error) => {
      console.error('Offline support could not be registered.', error);
    });
  }
})();

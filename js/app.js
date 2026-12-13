import { openDB, getDayRecord, setSlotStatus, exportAllData, importAllData } from './db.js';
import {
  getMedicineDayDate,
  getTodayKey,
  getGreeting,
  getActiveSlotId,
  formatHindiDate,
  formatHindiTime,
  getLastNDays,
} from './time.js';

const SLOTS = [
  {
    id: 'morning',
    title: 'सुबह की दवा',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v3"/><path d="m4.93 7.93 2.12 2.12"/><path d="M2 15h3"/><path d="M19 15h3"/><path d="m19.07 7.93-2.12 2.12"/><path d="M17 15a5 5 0 0 0-10 0"/><line x1="2" y1="19" x2="22" y2="19"/></svg>`,
  },
  {
    id: 'afternoon',
    title: 'दोपहर की दवा',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  },
  {
    id: 'night',
    title: 'रात की दवा',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  },
];

const CHECK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

const state = {
  dayKey: null,
  activeSlotId: null,
  record: null,
  pendingUndo: null,
  pendingConfirmSlot: null,
  undoTimer: null,
  infoTimer: null,
};

const $ = (id) => document.getElementById(id);

function vibrateGentle() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([35, 30, 35]);
  }
}

function showInfoToast(message) {
  const el = $('info-toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(state.infoTimer);
  state.infoTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 3000);
}

function showUndoToast(dayKey, slotId, slotTitle) {
  state.pendingUndo = { dayKey, slotId };
  $('undo-toast-text').textContent = `${slotTitle} दर्ज हो गई ✓`;
  $('undo-toast').classList.remove('hidden');
  clearTimeout(state.undoTimer);
  state.undoTimer = setTimeout(() => {
    $('undo-toast').classList.add('hidden');
    state.pendingUndo = null;
  }, 5000);
}

function hideUndoToast() {
  clearTimeout(state.undoTimer);
  state.pendingUndo = null;
  $('undo-toast').classList.add('hidden');
}

function renderHeader(now) {
  const medDate = getMedicineDayDate(now);
  $('greeting-text').textContent = getGreeting(now);
  $('date-text').textContent = formatHindiDate(medDate);

  const doneCount = SLOTS.filter((slot) => Boolean(state.record?.[slot.id])).length;
  const allDone = doneCount === SLOTS.length;

  $('progress-text').textContent = `${doneCount} / ${SLOTS.length}`;
  $('progress-pill').classList.toggle('all-done', allDone);

  const banner = $('status-banner');
  banner.classList.toggle('all-done', allDone);
  $('status-banner-text').textContent = allDone
    ? 'शाबाश! आज की सभी दवाइयाँ हो गईं ✓'
    : `आज ${SLOTS.length} में से ${doneCount} दवा ली गई है`;

  $('status-dots').innerHTML = SLOTS.map((slot) => {
    const isDone = Boolean(state.record?.[slot.id]);
    return `<span class="status-dot ${isDone ? 'done' : ''}">${isDone ? '✓' : '·'}</span>`;
  }).join('');
}

function renderSlots() {
  const container = $('slots-container');
  container.innerHTML = SLOTS.map((slot) => {
    const entry = state.record?.[slot.id];
    const isTaken = Boolean(entry?.takenAt);
    const isCurrent = state.activeSlotId === slot.id && !isTaken;

    if (isTaken) {
      return `
        <section class="slot-card slot-card--taken" aria-label="${slot.title} ली जा चुकी है">
          <div class="slot-top">
            <div class="slot-identity">
              <div class="slot-icon">${CHECK_ICON}</div>
              <h2 class="slot-title">${slot.title}</h2>
            </div>
            <button type="button" class="slot-change-btn" data-change-slot="${slot.id}">
              बदलें
            </button>
          </div>
          <div class="slot-taken-footer">
            <span class="slot-taken-label">दवा ले ली ✓</span>
            <span class="slot-taken-time">${formatHindiTime(entry.takenAt)} ली</span>
          </div>
        </section>
      `;
    }

    const badgeText = isCurrent ? 'अभी का समय' : 'बाकी है';
    const badgeClass = isCurrent ? 'slot-badge--active' : 'slot-badge--pending';

    return `
      <button
        type="button"
        class="slot-card slot-card--untaken slot-card--${slot.id} ${isCurrent ? 'slot-card--active' : ''}"
        data-mark-slot="${slot.id}"
      >
        <div class="slot-top">
          <div class="slot-identity">
            <div class="slot-icon">${slot.icon}</div>
            <h2 class="slot-title">${slot.title}</h2>
          </div>
          <span class="slot-badge ${badgeClass}">${badgeText}</span>
        </div>
        <div class="slot-cta">दवा लेने पर यहाँ दबाएँ</div>
      </button>
    `;
  }).join('');

  container.querySelectorAll('[data-mark-slot]').forEach((btn) => {
    btn.addEventListener('click', () => handleMarkSlot(btn.dataset.markSlot));
  });

  container.querySelectorAll('[data-change-slot]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      openConfirmSheet(btn.dataset.changeSlot);
    });
  });
}

async function refresh(forceReload = false) {
  const now = new Date();
  const nextDayKey = getTodayKey(now);
  const nextActiveSlot = getActiveSlotId(now);

  if (forceReload || state.dayKey !== nextDayKey || !state.record) {
    state.dayKey = nextDayKey;
    state.record = await getDayRecord(nextDayKey);
  }
  state.activeSlotId = nextActiveSlot;

  renderHeader(now);
  renderSlots();
}

async function handleMarkSlot(slotId) {
  if (state.record?.[slotId]) return;

  const slot = SLOTS.find((s) => s.id === slotId);
  if (!slot) return;

  const now = new Date();
  const dayKey = getTodayKey(now);
  state.dayKey = dayKey;
  state.activeSlotId = getActiveSlotId(now);
  state.record = await setSlotStatus(dayKey, slotId, now.toISOString());

  vibrateGentle();
  renderHeader(now);
  renderSlots();
  showUndoToast(dayKey, slotId, slot.title);
}

function openConfirmSheet(slotId) {
  const slot = SLOTS.find((s) => s.id === slotId);
  if (!slot) return;
  state.pendingConfirmSlot = slotId;
  $('confirm-subtitle').textContent = `${slot.title} को फिर से "बाकी है" में बदलें?`;
  $('confirm-backdrop').classList.remove('hidden');
}

function closeConfirmSheet() {
  state.pendingConfirmSlot = null;
  $('confirm-backdrop').classList.add('hidden');
}

async function renderHistoryDrawer() {
  const now = new Date();
  const last7 = getLastNDays(7, now);
  const records = await Promise.all(last7.map((d) => getDayRecord(d.key)));

  let totalTaken = 0;
  const totalPossible = last7.length * SLOTS.length;

  const rowsHtml = last7
    .map((day, idx) => {
      const rec = records[idx];
      const cells = SLOTS.map((slot) => {
        const done = Boolean(rec?.[slot.id]?.takenAt);
        if (done) totalTaken += 1;
        return `
          <div class="history-cell">
            <span class="history-pill ${done ? 'history-pill--done' : 'history-pill--missed'}" aria-label="${done ? 'ली गई' : 'बाकी'}">
              ${done ? '✓' : '—'}
            </span>
          </div>
        `;
      }).join('');

      return `
        <div class="history-row">
          <span>${day.label}</span>
          ${cells}
        </div>
      `;
    })
    .join('');

  $('weekly-score').textContent = `${totalTaken} / ${totalPossible}`;
  $('history-grid').innerHTML = `
    <div class="history-row history-row--head">
      <span>दिन</span>
      <span class="history-cell">सुबह</span>
      <span class="history-cell">दोपहर</span>
      <span class="history-cell">रात</span>
    </div>
    ${rowsHtml}
  `;
}

async function openCaregiverDrawer() {
  await renderHistoryDrawer();
  $('caregiver-drawer').classList.remove('hidden');
}

function closeCaregiverDrawer() {
  $('caregiver-drawer').classList.add('hidden');
}

function bindCaregiverHoldButton() {
  const btn = $('caregiver-btn');
  let holdTimer = null;
  let triggered = false;

  const cancelHold = (showHintIfQuickTap = false) => {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
      if (showHintIfQuickTap && !triggered) {
        showInfoToast('खोलने के लिए 1.5 सेकंड दबाकर रखें');
      }
    }
    btn.classList.remove('holding');
  };

  const startHold = (event) => {
    if (event.shiftKey) {
      triggered = true;
      openCaregiverDrawer();
      return;
    }
    triggered = false;
    btn.classList.add('holding');
    holdTimer = setTimeout(() => {
      triggered = true;
      holdTimer = null;
      btn.classList.remove('holding');
      vibrateGentle();
      openCaregiverDrawer();
    }, 1200);
  };

  btn.addEventListener('pointerdown', startHold);
  btn.addEventListener('pointerup', () => cancelHold(true));
  btn.addEventListener('pointerleave', () => cancelHold(false));
  btn.addEventListener('pointercancel', () => cancelHold(false));
  btn.addEventListener('contextmenu', (event) => event.preventDefault());
  btn.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openCaregiverDrawer();
    }
  });
}

function bindEvents() {
  $('undo-toast-btn').addEventListener('click', async () => {
    const pending = state.pendingUndo;
    if (!pending) return;
    hideUndoToast();
    const updated = await setSlotStatus(pending.dayKey, pending.slotId, null);
    if (pending.dayKey === getTodayKey()) {
      state.record = updated;
    }
    await refresh(true);
  });

  $('confirm-unmark-btn').addEventListener('click', async () => {
    const slotId = state.pendingConfirmSlot;
    closeConfirmSheet();
    if (!slotId) return;
    const dayKey = getTodayKey();
    state.record = await setSlotStatus(dayKey, slotId, null);
    hideUndoToast();
    await refresh(true);
    showInfoToast('दवा को "बाकी है" में बदल दिया गया');
  });

  $('confirm-keep-btn').addEventListener('click', closeConfirmSheet);
  $('confirm-backdrop').addEventListener('click', (event) => {
    if (event.target === $('confirm-backdrop')) closeConfirmSheet();
  });

  bindCaregiverHoldButton();
  $('close-drawer-btn').addEventListener('click', closeCaregiverDrawer);

  $('export-btn').addEventListener('click', async () => {
    const data = await exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `meri-dava-backup-${getTodayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showInfoToast('बैकअप फ़ाइल डाउनलोड हो गई');
  });

  $('import-btn').addEventListener('click', () => {
    $('import-file').click();
  });

  $('import-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!window.confirm('क्या आप इस बैकअप से पुराना डेटा वापस लाना चाहते हैं?')) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const count = await importAllData(parsed);
      await refresh(true);
      await renderHistoryDrawer();
      showInfoToast(`${count} दिन का रिकॉर्ड वापस आ गया`);
    } catch (_) {
      showInfoToast('ग़लत बैकअप फ़ाइल');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refresh(true);
    }
  });

  window.addEventListener('focus', () => refresh(true));
  setInterval(() => refresh(false), 60_000);
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker registration failed:', err);
    });
  }
}

async function init() {
  await openDB();
  registerSW();
  bindEvents();
  await refresh(true);
}

init();

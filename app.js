(function () {
  'use strict';

  const Core = window.GraficCore;
  if (!Core) return;

  const state = Core.loadState();

  const now = new Date();
  let viewYear = now.getFullYear() < 2027 ? 2027 : now.getFullYear();
  let viewMonth = now.getFullYear() < 2027 ? 0 : now.getMonth();

  let deferredInstallPrompt = null;
  let toastTimer = null;

  // DOM Elements
  const splashEl = document.getElementById('splash-screen');
  const installBtn = document.getElementById('install-btn');
  const prevMonthBtn = document.getElementById('prev-month-btn');
  const nextMonthBtn = document.getElementById('next-month-btn');
  const todayBtn = document.getElementById('today-btn');
  const monthLabelEl = document.getElementById('current-month-label');

  const tabBrigadeBtn = document.getElementById('tab-brigade');
  const tabAllBtn = document.getElementById('tab-all');
  const brigadeSelectorEl = document.getElementById('brigade-selector');
  const brigadePills = Array.from(document.querySelectorAll('.brigade-pill'));

  const brigadeViewEl = document.getElementById('brigade-view');
  const allViewEl = document.getElementById('all-view');
  const monthStatsEl = document.getElementById('month-stats');
  const calendarGridEl = document.getElementById('calendar-grid');
  const allTableBodyEl = document.getElementById('all-table-body');

  const dayModalEl = document.getElementById('day-modal');
  const modalBackdropEl = document.getElementById('modal-backdrop');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalDateTitleEl = document.getElementById('modal-date-title');
  const modalDateSubEl = document.getElementById('modal-date-sub');
  const modalBodyEl = document.getElementById('modal-body');

  const installModalEl = document.getElementById('install-modal');
  const installModalBackdrop = document.getElementById('install-modal-backdrop');
  const installModalClose = document.getElementById('install-modal-close');
  const installModalBody = document.getElementById('install-modal-body');

  const toastEl = document.getElementById('toast');

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2600);
  }

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButtonUI() {
    if (!installBtn) return;
    installBtn.classList.remove('hidden');
    if (isStandaloneMode()) {
      installBtn.classList.add('is-installed');
      installBtn.innerHTML = '<span class="install-icon">✓</span><span>Установлено</span>';
    } else {
      installBtn.classList.remove('is-installed');
      installBtn.innerHTML = '<span class="install-icon">⬇</span><span>Установить</span>';
    }
  }

  function openInstallHelpModal() {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    let html = '';

    if (isStandaloneMode()) {
      html = '<p>Приложение <strong>Grafic-test (v5.6)</strong> уже установлено и работает в автономном режиме.</p>';
    } else if (isIOS) {
      html = `
        <ol class="install-steps">
          <li>Нажмите кнопку <strong>«Поделиться»</strong> (квадрат со стрелкой вверх) в нижней панели Safari.</li>
          <li>Прокрутите меню вниз и выберите <strong>«На экран „Домой“»</strong>.</li>
          <li>Нажмите <strong>«Добавить»</strong> в правом верхнем углу.</li>
        </ol>
      `;
    } else {
      html = `
        <ol class="install-steps">
          <li>Откройте меню браузера (три точки <strong>⋮</strong> в правом верхнем углу).</li>
          <li>Выберите пункт <strong>«Установить приложение»</strong> или <strong>«Добавить на главный экран»</strong>.</li>
          <li>Подтвердите установку во всплывающем окне.</li>
        </ol>
      `;
    }

    installModalBody.innerHTML = html;
    installModalEl.classList.remove('hidden');
  }

  function closeInstallHelpModal() {
    installModalEl.classList.add('hidden');
  }

  async function handleInstallClick() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try {
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          showToast('Установка приложения запущена');
        }
      } catch (e) {
        // ignore prompt error
      }
      deferredInstallPrompt = null;
      updateInstallButtonUI();
      return;
    }
    openInstallHelpModal();
  }

  function isSameDate(y, m, d, dateObj) {
    return (
      y === dateObj.getFullYear() &&
      m === dateObj.getMonth() &&
      d === dateObj.getDate()
    );
  }

  function renderHeaderControls() {
    monthLabelEl.textContent = `${Core.MONTHS_RU[viewMonth]} ${viewYear}`;

    const isBrigadeView = state.view === 'brigade';
    tabBrigadeBtn.classList.toggle('active', isBrigadeView);
    tabAllBtn.classList.toggle('active', !isBrigadeView);

    brigadeViewEl.classList.toggle('hidden', !isBrigadeView);
    allViewEl.classList.toggle('hidden', isBrigadeView);
    brigadeSelectorEl.classList.toggle('hidden', !isBrigadeView);

    brigadePills.forEach((pill) => {
      const b = Number(pill.dataset.brigade);
      pill.classList.toggle('active', b === state.brigade);
    });
  }

  function renderBrigadeCalendar() {
    const stats = Core.getMonthStats(state, state.brigade, viewYear, viewMonth);
    monthStatsEl.innerHTML = `
      <div class="stat-card">
        <div class="stat-val">${stats.totalHours} ч</div>
        <div class="stat-lbl">Норма часов</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${stats.shiftsCount}</div>
        <div class="stat-lbl">Рабочих смен</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${stats.nightCount}</div>
        <div class="stat-lbl">Ночных</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${stats.offCount}</div>
        <div class="stat-lbl">Выходных</div>
      </div>
    `;

    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay();
    const startOffset = (firstDayJs + 6) % 7; // Пн = 0 ... Вс = 6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const today = new Date();

    const fragments = [];

    for (let i = 0; i < startOffset; i += 1) {
      fragments.push('<div class="day-cell empty" aria-hidden="true"></div>');
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dow = new Date(viewYear, viewMonth, day).getDay();
      const isWeekend = dow === 0 || dow === 6;
      const isToday = isSameDate(viewYear, viewMonth, day, today);
      const code = Core.getEffectiveShift(state, state.brigade, viewYear, viewMonth, day);
      const meta = Core.SHIFT_META[code] || Core.SHIFT_META.OFF;

      fragments.push(`
        <button
          type="button"
          class="day-cell ${isToday ? 'is-today' : ''}"
          data-day="${day}"
        >
          <span class="day-num ${isWeekend ? 'weekend' : ''}">${day}</span>
          <span class="shift-badge shift-${code}">${meta.short} (${meta.num})</span>
        </button>
      `);
    }

    calendarGridEl.innerHTML = fragments.join('');
  }

  // Отрисовка вкладки «Все» в хронологическом порядке смен: Н (00) -> Д (08) -> В (16) -> Вых
  function renderAllBrigadesTable() {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const today = new Date();
    const rows = [];

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dow = new Date(viewYear, viewMonth, day).getDay();
      const isWeekend = dow === 0 || dow === 6;
      const isToday = isSameDate(viewYear, viewMonth, day, today);
      const dayInfo = Core.getDayAllBrigades(state, viewYear, viewMonth, day);

      const dd = String(day).padStart(2, '0');
      const mm = String(viewMonth + 1).padStart(2, '0');
      const dowLabel = Core.WEEKDAYS_SHORT_RU[dow];

      const renderShiftCell = (code) => {
        const list = dayInfo[code] || [];
        if (!list.length) return '—';
        return list.map((b) => `<span class="brigade-chip chip-${code}">${b}</span>`).join(' ');
      };

      const offHtml = dayInfo.OFF.length
        ? `<div class="off-list">${dayInfo.OFF.map((b) => `<span class="brigade-chip chip-OFF">${b}</span>`).join('')}</div>`
        : '—';

      rows.push(`
        <tr class="all-row ${isToday ? 'is-today' : ''}" data-day="${day}">
          <td class="all-cell date-cell">
            <span>${dd}.${mm}</span><span class="date-dow ${isWeekend ? 'weekend' : ''}">${dowLabel}</span>
          </td>
          <td class="all-cell">${renderShiftCell('N')}</td>
          <td class="all-cell">${renderShiftCell('D')}</td>
          <td class="all-cell">${renderShiftCell('V')}</td>
          <td class="all-cell off-cell">${offHtml}</td>
        </tr>
      `);
    }

    allTableBodyEl.innerHTML = rows.join('');
  }

  function render() {
    renderHeaderControls();
    if (state.view === 'brigade') {
      renderBrigadeCalendar();
    } else {
      renderAllBrigadesTable();
    }
  }

  function openDayModal(day) {
    const dow = new Date(viewYear, viewMonth, day).getDay();
    const dateKey = Core.toDateKey(viewYear, viewMonth, day);
    const dayInfo = Core.getDayAllBrigades(state, viewYear, viewMonth, day);

    modalDateTitleEl.textContent = `${day} ${Core.MONTHS_GEN_RU[viewMonth]} ${viewYear}`;
    modalDateSubEl.textContent = Core.WEEKDAYS_FULL_RU[dow];

    const chronoRows = dayInfo.chronological
      .map((item) => {
        const bText = item.brigades.length
          ? item.brigades.map((b) => `Бр. ${b}`).join(', ')
          : 'нет';
        return `
          <div class="modal-shift-row">
            <span>${item.meta.label}</span>
            <span class="brigade-chip chip-${item.code}">${bText}</span>
          </div>
        `;
      })
      .join('');

    const offText = dayInfo.OFF.length
      ? dayInfo.OFF.map((b) => `Бр. ${b}`).join(', ')
      : 'нет';

    const currentBrigadeCode = Core.getEffectiveShift(
      state,
      state.brigade,
      viewYear,
      viewMonth,
      day
    );

    const overrideButtons = ['N', 'D', 'V', 'OFF']
      .map((code) => {
        const meta = Core.SHIFT_META[code];
        const active = code === currentBrigadeCode ? 'active' : '';
        return `<button type="button" class="brigade-pill ${active}" data-override-code="${code}">${meta.short}</button>`;
      })
      .join('');

    modalBodyEl.innerHTML = `
      ${chronoRows}
      <div class="modal-shift-row">
        <span>Выходной</span>
        <span class="brigade-chip chip-OFF">${offText}</span>
      </div>
      <div style="margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border);">
        <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 8px;">
          Подмена для <strong>Бригады ${state.brigade}</strong> на этот день:
        </div>
        <div class="brigade-bar" style="grid-template-columns: repeat(4, 1fr); margin-top: 0;">
          ${overrideButtons}
        </div>
      </div>
    `;

    modalBodyEl.dataset.dateKey = dateKey;
    modalBodyEl.dataset.day = String(day);
    dayModalEl.classList.remove('hidden');
  }

  function closeDayModal() {
    dayModalEl.classList.add('hidden');
  }

  // Event Listeners
  prevMonthBtn.addEventListener('click', () => {
    viewMonth -= 1;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    }
    render();
  });

  nextMonthBtn.addEventListener('click', () => {
    viewMonth += 1;
    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    render();
  });

  todayBtn.addEventListener('click', () => {
    const d = new Date();
    viewYear = d.getFullYear();
    viewMonth = d.getMonth();
    render();
  });

  tabBrigadeBtn.addEventListener('click', () => {
    state.view = 'brigade';
    Core.saveState(state);
    render();
  });

  tabAllBtn.addEventListener('click', () => {
    state.view = 'all';
    Core.saveState(state);
    render();
  });

  brigadePills.forEach((pill) => {
    pill.addEventListener('click', () => {
      state.brigade = Number(pill.dataset.brigade);
      Core.saveState(state);
      render();
    });
  });

  calendarGridEl.addEventListener('click', (e) => {
    const cell = e.target.closest('.day-cell[data-day]');
    if (!cell) return;
    openDayModal(Number(cell.dataset.day));
  });

  allTableBodyEl.addEventListener('click', (e) => {
    const row = e.target.closest('.all-row[data-day]');
    if (!row) return;
    openDayModal(Number(row.dataset.day));
  });

  modalBodyEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-override-code]');
    if (!btn) return;
    const dateKey = modalBodyEl.dataset.dateKey;
    const day = Number(modalBodyEl.dataset.day);
    const code = btn.dataset.overrideCode;
    Core.setShiftOverride(state, state.brigade, dateKey, code);
    render();
    openDayModal(day);
    showToast('Смена обновлена');
  });

  modalBackdropEl.addEventListener('click', closeDayModal);
  modalCloseBtn.addEventListener('click', closeDayModal);

  installBtn.addEventListener('click', handleInstallClick);
  installModalBackdrop.addEventListener('click', closeInstallHelpModal);
  installModalClose.addEventListener('click', closeInstallHelpModal);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButtonUI();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButtonUI();
    showToast('Приложение установлено');
  });

  // Service Worker Registration
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js?v=5.6').catch(() => {});
    });
  }

  // Init
  updateInstallButtonUI();
  render();

  window.requestAnimationFrame(() => {
    setTimeout(() => {
      if (splashEl) {
        splashEl.classList.add('fade-out');
        setTimeout(() => splashEl.remove(), 320);
      }
    }, 180);
  });
})();

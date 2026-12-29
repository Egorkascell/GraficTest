'use strict';

(() => {
  const APP_VER = '6.2';
  const PALETTES = ['default', 'ocean', 'sage', 'contrast', 'amber', 'neon', 'mono', 'custom'];

  const DEFAULT_CUSTOM = {
    bg: '#f4f6f8',
    card: '#ffffff',
    accent: '#2d6a58',
    today: '#0ea5e9',
    day: '#e6f5ee',
    eve: '#ffedd5',
    night: '#1e293b',
    off: '#f1f5f9'
  };

  const CUSTOM_VARS = [
    '--bg', '--card', '--text', '--muted', '--border',
    '--accent', '--accent-bg', '--accent-text', '--accent-fg',
    '--today-pill-bg', '--today-pill-text', '--sel-ring', '--sel-inner',
    '--day-bg', '--day-text', '--eve-bg', '--eve-text',
    '--night-bg', '--night-text', '--off-bg', '--off-text'
  ];

  const now = new Date();
  const state = {
    viewB: myB,
    y: now.getFullYear(),
    m: now.getMonth(),
    sel: { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() },
    ymYear: now.getFullYear(),
    rangeStart: null,
    activePanel: null,
    isAnimating: false,
    palette: 'default',
    customColors: { ...DEFAULT_CUSTOM }
  };

  let deferredPrompt = null;

  const $ = (id) => document.getElementById(id);

  function addMonths(y, m, delta) {
    const dt = new Date(y, m + delta, 1);
    return { y: dt.getFullYear(), m: dt.getMonth() };
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 6) return { r: 24, g: 32, b: 38 };
    const num = parseInt(clean, 16);
    if (isNaN(num)) return { r: 24, g: 32, b: 38 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function getLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  function contrastColor(hex) {
    return getLuminance(hex) > 0.56 ? '#111827' : '#ffffff';
  }

  function mixHex(hex1, hex2, weight) {
    const c1 = hexToRgb(hex1);
    const c2 = hexToRgb(hex2);
    const w = Math.max(0, Math.min(1, weight));
    const r = Math.round(c1.r * (1 - w) + c2.r * w);
    const g = Math.round(c1.g * (1 - w) + c2.g * w);
    const b = Math.round(c1.b * (1 - w) + c2.b * w);
    return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  function loadCustomColors() {
    try {
      const raw = JSON.parse(localStorage.getItem('sc_custom_colors_v1') || 'null');
      if (raw && typeof raw === 'object') {
        Object.keys(DEFAULT_CUSTOM).forEach((k) => {
          if (typeof raw[k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw[k])) {
            state.customColors[k] = raw[k];
          }
        });
      }
    } catch (e) {}
  }

  function saveCustomColors() {
    try { localStorage.setItem('sc_custom_colors_v1', JSON.stringify(state.customColors)); } catch (e) {}
  }

  function clearCustomInlineVars() {
    const style = document.body.style;
    CUSTOM_VARS.forEach((v) => style.removeProperty(v));
  }

  function applyCustomVars() {
    const c = state.customColors;
    const s = document.body.style;
    const isCardDark = getLuminance(c.card) < 0.45;
    const isBgDark = getLuminance(c.bg) < 0.45;

    s.setProperty('--bg', c.bg);
    s.setProperty('--card', c.card);
    s.setProperty('--text', isCardDark ? '#f8fafc' : '#182026');
    s.setProperty('--muted', isCardDark ? '#94a3b8' : '#64748b');
    s.setProperty('--border', mixHex(c.card, isCardDark ? '#ffffff' : '#000000', 0.14));

    s.setProperty('--accent', c.accent);
    s.setProperty('--accent-fg', contrastColor(c.accent));
    s.setProperty('--accent-bg', mixHex(c.card, c.accent, 0.18));
    s.setProperty('--accent-text', isCardDark ? mixHex(c.accent, '#ffffff', 0.55) : mixHex(c.accent, '#000000', 0.35));

    s.setProperty('--today-pill-bg', c.today);
    s.setProperty('--today-pill-text', contrastColor(c.today));
    s.setProperty('--sel-ring', c.today);
    s.setProperty('--sel-inner', isBgDark ? '#0f1419' : '#ffffff');

    s.setProperty('--day-bg', c.day);
    s.setProperty('--day-text', contrastColor(c.day));
    s.setProperty('--eve-bg', c.eve);
    s.setProperty('--eve-text', contrastColor(c.eve));
    s.setProperty('--night-bg', c.night);
    s.setProperty('--night-text', contrastColor(c.night));
    s.setProperty('--off-bg', c.off);
    s.setProperty('--off-text', contrastColor(c.off));

    const dot = $('customDot');
    if (dot) {
      dot.style.setProperty('--c1', c.day);
      dot.style.setProperty('--c2', c.eve);
      dot.style.setProperty('--c3', c.night);
    }

    document.querySelectorAll('#customBox input[type="color"]').forEach((inp) => {
      const ck = inp.dataset.ck;
      if (ck && c[ck]) inp.value = c[ck];
    });
  }

  function initTheme() {
    loadCustomColors();
    let dark = false;
    let savedPal = 'default';
    try {
      const saved = localStorage.getItem('sc_theme');
      if (saved === 'dark') dark = true;
      else if (saved === 'light') dark = false;
      else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) dark = true;

      const pal = localStorage.getItem('sc_palette');
      if (pal && PALETTES.includes(pal)) savedPal = pal;
    } catch (e) {}
    applyPalette(savedPal, false);
    applyTheme(dark);
  }

  function syncSystemBarsColor() {
    const bg = getComputedStyle(document.body).getPropertyValue('--bg').trim() ||
      (document.body.classList.contains('dark') ? '#0f1419' : '#f4f6f8');
    const meta = $('metaTheme');
    if (meta) meta.setAttribute('content', bg);
    document.documentElement.style.backgroundColor = bg;
  }

  function applyTheme(dark) {
    document.body.classList.toggle('dark', dark);
    const btn = $('themeBtn');
    if (btn) btn.textContent = dark ? '☀' : '☾';
    try { localStorage.setItem('sc_theme', dark ? 'dark' : 'light'); } catch (e) {}
    if (state.palette === 'custom') {
      applyCustomVars();
    }
    syncSystemBarsColor();
  }

  function applyPalette(pal, persist = true) {
    const chosen = PALETTES.includes(pal) ? pal : 'default';
    state.palette = chosen;

    if (chosen === 'custom') {
      document.body.setAttribute('data-palette', 'custom');
      applyCustomVars();
    } else {
      clearCustomInlineVars();
      if (chosen === 'default') {
        document.body.removeAttribute('data-palette');
      } else {
        document.body.setAttribute('data-palette', chosen);
      }
    }

    const customBox = $('customBox');
    if (customBox) {
      customBox.hidden = chosen !== 'custom';
    }

    document.querySelectorAll('#palRow .pal-opt').forEach((btn) => {
      const active = btn.dataset.pal === chosen;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    if (persist) {
      try { localStorage.setItem('sc_palette', chosen); } catch (e) {}
    }
    syncSystemBarsColor();
  }

  function initCarousel() {
    const stage = $('calStage');
    const initialGrid = $('calGrid');
    if (!stage) return;

    const track = document.createElement('div');
    track.className = 'cal-track';
    track.id = 'calTrack';

    const gPrev = document.createElement('div');
    gPrev.className = 'grid';
    gPrev.id = 'calGridPrev';

    const gCurr = initialGrid || document.createElement('div');
    gCurr.className = 'grid';
    gCurr.id = 'calGrid';

    const gNext = document.createElement('div');
    gNext.className = 'grid';
    gNext.id = 'calGridNext';

    stage.innerHTML = '';
    track.appendChild(gPrev);
    track.appendChild(gCurr);
    track.appendChild(gNext);
    stage.appendChild(track);

    track.style.transform = 'translate3d(-33.333333%, 0, 0)';
    bindSwipe(stage, track);
  }

  function bindSwipe(stage, track) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let tracking = false;
    let locked = null;

    stage.addEventListener('touchstart', (e) => {
      if (state.isAnimating || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      tracking = true;
      locked = null;
      track.style.transition = 'none';
    }, { passive: true });

    stage.addEventListener('touchmove', (e) => {
      if (!tracking || state.isAnimating || e.touches.length !== 1) return;
      const curX = e.touches[0].clientX;
      const curY = e.touches[0].clientY;
      const diffX = curX - startX;
      const diffY = curY - startY;

      if (locked === null) {
        if (Math.abs(diffX) < 8 && Math.abs(diffY) < 8) return;
        locked = Math.abs(diffX) > Math.abs(diffY) ? 'x' : 'y';
      }
      if (locked !== 'x') return;

      if (e.cancelable) e.preventDefault();
      dx = diffX;
      const w = stage.clientWidth || 1;
      const pct = -33.333333 + (dx / w) * 33.333333;
      track.style.transform = `translate3d(${pct}%, 0, 0)`;
    }, { passive: false });

    const finishTouch = () => {
      if (!tracking) return;
      tracking = false;
      if (locked !== 'x') return;

      const w = stage.clientWidth || 300;
      const threshold = Math.min(68, w * 0.18);
      if (dx <= -threshold) {
        slideMonth(1);
      } else if (dx >= threshold) {
        slideMonth(-1);
      } else {
        track.style.transition = 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)';
        track.style.transform = 'translate3d(-33.333333%, 0, 0)';
      }
      dx = 0;
      locked = null;
    };

    stage.addEventListener('touchend', finishTouch, { passive: true });
    stage.addEventListener('touchcancel', finishTouch, { passive: true });
  }

  function slideMonth(delta) {
    const track = $('calTrack');
    if (!track) {
      stepMonth(delta);
      return;
    }
    if (state.isAnimating) return;
    state.isAnimating = true;

    const targetPct = delta > 0 ? -66.666667 : 0;
    track.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
    track.style.transform = `translate3d(${targetPct}%, 0, 0)`;

    let finished = false;
    const onDone = () => {
      if (finished) return;
      finished = true;
      track.removeEventListener('transitionend', onDone);
      stepMonth(delta);
      track.style.transition = 'none';
      track.style.transform = 'translate3d(-33.333333%, 0, 0)';
      void track.offsetWidth;
      state.isAnimating = false;
    };

    track.addEventListener('transitionend', onDone);
    setTimeout(onDone, 280);
  }

  function stepMonth(delta) {
    const next = addMonths(state.y, state.m, delta);
    state.y = next.y;
    state.m = next.m;
    const maxD = new Date(state.y, state.m + 1, 0).getDate();
    state.sel = { y: state.y, m: state.m, d: Math.min(state.sel.d, maxD) };
    renderAll();
  }

  function getRangeBoundsUtc() {
    const rs = state.rangeStart;
    if (!rs) return null;
    const sUtc = Date.UTC(rs.y, rs.m, rs.d);
    const eUtc = rs.endY !== undefined ? Date.UTC(rs.endY, rs.endM, rs.endD) : sUtc;
    return {
      min: Math.min(sUtc, eUtc),
      max: Math.max(sUtc, eUtc)
    };
  }

  function buildMonthGrid(gridEl, y, m) {
    if (!gridEl) return;
    gridEl.innerHTML = '';

    const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
    const daysInM = new Date(y, m + 1, 0).getDate();
    const tNow = new Date();
    const todayObj = { y: tNow.getFullYear(), m: tNow.getMonth(), d: tNow.getDate() };
    const rangeBounds = getRangeBoundsUtc();

    for (let i = 0; i < firstDow; i++) {
      const emp = document.createElement('div');
      emp.className = 'cell empty';
      gridEl.appendChild(emp);
    }

    for (let d = 1; d <= daysInM; d++) {
      const cell = document.createElement('div');
      const dow = (firstDow + d - 1) % 7;
      const isWknd = dow === 5 || dow === 6;
      const hol = getHoliday(y, m, d);
      const isToday = todayObj.y === y && todayObj.m === m && todayObj.d === d;
      const isSel = state.sel.y === y && state.sel.m === m && state.sel.d === d;
      const ds = dStr(y, m, d);
      const mk = marks[ds];

      const curUtc = Date.UTC(y, m, d);
      const inRange = rangeBounds && curUtc >= rangeBounds.min && curUtc <= rangeBounds.max;
      const isRangeEdge = rangeBounds && (curUtc === rangeBounds.min || curUtc === rangeBounds.max);

      if (state.viewB === 'all') {
        cell.className = 'cell all-cell';
        if (isToday) cell.classList.add('today');
        if (inRange) cell.classList.add('in-range');
        if (isRangeEdge) cell.classList.add('range-edge');
        if (isSel) cell.classList.add('sel');
        if (hol) cell.title = hol;

        const top = document.createElement('div');
        top.className = 'c-top';

        const num = document.createElement('span');
        num.className = 'c-num' + (isWknd ? ' wknd' : '');
        num.textContent = String(d);
        top.appendChild(num);

        if (hol) {
          const hs = document.createElement('span');
          hs.className = 'c-hol';
          hs.textContent = '★';
          top.appendChild(hs);
        } else if (mk && mk.note) {
          const nd = document.createElement('span');
          nd.className = 'c-note-dot';
          top.appendChild(nd);
        }

        cell.appendChild(top);

        const list = document.createElement('div');
        list.className = 'all-list';
        const order = [
          { t: 'night', tag: 'Н' },
          { t: 'day', tag: 'Д' },
          { t: 'eve', tag: 'В' }
        ];
        order.forEach(({ t, tag }) => {
          const found = [];
          for (let b = 1; b <= 5; b++) {
            if (baseShift(b, y, m, d).t === t) found.push(b);
          }
          if (found.length) {
            const pill = document.createElement('div');
            pill.className = `all-pill ${t}`;
            pill.textContent = `${tag}: ${found.join(',')}`;
            list.appendChild(pill);
          }
        });
        cell.appendChild(list);
      } else {
        const bId = Number(state.viewB);
        const sh = effShift(bId, y, m, d);
        cell.className = `cell ${sh.t}`;
        if (isToday) cell.classList.add('today');
        if (inRange) cell.classList.add('in-range');
        if (isRangeEdge) cell.classList.add('range-edge');
        if (isSel) cell.classList.add('sel');
        if (sh.cust && sh.mk && sh.mk.st === 'swap') cell.classList.add('swapped');
        cell.title = hol ? `${hol} · ${sh.full}` : sh.full;

        const top = document.createElement('div');
        top.className = 'c-top';

        const num = document.createElement('span');
        num.className = 'c-num' + (isWknd ? ' wknd' : '');
        num.textContent = String(d);
        top.appendChild(num);

        if (hol) {
          const hs = document.createElement('span');
          hs.className = 'c-hol';
          hs.textContent = '★';
          top.appendChild(hs);
        } else if (bId === myB && mk && mk.note) {
          const nd = document.createElement('span');
          nd.className = 'c-note-dot';
          top.appendChild(nd);
        }

        cell.appendChild(top);

        const code = document.createElement('div');
        code.className = 'c-code';
        code.textContent = sh.code;
        cell.appendChild(code);

        if (sh.lbl) {
          const lbl = document.createElement('div');
          lbl.className = 'c-lbl';
          lbl.textContent = sh.lbl;
          cell.appendChild(lbl);
        }
      }

      cell.addEventListener('click', () => handleDayClick(y, m, d));
      gridEl.appendChild(cell);
    }
  }

  function handleDayClick(y, m, d) {
    if (state.rangeStart) {
      const startUtc = Date.UTC(state.rangeStart.y, state.rangeStart.m, state.rangeStart.d);
      const endUtc = Date.UTC(y, m, d);
      const minUtc = Math.min(startUtc, endUtc);
      const maxUtc = Math.max(startUtc, endUtc);
      const sDt = new Date(minUtc);
      const eDt = new Date(maxUtc);
      state.rangeStart = {
        y: sDt.getUTCFullYear(),
        m: sDt.getUTCMonth(),
        d: sDt.getUTCDate(),
        endY: eDt.getUTCFullYear(),
        endM: eDt.getUTCMonth(),
        endD: eDt.getUTCDate()
      };
      state.sel = { y, m, d };
      renderAll();
      return;
    }

    state.sel = { y, m, d };
    if (y !== state.y || m !== state.m) {
      state.y = y;
      state.m = m;
    }
    renderAll();
  }

  function renderCalendars() {
    $('monthTitle').textContent = `${MONTHS[state.m]} ${state.y} ▾`;
    const prev = addMonths(state.y, state.m, -1);
    const next = addMonths(state.y, state.m, 1);

    buildMonthGrid($('calGridPrev'), prev.y, prev.m);
    buildMonthGrid($('calGrid'), state.y, state.m);
    buildMonthGrid($('calGridNext'), next.y, next.m);

    const vacTxt = getVacCountdown();
    const vacBar = $('vacBar');
    if (vacTxt) {
      vacBar.textContent = vacTxt;
      vacBar.hidden = false;
    } else {
      vacBar.hidden = true;
    }
  }

  function renderTabs() {
    $('myBBtn').textContent = `Моя: Бр. ${myB} ▾`;
    document.querySelectorAll('#bTabs .tab').forEach((btn) => {
      const bVal = btn.dataset.b;
      btn.classList.toggle('active', String(state.viewB) === bVal);
    });
    document.querySelectorAll('#mbGrid .mb-opt').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.mb) === myB);
    });
    document.querySelectorAll('#palRow .pal-opt').forEach((btn) => {
      const active = btn.dataset.pal === state.palette;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function fmtHours(val) {
    const rounded = Math.round(val * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded} ч` : `${rounded.toFixed(1)} ч`;
  }

  function renderStats() {
    const bId = state.viewB === 'all' ? myB : Number(state.viewB);
    $('statsTitle').textContent = `Итоги за ${MONTHS_L[state.m]} (Бр. ${bId})`;

    const daysInM = new Date(state.y, state.m + 1, 0).getDate();
    let shifts = 0;
    let hours = 0;
    let night = 0;
    let off = 0;

    for (let d = 1; d <= daysInM; d++) {
      const sh = effShift(bId, state.y, state.m, d);
      if (sh.h > 0) {
        shifts += 1;
        hours += sh.h;
        night += sh.nh;
      } else {
        off += 1;
      }
    }

    const norm = getMonthNorm35(state.y, state.m);
    const diff = Math.round((hours - norm) * 10) / 10;
    const diffSign = diff > 0 ? `+${diff}` : `${diff}`;

    $('normBadge').textContent = `Норма: ${norm} ч (${diffSign} ч)`;
    $('stShifts').textContent = String(shifts);
    $('stHours').textContent = fmtHours(hours);
    $('stNight').textContent = fmtHours(night);
    $('stOff').textContent = String(off);
  }

  function renderSwaps() {
    const card = $('swapCard');
    const list = $('swapList');
    if (state.viewB === 'all' || Number(state.viewB) !== myB) {
      card.hidden = true;
      return;
    }

    const { y, m, d } = state.sel;
    const cands = findSwaps(myB, y, m, d);
    if (!cands.length) {
      card.hidden = true;
      return;
    }

    card.hidden = false;
    list.innerHTML = '';
    const mySh = effShift(myB, y, m, d);

    cands.slice(0, 12).forEach((c) => {
      const item = document.createElement('div');
      item.className = 'swap-item';

      const info = document.createElement('div');
      info.className = 'swap-info';

      const main = document.createElement('div');
      main.className = 'swap-main';
      main.textContent = `Бригада ${c.ob} · отработать ${fmtShort(y, m, c.od)} (${c.oShift.code})`;

      const sub = document.createElement('div');
      sub.className = 'swap-sub';
      sub.textContent = `Коллега выйдет за вас ${fmtShort(y, m, d)} (${mySh.code})`;

      info.appendChild(main);
      info.appendChild(sub);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-btn primary';
      btn.textContent = 'Выбрать';
      btn.addEventListener('click', () => {
        applyPair(y, m, d, c.ob, c.od);
        state.activePanel = null;
        renderAll();
      });

      item.appendChild(info);
      item.appendChild(btn);
      list.appendChild(item);
    });
  }

  function renderMarkPanel() {
    const card = $('markCard');
    if (state.viewB === 'all' || Number(state.viewB) !== myB) {
      card.hidden = true;
      return;
    }
    card.hidden = false;

    const { y, m, d } = state.sel;
    const ds = dStr(y, m, d);
    const mk = marks[ds] || null;
    const base = baseShift(myB, y, m, d);

    $('markTitle').textContent = `Отметка на ${d} ${MONTHS_G[m]}`;

    const pairBanner = $('pairBanner');
    if (mk && mk.pair) {
      pairBanner.hidden = false;
      const pDate = fmtShort(mk.pair.y, mk.pair.m, mk.pair.d);
      $('pairText').textContent = mk.sw === 'off'
        ? `Отгул · за вас Бр. ${mk.pair.b} (отработка ${pDate})`
        : `Отработка за Бр. ${mk.pair.b} (ваш отгул ${pDate})`;
    } else {
      pairBanner.hidden = true;
    }

    const isRangeMode = Boolean(state.rangeStart);
    document.querySelectorAll('#markCard .act-btn').forEach((btn) => {
      const act = btn.dataset.act;
      let active = false;
      if (act === 'range') active = isRangeMode;
      else if (!isRangeMode) {
        if (state.activePanel === act) active = true;
        else if (mk && mk.st === act) active = true;
      }
      btn.classList.toggle('active', active);
    });

    const partPanel = $('partPanel');
    const rangePanel = $('rangePanel');
    const swapPickPanel = $('swapPickPanel');

    partPanel.hidden = isRangeMode || state.activePanel !== 'part';
    rangePanel.hidden = !isRangeMode;
    swapPickPanel.hidden = isRangeMode || state.activePanel !== 'swap';

    if (!partPanel.hidden) {
      const inp = $('partInput');
      if (document.activeElement !== inp) {
        inp.value = (mk && mk.st === 'part') ? String(mk.h) : '';
      }
    }

    if (!rangePanel.hidden && state.rangeStart) {
      const rs = state.rangeStart;
      if (rs.endY !== undefined) {
        $('rangeBadge').textContent = `Период: ${fmtShort(rs.y, rs.m, rs.d)} – ${fmtShort(rs.endY, rs.endM, rs.endD)}`;
        $('rangeHint').textContent = 'Теперь нажмите «Отпуск» или «Больничн.», чтобы заполнить весь выбранный период.';
      } else {
        $('rangeBadge').textContent = `Начало: ${fmtShort(rs.y, rs.m, rs.d)} · выберите конец`;
        $('rangeHint').textContent = 'Нажмите на конечную дату в календаре, затем выберите «Отпуск» или «Больничн.».';
      }
    }

    if (!swapPickPanel.hidden) {
      const curSw = (mk && mk.st === 'swap') ? mk.sw : null;
      document.querySelectorAll('#swapPickPanel .chip-btn').forEach((chip) => {
        chip.classList.toggle('active', chip.dataset.sw === curSw);
      });
      const checkT = curSw || base.t;
      const ok16 = checkT === 'off' ? true : hasRest16(myB, y, m, d, checkT);
      $('restWarn').hidden = ok16;
    }

    const noteInp = $('noteInp');
    if (document.activeElement !== noteInp) {
      noteInp.value = (mk && mk.note) ? mk.note : '';
    }
  }

  function renderRoster() {
    const { y, m, d } = state.sel;
    $('rosterTitle').textContent = `Расстановка на ${d} ${MONTHS_G[m]}`;
    const list = $('rosterList');
    list.innerHTML = '';

    for (let b = 1; b <= 5; b++) {
      const sh = effShift(b, y, m, d);
      const item = document.createElement('div');
      item.className = `roster-item ${sh.t}`;
      const meTag = b === myB ? ' (Моя)' : '';
      const ds = dStr(y, m, d);
      const noteTxt = (b === myB && marks[ds] && marks[ds].note) ? ` — ${marks[ds].note}` : '';
      item.textContent = `Бр. ${b}${meTag}: ${sh.full}${noteTxt}`;
      list.appendChild(item);
    }
  }

  function renderAll() {
    renderTabs();
    renderCalendars();
    renderStats();
    renderSwaps();
    renderMarkPanel();
    renderRoster();
  }

  function applyRangeMark(stType) {
    const rs = state.rangeStart;
    if (!rs) return;
    const sUtc = Date.UTC(rs.y, rs.m, rs.d);
    const eUtc = rs.endY !== undefined ? Date.UTC(rs.endY, rs.endM, rs.endD) : sUtc;
    const minUtc = Math.min(sUtc, eUtc);
    const maxUtc = Math.max(sUtc, eUtc);

    for (let cur = minUtc; cur <= maxUtc; cur += 86400000) {
      const dt = new Date(cur);
      const yy = dt.getUTCFullYear();
      const mm = dt.getUTCMonth();
      const dd = dt.getUTCDate();
      clearPairIfAny(yy, mm, dd);
      const k = dStr(yy, mm, dd);
      const oldNote = marks[k] && marks[k].note;
      marks[k] = { st: stType };
      if (oldNote) marks[k].note = oldNote;
    }

    saveMarks();
    state.rangeStart = null;
    state.activePanel = null;
    renderAll();
  }

  function toggleStatusMark(stType) {
    if (state.rangeStart) {
      applyRangeMark(stType);
      return;
    }

    const { y, m, d } = state.sel;
    const k = dStr(y, m, d);
    const cur = marks[k];
    const oldNote = cur && cur.note;

    clearPairIfAny(y, m, d);

    if (cur && cur.st === stType) {
      if (oldNote) marks[k] = { note: oldNote };
      else delete marks[k];
    } else {
      marks[k] = { st: stType };
      if (oldNote) marks[k].note = oldNote;
    }

    state.activePanel = null;
    saveMarks();
    renderAll();
  }

  function openYmModal() {
    state.ymYear = state.y;
    renderYmGrid();
    $('ymModal').hidden = false;
  }

  function renderYmGrid() {
    $('ymYear').textContent = String(state.ymYear);
    const grid = $('ymGrid');
    grid.innerHTML = '';
    MONTHS.forEach((name, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ym-btn';
      if (state.ymYear === state.y && idx === state.m) btn.classList.add('active');
      btn.textContent = name.slice(0, 3);
      btn.addEventListener('click', () => {
        state.y = state.ymYear;
        state.m = idx;
        const maxD = new Date(state.y, state.m + 1, 0).getDate();
        state.sel = { y: state.y, m: state.m, d: Math.min(state.sel.d, maxD) };
        $('ymModal').hidden = true;
        renderAll();
      });
      grid.appendChild(btn);
    });
  }

  function openMbModal(isFirstRun) {
    $('mbTitle').textContent = isFirstRun ? 'Добро пожаловать! Выберите вашу бригаду' : 'Выберите вашу бригаду';
    $('mbClose').hidden = Boolean(isFirstRun);
    if (state.palette === 'custom') {
      applyCustomVars();
    }
    renderTabs();
    $('mbModal').hidden = false;
  }

  function isStandaloneMode() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }

  function updateInstallButton() {
    const btn = $('installBtn');
    if (!btn) return;
    btn.hidden = isStandaloneMode();
  }

  function bindEvents() {
    $('themeBtn').addEventListener('click', () => {
      applyTheme(!document.body.classList.contains('dark'));
    });

    $('todayBtn').addEventListener('click', () => {
      const t = new Date();
      state.y = t.getFullYear();
      state.m = t.getMonth();
      state.sel = { y: state.y, m: state.m, d: t.getDate() };
      state.rangeStart = null;
      state.activePanel = null;
      renderAll();
    });

    $('prevM').addEventListener('click', () => slideMonth(-1));
    $('nextM').addEventListener('click', () => slideMonth(1));

    $('monthPickBtn').addEventListener('click', openYmModal);
    $('ymPrevY').addEventListener('click', () => { state.ymYear -= 1; renderYmGrid(); });
    $('ymNextY').addEventListener('click', () => { state.ymYear += 1; renderYmGrid(); });
    $('ymClose').addEventListener('click', () => { $('ymModal').hidden = true; });
    $('ymModal').addEventListener('click', (e) => { if (e.target === $('ymModal')) $('ymModal').hidden = true; });

    $('myBBtn').addEventListener('click', () => openMbModal(false));
    $('mbClose').addEventListener('click', () => { $('mbModal').hidden = true; });
    $('mbModal').addEventListener('click', (e) => {
      if (e.target === $('mbModal') && !$('mbClose').hidden) $('mbModal').hidden = true;
    });

    document.querySelectorAll('#mbGrid .mb-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = Number(btn.dataset.mb);
        const prevMyB = myB;
        setMyBrigade(picked);
        if (state.viewB === prevMyB || state.viewB !== 'all') {
          state.viewB = picked;
        }
        try { localStorage.setItem('sc_b_chosen', '1'); } catch (e) {}
        $('mbModal').hidden = true;
        state.activePanel = null;
        state.rangeStart = null;
        renderAll();
      });
    });

    document.querySelectorAll('#palRow .pal-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyPalette(btn.dataset.pal, true);
      });
    });

    document.querySelectorAll('#customBox input[type="color"]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const ck = inp.dataset.ck;
        if (!ck || !DEFAULT_CUSTOM[ck]) return;
        state.customColors[ck] = inp.value;
        saveCustomColors();
        if (state.palette === 'custom') {
          applyCustomVars();
          syncSystemBarsColor();
        }
      });
    });

    $('customResetBtn').addEventListener('click', () => {
      state.customColors = { ...DEFAULT_CUSTOM };
      saveCustomColors();
      if (state.palette === 'custom') {
        applyCustomVars();
        syncSystemBarsColor();
      }
    });

    document.querySelectorAll('#bTabs .tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.b;
        state.viewB = val === 'all' ? 'all' : Number(val);
        state.activePanel = null;
        state.rangeStart = null;
        renderAll();
      });
    });

    document.querySelectorAll('#markCard .act-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'vac' || act === 'sick') {
          toggleStatusMark(act);
          return;
        }
        if (act === 'range') {
          if (state.rangeStart) {
            state.rangeStart = null;
          } else {
            state.activePanel = null;
            state.rangeStart = { y: state.sel.y, m: state.sel.m, d: state.sel.d };
          }
          renderAll();
          return;
        }
        state.rangeStart = null;
        state.activePanel = state.activePanel === act ? null : act;
        renderAll();
        if (state.activePanel === 'part') {
          setTimeout(() => $('partInput').focus(), 30);
        }
      });
    });

    $('rangeCancelBtn').addEventListener('click', () => {
      state.rangeStart = null;
      renderAll();
    });

    $('partApplyBtn').addEventListener('click', () => {
      const raw = String($('partInput').value || '').replace(',', '.').trim();
      const val = parseFloat(raw);
      if (isNaN(val) || val < 0 || val > 8) return;
      const hClean = Math.round(val * 10) / 10;

      const { y, m, d } = state.sel;
      const k = dStr(y, m, d);
      const oldNote = marks[k] && marks[k].note;
      clearPairIfAny(y, m, d);

      marks[k] = { st: 'part', h: hClean };
      if (oldNote) marks[k].note = oldNote;

      saveMarks();
      state.activePanel = null;
      renderAll();
    });

    $('partInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('partApplyBtn').click();
    });

    document.querySelectorAll('#swapPickPanel .chip-btn').forEach((chip) => {
      chip.addEventListener('click', () => {
        const sw = chip.dataset.sw;
        const { y, m, d } = state.sel;
        const k = dStr(y, m, d);
        const cur = marks[k];
        const oldNote = cur && cur.note;
        clearPairIfAny(y, m, d);

        if (cur && cur.st === 'swap' && !cur.pair && cur.sw === sw) {
          if (oldNote) marks[k] = { note: oldNote };
          else delete marks[k];
        } else {
          marks[k] = { st: 'swap', sw };
          if (oldNote) marks[k].note = oldNote;
        }

        saveMarks();
        renderAll();
      });
    });

    $('unpairBtn').addEventListener('click', () => {
      const { y, m, d } = state.sel;
      const k = dStr(y, m, d);
      const cur = marks[k];
      const oldNote = cur && cur.note;
      clearPairIfAny(y, m, d);
      if (oldNote) marks[k] = { note: oldNote };
      else delete marks[k];
      saveMarks();
      renderAll();
    });

    $('noteInp').addEventListener('input', () => {
      const { y, m, d } = state.sel;
      const k = dStr(y, m, d);
      const txt = $('noteInp').value.trim();
      if (txt) {
        if (!marks[k]) marks[k] = {};
        marks[k].note = txt;
      } else if (marks[k]) {
        delete marks[k].note;
        if (!marks[k].st) delete marks[k];
      }
      saveMarks();
      renderCalendars();
      renderRoster();
    });

    $('clearDayBtn').addEventListener('click', () => {
      const { y, m, d } = state.sel;
      clearPairIfAny(y, m, d);
      delete marks[dStr(y, m, d)];
      saveMarks();
      state.activePanel = null;
      state.rangeStart = null;
      renderAll();
    });

    $('wnClose').addEventListener('click', () => {
      $('wnModal').hidden = true;
      try { localStorage.setItem('sc_wn_ver', APP_VER); } catch (e) {}
    });
    $('wnModal').addEventListener('click', (e) => {
      if (e.target === $('wnModal')) $('wnClose').click();
    });

    $('instClose').addEventListener('click', () => {
      $('instModal').hidden = true;
    });
    $('instModal').addEventListener('click', (e) => {
      if (e.target === $('instModal')) $('instModal').hidden = true;
    });

    updateInstallButton();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      updateInstallButton();
    });

    $('installBtn').addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          deferredPrompt = null;
          $('installBtn').hidden = true;
        }
        return;
      }
      $('instModal').hidden = false;
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      $('installBtn').hidden = true;
      $('instModal').hidden = true;
    });
  }

  function checkStartupModals() {
    let chosen = false;
    let seenVer = '';
    try {
      chosen = localStorage.getItem('sc_b_chosen') === '1' || localStorage.getItem('sc_my_b') !== null;
      seenVer = localStorage.getItem('sc_wn_ver') || '';
    } catch (e) {}

    if (!chosen) {
      openMbModal(true);
      try { localStorage.setItem('sc_wn_ver', APP_VER); } catch (e) {}
    } else if (seenVer !== APP_VER) {
      $('wnModal').hidden = false;
    }
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js?v=' + APP_VER).catch(() => {});
    }
  }

  initTheme();
  initCarousel();
  bindEvents();
  renderAll();
  checkStartupModals();
  registerSW();
})();
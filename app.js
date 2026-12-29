'use strict';

(() => {
  const APP_VER = '6.0';
  const PALETTES = ['default', 'ocean', 'sage', 'contrast', 'amber', 'neon', 'mono'];

  const now = new Date();
  const initialActiveB = getBrigadeAt(now.getFullYear(), now.getMonth(), now.getDate());
  const state = {
    viewB: initialActiveB,
    y: now.getFullYear(),
    m: now.getMonth(),
    sel: { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() },
    ymYear: now.getFullYear(),
    rangeStart: null,
    activePanel: null,
    isAnimating: false,
    palette: 'default'
  };

  let deferredPrompt = null;

  const $ = (id) => document.getElementById(id);

  function addMonths(y, m, delta) {
    const dt = new Date(y, m + delta, 1);
    return { y: dt.getFullYear(), m: dt.getMonth() };
  }

  function initTheme() {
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

  function getMetaBgColor() {
    const bg = getComputedStyle(document.body).getPropertyValue('--bg').trim();
    if (bg) return bg;
    return document.body.classList.contains('dark') ? '#0f1419' : '#f4f6f8';
  }

  function applyTheme(dark) {
    document.body.classList.toggle('dark', dark);
    const btn = $('themeBtn');
    if (btn) btn.textContent = dark ? '☀' : '☾';
    try { localStorage.setItem('sc_theme', dark ? 'dark' : 'light'); } catch (e) {}
    const meta = $('metaTheme');
    if (meta) meta.setAttribute('content', getMetaBgColor());
  }

  function applyPalette(pal, persist = true) {
    const chosen = PALETTES.includes(pal) ? pal : 'default';
    state.palette = chosen;
    if (chosen === 'default') {
      document.body.removeAttribute('data-palette');
    } else {
      document.body.setAttribute('data-palette', chosen);
    }
    document.querySelectorAll('#palRow .pal-opt').forEach((btn) => {
      const active = btn.dataset.pal === chosen;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    if (persist) {
      try { localStorage.setItem('sc_palette', chosen); } catch (e) {}
    }
    const meta = $('metaTheme');
    if (meta) meta.setAttribute('content', getMetaBgColor());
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
    const prevActiveB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
    const next = addMonths(state.y, state.m, delta);
    state.y = next.y;
    state.m = next.m;
    const maxD = new Date(state.y, state.m + 1, 0).getDate();
    state.sel = { y: state.y, m: state.m, d: Math.min(state.sel.d, maxD) };
    if (state.viewB !== 'all' && Number(state.viewB) === prevActiveB) {
      state.viewB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
    }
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
      const trOnDay = getTransferOn(y, m, d);
      const activeDayB = getBrigadeAt(y, m, d);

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
        const trNote = trOnDay ? ` · Перевод → Бр.${trOnDay.b}` : '';
        cell.title = (hol ? `${hol} · ${sh.full}` : sh.full) + trNote;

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
        } else if (bId === activeDayB && mk && mk.note) {
          const nd = document.createElement('span');
          nd.className = 'c-note-dot';
          top.appendChild(nd);
        }

        cell.appendChild(top);

        const code = document.createElement('div');
        code.className = 'c-code';
        code.textContent = sh.code;
        cell.appendChild(code);

        if (trOnDay && (bId === trOnDay.b || bId === getPrevBrigadeBefore(y, m, d))) {
          const lbl = document.createElement('div');
          lbl.className = 'c-lbl tr-tag';
          lbl.textContent = `→ Бр.${trOnDay.b}`;
          cell.appendChild(lbl);
        } else if (sh.lbl) {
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

    const prevActiveB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
    const nextActiveB = getBrigadeAt(y, m, d);
    state.sel = { y, m, d };
    if (y !== state.y || m !== state.m) {
      state.y = y;
      state.m = m;
    }
    if (state.viewB !== 'all' && Number(state.viewB) === prevActiveB && nextActiveB !== prevActiveB) {
      state.viewB = nextActiveB;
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
    const activeSelB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
    $('myBBtn').textContent = `Моя: Бр. ${activeSelB} ▾`;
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
    const activeSelB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
    const isPersonalView = state.viewB === 'all' || Number(state.viewB) === activeSelB;
    const bId = state.viewB === 'all' ? activeSelB : Number(state.viewB);

    const daysInM = new Date(state.y, state.m + 1, 0).getDate();
    let shifts = 0;
    let hours = 0;
    let night = 0;
    let off = 0;
    const brigadesInMonth = new Set();

    for (let d = 1; d <= daysInM; d++) {
      let sh;
      if (isPersonalView) {
        brigadesInMonth.add(getBrigadeAt(state.y, state.m, d));
        sh = effShift('personal', state.y, state.m, d);
      } else {
        sh = effShift(bId, state.y, state.m, d);
      }
      if (sh.h > 0) {
        shifts += 1;
        hours += sh.h;
        night += sh.nh;
      } else {
        off += 1;
      }
    }

    if (isPersonalView && brigadesInMonth.size > 1) {
      const bList = Array.from(brigadesInMonth).join('→');
      $('statsTitle').textContent = `Итоги за ${MONTHS_L[state.m]} (Бр. ${bList})`;
    } else {
      $('statsTitle').textContent = `Итоги за ${MONTHS_L[state.m]} (Бр. ${bId})`;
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
    const activeSelB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
    if (state.viewB === 'all' || Number(state.viewB) !== activeSelB) {
      card.hidden = true;
      return;
    }

    const { y, m, d } = state.sel;
    const cands = findSwaps(activeSelB, y, m, d);
    if (!cands.length) {
      card.hidden = true;
      return;
    }

    card.hidden = false;
    list.innerHTML = '';
    const mySh = effShift('personal', y, m, d);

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
    const { y, m, d } = state.sel;
    const activeSelB = getBrigadeAt(y, m, d);
    const prevSelB = getPrevBrigadeBefore(y, m, d);
    const trOnDay = getTransferOn(y, m, d);

    const isAllowedTab = state.viewB !== 'all' &&
      (Number(state.viewB) === activeSelB || (trOnDay && Number(state.viewB) === prevSelB));

    if (!isAllowedTab) {
      card.hidden = true;
      return;
    }
    card.hidden = false;

    const ds = dStr(y, m, d);
    const mk = marks[ds] || null;
    const base = baseShift(activeSelB, y, m, d);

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

    const trWarnBanner = $('transferRestWarn');
    if (trOnDay) {
      const check = checkTransferRest(y, m, d, trOnDay.b);
      if (!check.ok && check.restHours !== null) {
        trWarnBanner.hidden = false;
        const hFmt = Number.isInteger(check.restHours) ? String(check.restHours) : check.restHours.toFixed(1);
        trWarnBanner.textContent = `Внимание: при переводе Бр. ${check.oldB} → Бр. ${check.newB} отдых на стыке смен составляет ${hFmt} ч (меньше 16 ч)!`;
      } else {
        trWarnBanner.hidden = true;
      }
    } else {
      trWarnBanner.hidden = true;
    }

    const isRangeMode = Boolean(state.rangeStart);
    const trBtn = $('transferActBtn');
    if (trBtn) {
      trBtn.textContent = trOnDay ? `Перевод → Бр.${trOnDay.b}` : 'Перевод';
      trBtn.classList.toggle('tr-active', Boolean(trOnDay));
    }

    document.querySelectorAll('#markCard .act-btn').forEach((btn) => {
      const act = btn.dataset.act;
      let active = false;
      if (act === 'range') active = isRangeMode;
      else if (!isRangeMode) {
        if (state.activePanel === act) active = true;
        else if (act !== 'transfer' && mk && mk.st === act) active = true;
      }
      btn.classList.toggle('active', active);
    });

    const partPanel = $('partPanel');
    const rangePanel = $('rangePanel');
    const swapPickPanel = $('swapPickPanel');
    const transferPanel = $('transferPanel');

    partPanel.hidden = isRangeMode || state.activePanel !== 'part';
    rangePanel.hidden = !isRangeMode;
    swapPickPanel.hidden = isRangeMode || state.activePanel !== 'swap';
    transferPanel.hidden = isRangeMode || state.activePanel !== 'transfer';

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
      const ok16 = checkT === 'off' ? true : hasRest16('personal', y, m, d, checkT);
      $('restWarn').hidden = ok16;
    }

    if (!transferPanel.hidden) {
      const currentBefore = getPrevBrigadeBefore(y, m, d);
      $('transferPanelLbl').textContent = trOnDay
        ? `Действует перевод в Бр. ${trOnDay.b} с ${d} ${MONTHS_G[m]} (была Бр. ${currentBefore}):`
        : `Перевести из Бр. ${currentBefore} в другую бригаду с ${d} ${MONTHS_G[m]}:`;

      document.querySelectorAll('#transferGrid .chip-btn').forEach((chip) => {
        const tb = Number(chip.dataset.tb);
        chip.classList.toggle('active', Boolean(trOnDay && trOnDay.b === tb));
        chip.disabled = !trOnDay && tb === currentBefore;
      });

      const cancelTrBtn = $('cancelTransferBtn');
      cancelTrBtn.hidden = !trOnDay;
      if (trOnDay) {
        cancelTrBtn.textContent = `Отменить перевод (→ Бр. ${trOnDay.b})`;
      }
    }

    const noteInp = $('noteInp');
    if (document.activeElement !== noteInp) {
      noteInp.value = (mk && mk.note) ? mk.note : '';
    }
  }

  function renderRoster() {
    const { y, m, d } = state.sel;
    const activeSelB = getBrigadeAt(y, m, d);
    const trOnDay = getTransferOn(y, m, d);
    $('rosterTitle').textContent = `Расстановка на ${d} ${MONTHS_G[m]}`;
    const list = $('rosterList');
    list.innerHTML = '';

    for (let b = 1; b <= 5; b++) {
      const sh = effShift(b, y, m, d);
      const item = document.createElement('div');
      item.className = `roster-item ${sh.t}`;
      const meTag = b === activeSelB ? (trOnDay ? ` (Моя · перевод с ${fmtShort(y, m, d)})` : ' (Моя)') : '';
      const ds = dStr(y, m, d);
      const noteTxt = (b === activeSelB && marks[ds] && marks[ds].note) ? ` — ${marks[ds].note}` : '';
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
        const prevActiveB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
        state.y = state.ymYear;
        state.m = idx;
        const maxD = new Date(state.y, state.m + 1, 0).getDate();
        state.sel = { y: state.y, m: state.m, d: Math.min(state.sel.d, maxD) };
        if (state.viewB !== 'all' && Number(state.viewB) === prevActiveB) {
          state.viewB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
        }
        $('ymModal').hidden = true;
        renderAll();
      });
      grid.appendChild(btn);
    });
  }

  function openMbModal(isFirstRun) {
    $('mbTitle').textContent = isFirstRun ? 'Добро пожаловать! Выберите вашу бригаду' : 'Настройки и бригада';
    $('mbClose').hidden = Boolean(isFirstRun);
    const msgEl = $('backupMsg');
    if (msgEl) msgEl.hidden = true;
    renderTabs();
    $('mbModal').hidden = false;
  }

  function showBackupMsg(text, isError) {
    const msgEl = $('backupMsg');
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.classList.toggle('err', Boolean(isError));
    msgEl.hidden = false;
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
      state.viewB = getBrigadeAt(state.y, state.m, state.sel.d);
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
        const prevActiveB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
        setMyBrigade(picked);
        const newActiveB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
        if (state.viewB === prevActiveB || state.viewB !== 'all') {
          state.viewB = newActiveB;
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

    $('exportJsonBtn').addEventListener('click', () => {
      try {
        const data = exportBackupData();
        const jsonStr = JSON.stringify(data, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const t = new Date();
        const fname = `grafic-5b-backup-${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}.json`;
        const a = document.createElement('a');
        a.href = url;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showBackupMsg('Резервная копия успешно сохранена в файл.', false);
      } catch (err) {
        showBackupMsg('Не удалось создать резервную копию.', true);
      }
    });

    $('importJsonBtn').addEventListener('click', () => {
      const inp = $('importJsonInput');
      if (inp) {
        inp.value = '';
        inp.click();
      }
    });

    $('importJsonInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          const restored = importBackupData(parsed);
          if (restored.theme) applyTheme(restored.theme === 'dark');
          if (restored.palette) applyPalette(restored.palette, true);
          state.viewB = getBrigadeAt(state.sel.y, state.sel.m, state.sel.d);
          state.activePanel = null;
          state.rangeStart = null;
          renderAll();
          showBackupMsg('Данные успешно восстановлены из файла.', false);
        } catch (err) {
          showBackupMsg(err && err.message ? err.message : 'Ошибка чтения JSON-файла.', true);
        }
      };
      reader.onerror = () => {
        showBackupMsg('Не удалось прочитать выбранный файл.', true);
      };
      reader.readAsText(file);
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

    document.querySelectorAll('#transferGrid .chip-btn').forEach((chip) => {
      chip.addEventListener('click', () => {
        const targetB = Number(chip.dataset.tb);
        const { y, m, d } = state.sel;
        const prevB = getPrevBrigadeBefore(y, m, d);
        if (targetB === prevB) {
          removeTransfer(y, m, d);
        } else {
          setTransfer(y, m, d, targetB);
        }
        state.viewB = getBrigadeAt(y, m, d);
        renderAll();
      });
    });

    $('cancelTransferBtn').addEventListener('click', () => {
      const { y, m, d } = state.sel;
      removeTransfer(y, m, d);
      state.viewB = getBrigadeAt(y, m, d);
      state.activePanel = null;
      renderAll();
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
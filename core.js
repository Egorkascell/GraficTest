(function (global) {
  'use strict';

  const APP_VERSION = '5.6';
  const STORAGE_KEY = 'grafic_test_v56_state';

  // 10-дневный базовый цикл смен:
  // 'OFF' - выходной, 'D' - 8 (день 08:00-16:00), 'N' - 0 (ночь 00:00-08:00), 'V' - 16 (вечер 16:00-00:00)
  const BASE_CYCLE = ['OFF', 'D', 'D', 'OFF', 'N', 'N', 'OFF', 'OFF', 'V', 'V'];

  // Опорная дата: 1 января 2027 года, позиция цикла 2 (индекс 1 -> смена 'D' / 8 для Бригады 1)
  const ANCHOR_UTC_MS = Date.UTC(2027, 0, 1);
  const ANCHOR_INDEX = 1;

  // Сдвиги бригад 1..5
  const BRIGADE_OFFSETS = {
    1: 0,
    2: 4,
    3: 6,
    4: 2,
    5: 8
  };

  // Хронологический порядок смен внутри суток: Ночь (00) -> День (08) -> Вечер (16)
  const CHRONO_ORDER = ['N', 'D', 'V'];

  const SHIFT_META = {
    N: {
      code: 'N',
      short: 'Н',
      num: '0',
      label: 'Ночь (00:00–08:00)',
      hours: 8
    },
    D: {
      code: 'D',
      short: 'Д',
      num: '8',
      label: 'День (08:00–16:00)',
      hours: 8
    },
    V: {
      code: 'V',
      short: 'В',
      num: '16',
      label: 'Вечер (16:00–00:00)',
      hours: 8
    },
    OFF: {
      code: 'OFF',
      short: 'Вх',
      num: 'В',
      label: 'Выходной',
      hours: 0
    }
  };

  const MONTHS_RU = [
    'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
    'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'
  ];

  const MONTHS_GEN_RU = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  const WEEKDAYS_SHORT_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const WEEKDAYS_FULL_RU = [
    'воскресенье', 'понедельник', 'вторник', 'среда',
    'четверг', 'пятница', 'суббота'
  ];

  function toDateKey(year, monthIndex, day) {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
  }

  function parseDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return { year: y, monthIndex: m - 1, day: d };
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function diffDaysFromAnchor(year, monthIndex, day) {
    const targetMs = Date.UTC(year, monthIndex, day);
    return Math.round((targetMs - ANCHOR_UTC_MS) / 86400000);
  }

  function getBaseShift(brigade, year, monthIndex, day) {
    const offset = BRIGADE_OFFSETS[brigade] ?? 0;
    const daysDiff = diffDaysFromAnchor(year, monthIndex, day);
    const idx = mod(ANCHOR_INDEX + daysDiff + offset, BASE_CYCLE.length);
    return BASE_CYCLE[idx];
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          brigade: 1,
          view: 'brigade',
          overrides: {}
        };
      }
      const parsed = JSON.parse(raw);
      return {
        brigade: [1, 2, 3, 4, 5].includes(parsed.brigade) ? parsed.brigade : 1,
        view: parsed.view === 'all' ? 'all' : 'brigade',
        overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {}
      };
    } catch (e) {
      return {
        brigade: 1,
        view: 'brigade',
        overrides: {}
      };
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore storage errors
    }
  }

  function getEffectiveShift(state, brigade, year, monthIndex, day) {
    const key = toDateKey(year, monthIndex, day);
    const dayOverrides = state.overrides[key];
    if (dayOverrides && Object.prototype.hasOwnProperty.call(dayOverrides, brigade)) {
      return dayOverrides[brigade];
    }
    return getBaseShift(brigade, year, monthIndex, day);
  }

  function setShiftOverride(state, brigade, dateKey, newShift) {
    const { year, monthIndex, day } = parseDateKey(dateKey);
    const base = getBaseShift(brigade, year, monthIndex, day);
    if (!state.overrides[dateKey]) {
      state.overrides[dateKey] = {};
    }
    if (newShift === base) {
      delete state.overrides[dateKey][brigade];
      if (Object.keys(state.overrides[dateKey]).length === 0) {
        delete state.overrides[dateKey];
      }
    } else {
      state.overrides[dateKey][brigade] = newShift;
    }
    saveState(state);
  }

  // Возвращает распределение всех 5 бригад на дату в хронологическом порядке: Н -> Д -> В + Вых
  function getDayAllBrigades(state, year, monthIndex, day) {
    const byShift = {
      N: [],
      D: [],
      V: [],
      OFF: []
    };

    for (let b = 1; b <= 5; b += 1) {
      const code = getEffectiveShift(state, b, year, monthIndex, day);
      if (byShift[code]) {
        byShift[code].push(b);
      } else {
        byShift.OFF.push(b);
      }
    }

    return {
      chronological: CHRONO_ORDER.map((code) => ({
        code,
        meta: SHIFT_META[code],
        brigades: byShift[code]
      })),
      N: byShift.N,
      D: byShift.D,
      V: byShift.V,
      OFF: byShift.OFF
    };
  }

  function getMonthStats(state, brigade, year, monthIndex) {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    let totalHours = 0;
    let shiftsCount = 0;
    let nightCount = 0;
    let offCount = 0;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const code = getEffectiveShift(state, brigade, year, monthIndex, day);
      const meta = SHIFT_META[code] || SHIFT_META.OFF;
      totalHours += meta.hours;
      if (code === 'OFF') {
        offCount += 1;
      } else {
        shiftsCount += 1;
        if (code === 'N') nightCount += 1;
      }
    }

    return {
      totalHours,
      shiftsCount,
      nightCount,
      offCount
    };
  }

  global.GraficCore = {
    APP_VERSION,
    BASE_CYCLE,
    BRIGADE_OFFSETS,
    CHRONO_ORDER,
    SHIFT_META,
    MONTHS_RU,
    MONTHS_GEN_RU,
    WEEKDAYS_SHORT_RU,
    WEEKDAYS_FULL_RU,
    toDateKey,
    parseDateKey,
    getBaseShift,
    loadState,
    saveState,
    getEffectiveShift,
    setShiftOverride,
    getDayAllBrigades,
    getMonthStats
  };
})(window);

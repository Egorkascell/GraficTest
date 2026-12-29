const OFFSETS = {1: 0, 2: 4, 3: 6, 4: 2, 5: 8};
const CYCLE = [
  {t: 'off', code: 'Вых', lbl: '', full: 'Выходной (после 16–24)', h: 0, nh: 0},
  {t: 'day', code: '08–16', lbl: 'День 1', full: '08:00–16:00 (1-й день)', h: 8, nh: 0},
  {t: 'day', code: '08–16', lbl: 'День 2', full: '08:00–16:00 (2-й день)', h: 8, nh: 0},
  {t: 'off', code: 'Вых', lbl: '', full: 'Выходной (после 08–16, перед ночью)', h: 0, nh: 0},
  {t: 'night', code: '00–08', lbl: 'Ночь 1', full: '00:00–08:00 (1-я ночь)', h: 8, nh: 8},
  {t: 'night', code: '00–08', lbl: 'Ночь 2', full: '00:00–08:00 (2-я ночь)', h: 8, nh: 8},
  {t: 'off', code: 'Вых', lbl: '', full: 'Выходной (1-й после ночи)', h: 0, nh: 0},
  {t: 'off', code: 'Вых', lbl: '', full: 'Выходной (2-й после ночи)', h: 0, nh: 0},
  {t: 'eve', code: '16–24', lbl: 'Вечер 1', full: '16:00–24:00 (1-й вечер)', h: 8, nh: 2},
  {t: 'eve', code: '16–24', lbl: 'Вечер 2', full: '16:00–24:00 (2-й вечер)', h: 8, nh: 2}
];

const SWAPS = {
  day: {t: 'day', code: '08–16', lbl: 'Подм. день', full: '08:00–16:00 (Подмена)', h: 8, nh: 0},
  eve: {t: 'eve', code: '16–24', lbl: 'Подм. веч.', full: '16:00–24:00 (Подмена)', h: 8, nh: 2},
  night: {t: 'night', code: '00–08', lbl: 'Подм. ночь', full: '00:00–08:00 (Подмена)', h: 8, nh: 8},
  off: {t: 'off', code: 'Вых', lbl: 'Отгул', full: 'Выходной (Подмена)', h: 0, nh: 0}
};

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_L = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MONTHS_G = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const BASE_UTC = Date.UTC(2027, 0, 1);

function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function dStr(y, m, d) { return `${y}-${pad2(m + 1)}-${pad2(d)}`; }
function fmtShort(y, m, d) { return `${pad2(d)}.${pad2(m + 1)}`; }

function parseDStr(ds) {
  const parts = String(ds || '').split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return { y, m, d };
}

let myB = 2;
try {
  const sb = parseInt(localStorage.getItem('sc_my_b') || localStorage.getItem('sc_b') || '2', 10);
  if (sb >= 1 && sb <= 5) myB = sb;
} catch (e) {}

let transfers = [];
try {
  const rawTr = JSON.parse(localStorage.getItem('sc_transfers_v6') || '[]');
  if (Array.isArray(rawTr)) {
    transfers = rawTr
      .filter((t) => t && typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Number(t.b) >= 1 && Number(t.b) <= 5)
      .map((t) => ({ date: t.date, b: Number(t.b) }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
} catch (e) {}

function saveTransfers() {
  transfers.sort((a, b) => a.date.localeCompare(b.date));
  try { localStorage.setItem('sc_transfers_v6', JSON.stringify(transfers)); } catch (e) {}
}

function getBrigadeAt(y, m, d) {
  const ds = dStr(y, m, d);
  let cur = myB;
  for (let i = 0; i < transfers.length; i++) {
    if (transfers[i].date <= ds) {
      cur = transfers[i].b;
    } else {
      break;
    }
  }
  return cur;
}

function getTransferOn(y, m, d) {
  const ds = dStr(y, m, d);
  return transfers.find((t) => t.date === ds) || null;
}

function getPrevBrigadeBefore(y, m, d) {
  const ds = dStr(y, m, d);
  let cur = myB;
  for (let i = 0; i < transfers.length; i++) {
    if (transfers[i].date < ds) {
      cur = transfers[i].b;
    } else {
      break;
    }
  }
  return cur;
}

function setTransfer(y, m, d, targetB) {
  const bNum = Number(targetB);
  if (!(bNum >= 1 && bNum <= 5)) return;
  const ds = dStr(y, m, d);
  const idx = transfers.findIndex((t) => t.date === ds);
  if (idx >= 0) {
    transfers[idx].b = bNum;
  } else {
    transfers.push({ date: ds, b: bNum });
  }
  saveTransfers();
}

function removeTransfer(y, m, d) {
  const ds = dStr(y, m, d);
  const prevLen = transfers.length;
  transfers = transfers.filter((t) => t.date !== ds);
  if (transfers.length !== prevLen) {
    saveTransfers();
    return true;
  }
  return false;
}

let marks = {};
try {
  const raw = JSON.parse(localStorage.getItem('sc_marks_v4') || 'null');
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    marks = raw;
  }
  const old = JSON.parse(localStorage.getItem('sc_marks') || '{}');
  if (old && typeof old === 'object') {
    let changed = false;
    Object.keys(old).forEach((k) => {
      const parts = k.split(':');
      if (parts.length === 2) {
        const bId = parseInt(parts[0], 10);
        const datePart = parts[1];
        if (!marks[datePart] && (bId === myB || !raw)) {
          marks[datePart] = old[k];
          changed = true;
        }
      }
    });
    if (changed) localStorage.setItem('sc_marks_v4', JSON.stringify(marks));
  }
} catch (e) {}

function saveMarks() {
  try { localStorage.setItem('sc_marks_v4', JSON.stringify(marks)); } catch (e) {}
}

function setMyBrigade(newB) {
  myB = newB;
  try { localStorage.setItem('sc_my_b', String(myB)); } catch (e) {}
}

function baseShift(b, y, m, d) {
  const diff = Math.round((Date.UTC(y, m, d) - BASE_UTC) / 86400000);
  const idx = (((1 + OFFSETS[b] + diff) % 10) + 10) % 10;
  return CYCLE[idx];
}

function effShiftForBrigade(b, y, m, d, applyPersonalMarks) {
  const base = baseShift(b, y, m, d);
  const mk = applyPersonalMarks ? marks[dStr(y, m, d)] : null;
  if (!mk) return {...base, cust: false, mk: null};
  if (mk.st === 'vac') return {t: 'vac', code: 'Отп', lbl: 'Отпуск', full: 'Отпуск', h: 0, nh: 0, cust: true, mk};
  if (mk.st === 'sick') return {t: 'sick', code: 'Бол', lbl: 'Больничн.', full: 'Больничный', h: 0, nh: 0, cust: true, mk};
  if (mk.st === 'part') {
    const hVal = Math.max(0, Math.min(8, Number(mk.h) || 0));
    const ratio = base.h > 0 ? (hVal / base.h) : 0;
    const nhVal = Math.round(base.nh * ratio * 10) / 10;
    const hFmt = Number.isInteger(hVal) ? String(hVal) : hVal.toFixed(1);
    return {
      t: base.t,
      code: base.code,
      lbl: `Ув. ${hFmt}ч`,
      full: `${base.full} · Увольнит. (${hFmt} ч)`,
      h: hVal,
      nh: nhVal,
      cust: true,
      mk
    };
  }
  if (mk.st === 'swap' && SWAPS[mk.sw]) {
    const sw = SWAPS[mk.sw];
    const lbl = mk.pair ? `За Бр.${mk.pair.b} (${fmtShort(mk.pair.y, mk.pair.m, mk.pair.d)})` : sw.lbl;
    return {...sw, lbl, cust: true, mk};
  }
  return {...base, cust: false, mk};
}

function effShift(b, y, m, d) {
  if (b === 'personal') {
    const activeB = getBrigadeAt(y, m, d);
    return effShiftForBrigade(activeB, y, m, d, true);
  }
  const activeToday = getBrigadeAt(y, m, d);
  const isMyActiveDay = Number(b) === activeToday;
  return effShiftForBrigade(Number(b), y, m, d, isMyActiveDay);
}

function getHoliday(y, m, d) {
  const k = `${m + 1}-${d}`;
  const fix = {
    '1-1': 'Новый год',
    '1-2': 'Новый год',
    '1-7': 'Рождество Христово',
    '2-9': 'День рождения завода',
    '3-8': 'День женщин',
    '5-1': 'Праздник труда',
    '5-9': 'День Победы',
    '7-3': 'День Независимости РБ',
    '11-7': 'День Октябрьской революции',
    '12-25': 'Рождество Христово'
  };
  if (fix[k]) return fix[k];
  if (m === 8 && new Date(y, m, d).getDay() === 0 && d <= 7) return 'День нефтепереработчика';
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30;
  const i = Math.floor(c / 4), kk = c % 4, l = (32 + 2 * e + 2 * i - h - kk) % 7;
  const mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * mm + 114) / 31), dy = ((h + l - 7 * mm + 114) % 31) + 1;
  const rad = new Date(y, mo - 1, dy + 13 + 9);
  if (rad.getFullYear() === y && rad.getMonth() === m && rad.getDate() === d) return 'Радуница';
  return null;
}

function isStateHoliday(y, m, d) {
  const k = `${m + 1}-${d}`;
  if (k === '2-9') return false;
  if (m === 8 && new Date(y, m, d).getDay() === 0 && d <= 7) return false;
  return Boolean(getHoliday(y, m, d));
}

function getMonthNorm35(y, m) {
  const daysInM = new Date(y, m + 1, 0).getDate();
  let norm = 0;
  for (let d = 1; d <= daysInM; d++) {
    const dt = new Date(Date.UTC(y, m, d));
    const dow = dt.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (isStateHoliday(y, m, d)) continue;
    const nextDt = new Date(Date.UTC(y, m, d + 1));
    const isPreHol = isStateHoliday(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), nextDt.getUTCDate());
    norm += isPreHol ? 6 : 7;
  }
  return norm;
}

function getVacCountdown() {
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = 0; i <= 60; i++) {
    const dt = new Date(todayUtc + i * 86400000);
    const k = dStr(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
    const isVac = marks[k] && marks[k].st === 'vac';
    if (i === 0 && isVac) {
      let end = 0;
      for (let j = 1; j <= 45; j++) {
        const dt2 = new Date(todayUtc + j * 86400000);
        const k2 = dStr(dt2.getUTCFullYear(), dt2.getUTCMonth(), dt2.getUTCDate());
        if (marks[k2] && marks[k2].st === 'vac') end = j; else break;
      }
      return `Сейчас отпуск (осталось ${end + 1} дн.)`;
    }
    if (i > 0 && isVac) return `До отпуска: ${i} дн.`;
  }
  return '';
}

function shiftRange(y, m, d, t) {
  const base = Date.UTC(y, m, d);
  if (t === 'day') return [base + 8 * 3600000, base + 16 * 3600000];
  if (t === 'eve') return [base + 16 * 3600000, base + 24 * 3600000];
  if (t === 'night') return [base, base + 8 * 3600000];
  return null;
}

function hasRest16(b, y, m, d, candT, overrideDateStr, overrideT) {
  const curR = shiftRange(y, m, d, candT);
  if (!curR) return true;
  const getS = (dt) => {
    const yy = dt.getUTCFullYear(), mm = dt.getUTCMonth(), dd = dt.getUTCDate();
    if (overrideDateStr && dStr(yy, mm, dd) === overrideDateStr) return overrideT;
    if (b === 'personal') return effShift('personal', yy, mm, dd).t;
    return effShift(b, yy, mm, dd).t;
  };
  const prevD = new Date(Date.UTC(y, m, d - 1));
  const prevR = shiftRange(prevD.getUTCFullYear(), prevD.getUTCMonth(), prevD.getUTCDate(), getS(prevD));
  if (prevR && (curR[0] - prevR[1]) < 16 * 3600000) return false;
  const nextD = new Date(Date.UTC(y, m, d + 1));
  const nextR = shiftRange(nextD.getUTCFullYear(), nextD.getUTCMonth(), nextD.getUTCDate(), getS(nextD));
  if (nextR && (nextR[0] - curR[1]) < 16 * 3600000) return false;
  return true;
}

function checkTransferRest(y, m, d, newB) {
  const startUtc = Date.UTC(y, m, d);
  const oldB = getPrevBrigadeBefore(y, m, d);

  let prevEnd = null;
  let prevInfo = null;
  for (let i = 1; i <= 10; i++) {
    const dt = new Date(startUtc - i * 86400000);
    const yy = dt.getUTCFullYear(), mm = dt.getUTCMonth(), dd = dt.getUTCDate();
    const bOnDay = getBrigadeAt(yy, mm, dd);
    const sh = effShiftForBrigade(bOnDay, yy, mm, dd, true);
    const rng = shiftRange(yy, mm, dd, sh.t);
    if (rng && sh.h > 0) {
      prevEnd = rng[1];
      prevInfo = { y: yy, m: mm, d: dd, b: bOnDay, code: sh.code };
      break;
    }
  }

  let nextStart = null;
  let nextInfo = null;
  for (let i = 0; i <= 10; i++) {
    const dt = new Date(startUtc + i * 86400000);
    const yy = dt.getUTCFullYear(), mm = dt.getUTCMonth(), dd = dt.getUTCDate();
    const sh = effShiftForBrigade(Number(newB), yy, mm, dd, true);
    const rng = shiftRange(yy, mm, dd, sh.t);
    if (rng && sh.h > 0) {
      nextStart = rng[0];
      nextInfo = { y: yy, m: mm, d: dd, b: Number(newB), code: sh.code };
      break;
    }
  }

  if (prevEnd === null || nextStart === null) {
    return { ok: true, restHours: null, oldB, newB: Number(newB) };
  }

  const restHours = Math.round(((nextStart - prevEnd) / 3600000) * 10) / 10;
  return {
    ok: restHours >= 16,
    restHours,
    oldB,
    newB: Number(newB),
    prevInfo,
    nextInfo
  };
}

function findSwaps(b, y, m, d) {
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = Date.UTC(y, m, d);
  if (targetUtc < todayUtc) return [];

  const activeB = getBrigadeAt(y, m, d);
  if (Number(b) !== activeB) return [];

  const myS = effShift('personal', y, m, d);
  if (myS.h === 0 || (myS.mk && (myS.mk.pair || myS.mk.st === 'part'))) return [];
  const res = [];
  const daysInM = new Date(y, m + 1, 0).getDate();
  const targetStr = dStr(y, m, d);

  for (let od = 1; od <= daysInM; od++) {
    if (od === d) continue;
    const odUtc = Date.UTC(y, m, od);
    if (odUtc < todayUtc) continue;
    const activeOdB = getBrigadeAt(y, m, od);
    if (activeOdB !== activeB) continue;
    if (effShift('personal', y, m, od).h !== 0) continue;
    const odStr = dStr(y, m, od);

    for (let ob = 1; ob <= 5; ob++) {
      if (ob === activeB) continue;
      if (baseShift(ob, y, m, d).h !== 0) continue;
      const oS = baseShift(ob, y, m, od);
      if (oS.h === 0) continue;

      const myOk = hasRest16('personal', y, m, od, oS.t, targetStr, 'off');
      const colOk = hasRest16(ob, y, m, d, myS.t, odStr, 'off');
      if (myOk && colOk) {
        res.push({ob, od, oShift: oS, dist: Math.abs(od - d)});
      }
    }
  }
  res.sort((a, b) => a.dist - b.dist || a.od - b.od || a.ob - b.ob);
  return res;
}

function clearPairIfAny(y, m, d) {
  const k = dStr(y, m, d);
  const mk = marks[k];
  if (!mk || !mk.pair) return;
  const pk = dStr(mk.pair.y, mk.pair.m, mk.pair.d);
  const pmk = marks[pk];
  if (pmk && pmk.pair && pmk.pair.y === y && pmk.pair.m === m && pmk.pair.d === d) {
    if (pmk.note) marks[pk] = {note: pmk.note};
    else delete marks[pk];
  }
}

function applyPair(y, m, d, ob, od) {
  clearPairIfAny(y, m, d);
  clearPairIfAny(y, m, od);
  const oShift = baseShift(ob, y, m, od);
  const k1 = dStr(y, m, d);
  const k2 = dStr(y, m, od);
  const n1 = marks[k1] && marks[k1].note;
  const n2 = marks[k2] && marks[k2].note;
  marks[k1] = {st: 'swap', sw: 'off', pair: {b: ob, y, m, d: od}};
  if (n1) marks[k1].note = n1;
  marks[k2] = {st: 'swap', sw: oShift.t, pair: {b: ob, y, m, d}};
  if (n2) marks[k2].note = n2;
  saveMarks();
}

function exportBackupData() {
  let theme = 'light';
  let palette = 'default';
  try {
    theme = localStorage.getItem('sc_theme') || 'light';
    palette = localStorage.getItem('sc_palette') || 'default';
  } catch (e) {}

  return {
    app: 'grafic-5b',
    version: '6.0',
    exportedAt: new Date().toISOString(),
    myB,
    theme,
    palette,
    transfers,
    marks
  };
}

function importBackupData(rawObj) {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    throw new Error('Неверный формат файла резервной копии.');
  }
  if (rawObj.app && rawObj.app !== 'grafic-5b') {
    throw new Error('Этот файл создан другим приложением.');
  }

  const newB = Number(rawObj.myB);
  if (newB >= 1 && newB <= 5) {
    setMyBrigade(newB);
    try { localStorage.setItem('sc_b_chosen', '1'); } catch (e) {}
  }

  if (Array.isArray(rawObj.transfers)) {
    transfers = rawObj.transfers
      .filter((t) => t && typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Number(t.b) >= 1 && Number(t.b) <= 5)
      .map((t) => ({ date: t.date, b: Number(t.b) }));
    saveTransfers();
  }

  if (rawObj.marks && typeof rawObj.marks === 'object' && !Array.isArray(rawObj.marks)) {
    const cleanMarks = {};
    Object.keys(rawObj.marks).forEach((k) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && rawObj.marks[k] && typeof rawObj.marks[k] === 'object') {
        cleanMarks[k] = rawObj.marks[k];
      }
    });
    marks = cleanMarks;
    saveMarks();
  }

  return {
    theme: rawObj.theme === 'dark' ? 'dark' : (rawObj.theme === 'light' ? 'light' : null),
    palette: typeof rawObj.palette === 'string' ? rawObj.palette : null
  };
}
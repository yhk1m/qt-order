// © 2026 김용현
// Code.gs를 구글 없이 돌려 보는 흉내판. 수식은 계산하지 않고 글자로만 남는다.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');

class Sheet {
  constructor(name) { this.name = name; this.cells = []; }
  getLastRow() { return this.cells.reduce((n, r, i) => (r && r.some(v => v !== '' && v !== undefined) ? i + 1 : n), 0); }
  width() { return Math.max(1, ...this.cells.map(r => (r ? r.length : 0))); }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), this.width()); }
  getRange(r, c, rows = 1, cols = 1) {
    if (typeof r === 'string') {
      const m = r.match(/^([A-Z])(\d+)/);
      return this.getRange(Number(m[2]), m[1].charCodeAt(0) - 64);
    }
    const read = f => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => f(this.cells[r - 1 + i]?.[c - 1 + j] ?? '')));
    const range = {
      getValues: () => read(v => v),
      getDisplayValues: () => read(v => String(v)),
      setValues: vals => {
        if (vals.length !== rows || vals.some(x => x.length !== cols)) throw new Error(`크기가 다름 ${this.name}`);
        vals.forEach((row, i) => row.forEach((v, j) => { (this.cells[r - 1 + i] ??= [])[c - 1 + j] = v; }));
        return range;
      },
      setValue: v => range.setValues([[v]]),
      setFormula: v => range.setValues([[v]]),
      insertCheckboxes: () => { range.setValues(read(v => v === true)); return range; },
    };
    for (const k of ['setNumberFormat', 'setNumberFormats', 'setFontWeight', 'setBackground', 'setWrap']) range[k] = () => range;
    return range;
  }
  deleteRow(r) { this.cells.splice(r - 1, 1); }
  getName() { return this.name; }
  setFrozenRows() {} setColumnWidth() {} hideColumns() {}
}

export function makeServer(today) {
  const sheets = new Map(), cache = new Map(), props = new Map(), clock = { now: null }, triggers = [], toasts = [], shop = { code: 200, html: '' };
  const ss = {
    getSheetByName: n => sheets.get(n) ?? null,
    insertSheet: n => { const s = new Sheet(n); sheets.set(n, s); return s; },
    getNumSheets: () => sheets.size, setSpreadsheetTimeZone() {}, toast: t => toasts.push(t),
  };
  const fmt = (d, _tz, p) => {
    const k = new Date(d.getTime() + 9 * 36e5).toISOString();
    return p.replace('yyyy', k.slice(0, 4)).replace('yy', k.slice(2, 4)).replace('MM', k.slice(5, 7)).replace('dd', k.slice(8, 10)).replace('HH', k.slice(11, 13)).replace('mm', k.slice(14, 16));
  };
  // 시험에서 오늘 날짜를 바꿀 수 있는 시계
  class Clock extends Date {
    constructor(...a) { super(...(a.length ? a : [Clock.now()])); }
    static now() { return clock.now ?? Date.now(); }
  }
  const setToday = d => { clock.now = d ? Date.parse(`${d}T00:30:00+09:00`) : null; };
  setToday(today);
  const ctx = vm.createContext({
    console: { log() {}, error() {} }, Date: Clock,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    SpreadsheetApp: { getActive: () => ss, flush() {} },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: fmt },
    UrlFetchApp: { fetch: () => shop.error ? (() => { throw new Error(shop.error); })() : ({ getResponseCode: () => shop.code, getContentText: () => shop.html }) },
    ScriptApp: {
      AuthMode: { FULL: 'FULL' }, requireAllScopes() {},
      getProjectTriggers: () => triggers.map(f => ({ getHandlerFunction: () => f })),
      newTrigger(f) {
        const t = { create: () => triggers.push(f) };
        for (const k of ['forSpreadsheet', 'onEdit', 'timeBased', 'everyDays', 'atHour', 'inTimezone']) t[k] = () => t;
        return t;
      },
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
  });
  vm.runInContext(source, ctx);
  ctx.setup();
  return {
    sheets, ctx, shop, triggers, toasts, setToday,
    config: key => sheets.get('설정').cells.find(r => r[0] === key)?.[1],
    get: () => JSON.parse(ctx.doGet().text),
    post: body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text),
    /** 담당자가 설정 시트를 고친 것처럼 */
    setConfig(key, value) {
      sheets.get('설정').cells.find(r => r[0] === key)[1] = value;
      ctx.onEdit();
    },
    rows: name => sheets.get(name).getDataRange().getValues().slice(1),
  };
}
export const dayText = offset => new Date(Date.now() + 9 * 36e5 + offset * 864e5).toISOString().slice(0, 10);

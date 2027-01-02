// 保存まわり。保存先は localStorage だけ（外には送らない）。
// 読み込んだ値は必ず sanitizeState を通す。壊れた値・古い値・手で書き換えた値でも画面を止めない。

import { ICON_KEYS, STICKER_SHAPES, STICKER_COLORS } from './icons.js';
import { t, LANG_IDS } from './i18n.js';
import { LEVELS } from './calc.js';
import { emptyProgress, sanitizeProgress } from './progress.js';
import { sanitizeTimer } from './timer.js';

export const STORAGE_KEY = 'tokeiyomi.v1';
export const MAX_EVENTS = 6;
export const MAX_NAME = 10;
export const MAX_STICKERS = 500;
const SOURCES = ['random', 'events', 'until', 'read', 'digital'];
export const DIGITAL_MODES = ['off', '12', '24'];

export function defaultState() {
  return {
    version: 1,
    events: [],
    stickers: [],
    progress: emptyProgress(),
    timer: null, // いろタイマーの おわる時刻 { end }（ミリ秒）
    // speech: 「よんで」ボタン、sound: せいかいの おと（どちらも既定は オン）
    // big: もじを おおきく（既定は オフ）
    settings: { step: 5, level: LEVELS[0].id, source: 'random', speech: true, sound: true, big: false, digital: 'off', untilHard: false, lang: 'auto' },
  };
}

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** 名前: 前後の空白と制御文字を取り、MAX_NAME 文字まで */
export function cleanName(name) {
  if (typeof name !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const s = name.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return Array.from(s).slice(0, MAX_NAME).join('');
}

function isTime(t) {
  return Number.isInteger(t) && t >= 0 && t < 1440;
}

let idCounter = 0;
export function newId() {
  idCounter += 1;
  return `e${Date.now().toString(36)}${idCounter.toString(36)}`;
}

function sanitizeEvent(raw) {
  if (!isObject(raw) || !isTime(raw.time)) return null;
  const icon = ICON_KEYS.includes(raw.icon) ? raw.icon : 'sonota';
  const name = cleanName(raw.name) || t(`icon.${icon}`);
  const id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(raw.id) ? raw.id : null;
  return { id, icon, name, time: raw.time };
}

function sanitizeSticker(raw) {
  if (!isObject(raw)) return null;
  if (!Number.isInteger(raw.s) || raw.s < 0 || raw.s >= STICKER_SHAPES.length) return null;
  if (!Number.isInteger(raw.c) || raw.c < 0 || raw.c >= STICKER_COLORS.length) return null;
  const d = typeof raw.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.d) ? raw.d : '';
  return { s: raw.s, c: raw.c, d };
}

/** どんな値が来ても、正しい形の state を返す */
export function sanitizeState(raw) {
  const base = defaultState();
  if (!isObject(raw)) return base;

  const seen = new Set();
  const events = [];
  for (const item of Array.isArray(raw.events) ? raw.events : []) {
    const ev = sanitizeEvent(item);
    if (!ev) continue;
    if (!ev.id || seen.has(ev.id)) ev.id = newId();
    seen.add(ev.id);
    events.push(ev);
    if (events.length >= MAX_EVENTS) break;
  }

  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : [])
    .map(sanitizeSticker)
    .filter(Boolean)
    .slice(-MAX_STICKERS);

  const s = isObject(raw.settings) ? raw.settings : {};
  const settings = {
    step: s.step === 1 ? 1 : 5,
    level: LEVELS.some((l) => l.id === s.level) ? s.level : base.settings.level,
    source: SOURCES.includes(s.source) ? s.source : base.settings.source,
    // 前の版の保存には無いので、false と書いてあるときだけ オフ
    speech: s.speech !== false,
    sound: s.sound !== false,
    big: s.big === true,
    digital: DIGITAL_MODES.includes(s.digital) ? s.digital : 'off',
    untilHard: s.untilHard === true,
    lang: LANG_IDS.includes(s.lang) ? s.lang : 'auto',
  };

  return { version: 1, events: sortEvents(events), stickers, progress: sanitizeProgress(raw.progress), timer: sanitizeTimer(raw.timer), settings };
}

/** storage（localStorage など）から読む。使えない・壊れているときは初期値 */
export function loadState(storage) {
  try {
    const text = storage ? storage.getItem(STORAGE_KEY) : null;
    if (!text) return defaultState();
    return sanitizeState(JSON.parse(text));
  } catch {
    return defaultState();
  }
}

/** 保存できたら true。容量いっぱい・使えない環境では false（画面は止めない） */
export function saveState(storage, state) {
  try {
    if (!storage) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** localStorage そのものに触ると例外になる環境があるので、安全に取り出す */
export function safeLocalStorage(win) {
  try {
    const ls = win && win.localStorage;
    if (!ls) return null;
    const probe = '__tokeiyomi_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- 予定

export function sortEvents(events) {
  return [...events].sort((a, b) => a.time - b.time);
}

/**
 * 予定を足す。戻り値 { ok, state, error }。
 * error: 'full'（6 件まで）/ 'time'（時刻が正しくない）
 */
export function addEvent(state, { icon, name, time }) {
  if (state.events.length >= MAX_EVENTS) return { ok: false, state, error: 'full' };
  const ev = sanitizeEvent({ id: newId(), icon, name, time });
  if (!ev) return { ok: false, state, error: 'time' };
  return { ok: true, state: { ...state, events: sortEvents([...state.events, ev]) }, event: ev };
}

export function updateEvent(state, id, { icon, name, time }) {
  const idx = state.events.findIndex((e) => e.id === id);
  if (idx < 0) return { ok: false, state, error: 'missing' };
  const ev = sanitizeEvent({ id, icon, name, time });
  if (!ev) return { ok: false, state, error: 'time' };
  const events = state.events.slice();
  events[idx] = ev;
  return { ok: true, state: { ...state, events: sortEvents(events) }, event: ev };
}

/** はじめての人向けの よくある よてい（なまえは 絵の名前を使う） */
export const STARTER_EVENTS = [
  { icon: 'okiru', time: 7 * 60 },
  { icon: 'gohan', time: 18 * 60 + 30 },
  { icon: 'ofuro', time: 19 * 60 + 30 },
  { icon: 'neru', time: 20 * 60 + 30 },
];

/** よくある よていを入れる。同じ絵で同じ時刻の予定があれば入れない。6こを超えない。戻り値 { state, added } */
export function addStarterEvents(state) {
  let next = state;
  let added = 0;
  for (const s of STARTER_EVENTS) {
    if (next.events.some((e) => e.icon === s.icon && e.time === s.time)) continue;
    const res = addEvent(next, { icon: s.icon, name: '', time: s.time });
    if (!res.ok) break;
    next = res.state;
    added += 1;
  }
  return { state: next, added };
}

export function removeEvent(state, id) {
  return { ...state, events: state.events.filter((e) => e.id !== id) };
}

// ---------------------------------------------------------------- シール

function today(date) {
  const d = date || new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addSticker(state, rng = Math.random, date) {
  const sticker = {
    s: Math.floor(rng() * STICKER_SHAPES.length) % STICKER_SHAPES.length,
    c: Math.floor(rng() * STICKER_COLORS.length) % STICKER_COLORS.length,
    d: today(date),
  };
  const stickers = [...state.stickers, sticker].slice(-MAX_STICKERS);
  return { state: { ...state, stickers }, sticker };
}

/** シールと きろくを ぜんぶ けす */
export function clearStickers(state) {
  return { ...state, stickers: [], progress: emptyProgress() };
}

export function setSettings(state, patch) {
  return sanitizeState({ ...state, settings: { ...state.settings, ...patch } });
}

/** "18:30" → 1110。正しくなければ null */
export function parseTimeInput(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** 1110 → "18:30"（<input type="time"> に入れる形） */
export function toTimeInput(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

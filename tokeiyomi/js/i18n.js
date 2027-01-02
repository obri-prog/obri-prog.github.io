// ことばの切り替え。画面の文は t('key', { ...}) で、時刻の言い方は fmt() で取る（DOM なし）。
// 既定は日本語。端末の言語（navigator.languages）か、おうちの かたへ の設定で決める。

import ja from './lang/ja.js';
import en from './lang/en.js';
import zh from './lang/zh.js';
import ko from './lang/ko.js';
import es from './lang/es.js';
import fr from './lang/fr.js';
import { formatFor } from './timefmt.js';

/** 使える言語。name はその言語での名前（設定の選択肢に出す）。htmlLang は <html lang> と読み上げの声さがしに使う */
export const LANGS = [
  { id: 'ja', name: '日本語', htmlLang: 'ja' },
  { id: 'en', name: 'English', htmlLang: 'en' },
  { id: 'zh', name: '中文（简体）', htmlLang: 'zh-Hans' },
  { id: 'ko', name: '한국어', htmlLang: 'ko' },
  { id: 'es', name: 'Español', htmlLang: 'es' },
  { id: 'fr', name: 'Français', htmlLang: 'fr' },
];

export const MESSAGES = { ja, en, zh, ko, es, fr };

/** 文のあいだに スペースを入れない言語 */
const NO_SPACE = new Set(['ja', 'zh']);
export function usesSpaces(id = current) {
  return !NO_SPACE.has(id);
}
export const LANG_IDS = LANGS.map((l) => l.id);

let current = 'ja';

export function getLang() {
  return current;
}

export function setLang(id) {
  current = LANG_IDS.includes(id) ? id : 'ja';
  return current;
}

export function langInfo(id = current) {
  return LANGS.find((l) => l.id === id) || LANGS[0];
}

/**
 * 端末の言語の並び（navigator.languages）から選ぶ。合うものが無ければ英語、何も無ければ日本語。
 * 例: ['en-US'] → en、['zh-TW','ja'] → ja（zh が無いとき）
 */
export function detectLang(list) {
  const arr = Array.isArray(list) ? list : typeof list === 'string' ? [list] : [];
  for (const raw of arr) {
    if (typeof raw !== 'string') continue;
    const parts = raw.trim().toLowerCase().split(/[-_]/);
    const base = parts[0];
    // 中国語は 簡体字だけ用意している。繁体字（台湾・香港・マカオ・Hant）は 次の候補へ
    if (base === 'zh' && parts.slice(1).some((p) => ['tw', 'hk', 'mo', 'hant'].includes(p))) continue;
    if (LANG_IDS.includes(base)) return base;
  }
  return arr.length > 0 ? 'en' : 'ja';
}

/** 設定（'auto' か言語id）と端末の言語から、使う言語を決める */
export function resolveLang(setting, navLangs) {
  if (LANG_IDS.includes(setting)) return setting;
  return detectLang(navLangs);
}

/** 文を取り出して {name} を入れかえる。無いキーは日本語、それも無ければキーそのもの */
export function t(key, params = {}) {
  const table = MESSAGES[current] || ja;
  let s = table[key];
  if (s === undefined) s = ja[key];
  if (s === undefined) return key;
  return s.replace(/\{(\w+)\}/g, (m, k) => (params[k] === undefined ? m : String(params[k])));
}

/** 2つの文をつなぐ。前の文が「。」「.」などで終わっていれば 区切りを重ねない */
export function joinSentences(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (/[.!?。！？]$/.test(a)) return a + (usesSpaces() ? ' ' : '') + b;
  return a + t('say.sep') + b;
}

/** いまの言語の 時刻の言い方 */
export function fmt() {
  return formatFor(current);
}

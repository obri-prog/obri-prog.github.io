// もんだいの種類ごとの きろく（端末の中だけ）と、つぎの むずかしさの すすめ（DOM なし）。

import { LEVELS } from './calc.js';
import { t } from './i18n.js';

export const PROGRESS_KEYS = [...LEVELS.map((l) => l.id), 'events', 'until', 'read', 'digital'];
export const LEVEL_UP_STREAK = 5;
const MAX_COUNT = 1000000;

function emptyEntry() {
  return { correct: 0, first: 0, streak: 0 };
}

export function emptyProgress() {
  return Object.fromEntries(PROGRESS_KEYS.map((k) => [k, emptyEntry()]));
}

function count(v) {
  return Number.isInteger(v) && v >= 0 ? Math.min(v, MAX_COUNT) : 0;
}

/** どんな値が来ても正しい形に。first は correct を超えない */
export function sanitizeProgress(raw) {
  const out = emptyProgress();
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of PROGRESS_KEYS) {
    const e = raw[k];
    if (e === null || typeof e !== 'object') continue;
    const correct = count(e.correct);
    out[k] = { correct, first: Math.min(count(e.first), correct), streak: count(e.streak) };
  }
  return out;
}

/** その問題が どの きろくに入るか */
export function roundKey(round, settings) {
  if (round && round.kind === 'until') return 'until';
  if (round && round.kind === 'read') return 'read';
  if (round && round.kind === 'digital') return 'digital';
  if (round && round.event) return 'events';
  return LEVELS.some((l) => l.id === settings.level) ? settings.level : LEVELS[0].id;
}

/**
 * 答え合わせ1回ぶんを きろくする。
 * correct: 正解か、missed: この問題で もう まちがえていたか、already: この問題は もう正解ずみか（数えない）
 */
export function recordAttempt(progress, key, { correct, missed = false, already = false }) {
  if (already || !PROGRESS_KEYS.includes(key)) return progress;
  const cur = progress[key] || emptyEntry();
  let next;
  if (!correct) next = { ...cur, streak: 0 };
  else if (missed) next = { ...cur, correct: cur.correct + 1, streak: 0 };
  else next = { correct: cur.correct + 1, first: cur.first + 1, streak: cur.streak + 1 };
  return { ...progress, [key]: next };
}

/**
 * いろいろ の問題で 1かいで せいかい が ちょうど5もん（10もん、15もん…）続いたら、つぎの むずかしさを返す。
 * 最後の むずかしさ・よていで・あと なんぷん では null。
 */
export function suggestNextLevel(progress, key) {
  const i = LEVELS.findIndex((l) => l.id === key);
  if (i < 0 || i === LEVELS.length - 1) return null;
  const s = progress[key] ? progress[key].streak : 0;
  if (s === 0 || s % LEVEL_UP_STREAK !== 0) return null;
  return LEVELS[i + 1];
}

/** おうちの かた向けの表。まだ 1もんも ない種類は出さない */
export function progressRows(progress) {
  return PROGRESS_KEYS.map((k) => {
    const e = progress[k] || emptyEntry();
    const label = LEVELS.some((l) => l.id === k) ? t(`level.${k}`) : t(`source.${k}`);
    return { key: k, label, correct: e.correct, first: e.first };
  }).filter((r) => r.correct > 0);
}

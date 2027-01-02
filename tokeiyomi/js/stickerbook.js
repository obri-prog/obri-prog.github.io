// シールちょうの集計。保存の形は変えず、stickers 配列から毎回計算する（DOM なし）。

import { STICKER_SHAPES, STICKER_COLORS } from './icons.js';
import { t } from './i18n.js';

export const MEDAL_EVERY = 10;
export const KINDS_TOTAL = STICKER_SHAPES.length * STICKER_COLORS.length;

/** Date → "YYYY-MM-DD"（端末の時刻で） */
export function dayString(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** "YYYY-MM-DD" の前の日。正しくなければ null */
export function prevDay(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1, 12);
  return dayString(d);
}

export function kindIndex(sticker) {
  return sticker.s * STICKER_COLORS.length + sticker.c;
}

/**
 * つづけて あそんだ 日数。きょう か きのう まで続いていれば数える（きょう まだ あそんでいなくても切らない）。
 */
export function streakDays(days, todayStr) {
  const set = new Set(days);
  let cur = set.has(todayStr) ? todayStr : prevDay(todayStr);
  let n = 0;
  while (cur && set.has(cur)) {
    n += 1;
    cur = prevDay(cur);
  }
  return n;
}

/**
 * 集計。戻り値:
 * { total, today, days, streak, kinds:Set<number>, kindsCount, kindsTotal, medals, toNextMedal }
 * 日付の無いシール（古い保存）は total・ずかん・メダルには入るが、日の計算には入らない。
 */
export function summarize(stickers, now = new Date()) {
  const list = Array.isArray(stickers) ? stickers : [];
  const todayStr = dayString(now);
  const days = new Set();
  const kinds = new Set();
  let today = 0;
  for (const s of list) {
    kinds.add(kindIndex(s));
    if (s.d) {
      days.add(s.d);
      if (s.d === todayStr) today += 1;
    }
  }
  const total = list.length;
  const medals = Math.floor(total / MEDAL_EVERY);
  return {
    total,
    today,
    days: days.size,
    streak: streakDays(days, todayStr),
    kinds,
    kindsCount: kinds.size,
    kindsTotal: KINDS_TOTAL,
    medals,
    toNextMedal: MEDAL_EVERY - (total % MEDAL_EVERY),
  };
}

/** 画面に出す短い文（ひらがな中心）。配列で返し、1行ずつ出す */
export function summaryLines(sum) {
  if (sum.total === 0) return [t('stickers.none')];
  const lines = [t('stickers.today', { today: sum.today, total: sum.total })];
  if (sum.streak >= 2) lines.push(t('stickers.streak', { n: sum.streak }));
  lines.push(t('stickers.next', { n: sum.toNextMedal }));
  return lines;
}

/** 新しく もらった1まいで、メダル・ずかんが ふえたか（お祝いの文に使う） */
export function newlyEarned(before, after) {
  return {
    medal: after.medals > before.medals,
    kind: after.kindsCount > before.kindsCount,
    complete: after.kindsCount === after.kindsTotal && before.kindsCount < before.kindsTotal,
  };
}

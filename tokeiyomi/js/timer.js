// いろタイマー: 残りの分を扇形で塗り、時間がたつと小さくなる（DOM なし）。
// 終わる時刻（エポックミリ秒）だけを保存する。通知は作らない（アプリを開いている間だけ）。

import { handAngles } from './calc.js';
import { t, fmt } from './i18n.js';

export const TIMER_CHOICES = [5, 10, 15, 30];
const MAX_MS = 24 * 60 * 60 * 1000;

/** 保存された end を確かめる。数でない・過去すぎ・24時間より先は null */
export function sanitizeTimer(raw, nowMs = Date.now()) {
  if (raw === null || typeof raw !== 'object') return null;
  const end = raw.end;
  if (!Number.isFinite(end)) return null;
  if (end > nowMs + MAX_MS) return null;
  return { end: Math.round(end) };
}

export function startTimer(minutes, nowMs = Date.now()) {
  const m = TIMER_CHOICES.includes(minutes) ? minutes : TIMER_CHOICES[0];
  return { end: nowMs + m * 60000 };
}

/** 残りのミリ秒（0 未満にはしない） */
export function remainingMs(timer, nowMs = Date.now()) {
  if (!timer) return 0;
  return Math.max(0, timer.end - nowMs);
}

export function isDone(timer, nowMs = Date.now()) {
  return !!timer && timer.end <= nowMs;
}

/**
 * 扇形。長針の位置（秒も入れる）から 残りの分×6度。60分を超える分は60分で止める。
 * nowMs の時計の 時・分・秒 は呼ぶ側の端末の時刻。
 */
export function timerArc(timer, date = new Date()) {
  const ms = remainingMs(timer, date.getTime());
  if (ms <= 0) return null;
  const total = date.getHours() * 60 + date.getMinutes();
  const start = handAngles(total).minute + date.getSeconds() * 0.1; // 1秒 = 0.1度
  const sweep = Math.min(360, (ms / 60000) * 6);
  return { hand: 'timer', start, sweep };
}

/** 「タイマー あと 12ふん」。1分未満は「タイマー もうすぐ おしまい」 */
export function timerWords(timer, nowMs = Date.now()) {
  const ms = remainingMs(timer, nowMs);
  if (ms <= 0) return t('timer.done');
  const m = Math.ceil(ms / 60000);
  if (ms < 60000) return t('timer.soon');
  return t('timer.left', { until: fmt().until(m) });
}

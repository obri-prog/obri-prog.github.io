// あそぶ の「デジタルで なんじ？」: 止めた時計と ごぜん／ごご を見て、24じかん表記（18:30 など）を3つから選ぶ（DOM なし）。
// まちがいの選びは、ごぜん・ごご の とりちがえ（6:30 と 18:30）、長針の数字をそのまま分と読む、1じかん ずれ。

import { minutesForLevel, levelById, digitalTime, mod, isMorning, hour12 } from './calc.js';
import { addSticker } from './store.js';
import { t, fmt } from './i18n.js';

/** 読み上げ文（画面の文と同じ） */
export function speakDigitalQuestion(round) {
  return t('q.digital.speak', { ampm: fmt().ampmPhrase(round.total) });
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

/** まちがいの候補（よくある順）。正解と同じものは入れない */
export function digitalMistakes(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  const list = [mod(total + 720, 1440)]; // ごぜん・ごご の とりちがえ
  if (m % 5 === 0 && m > 0 && m / 5 !== m) list.push(h * 60 + m / 5); // 長針の数字を そのまま分と読む
  list.push(mod(total + 60, 1440), mod(total - 60, 1440), mod(total + 5, 1440));
  const seen = new Set([total]);
  return list.filter((x) => (seen.has(x) ? false : (seen.add(x), true)));
}

/** 正解＋まちがい2つ（1つめは かならず ごぜん・ごご の とりちがえ）を並べかえる */
export function digitalChoices(total, rng = Math.random) {
  const cands = digitalMistakes(total);
  const rest = cands.slice(1, 4);
  const second = rest.length ? rest[Math.floor(rng() * rest.length) % rest.length] : cands[1];
  const all = [total, cands[0], second];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/** 新しい問題。{ kind: 'digital', total(0〜1439), choices, level, step, answered } */
export function makeDigitalRound(state, rng = Math.random, prev = null) {
  const level = levelById(state.settings.level).id;
  const minutes = minutesForLevel(level);
  let total;
  for (let i = 0; i < 8; i++) {
    total = (Math.floor(rng() * 24) % 24) * 60 + pick(minutes, rng);
    if (!prev || prev.total !== total) break;
  }
  return { kind: 'digital', total, choices: digitalChoices(total, rng), level, step: 5, event: null, answered: false };
}

export function digitalLabel(total) {
  return digitalTime(total, '24');
}

export function checkDigital(state, round, value, rng = Math.random, date) {
  if (value !== round.total) return { correct: false, state, sticker: null, round };
  if (round.answered) return { correct: true, state, sticker: null, round };
  const { state: next, sticker } = addSticker(state, rng, date);
  return { correct: true, state: next, sticker, round: { ...round, answered: true } };
}

/** 問題文 { lead, ask }。ごぜん／ごご は その言語の言い方 */
export function digitalText(round) {
  return { lead: t('q.digital', { ampm: fmt().ampmPhrase(round.total) }), ask: t('q.digital.sub') };
}

/** まちがえたときのヒント: ごぜん は そのまま、ごご は 12 を たす（0じ・12じ は べつに） */
export function digitalHint(round) {
  const h24 = Math.floor(round.total / 60);
  const p = { h: hour12(round.total), h24: String(h24) };
  let key;
  if (h24 === 0) key = 'hint.digital.midnight';
  else if (h24 === 12) key = 'hint.digital.noon';
  else key = isMorning(round.total) ? 'hint.digital.am' : 'hint.digital.pm';
  return t(key, p);
}

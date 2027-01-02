// あそぶ の「あと なんぷん？」（時こくと時間）。DOM を使わないのでテストで流れを確かめられる。
// 時計は「いま」の時刻で止めておき、予定（または決めた時刻）まで あと何分かを 3つから選ぶ。

import { mod, handAngles, formatTime, speakTime, minuteSuffix, untilWords, MINUTES_PER_DAY } from './calc.js';
import { addSticker } from './store.js';

export const UNTIL_MIN = 5;
export const UNTIL_MAX = 55;
export const UNTIL_STEP = 5;
export const HARD_MIN = 20;
export const HARD_MAX = 120;
const EVENT_RATE = 0.6; // 予定があるとき、予定から出す割合

function pick(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

/** 正解のほかに 2つ、近い数（±5・±10、5〜60 の中）を混ぜて並べかえる */
export function untilChoices(minutes, rng = Math.random, hard = false) {
  const max = hard ? HARD_MAX + 10 : 60;
  // むずかしい版は「1じかん まちがい」も入れる（1じかん20ぷん と 20ぷん など）
  const near = hard ? [minutes - 60, minutes + 60, minutes - 10, minutes + 10, minutes - 5, minutes + 5] : [minutes - 10, minutes - 5, minutes + 5, minutes + 10];
  const pool = near.filter((m) => m >= 5 && m <= max);
  const others = [];
  while (others.length < 2 && pool.length > 0) {
    const i = Math.floor(rng() * pool.length) % pool.length;
    others.push(pool.splice(i, 1)[0]);
  }
  const all = [minutes, ...others];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/**
 * 新しい問題。戻り値:
 * { kind: 'until', start, target, minutes, choices, event, step: 5, answered: false }
 */
export function makeUntilRound(state, rng = Math.random, prev = null) {
  const hard = !!(state.settings && state.settings.untilHard);
  const steps = [];
  for (let m = hard ? HARD_MIN : UNTIL_MIN; m <= (hard ? HARD_MAX : UNTIL_MAX); m += UNTIL_STEP) steps.push(m);
  let candidates = steps;
  if (prev && prev.kind === 'until') candidates = steps.filter((m) => m !== prev.minutes);
  const minutes = pick(candidates, rng);

  let event = null;
  const events = Array.isArray(state.events) ? state.events : [];
  if (events.length > 0 && rng() < EVENT_RATE) {
    let pool = events;
    if (prev && prev.event && pool.length > 1) pool = pool.filter((e) => e.id !== prev.event.id);
    event = { ...pick(pool, rng) };
  }
  // 予定が無いときは、朝7じ〜夜8じ台の 5ふんきざみ
  const target = event
    ? event.time
    : (7 + (Math.floor(rng() * 14) % 14)) * 60 + UNTIL_STEP * (Math.floor(rng() * 12) % 12);
  const start = mod(target - minutes, MINUTES_PER_DAY);
  return { kind: 'until', start, target, minutes, choices: untilChoices(minutes, rng, hard), event, hard, step: UNTIL_STEP, answered: false };
}

/** 答え合わせ。正解なら 1 回だけシールを 1 枚。戻り値 { correct, state, sticker, round } */
export function checkUntil(state, round, choice, rng = Math.random, date) {
  if (choice !== round.minutes) return { correct: false, state, sticker: null, round };
  if (round.answered) return { correct: true, state, sticker: null, round };
  const { state: next, sticker } = addSticker(state, rng, date);
  return { correct: true, state: next, sticker, round: { ...round, answered: true } };
}

/** 長針がさす数字。「6」や「6と 7の あいだ」（0ふんは 12） */
export function minuteMark(total) {
  const m = mod(Math.round(total), 60);
  if (m % 5 === 0) return String(m === 0 ? 12 : m / 5);
  const a = Math.floor(m / 5);
  return `${a === 0 ? 12 : a}と ${a + 1}の あいだ`;
}

/** 画面の問題文。{ lead, ask } */
export function untilText(round) {
  const now = formatTime(round.start, { ampm: false });
  const goal = formatTime(round.target, { ampm: false });
  if (round.event) return { lead: `いまは ${now}。${round.event.name}は ${goal}。`, ask: 'あと なんぷん？' };
  return { lead: `いまは ${now}。`, ask: `${goal}まで あと なんぷん？` };
}

/** 選ぶボタンの文字「15ふん」「1じかん20ぷん」「2じかん」 */
export function choiceLabel(m) {
  if (m < 60) return `${m}${minuteSuffix(m)}`;
  return untilWords(m).replace(/^あと /, '').replace(' ', '');
}

/** まちがえたときのヒント。数字を使って 5ずつ数えるように */
export function untilHint(round) {
  if (round.minutes >= 60) {
    return `ながい はりが 1しゅう すると 1じかん。みじかい はりは すうじ 1つで 1じかん。そのあと ながい はりが ${minuteMark(round.start)}から ${minuteMark(round.target)}まで すすむよ。`;
  }
  return `ながい はりが ${minuteMark(round.start)}から ${minuteMark(round.target)}まで すすむよ。すうじ 1つで 5ふん。`;
}

/** 正解のあとに塗る扇形（長針の位置から、1ふん 6ど） */
export function untilArc(round) {
  if (round.minutes > 60) return { hand: 'hour', start: handAngles(round.start).hour, sweep: round.minutes * 0.5 };
  return { hand: 'minute', start: handAngles(round.start).minute, sweep: round.minutes * 6 };
}

/** 読み上げ文。画面の文とそろえる */
export function speakUntilQuestion(round) {
  const now = speakTime(round.start, { ampm: false });
  const goal = speakTime(round.target, { ampm: false });
  if (round.event) return `いまは ${now}。${round.event.name}は ${goal}。あと なんぷん？`;
  return `いまは ${now}。${goal} まで あと なんぷん？`;
}

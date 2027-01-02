// 「あそぶ」の流れ（出題 → 答え合わせ → シール）。DOM を使わないのでテストで流れを確かめられる。

import {
  makeQuestion,
  questionFromEvent,
  isCorrect,
  hintFor,
  startTotalFor,
  levelById,
} from './calc.js';
import { addSticker } from './store.js';
import { makeUntilRound } from './until.js';
import { makeReadRound } from './readquiz.js';
import { makeDigitalRound } from './digitalquiz.js';

/**
 * 新しい問題。settings.source が 'events' で予定があれば予定から、無ければレベルに合わせて出す。
 * 戻り値 { q, event, start, step, answered: false }
 */
export function newRound(state, rng = Math.random, prevRound = null) {
  const { source, level } = state.settings;
  if (source === 'until') return makeUntilRound(state, rng, prevRound);
  if (source === 'read') return makeReadRound(state, rng, prevRound);
  if (source === 'digital') return makeDigitalRound(state, rng, prevRound);
  const prevQ = prevRound ? prevRound.q : null;
  if (source === 'events' && state.events.length > 0) {
    let candidates = state.events;
    if (prevRound && prevRound.event && candidates.length > 1) {
      candidates = candidates.filter((e) => e.id !== prevRound.event.id);
    }
    const event = candidates[Math.floor(rng() * candidates.length) % candidates.length];
    const q = questionFromEvent(event);
    return { q, event, start: startTotalFor(q), step: q.step, answered: false };
  }
  const q = makeQuestion(level, rng, prevQ);
  return { q, event: null, start: startTotalFor(q), step: levelById(level).step, answered: false };
}

/**
 * 答え合わせ。正解なら 1 回だけシールを 1 枚足す。
 * 戻り値 { correct, hint, state, sticker, round }
 */
export function checkAnswer(state, round, answerTotal, rng = Math.random, date) {
  if (isCorrect(answerTotal, round.q)) {
    if (round.answered) {
      return { correct: true, hint: null, state, sticker: null, round };
    }
    const { state: next, sticker } = addSticker(state, rng, date);
    return { correct: true, hint: null, state: next, sticker, round: { ...round, answered: true } };
  }
  return { correct: false, hint: hintFor(answerTotal, round.q), state, sticker: null, round };
}

/**
 * よてい画面で予定を変えたあと、あそぶ に戻ってきたときに作りなおすべき問題か。
 * - 問題がまだ無い
 * - 予定の問題で、その予定が消えた・時刻や名前や絵が変わった（答え合わせ前）
 * - 「よていで」なのに、予定が無かったので いろいろ の問題を出していて、いまは予定がある（答え合わせ前）
 * 答え合わせが済んだ問題は、結果を見せたままにする（次を押せば新しい問題になる）。
 */
export function isRoundStale(state, round) {
  if (!round) return true;
  if (round.answered) return false;
  if (round.event) {
    const now = state.events.find((e) => e.id === round.event.id);
    if (!now) return true;
    return now.time !== round.event.time || now.name !== round.event.name || now.icon !== round.event.icon;
  }
  return state.settings.source === 'events' && state.events.length > 0;
}

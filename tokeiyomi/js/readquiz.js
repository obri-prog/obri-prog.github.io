// あそぶ の「なんじ？」: 止めた時計を見て、3つの時刻から選ぶ（DOM なし）。
// まちがいの選びは、子どもが よく まちがえる形から作る。

import { makeQuestion, questionTotal, levelById, mod } from './calc.js';
import { t, fmt } from './i18n.js';
import { addSticker } from './store.js';

/** 候補の { hour: 1〜12, minute } を 0〜719 の分に */
function total(h, m) {
  return mod((h % 12) * 60 + m, 720);
}

function norm(t) {
  const x = mod(t, 720);
  return { hour: Math.floor(x / 60) === 0 ? 12 : Math.floor(x / 60), minute: x % 60 };
}

/**
 * まちがいの候補（よく ある読みまちがい順）。正解と同じものは入れない。
 * - 短針を つぎの数字と読む（6:50 → 7:50）、まえの数字と読む
 * - 長針の数字を そのまま分と読む（6:50 → 6:10。長針が 10 を さすので）
 * - 長針を 5ふん ずれて読む
 * - 1ぷん の問題では 1ぷん ずれ
 */
export function mistakeCandidates(q) {
  const t = total(q.hour, q.minute);
  const list = [];
  if (q.minute > 0) list.push(norm(t + 60)); // 短針を つぎの数字と読む
  list.push(norm(t - 60));
  if (q.minute % 5 === 0 && q.minute > 0 && q.minute / 5 !== q.minute) list.push({ hour: q.hour, minute: q.minute / 5 });
  if (q.minute === 0) list.push(norm(t + 60));
  list.push(norm(t + 5), norm(t - 5));
  if (q.minute % 5 !== 0) list.push(norm(t + 1), norm(t - 1));
  list.push(norm(t + 30));
  const seen = new Set([t]);
  return list.filter((c) => {
    const k = total(c.hour, c.minute);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** 正解＋まちがい2つを並べかえた3つ。まちがいは候補の前のほうから選びやすくする */
export function readChoices(q, rng = Math.random) {
  const cands = mistakeCandidates(q);
  const picked = [];
  const pool = cands.slice(0, 4);
  while (picked.length < 2 && pool.length > 0) {
    const i = Math.floor(rng() * pool.length) % pool.length;
    picked.push(pool.splice(i, 1)[0]);
  }
  for (const c of cands) if (picked.length < 2 && !picked.includes(c)) picked.push(c);
  const all = [{ hour: q.hour, minute: q.minute }, ...picked];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/** 新しい問題。{ kind: 'read', q, total, choices, level, answered: false, step } */
export function makeReadRound(state, rng = Math.random, prev = null) {
  const level = levelById(state.settings.level).id;
  const q = makeQuestion(level, rng, prev && prev.q ? prev.q : null);
  return { kind: 'read', q, total: questionTotal(q), choices: readChoices(q, rng), level, step: q.step, event: null, answered: false };
}

export function choiceKey(c) {
  return total(c.hour, c.minute);
}

/** 選ぶボタンの文字。はん の むずかしさでは 30ぷん を「はん」と出す */
export function readLabel(c, level) {
  return fmt().time(c.hour, c.minute, { half: level === 'han' });
}

export function checkRead(state, round, key, rng = Math.random, date) {
  if (key !== round.total) return { correct: false, state, sticker: null, round };
  if (round.answered) return { correct: true, state, sticker: null, round };
  const { state: next, sticker } = addSticker(state, rng, date);
  return { correct: true, state: next, sticker, round: { ...round, answered: true } };
}

/** まちがえたときの ヒント（針の位置） */
export function readHint(round) {
  return t('hint.read', { hands: fmt().hands(round.total) });
}

// とけいよみ: 時計の計算だけをまとめたモジュール（DOM を使わない。Node のテストで確かめる）
//
// 時刻は「0時0分からの分」(0〜1439) の整数 total で持つ。
// 角度は 12 の位置を 0 度として時計回りに数える（画面の座標は y が下向き）。

export const MINUTES_PER_DAY = 1440;
export const MINUTES_PER_HALF_DAY = 720;

/** 負の数でも 0〜m-1 に収める剰余 */
export function mod(n, m) {
  return ((n % m) + m) % m;
}

/** 時・分から total を作る（範囲外は日をまたいで丸める） */
export function toTotal(hour, minute) {
  return mod(Math.round(hour) * 60 + Math.round(minute), MINUTES_PER_DAY);
}

/** total から 0〜23 時と 0〜59 分を取り出す */
export function splitTotal(total) {
  const t = mod(Math.round(total), MINUTES_PER_DAY);
  return { hour: Math.floor(t / 60), minute: t % 60 };
}

/** 12時間表記の時（1〜12）。0時・12時は 12 */
export function hour12(total) {
  const h = splitTotal(total).hour % 12;
  return h === 0 ? 12 : h;
}

/** ごぜん（0:00〜11:59）なら true */
export function isMorning(total) {
  return splitTotal(total).hour < 12;
}

// ---------------------------------------------------------------- 時刻 ↔ 針の角度

/** 時刻から針の角度（度）。短針は 1 分で 0.5 度ずつ進む */
export function handAngles(total) {
  const t = mod(total, MINUTES_PER_HALF_DAY);
  return { hour: t * 0.5, minute: mod(t, 60) * 6 };
}

/**
 * 針の角度から 12 時間内の時刻（0〜719）を戻す。
 * 分は長針から、時は短針から読む。短針が少しずれていても、長針に合う時に丸める。
 */
export function totalFromAngles(hourAngle, minuteAngle) {
  const minute = mod(Math.round(mod(minuteAngle, 360) / 6), 60);
  const hourMinutes = mod(hourAngle, 360) / 0.5; // 短針の角度を分に直したもの
  const hour = mod(Math.round((hourMinutes - minute) / 60), 12);
  return hour * 60 + minute;
}

/** 時計の中心から見た点 (dx, dy) の角度。dy は画面の下向きが正 */
export function angleFromPoint(dx, dy) {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return mod(deg, 360);
}

/** 角度を長針の「分」（0 以上 60 未満の小数）に直す */
export function minuteFromAngle(angle) {
  return mod(angle, 360) / 6;
}

// ---------------------------------------------------------------- ドラッグと丸め

/** 分の差を -30 以上 30 未満に直す（12 をまたいだ動きを近い向きとみなす） */
export function normalizeMinuteDelta(delta) {
  return mod(delta + 30, 60) - 30;
}

/**
 * 長針のドラッグを 1 回ぶん進める。
 * dragTotal は丸める前の時刻（小数可）。prevRaw / raw は長針の位置（分, 0〜60）。
 * 12 を時計回りに越えると時が 1 つ進み、反時計回りに越えると 1 つ戻る。
 * 戻り値は 0〜1439.99… に収めた小数の時刻。
 */
export function dragStep(dragTotal, prevRaw, raw) {
  return mod(dragTotal + normalizeMinuteDelta(raw - prevRaw), MINUTES_PER_DAY);
}

/** 時刻を step 分（1 か 5）の倍数に丸める */
export function snapTotal(total, step = 1) {
  const s = step > 0 ? step : 1;
  return mod(Math.round(total / s) * s, MINUTES_PER_DAY);
}

/** キーボードなどで delta 分だけ動かす */
export function moveBy(total, delta) {
  return mod(Math.round(total) + delta, MINUTES_PER_DAY);
}

// ---------------------------------------------------------------- 日本語の表示

/** 数字のあとの「ふん／ぷん」。いっぷん・にふん・さんぷん・よんぷん・ごふん… */
export function minuteSuffix(minute) {
  const d = mod(minute, 10);
  return d === 2 || d === 5 || d === 7 || d === 9 ? 'ふん' : 'ぷん';
}

/** 「6じ30ぷん」「6じ」「6じはん」（時は 1〜12） */
export function timeWords(hour, minute, { han = false } = {}) {
  const h = hour === 0 ? 12 : hour;
  if (minute === 0) return `${h}じ`;
  if (han && minute === 30) return `${h}じはん`;
  return `${h}じ${minute}${minuteSuffix(minute)}`;
}

/** total を「ごご 6じ30ぷん」のように。ampm=false なら「6じ30ぷん」 */
export function formatTime(total, { ampm = true, han = false } = {}) {
  const { minute } = splitTotal(total);
  const words = timeWords(hour12(total), minute, { han });
  if (!ampm) return words;
  return `${isMorning(total) ? 'ごぜん' : 'ごご'} ${words}`;
}

/** 読み上げ用: 針がどの数字をさしているか */
export function describeHands(total) {
  const t = mod(Math.round(total), MINUTES_PER_HALF_DAY);
  const m = t % 60;
  const h = Math.floor(t / 60) === 0 ? 12 : Math.floor(t / 60);
  const hNext = (h % 12) + 1;
  const hourPart = m === 0 ? `みじかい はりは ${h}` : `みじかい はりは ${h}と ${hNext}の あいだ`;
  let minutePart;
  if (m % 5 === 0) {
    minutePart = `ながい はりは ${m === 0 ? 12 : m / 5}`;
  } else {
    const a = Math.floor(m / 5);
    const aNum = a === 0 ? 12 : a;
    minutePart = `ながい はりは ${aNum}と ${a + 1}の あいだ`;
  }
  return `${hourPart}、${minutePart}`;
}

/** 「あと 15ふん」「あと 1じかん 20ぷん」「いまだよ」 */
export function untilWords(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m === 0) return 'いまだよ';
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `あと ${r}${minuteSuffix(r)}`;
  if (r === 0) return `あと ${h}じかん`;
  return `あと ${h}じかん ${r}${minuteSuffix(r)}`;
}

// ---------------------------------------------------------------- つぎの予定までの扇形

/**
 * いちばん近い「つぎの予定」。今日の残りに無ければ、明日のいちばん早い予定。
 * events: [{ time: 0〜1439, ... }]。予定が無ければ null。
 */
export function nextEvent(nowTotal, events) {
  if (!Array.isArray(events) || events.length === 0) return null;
  const now = mod(Math.floor(nowTotal), MINUTES_PER_DAY);
  let best = null;
  for (const ev of events) {
    if (!ev || !Number.isFinite(ev.time)) continue;
    const until = mod(ev.time - now, MINUTES_PER_DAY);
    if (best === null || until < best.minutesUntil) {
      best = { event: ev, minutesUntil: until, tomorrow: ev.time < now };
    }
  }
  return best;
}

/**
 * つぎの予定までを塗る扇形。
 * 60 分以内なら長針の位置から（1 分 = 6 度）。
 * それより先なら短針の位置から（1 分 = 0.5 度）。
 * 12 時間以上先は、時計いっぱいに塗っても伝わらないので塗らない（sweep 0、tooFar true）。
 * 戻り値: { event, minutesUntil, tomorrow, hand: 'minute'|'hour', start, sweep, tooFar } または null
 */
export function arcToNext(nowTotal, events) {
  const next = nextEvent(nowTotal, events);
  if (!next) return null;
  const angles = handAngles(Math.floor(nowTotal));
  if (next.minutesUntil <= 60) {
    return { ...next, hand: 'minute', start: angles.minute, sweep: next.minutesUntil * 6, tooFar: false };
  }
  const tooFar = next.minutesUntil >= MINUTES_PER_HALF_DAY;
  return {
    ...next,
    hand: 'hour',
    start: angles.hour,
    sweep: tooFar ? 0 : next.minutesUntil * 0.5,
    tooFar,
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** 角度 angle（度）の半径 r の点 */
export function pointOnCircle(cx, cy, r, angle) {
  const rad = (angle * Math.PI) / 180;
  return { x: round2(cx + r * Math.sin(rad)), y: round2(cy - r * Math.cos(rad)) };
}

/** SVG の扇形 path。sweep が 0 以下なら ''、360 以上なら円全体 */
export function sectorPath(cx, cy, r, start, sweep) {
  if (!(sweep > 0)) return '';
  if (sweep >= 360) {
    return `M ${cx} ${round2(cy - r)} A ${r} ${r} 0 1 1 ${cx} ${round2(cy + r)} A ${r} ${r} 0 1 1 ${cx} ${round2(cy - r)} Z`;
  }
  const p0 = pointOnCircle(cx, cy, r, start);
  const p1 = pointOnCircle(cx, cy, r, start + sweep);
  const large = sweep > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y} Z`;
}

// ---------------------------------------------------------------- あそぶ（出題と正誤）

export const LEVELS = [
  { id: 'choudo', label: 'ちょうど', step: 5 },
  { id: 'han', label: 'はん', step: 5 },
  { id: 'quarter', label: '15ふん', step: 5 },
  { id: 'go', label: '5ふん', step: 5 },
  { id: 'ippun', label: '1ぷん', step: 1 },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}

/** レベルごとに出してよい「分」 */
export function minutesForLevel(levelId) {
  switch (levelById(levelId).id) {
    case 'han':
      return [30];
    case 'quarter':
      return [15, 30, 45];
    case 'go':
      return Array.from({ length: 12 }, (_, i) => i * 5);
    case 'ippun':
      return Array.from({ length: 60 }, (_, i) => i).filter((m) => m % 5 !== 0);
    case 'choudo':
    default:
      return [0];
  }
}

/** 0 以上 1 未満を返す、種つきの乱数（テストで同じ問題を出すため） */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(list, rng) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/**
 * レベルに合った時刻を 1 問つくる。{ hour: 1〜12, minute, step }
 * prev と同じ時刻は（できるだけ）避ける。
 */
export function makeQuestion(levelId, rng = Math.random, prev = null) {
  const level = levelById(levelId);
  const minutes = minutesForLevel(level.id);
  let q;
  for (let i = 0; i < 8; i++) {
    q = { hour: 1 + Math.floor(rng() * 12) % 12, minute: pick(minutes, rng), step: level.step };
    if (!prev || prev.hour !== q.hour || prev.minute !== q.minute) break;
  }
  return q;
}

/** 予定の時刻から問題をつくる。5 分の倍数でない時刻なら 1 分刻みにする */
export function questionFromEvent(event) {
  const { minute } = splitTotal(event.time);
  return {
    hour: hour12(event.time),
    minute,
    step: minute % 5 === 0 ? 5 : 1,
    morning: isMorning(event.time),
    eventId: event.id,
  };
}

/** 問題の時刻を 12 時間内の分（0〜719）に */
export function questionTotal(q) {
  return mod((q.hour % 12) * 60 + q.minute, MINUTES_PER_HALF_DAY);
}

/** 正誤判定。針の時計なので、ごぜん・ごごは区別しない */
export function isCorrect(answerTotal, q) {
  return mod(Math.round(answerTotal), MINUTES_PER_HALF_DAY) === questionTotal(q);
}

/**
 * ヒント: 長針を時計回りに進めるとよいか、戻すとよいか。
 * 12 時間の中で近いほうの向き。合っていれば direction は null。
 */
export function hintFor(answerTotal, q) {
  const diff =
    mod(questionTotal(q) - mod(Math.round(answerTotal), MINUTES_PER_HALF_DAY) + 360, MINUTES_PER_HALF_DAY) - 360;
  if (diff === 0) return { direction: null, minutes: 0 };
  return { direction: diff > 0 ? 'forward' : 'back', minutes: Math.abs(diff) };
}

/** 出題したときの針の最初の位置。答えと同じにならないようにする */
export function startTotalFor(q) {
  return questionTotal(q) === 0 ? 180 : 0;
}

// ---------------------------------------------------------------- ごぜん・ごご

/** { key: 'gozen' | 'gogo', label: 'ごぜん' | 'ごご' } */
export function ampmOf(total) {
  return isMorning(total) ? { key: 'gozen', label: 'ごぜん' } : { key: 'gogo', label: 'ごご' };
}

// ---------------------------------------------------------------- よみあげの文
// 読み上げの声が数字を読み間違えないよう、時刻は数字を使わずに「かな」で組み立てる。
// （例: 6じ6ぷん → 「ろくじ ろっぷん」。「6分」を「ろくふん」と読む声があるため）

const HOUR_READINGS = [
  '', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ',
  'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ',
];
const MINUTE_ONES = ['', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん', 'はっぷん', 'きゅうふん'];
const TENS = ['', 'じゅう', 'にじゅう', 'さんじゅう', 'よんじゅう', 'ごじゅう'];

/** 時（0〜23。12時間に直して読む）→「ろくじ」。0時・12時は「じゅうにじ」 */
export function hourReading(hour) {
  const h = mod(Math.round(hour), 12);
  return HOUR_READINGS[h === 0 ? 12 : h];
}

/** 分（1〜59）→「さんじゅっぷん」「ろっぷん」「じゅうはっぷん」。0 は '' */
export function minuteReading(minute) {
  const m = mod(Math.round(minute), 60);
  if (m === 0) return '';
  const tens = Math.floor(m / 10);
  const ones = m % 10;
  if (ones === 0) return `${TENS[tens].replace(/う$/, '')}っぷん`; // じゅっぷん・にじゅっぷん…
  return `${TENS[tens]}${MINUTE_ONES[ones]}`;
}

/** 時（1〜12）と分を読む。0分は「ちょうど」、han なら 30分を「はん」 */
function readHourMinute(hour, minute, han) {
  const h = hourReading(hour);
  if (minute === 0) return `${h} ちょうど`;
  if (han && minute === 30) return `${h}はん`;
  return `${h} ${minuteReading(minute)}`;
}

/** total を読み上げの文に。「ごご ろくじ さんじゅっぷん」「ごぜん しちじ ちょうど」 */
export function speakTime(total, { ampm = true, han = false } = {}) {
  const { minute } = splitTotal(total);
  const words = readHourMinute(hour12(total), minute, han);
  return ampm ? `${ampmOf(total).label} ${words}` : words;
}

/**
 * あそぶ の問題文を読み上げの文に。画面の文とそろえる。
 * 予定の問題: 「ごはんの じかんに あわせよう。ごご ろくじ さんじゅっぷん」
 * いろいろ: 「この じかんに あわせよう。ろくじはん」（30分は「はん」）
 */
export function speakQuestion(q, eventName = '') {
  if (!q) return '';
  if (eventName) {
    const ampm = q.morning === undefined ? '' : `${q.morning ? 'ごぜん' : 'ごご'} `;
    return `${eventName}の じかんに あわせよう。${ampm}${readHourMinute(q.hour, q.minute, false)}`;
  }
  return `この じかんに あわせよう。${readHourMinute(q.hour, q.minute, q.minute === 30)}`;
}

const HOUR_COUNT_ONES = ['', 'いち', 'に', 'さん', 'よ', 'ご', 'ろく', 'しち', 'はち', 'く'];

/** 時間の長さ（0〜23）→「いちじかん」「じゅうにじかん」。0 は '' */
export function hoursReading(hours) {
  const h = Math.max(0, Math.floor(hours)) % 24;
  if (h === 0) return '';
  const tens = Math.floor(h / 10);
  const ones = h % 10;
  const head = tens === 0 ? '' : tens === 1 ? 'じゅう' : 'にじゅう';
  return `${head}${HOUR_COUNT_ONES[ones]}じかん`;
}

/** 「あと 15ふん」などを読み上げの文に。「あと じゅうごふん」「あと いちじかん にじゅっぷん」「いまだよ」 */
export function speakUntil(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m === 0) return 'いまだよ';
  const h = Math.floor(m / 60);
  const r = m % 60;
  const parts = [hoursReading(h), minuteReading(r)].filter(Boolean);
  return `あと ${parts.join(' ')}`;
}

/**
 * デジタル表示。mode: '12' →「6:30」（0じ・12じ は 12）、'24' →「18:30」、それ以外は ''。
 */
export function digitalTime(total, mode) {
  const t = mod(Math.round(total), MINUTES_PER_DAY);
  const h24 = Math.floor(t / 60);
  const mm = String(t % 60).padStart(2, '0');
  if (mode === '24') return `${h24}:${mm}`;
  if (mode === '12') return `${h24 % 12 === 0 ? 12 : h24 % 12}:${mm}`;
  return '';
}

/**
 * きょうの よてい の列。時刻順に並べ、いまより前は 'done'、つぎの1つは 'next'、ほかは 'later'。
 * きょうの残りに予定が無いときは、いちばん早い予定を「あしたの つぎ」として 'next'（tomorrow: true）にする。
 * 戻り値: [{ event, state, tomorrow }]
 */
export function dayTimeline(nowTotal, events) {
  if (!Array.isArray(events) || events.length === 0) return [];
  const now = mod(Math.floor(nowTotal), MINUTES_PER_DAY);
  const list = events.filter((e) => e && Number.isFinite(e.time)).slice().sort((a, b) => a.time - b.time);
  const nextIdx = list.findIndex((e) => e.time >= now);
  return list.map((event, i) => {
    if (nextIdx === -1) return { event, state: i === 0 ? 'next' : 'done', tomorrow: i === 0 };
    if (i < nextIdx) return { event, state: 'done', tomorrow: false };
    return { event, state: i === nextIdx ? 'next' : 'later', tomorrow: false };
  });
}

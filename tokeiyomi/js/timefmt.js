// 時刻・時間の「言い方」を言語ごとに。画面に出す文（と、日本語では読み上げ用の かな）をつくる（DOM なし）。
// 日本語はいままでの calc.js の関数をそのまま使う（テストで固定ずみ）。
// ほかの言語は、その国の子どもが ふつうに言う形（英語の half past / quarter to など）にする。

import * as C from './calc.js';

const { mod } = C;

/** 1〜12 のつぎの時（12 → 1） */
function nextHour(h) {
  return (h % 12) + 1;
}

function hm(total) {
  const t = mod(Math.round(total), 1440);
  return { h24: Math.floor(t / 60), h: C.hour12(t), m: t % 60 };
}

/** 長針・短針が さす数字（言語ごとの「あいだ」を使う） */
function marks(total, between) {
  const t = mod(Math.round(total), 720);
  const m = t % 60;
  const h = Math.floor(t / 60) === 0 ? 12 : Math.floor(t / 60);
  const hour = m === 0 ? { on: h } : { a: h, b: nextHour(h) };
  let minute;
  if (m % 5 === 0) minute = { on: m === 0 ? 12 : m / 5 };
  else {
    const a = Math.floor(m / 5);
    minute = { a: a === 0 ? 12 : a, b: a + 1 };
  }
  const text = (x) => (x.on !== undefined ? String(x.on) : between(x.a, x.b));
  return { hour, minute, text };
}

function durationParts(m) {
  const v = Math.max(0, Math.round(m));
  return { h: Math.floor(v / 60), r: v % 60 };
}

// ---------------------------------------------------------------- 日本語
const ja = {
  time: (h, m, { half = false } = {}) => C.timeWords(h, m, { han: half }),
  ampmLabel: (total) => C.ampmOf(total).label,
  ampmPhrase: (total) => C.ampmOf(total).label,
  clock: (total, { ampm = true, half = false } = {}) => C.formatTime(total, { ampm, han: half }),
  duration: (m) => {
    const { h, r } = durationParts(m);
    if (h === 0) return `${r}${C.minuteSuffix(r)}`;
    return r === 0 ? `${h}じかん` : `${h}じかん${r}${C.minuteSuffix(r)}`;
  },
  until: (m) => C.untilWords(m),
  hands: (total) => C.describeHands(total),
  mark: (total) => {
    const k = marks(total, (a, b) => `${a}と ${b}の あいだ`);
    return k.text(k.minute);
  },
  // 読み上げ（数字を読み間違えないよう かな）
  speakClock: (total, { ampm = true, half = false } = {}) => C.speakTime(total, { ampm, han: half }),
  speakTimeHM: (h, m, { half = false } = {}) => C.speakTime(mod((h % 12) * 60 + m, 720), { ampm: false, han: half }),
  speakUntil: (m) => C.speakUntil(m),
};

// ---------------------------------------------------------------- English
const enMin = (n) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;
const en = {
  time: (h, m) => {
    const n = nextHour(h);
    if (m === 0) return `${h} o'clock`;
    if (m === 15) return `quarter past ${h}`;
    if (m === 30) return `half past ${h}`;
    if (m === 45) return `quarter to ${n}`;
    if (m < 30) return m % 5 === 0 ? `${m} past ${h}` : `${enMin(m)} past ${h}`;
    const r = 60 - m;
    return m % 5 === 0 ? `${r} to ${n}` : `${enMin(r)} to ${n}`;
  },
  ampmLabel: (total) => (C.isMorning(total) ? 'a.m.' : 'p.m.'),
  duration: (m) => {
    const { h, r } = durationParts(m);
    const hs = h === 0 ? '' : `${h} ${h === 1 ? 'hour' : 'hours'}`;
    const ms = r === 0 ? '' : enMin(r);
    return [hs, ms].filter(Boolean).join(' ') || enMin(0);
  },
  untilTpl: (d) => `${d} to go`,
  nowText: 'It is time!',
  hands: (total) => {
    const k = marks(total, (a, b) => `between ${a} and ${b}`);
    const hp = k.hour.on !== undefined ? `points to ${k.hour.on}` : `is ${k.text(k.hour)}`;
    const mp = k.minute.on !== undefined ? `points to ${k.minute.on}` : `is ${k.text(k.minute)}`;
    return `The short hand ${hp}, the long hand ${mp}`;
  },
  between: (a, b) => `between ${a} and ${b}`,
  ampmAfter: true,
};

// ---------------------------------------------------------------- 中文（简体）
const zh = {
  time: (h, m, { half = false } = {}) => {
    if (m === 0) return `${h}点`;
    if (half && m === 30) return `${h}点半`;
    return `${h}点${m}分`;
  },
  ampmLabel: (total) => {
    const h = hm(total).h24;
    return h < 12 ? '上午' : h < 18 ? '下午' : '晚上';
  },
  ampmSep: '',
  duration: (m) => {
    const { h, r } = durationParts(m);
    if (h === 0) return `${r}分钟`;
    return r === 0 ? `${h}小时` : `${h}小时${r}分钟`;
  },
  untilTpl: (d) => `还有${d}`,
  nowText: '到时间了！',
  between: (a, b) => `${a}和${b}之间`,
  hands: (total) => {
    const k = marks(total, (a, b) => `${a}和${b}之间`);
    const part = (x) => (x.on !== undefined ? `指着${x.on}` : `在${k.text(x)}`);
    return `短针${part(k.hour)}，长针${part(k.minute)}`;
  },
};

// ---------------------------------------------------------------- 한국어
const ko = {
  time: (h, m, { half = false } = {}) => {
    if (m === 0) return `${h}시`;
    if (half && m === 30) return `${h}시 반`;
    return `${h}시 ${m}분`;
  },
  ampmLabel: (total) => (C.isMorning(total) ? '오전' : '오후'),
  duration: (m) => {
    const { h, r } = durationParts(m);
    return [h ? `${h}시간` : '', r || !h ? `${r}분` : ''].filter(Boolean).join(' ');
  },
  untilTpl: (d) => `${d} 남았어요`,
  nowText: '지금이에요!',
  between: (a, b) => `${a}~${b} 사이`,
  hands: (total) => {
    const k = marks(total, (a, b) => `${a}~${b} 사이`);
    return `짧은바늘은 ${k.text(k.hour)}, 긴바늘은 ${k.text(k.minute)}`;
  },
};

// ---------------------------------------------------------------- Español
const esArt = (h) => (h === 1 ? 'la 1' : `las ${h}`);
const esDur = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const es = {
  time: (h, m) => {
    const n = nextHour(h);
    if (m === 0) return `${esArt(h)} en punto`;
    if (m === 15) return `${esArt(h)} y cuarto`;
    if (m === 30) return `${esArt(h)} y media`;
    if (m === 45) return `${esArt(n)} menos cuarto`;
    if (m < 30) return `${esArt(h)} y ${m}`;
    return `${esArt(n)} menos ${60 - m}`;
  },
  ampmLabel: (total) => {
    const h = hm(total).h24;
    return h < 12 ? 'mañana' : h < 20 ? 'tarde' : 'noche';
  },
  ampmWords: (total) => {
    const h = hm(total).h24;
    return h < 12 ? 'de la mañana' : h < 20 ? 'de la tarde' : 'de la noche';
  },
  ampmAfter: true,
  duration: (m) => {
    const { h, r } = durationParts(m);
    const parts = [h ? esDur(h, 'hora', 'horas') : '', r || !h ? esDur(r, 'minuto', 'minutos') : ''].filter(Boolean);
    return parts.join(' y ');
  },
  untilFn: (m, d) => (Math.round(m) === 1 ? `falta ${d}` : `faltan ${d}`),
  nowText: '¡Ya es la hora!',
  between: (a, b) => `entre el ${a} y el ${b}`,
  hands: (total) => {
    const k = marks(total, (a, b) => `entre el ${a} y el ${b}`);
    const part = (x) => (x.on !== undefined ? `señala el ${x.on}` : `está ${k.text(x)}`);
    return `La aguja corta ${part(k.hour)} y la larga ${part(k.minute)}`;
  },
};

// ---------------------------------------------------------------- Français
const frH = (h) => (h === 1 ? '1 heure' : `${h} heures`);
const frDur = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const fr = {
  time: (h, m) => {
    const n = nextHour(h);
    if (m === 0) return frH(h);
    if (m === 15) return `${frH(h)} et quart`;
    if (m === 30) return `${frH(h)} et demie`;
    if (m === 45) return `${frH(n)} moins le quart`;
    if (m < 30) return `${frH(h)} ${m}`;
    return `${frH(n)} moins ${60 - m}`;
  },
  ampmLabel: (total) => {
    const h = hm(total).h24;
    return h < 12 ? 'matin' : h < 18 ? 'après-midi' : 'soir';
  },
  ampmWords: (total) => {
    const h = hm(total).h24;
    return h < 12 ? 'du matin' : h < 18 ? "de l'après-midi" : 'du soir';
  },
  ampmAfter: true,
  duration: (m) => {
    const { h, r } = durationParts(m);
    return [h ? frDur(h, 'heure', 'heures') : '', r || !h ? frDur(r, 'minute', 'minutes') : ''].filter(Boolean).join(' ');
  },
  untilTpl: (d) => `encore ${d}`,
  nowText: "C'est l'heure !",
  between: (a, b) => `entre le ${a} et le ${b}`,
  hands: (total) => {
    const k = marks(total, (a, b) => `entre le ${a} et le ${b}`);
    const part = (x) => (x.on !== undefined ? `est sur le ${x.on}` : `est ${k.text(x)}`);
    return `La petite aiguille ${part(k.hour)}, la grande aiguille ${part(k.minute)}`;
  },
};

// ---------------------------------------------------------------- 共通の組み立て（日本語以外）
function build(L) {
  const f = {
    time: (h, m, opts) => L.time(h, m, opts || {}),
    ampmLabel: L.ampmLabel,
    /** 文の中に入れる ごぜん／ごご（es・fr は「de la tarde」「de l'après-midi」の形） */
    ampmPhrase: L.ampmWords || L.ampmLabel,
    clock: (total, { ampm = true, half = false } = {}) => {
      const { h, m } = hm(total);
      const words = L.time(h, m, { half });
      if (!ampm) return words;
      const a = L.ampmWords ? L.ampmWords(total) : L.ampmLabel(total);
      return L.ampmAfter ? `${words} ${a}` : `${a}${L.ampmSep ?? ' '}${words}`;
    },
    duration: L.duration,
    until: (m) => {
      if (Math.round(m) <= 0) return L.nowText;
      const d = L.duration(m);
      return L.untilFn ? L.untilFn(m, d) : L.untilTpl(d);
    },
    hands: L.hands,
    mark: (total) => {
      const k = marks(total, L.between);
      return k.text(k.minute);
    },
  };
  // 読み上げは 画面の文と同じ（声が数字を その言語で読む）
  f.speakClock = f.clock;
  f.speakTimeHM = (h, m, opts) => f.time(h, m, opts);
  f.speakUntil = f.until;
  return f;
}

export const FORMATS = { ja, en: build(en), zh: build(zh), ko: build(ko), es: build(es), fr: build(fr) };

/** 言語の言い方（無い言語は英語） */
export function formatFor(lang) {
  return FORMATS[lang] || FORMATS.en;
}

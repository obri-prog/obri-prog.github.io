// 予定の絵とシールの形。すべてこのアプリのために描いた簡単な図形（SVG）。

/** 予定の絵。viewBox は 0 0 48 48、線は currentColor */
export const EVENT_ICONS = [
  {
    key: 'okiru',
    label: 'おきる',
    svg: '<circle cx="24" cy="26" r="8"/><path d="M24 8v5M24 39v5M8 26h5M35 26h5M12.7 14.7l3.5 3.5M31.8 33.8l3.5 3.5M12.7 37.3l3.5-3.5M31.8 18.2l3.5-3.5"/>',
  },
  {
    key: 'gohan',
    label: 'ごはん',
    svg: '<path d="M7 25h34c0 9-7.6 15-17 15S7 34 7 25z"/><path d="M12 25c1.5-5 6.5-8 12-8s10.5 3 12 8"/><path d="M19 40h10"/><path d="M29 5l9 15M35 4l7 14"/>',
  },
  {
    key: 'hamigaki',
    label: 'はみがき',
    svg: '<rect x="8" y="26" width="30" height="7" rx="3.5" transform="rotate(-30 23 29.5)"/><path d="M30 14l3 5M34 12l3 5M38 10l3 5"/>',
  },
  {
    key: 'dekakeru',
    label: 'おでかけ',
    svg: '<path d="M8 34V20l8-2 4 6 9 3c6 2 11 4 11 9v2H8z"/><path d="M8 34h32"/><path d="M19 26l2-3M24 28l2-3"/>',
  },
  {
    key: 'en',
    label: 'えん・がっこう',
    svg: '<path d="M8 40V22l16-10 16 10v18z"/><path d="M20 40v-9h8v9"/><path d="M24 12V4l7 3-7 3"/><circle cx="24" cy="23" r="3"/>',
  },
  {
    key: 'oyatsu',
    label: 'おやつ',
    svg: '<circle cx="24" cy="24" r="15"/><circle cx="19" cy="19" r="1.8"/><circle cx="28" cy="21" r="1.8"/><circle cx="21" cy="29" r="1.8"/><circle cx="30" cy="30" r="1.8"/>',
  },
  {
    key: 'asobu',
    label: 'あそぶ',
    svg: '<circle cx="24" cy="24" r="15"/><path d="M9.5 20c6 3 23 3 29 0M9.5 28c6-3 23-3 29 0"/><path d="M24 9v30"/>',
  },
  {
    key: 'ofuro',
    label: 'おふろ',
    svg: '<path d="M6 25h36v4c0 5.5-4.5 9-10 9H16c-5.5 0-10-3.5-10-9z"/><path d="M13 38l-2 4M35 38l2 4"/><path d="M10 25V13a4 4 0 0 1 8 0"/><path d="M24 20c-2-2 2-4 0-7M31 20c-2-2 2-4 0-7"/>',
  },
  {
    key: 'neru',
    label: 'ねる',
    svg: '<path d="M30 7a17 17 0 1 0 11 27 14 14 0 0 1-11-27z"/><path d="M37 10l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z"/>',
  },
  {
    key: 'sonota',
    label: 'そのほか',
    svg: '<rect x="9" y="9" width="30" height="30" rx="8"/><path d="M17 24h14M24 17v14"/>',
  },
];

export const ICON_KEYS = EVENT_ICONS.map((i) => i.key);

export function iconByKey(key) {
  return EVENT_ICONS.find((i) => i.key === key) || EVENT_ICONS[EVENT_ICONS.length - 1];
}

/** 予定の絵の SVG 文字列（aria-hidden。意味は隣の文字で伝える） */
export function iconSvg(key, className = 'ev-icon') {
  return `<svg class="${className}" viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${iconByKey(key).svg}</svg>`;
}

// ---------------------------------------------------------------- シール

/** シールの形（viewBox は 0 0 40 40、塗りつぶし） */
export const STICKER_SHAPES = [
  { key: 'maru', label: 'まる', svg: '<circle cx="20" cy="20" r="15"/>' },
  {
    key: 'hoshi',
    label: 'ほし',
    svg: '<path d="M20 4l4.7 10 10.8 1.2-8 7.4 2.2 10.7L20 27.9l-9.7 5.4 2.2-10.7-8-7.4 10.8-1.2z"/>',
  },
  {
    key: 'hana',
    label: 'はな',
    svg: '<circle cx="20" cy="10" r="6.5"/><circle cx="29.5" cy="17" r="6.5"/><circle cx="26" cy="28" r="6.5"/><circle cx="14" cy="28" r="6.5"/><circle cx="10.5" cy="17" r="6.5"/>',
  },
  { key: 'sankaku', label: 'さんかく', svg: '<path d="M20 5c1.2 0 2 .6 2.7 1.8l12 21c1.3 2.3 0 4.2-2.6 4.2H7.9c-2.6 0-3.9-1.9-2.6-4.2l12-21C18 5.6 18.8 5 20 5z"/>' },
  { key: 'hishi', label: 'ひしがた', svg: '<path d="M20 3l14 17-14 17L6 20z"/>' },
];

/** シールの色（落ち着いた色） */
export const STICKER_COLORS = ['#d08a3c', '#3f8a86', '#c26159', '#5878a8', '#6b9550', '#c9a53a'];

/** ずかんの1マス。持っていない しゅるいは うすい形だけ */
export function zukanSvg(s, c, have) {
  const shape = STICKER_SHAPES[s] || STICKER_SHAPES[0];
  if (!have) {
    return `<svg class="sticker is-missing" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g fill="none" stroke="#c9bfad" stroke-width="1.5" stroke-dasharray="3 2">${shape.svg}</g></svg>`;
  }
  return stickerSvg({ s, c });
}

/** メダル（10まいごとに1こ） */
export function medalSvg() {
  return '<svg class="medal" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M13 3h6l3 9h-6zM21 3h6l-3 9h-6z" fill="#5878a8"/><circle cx="20" cy="25" r="12" fill="#c9a53a" stroke="#8a6f1f" stroke-width="1.5"/><path d="M20 18l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.4 5-.6z" fill="#fffaf0"/></svg>';
}

export function stickerSvg(sticker) {
  const shape = STICKER_SHAPES[sticker.s] || STICKER_SHAPES[0];
  const color = STICKER_COLORS[sticker.c] || STICKER_COLORS[0];
  const flower = shape.key === 'hana' ? '<circle cx="20" cy="20" r="5.5" fill="#fffaf0"/>' : '';
  return `<svg class="sticker" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g fill="${color}" stroke="#fffaf0" stroke-width="1.5">${shape.svg}</g>${flower}</svg>`;
}

// ---------------------------------------------------------------- 画面の小さな絵（ごぜん・ごご、よんで）

/** viewBox 0 0 48 48。sun は塗りと線、moon は塗り、speaker は線 */
export const UI_ICONS = {
  sun:
    '<circle cx="24" cy="24" r="8.5" fill="currentColor"/><path d="M24 5v6M24 37v6M5 24h6M37 24h6M10.6 10.6l4.2 4.2M33.2 33.2l4.2 4.2M10.6 37.4l4.2-4.2M33.2 14.8l4.2-4.2" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>',
  moon: '<path d="M29 6a18 18 0 1 0 13 28A15 15 0 0 1 29 6z" fill="currentColor"/><circle cx="36" cy="12" r="2" fill="currentColor"/>',
  speaker:
    '<path d="M7 19h8l10-8v26l-10-8H7z" fill="currentColor"/><path d="M31 18c2.5 3 2.5 9 0 12M36 13c5.5 5.5 5.5 16.5 0 22" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>',
};

export function uiIconSvg(key, className = 'ui-icon') {
  const body = UI_ICONS[key] || '';
  return `<svg class="${className}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
}

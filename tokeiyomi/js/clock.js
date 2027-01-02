// アナログ時計の部品（SVG）。長針をドラッグ（タッチ・マウス・ペン）またはキーボードで動かす。

import {
  handAngles,
  angleFromPoint,
  minuteFromAngle,
  dragStep,
  snapTotal,
  moveBy,
  mod,
  sectorPath,
} from './calc.js';
import { t, fmt, joinSentences } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 100; // 文字盤の半径（viewBox の単位）

function svgEl(doc, name, attrs = {}) {
  const el = doc.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/**
 * host の中に時計をつくる。
 * options: { label, total, step, interactive, showAmPm, onChange(total, how), onDragEnd(total), onLockedPress() }
 * onLockedPress: 針を動かせないとき（正解のあと）に、さわったり キーを押したりしたら呼ぶ
 * how: 'drag' | 'key' | 'set'
 */
export function createClock(host, options = {}) {
  const doc = host.ownerDocument;
  let total = options.total ?? 0;
  let step = options.step ?? 5;
  let interactive = options.interactive !== false;
  let showAmPm = options.showAmPm !== false;
  const onChange = options.onChange || (() => {});
  const onDragEnd = options.onDragEnd || (() => {});
  const onLockedPress = options.onLockedPress || (() => {});

  // 操作を受ける外枠（role=slider でフォーカス・キーボード・読み上げを受け持つ）
  const wrap = doc.createElement('div');
  wrap.className = 'clock';
  wrap.setAttribute('role', 'slider');
  wrap.setAttribute('tabindex', '0');
  wrap.setAttribute('aria-label', options.label || t('clock.fallback.label'));
  wrap.setAttribute('aria-valuemin', '0');
  wrap.setAttribute('aria-valuemax', '1439');

  const svg = svgEl(doc, 'svg', {
    viewBox: '-120 -120 240 240',
    class: 'clock-svg',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  svg.append(svgEl(doc, 'circle', { cx: 0, cy: 0, r: R, class: 'clock-face' }));
  const sector = svgEl(doc, 'path', { d: '', class: 'clock-sector' });
  svg.append(sector);

  // 目もり（1 分ごと、5 分ごとは長く太く）
  const ticks = svgEl(doc, 'g', { class: 'clock-ticks' });
  for (let i = 0; i < 60; i++) {
    const five = i % 5 === 0;
    const line = svgEl(doc, 'line', {
      x1: 0,
      y1: -R + (five ? 13 : 7),
      x2: 0,
      y2: -R + 2,
      class: five ? 'tick tick-5' : 'tick',
      transform: `rotate(${i * 6})`,
    });
    ticks.append(line);
  }
  svg.append(ticks);

  // 1〜12 の数字と、外側の小さな「ふん」の数字
  const nums = svgEl(doc, 'g', { class: 'clock-numbers' });
  const mins = svgEl(doc, 'g', { class: 'clock-minutes' });
  for (let n = 1; n <= 12; n++) {
    const a = (n * 30 * Math.PI) / 180;
    const t = svgEl(doc, 'text', {
      x: (72 * Math.sin(a)).toFixed(2),
      y: (-72 * Math.cos(a)).toFixed(2),
      class: 'num',
    });
    t.textContent = String(n);
    nums.append(t);
    const m = svgEl(doc, 'text', {
      x: (111 * Math.sin(a)).toFixed(2),
      y: (-111 * Math.cos(a)).toFixed(2),
      class: 'min-num',
    });
    m.textContent = String((n * 5) % 60);
    mins.append(m);
  }
  svg.append(nums, mins);

  // 針
  const hourHand = svgEl(doc, 'g', { class: 'hand hand-hour' });
  hourHand.append(svgEl(doc, 'line', { x1: 0, y1: 10, x2: 0, y2: -50 }));
  const minuteHand = svgEl(doc, 'g', { class: 'hand hand-minute' });
  minuteHand.append(svgEl(doc, 'line', { x1: 0, y1: 14, x2: 0, y2: -84 }));
  minuteHand.append(svgEl(doc, 'circle', { cx: 0, cy: -84, r: 8, class: 'hand-knob' }));
  svg.append(hourHand, minuteHand);
  svg.append(svgEl(doc, 'circle', { cx: 0, cy: 0, r: 6, class: 'clock-center' }));

  wrap.append(svg);
  host.append(wrap);

  function render() {
    const a = handAngles(total);
    hourHand.setAttribute('transform', `rotate(${a.hour})`);
    minuteHand.setAttribute('transform', `rotate(${a.minute})`);
    wrap.setAttribute('aria-valuenow', String(total));
    wrap.setAttribute(
      'aria-valuetext',
      joinSentences(fmt().clock(total, { ampm: showAmPm }), fmt().hands(total))
    );
    wrap.classList.toggle('is-locked', !interactive);
    wrap.setAttribute('aria-disabled', interactive ? 'false' : 'true');
  }

  function set(next, how) {
    const t = mod(Math.round(next), 1440);
    const changed = t !== total;
    total = t;
    render();
    if (changed || how === 'set') onChange(total, how);
  }

  // ---------------------------------------------------------- ドラッグ
  let dragId = null;
  let dragTotal = 0;
  let prevRaw = 0;

  function rawFromEvent(e) {
    const rect = svg.getBoundingClientRect();
    if (!rect || !rect.width) return null;
    const scale = rect.width / 240; // viewBox 240 単位
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 12 * scale) return null; // 真ん中は向きが決まらないので使わない
    return minuteFromAngle(angleFromPoint(dx, dy));
  }

  function handleMove(e) {
    const raw = rawFromEvent(e);
    if (raw === null) return;
    dragTotal = dragStep(dragTotal, prevRaw, raw);
    prevRaw = raw;
    set(snapTotal(dragTotal, step), 'drag');
  }

  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!interactive) {
      onLockedPress();
      return;
    }
    e.preventDefault();
    try {
      wrap.setPointerCapture(e.pointerId);
    } catch {
      /* 古いブラウザでは無視 */
    }
    if (typeof wrap.focus === 'function') wrap.focus({ preventScroll: true });
    dragId = e.pointerId;
    dragTotal = total;
    prevRaw = mod(total, 60);
    wrap.classList.add('is-dragging');
    handleMove(e);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (dragId === null || e.pointerId !== dragId) return;
    e.preventDefault();
    handleMove(e);
  });
  const end = (e) => {
    if (dragId === null || e.pointerId !== dragId) return;
    dragId = null;
    wrap.classList.remove('is-dragging');
    onDragEnd(total);
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  wrap.addEventListener('lostpointercapture', end);

  // ---------------------------------------------------------- キーボード
  // ←→: 1 ぷん、↑↓: 5 ふん、PageUp/PageDown: 1 じかん
  const KEYS = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 5, ArrowDown: -5, PageUp: 60, PageDown: -60 };
  wrap.addEventListener('keydown', (e) => {
    const d = KEYS[e.key];
    if (d === undefined) return;
    if (!interactive) {
      onLockedPress();
      return;
    }
    e.preventDefault();
    set(moveBy(total, d), 'key');
    onDragEnd(total);
  });

  render();

  return {
    element: wrap,
    getTotal: () => total,
    setTotal: (t) => set(t, 'set'),
    setStep: (s) => {
      step = s === 1 ? 1 : 5;
    },
    getStep: () => step,
    /** 言語を変えたとき: 名前（aria-label）を入れかえ、読み上げ用の説明も作りなおす */
    setLabel: (label) => {
      wrap.setAttribute('aria-label', label);
      render();
    },
    setInteractive: (v) => {
      interactive = !!v;
      render();
    },
    setShowAmPm: (v) => {
      showAmPm = !!v;
      render();
    },
    /** arc: calc.arcToNext の戻り値か null */
    setSector: (arc) => {
      sector.setAttribute('d', arc ? sectorPath(0, 0, R - 3, arc.start, arc.sweep) : '');
      sector.setAttribute('class', arc ? `clock-sector sector-${arc.hand}` : 'clock-sector');
    },
  };
}

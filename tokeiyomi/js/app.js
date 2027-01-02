// 画面の組み立て（とけい／よてい／あそぶ）

import { LEVELS, levelById, arcToNext, splitTotal, ampmOf, digitalTime, dayTimeline } from './calc.js';
import { t, fmt, setLang, getLang, resolveLang, langInfo, LANGS, joinSentences, usesSpaces } from './i18n.js';
import { createClock } from './clock.js';
import { EVENT_ICONS, iconSvg, iconByKey, stickerSvg, uiIconSvg, zukanSvg, medalSvg, STICKER_SHAPES, STICKER_COLORS } from './icons.js';
import { summarize, summaryLines, newlyEarned, kindIndex } from './stickerbook.js';
import {
  loadState,
  saveState,
  safeLocalStorage,
  addEvent,
  updateEvent,
  removeEvent,
  clearStickers,
  setSettings,
  parseTimeInput,
  toTimeInput,
  MAX_EVENTS,
  addStarterEvents,
} from './store.js';
import { newRound, checkAnswer, isRoundStale } from './game.js';
import { roundKey, recordAttempt, suggestNextLevel, progressRows } from './progress.js';
import { checkRead, readLabel, readHint, choiceKey } from './readquiz.js';
import { checkDigital, digitalLabel, digitalText, digitalHint, speakDigitalQuestion } from './digitalquiz.js';
import { checkUntil, untilText, untilHint, untilArc, choiceLabel, speakUntilQuestion } from './until.js';
import { createSpeaker } from './speech.js';
import { createChime } from './sound.js';
import { startTimer, timerArc, timerWords, isDone, remainingMs } from './timer.js';
import { registerServiceWorker, applyUpdate } from './update.js';

const STICKERS_SHOWN = 30;
const MEDALS_SHOWN = 20;
const ARM_DELETE_MS = 5000; // 予定の「けす」: 1回目を押してから 2回目を待つ時間

export function init(win = window) {
  const doc = win.document;
  const $ = (id) => doc.getElementById(id);
  const storage = safeLocalStorage(win);
  let state = loadState(storage);
  const navLangs = () => (win.navigator && (win.navigator.languages || [win.navigator.language])) || [];
  setLang(resolveLang(state.settings.lang, navLangs()));

  function persist() {
    const ok = saveState(storage, state);
    $('save-warn').hidden = ok;
  }
  if (!storage) $('save-warn').hidden = false;

  function nowTotal() {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }

  // ================================================================ よみあげ・おと
  // よみあげ: 端末の中の日本語の声だけ（speech.js）。おと: 押したときに作る Web Audio（sound.js）
  const speaker = createSpeaker(win, { onStatus: () => renderSpeechUi(), getLang });
  const chime = createChime(win);
  function renderSayButtons() {
    const sayLabel = `${uiIconSvg('speaker')}<span>${t('say.button')}</span>`;
    $('say-main').innerHTML = sayLabel;
    $('say-play').innerHTML = sayLabel;
    $('say-main').setAttribute('aria-label', t('say.main.aria'));
    $('say-play').setAttribute('aria-label', t('say.play.aria'));
  }
  renderSayButtons();

  /** 文と文のあいだ（日本語は つめる、ほかは スペース） */
  function gap() {
    return usesSpaces() ? ' ' : '';
  }

  // ================================================================ ことば
  // data-i18n（文字）・data-i18n-aria（aria-label）・data-i18n-ph（placeholder）を いまの言語で うめる
  function applyStatic() {
    const info = langInfo();
    doc.documentElement.lang = info.htmlLang;
    doc.title = t('app.title');
    const desc = doc.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('app.description'));
    for (const el of Array.from(doc.querySelectorAll('[data-i18n]'))) el.textContent = t(el.getAttribute('data-i18n'));
    for (const el of Array.from(doc.querySelectorAll('[data-i18n-aria]'))) el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    for (const el of Array.from(doc.querySelectorAll('[data-i18n-ph]'))) el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    for (const b of Array.from(doc.querySelectorAll('.btn-timer'))) b.textContent = fmt().duration(Number(b.dataset.min));
  }

  function renderSpeechUi() {
    const st = speaker.status();
    const show = state.settings.speech && st !== 'unsupported' && st !== 'none';
    $('say-main').hidden = !show;
    $('say-play').hidden = !show;
    if (!show) {
      $('say-main-msg').textContent = '';
      $('say-play-msg').textContent = '';
    }
    $('set-speech').checked = state.settings.speech;
    $('set-sound').checked = state.settings.sound;
    $('set-big').checked = state.settings.big;
    const notes = { unsupported: t('say.note.unsupported'), none: t('say.note.none') };
    $('set-speech-note').textContent = notes[st] || '';
  }

  function say(text, msgId) {
    const res = speaker.speak(text);
    $(msgId).textContent =
      res === 'spoken' ? '' : res === 'error' ? t('say.error') : t('say.novoice');
    if (res === 'novoice' || res === 'unsupported') renderSpeechUi();
  }

  // ================================================================ タブ
  const tabs = ['tokei', 'yotei', 'asobu'];
  let currentTab = 'tokei';
  function showTab(name, focus = false) {
    if (name !== currentTab) {
      speaker.cancel();
      $('say-main-msg').textContent = '';
      $('say-play-msg').textContent = '';
    }
    currentTab = name;
    for (const t of tabs) {
      const on = t === name;
      const tab = $(`tab-${t}`);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
      $(`panel-${t}`).hidden = !on;
      if (on && focus) tab.focus();
    }
    if (name === 'asobu') enterPlay();
  }
  tabs.forEach((t, i) => {
    const tab = $(`tab-${t}`);
    tab.addEventListener('click', () => showTab(t));
    tab.addEventListener('keydown', (e) => {
      let j = null;
      if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
      if (e.key === 'ArrowLeft') j = (i + tabs.length - 1) % tabs.length;
      if (e.key === 'Home') j = 0;
      if (e.key === 'End') j = tabs.length - 1;
      if (j === null) return;
      e.preventDefault();
      showTab(tabs[j], true);
    });
  });

  // ================================================================ とけい
  let live = true; // true: いまの時刻を出す / false: 指で動かしている
  const mainClock = createClock($('clock-main'), {
    label: t('clock.main.label'),
    total: nowTotal(),
    step: state.settings.step,
    onChange: (total, how) => {
      if (how !== 'set') live = false;
      renderMain();
    },
  });

  function renderMain() {
    const total = mainClock.getTotal();
    const ap = ampmOf(total);
    const badge = $('main-ampm');
    if (badge.getAttribute('data-ampm') !== ap.key) {
      badge.setAttribute('data-ampm', ap.key);
      $('main-ampm-icon').innerHTML = uiIconSvg(ap.key === 'gozen' ? 'sun' : 'moon');
    }
    $('main-ampm-text').textContent = fmt().ampmLabel(total);
    $('main-time').textContent = fmt().clock(total, { ampm: false });
    const dig = digitalTime(total, state.settings.digital);
    $('main-digital').textContent = dig;
    $('main-digital').hidden = !dig;
    $('main-hands').textContent = fmt().hands(total);
    $('main-mode').textContent = live ? t('main.live') : t('main.moving');
    $('btn-now').hidden = live;
    const timerOn = !!state.timer && !isDone(state.timer);
    $('btn-timer-stop').hidden = !timerOn;
    if (live && timerOn) {
      // いろタイマーは 予定の扇形より先に見せる
      mainClock.setSector(timerArc(state.timer));
      $('main-next').textContent = timerWords(state.timer);
    } else if (live && timerDoneText) {
      mainClock.setSector(null);
      $('main-next').textContent = timerDoneText;
    } else if (live) {
      const arc = arcToNext(total, state.events);
      mainClock.setSector(arc);
      if (arc) {
        const when = arc.tomorrow ? t('main.next.tomorrow') : '';
        $('main-next').textContent = t('main.next', { when, name: arc.event.name, until: fmt().until(arc.minutesUntil) });
      } else {
        $('main-next').textContent = t('main.next.none');
      }
    } else {
      mainClock.setSector(null);
      $('main-next').textContent = '';
    }
    renderDay();
  }

  // きょうの よてい の列。押すと針がその時刻へ（いまの じこく で戻る）
  let dayKey = '';
  function renderDay() {
    const rows = dayTimeline(nowTotal(), state.events);
    $('day').hidden = rows.length === 0;
    const key = getLang() + JSON.stringify(rows.map((r) => [r.event.id, r.event.time, r.event.name, r.event.icon, r.state]));
    if (key === dayKey) return; // 1分ごとの tick で 作りなおさない（フォーカスを消さない）
    dayKey = key;
    const mark = { done: t('day.done'), next: t('day.next'), later: '' };
    $('day-list').innerHTML = rows
      .map((r) => {
        const e = r.event;
        const when = r.tomorrow ? t('day.tomorrow') : '';
        const m = mark[r.state] ? t('day.label.mark', { mark: when + mark[r.state] }) : '';
        const label = t('day.label', { name: e.name, time: fmt().clock(e.time), mark: m });
        return `<li class="day-item is-${r.state}"><button type="button" class="day-btn" data-time="${e.time}" aria-label="${escapeHtml(label)}">${iconSvg(e.icon, 'ev-icon day-icon')}<span class="day-name">${escapeHtml(e.name)}</span><span class="day-time">${escapeHtml(fmt().clock(e.time, { ampm: false }))}</span><span class="day-mark">${mark[r.state] ? when + mark[r.state] : ''}</span></button></li>`;
      })
      .join('');
  }
  $('day-list').addEventListener('click', (e) => {
    const btn = e.target.closest('.day-btn');
    if (!btn) return;
    live = false;
    mainClock.setTotal(Number(btn.dataset.time));
    renderMain();
  });

  function tick() {
    if (state.timer && isDone(state.timer)) finishTimer();
    if (live) mainClock.setTotal(nowTotal());
    if (live && (state.timer || timerDoneText)) renderMain(); // 分が変わらなくても扇形を小さくする
  }

  // ================================================================ いろタイマー
  let timerDoneText = '';
  let timerDoneAt = 0;
  function finishTimer() {
    // ずっと前に終わっていた（閉じている間に終わった）ときは、だまって消す
    const justNow = Date.now() - state.timer.end < 60000;
    state = { ...state, timer: null };
    persist();
    if (!justNow) return;
    timerDoneText = t('timer.done');
    timerDoneAt = Date.now();
    if (state.settings.sound) chime.play(); // はじめる を押したときに用意してあれば鳴る
  }
  for (const b of Array.from(doc.querySelectorAll('.btn-timer'))) {
    b.addEventListener('click', () => {
      if (state.settings.sound) chime.unlock(); // 押したときに 音を用意しておく
      state = { ...state, timer: startTimer(Number(b.dataset.min)) };
      persist();
      timerDoneText = '';
      live = true;
      mainClock.setTotal(nowTotal());
      renderMain();
    });
  }
  $('btn-timer-stop').addEventListener('click', () => {
    state = { ...state, timer: null };
    persist();
    timerDoneText = '';
    renderMain();
    const first = doc.querySelector('.btn-timer');
    if (first) first.focus();
  });
  // 「おしまい！」は 1ぷん だけ出す
  win.setInterval(() => {
    if (timerDoneText && Date.now() - timerDoneAt > 60000) {
      timerDoneText = '';
      renderMain();
    }
  }, 5000);
  $('btn-now').addEventListener('click', () => {
    live = true;
    mainClock.setTotal(nowTotal());
    renderMain();
  });
  win.setInterval(tick, 5000);
  // 別のアプリから戻ってきたら、すぐ今の時刻に合わせる。離れるときは読み上げを止める
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) speaker.cancel();
    else tick();
  });
  $('say-main').addEventListener('click', () => {
    const total = mainClock.getTotal();
    let text = fmt().speakClock(total);
    if (live && state.timer && !isDone(state.timer)) {
      text = joinSentences(text, t('timer.left', { until: fmt().speakUntil(Math.ceil(remainingMs(state.timer) / 60000)) }));
    } else if (live) {
      const arc = arcToNext(total, state.events);
      if (arc) {
        const when = arc.tomorrow ? t('main.next.tomorrow') : '';
        text = joinSentences(text, t('main.next', { when, name: arc.event.name, until: fmt().speakUntil(arc.minutesUntil) }));
      }
    }
    say(text, 'say-main-msg');
  });

  function renderStep() {
    const s = state.settings.step;
    $('step-5').setAttribute('aria-pressed', s === 5 ? 'true' : 'false');
    $('step-1').setAttribute('aria-pressed', s === 1 ? 'true' : 'false');
    mainClock.setStep(s);
  }
  $('step-5').addEventListener('click', () => {
    state = setSettings(state, { step: 5 });
    persist();
    renderStep();
  });
  $('step-1').addEventListener('click', () => {
    state = setSettings(state, { step: 1 });
    persist();
    renderStep();
  });

  // ================================================================ よてい
  let editingId = null;
  let pickedIcon = EVENT_ICONS[1].key;

  const grid = $('icon-grid');
  grid.innerHTML = EVENT_ICONS.map(
    (ic) =>
      `<label class="icon-opt"><input type="radio" name="icon" value="${ic.key}">${iconSvg(ic.key)}<span data-i18n="icon.${ic.key}">${t(`icon.${ic.key}`)}</span></label>`
  ).join('');
  const iconInputs = () => Array.from(grid.querySelectorAll('input[name="icon"]'));
  function setPickedIcon(key) {
    pickedIcon = key;
    for (const input of iconInputs()) input.checked = input.value === key;
  }
  for (const input of iconInputs()) {
    input.addEventListener('change', () => {
      if (input.checked) pickedIcon = input.value;
    });
  }
  setPickedIcon(pickedIcon);

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function renderEvents() {
    const list = $('event-list');
    list.innerHTML = state.events
      .map(
        (ev) => `<li class="event">
  <span class="event-icon">${iconSvg(ev.icon)}</span>
  <span class="event-name">${escapeHtml(ev.name)}</span>
  <span class="event-time">${escapeHtml(fmt().clock(ev.time))}</span>
  <span class="event-actions">
    <button type="button" class="btn btn-small" data-edit="${ev.id}" aria-label="${escapeHtml(t('event.edit.aria', { name: ev.name }))}">${t('event.edit')}</button>
    ${
      armedDeleteId === ev.id
        ? `<button type="button" class="btn btn-small btn-danger is-armed" data-del="${ev.id}" aria-label="${escapeHtml(t('event.del.armed.aria', { name: ev.name }))}">${t('event.del.armed')}</button>`
        : `<button type="button" class="btn btn-small" data-del="${ev.id}" aria-label="${escapeHtml(t('event.del.aria', { name: ev.name }))}">${t('event.del')}</button>`
    }
  </span>
</li>`
      )
      .join('');
    for (const b of list.querySelectorAll('[data-edit]')) {
      b.addEventListener('click', () => startEdit(b.getAttribute('data-edit')));
    }
    for (const b of list.querySelectorAll('[data-del]')) {
      b.addEventListener('click', () => onDeletePress(b.getAttribute('data-del')));
    }
    $('event-empty').hidden = state.events.length > 0;
    const full = state.events.length >= MAX_EVENTS && editingId === null;
    $('btn-save').disabled = full;
    if (full) $('form-msg').textContent = t('form.full');
  }

  // 予定の「けす」は 2回おし（1回目で「もういちど おすと けす」に変わる）。
  // confirm() はプレビュー枠などで使えないので、ページの中で確かめる。
  let armedDeleteId = null;
  let armTimer = null;
  function disarmDelete() {
    armedDeleteId = null;
    if (armTimer !== null) win.clearTimeout(armTimer);
    armTimer = null;
  }
  function focusDeleteButton(id) {
    const b = Array.from($('event-list').querySelectorAll('[data-del]')).find((x) => x.getAttribute('data-del') === id);
    if (b) b.focus();
  }
  function onDeletePress(id) {
    const ev = state.events.find((e) => e.id === id);
    if (!ev) return;
    if (armedDeleteId !== id) {
      disarmDelete();
      armedDeleteId = id;
      armTimer = win.setTimeout(() => {
        disarmDelete();
        renderEvents();
        $('list-msg').textContent = '';
      }, ARM_DELETE_MS);
      renderEvents();
      focusDeleteButton(id);
      $('list-msg').textContent = t('event.del.ask', { name: ev.name });
      return;
    }
    disarmDelete();
    state = removeEvent(state, id);
    if (editingId === id) resetForm();
    persist();
    renderAll();
    $('list-msg').textContent = t('event.del.done', { name: ev.name });
  }

  function startEdit(id) {
    disarmDelete();
    const ev = state.events.find((e) => e.id === id);
    if (!ev) return;
    editingId = id;
    setPickedIcon(ev.icon);
    $('ev-name').value = ev.name;
    $('ev-time').value = toTimeInput(ev.time);
    renderFormTitles();
    $('btn-save').disabled = false;
    $('btn-cancel').hidden = false;
    $('form-msg').textContent = '';
    $('ev-name').focus();
  }

  function resetForm() {
    editingId = null;
    $('ev-name').value = '';
    renderFormTitles();
    $('btn-cancel').hidden = true;
  }
  function renderFormTitles() {
    $('form-title').textContent = editingId ? t('form.edit.title') : t('form.add.title');
    $('btn-save').textContent = editingId ? t('form.edit') : t('form.add');
  }
  $('btn-cancel').addEventListener('click', () => {
    resetForm();
    renderEvents();
    $('form-msg').textContent = '';
  });

  $('event-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const time = parseTimeInput($('ev-time').value);
    if (time === null) {
      $('form-msg').textContent = t('form.notime');
      return;
    }
    const fields = { icon: pickedIcon, name: $('ev-name').value, time };
    const res = editingId ? updateEvent(state, editingId, fields) : addEvent(state, fields);
    if (!res.ok) {
      $('form-msg').textContent = res.error === 'full' ? t('form.full') : t('form.notime');
      return;
    }
    state = res.state;
    persist();
    const key = editingId ? 'form.edited' : 'form.added';
    resetForm();
    renderAll();
    $('form-msg').textContent = t(key, { name: res.event.name, time: fmt().clock(res.event.time) });
  });

  $('btn-starter').addEventListener('click', () => {
    const res = addStarterEvents(state);
    if (res.added === 0) return;
    state = res.state;
    persist();
    renderAll();
    $('list-msg').textContent = t('yotei.starter.done', { n: res.added });
    const first = $('event-list').querySelector('button');
    if (first) first.focus();
  });

  // シールを ぜんぶ けす: confirm() の代わりに、ページの中の「はい／いいえ」で確かめる
  function closeClearConfirm(focusBack) {
    $('clear-confirm').hidden = true;
    $('btn-clear-stickers').hidden = false;
    if (focusBack) $('btn-clear-stickers').focus();
  }
  $('btn-clear-stickers').addEventListener('click', () => {
    const hasRecord = progressRows(state.progress).length > 0;
    if (state.stickers.length === 0 && !hasRecord) {
      $('clear-msg').textContent = t('clear.nothing');
      return;
    }
    $('clear-msg').textContent = '';
    $('clear-q').textContent = t('clear.ask', { n: state.stickers.length });
    $('clear-confirm').hidden = false;
    $('btn-clear-stickers').hidden = true;
    $('clear-no').focus();
  });
  $('clear-no').addEventListener('click', () => {
    closeClearConfirm(true);
    $('clear-msg').textContent = t('clear.kept');
  });
  $('clear-yes').addEventListener('click', () => {
    state = clearStickers(state);
    persist();
    renderStickers();
    renderProgress();
    closeClearConfirm(true);
    $('clear-msg').textContent = t('clear.done');
  });
  $('parents').addEventListener('toggle', () => {
    if (!$('parents').open) closeClearConfirm(false);
  });

  // 設定（おうちの かたへ）
  $('set-speech').addEventListener('change', () => {
    state = setSettings(state, { speech: $('set-speech').checked });
    persist();
    if (!state.settings.speech) speaker.cancel();
    renderSpeechUi();
  });
  $('set-sound').addEventListener('change', () => {
    state = setSettings(state, { sound: $('set-sound').checked });
    persist();
  });
  function applyBig() {
    doc.documentElement.classList.toggle('is-big', state.settings.big);
  }
  for (const r of Array.from(doc.querySelectorAll('input[name="digital"]'))) {
    r.checked = r.value === state.settings.digital;
    r.addEventListener('change', () => {
      if (!r.checked) return;
      state = setSettings(state, { digital: r.value });
      persist();
      renderMain();
      if (round) renderDigitalQ();
    });
  }
  $('set-big').addEventListener('change', () => {
    state = setSettings(state, { big: $('set-big').checked });
    persist();
    applyBig();
  });
  applyBig();

  // ことば（おうちの かたへ）。auto は端末の言語に合わせる
  const langSelect = $('set-lang');
  langSelect.innerHTML =
    `<option value="auto">${escapeHtml(t('settings.lang.auto'))}</option>` +
    LANGS.map((l) => `<option value="${l.id}" lang="${l.htmlLang}">${escapeHtml(l.name)}</option>`).join('');
  langSelect.value = state.settings.lang;
  langSelect.addEventListener('change', () => {
    state = setSettings(state, { lang: langSelect.value });
    persist();
    applyLanguage();
  });

  // ================================================================ あそぶ
  let round = null;
  const playClock = createClock($('clock-play'), {
    label: t('clock.play.label'),
    total: 0,
    step: 5,
    showAmPm: false,
    onChange: () => {
      if (round && !round.answered) $('feedback').textContent = '';
    },
    // 正解のあとは針が止まる。さわったら「つぎの もんだい」を教える
    onLockedPress: () => {
      if (isChoiceRound(round) && !round.answered) {
        $('feedback').textContent = t('fb.choose');
        return;
      }
      if (!round || !round.answered) return;
      $('feedback').textContent = t('fb.locked', { correct: correctText });
      const next = $('btn-next');
      next.classList.remove('nudge');
      void next.offsetWidth; // アニメーションをもう一度うごかす
      next.classList.add('nudge');
    },
  });
  let correctText = '';
  /** ボタンから選ぶ問題（時計は止めて見せる） */
  function isChoiceRound(r) {
    return !!(r && (r.kind === 'until' || r.kind === 'read' || r.kind === 'digital'));
  }

  $('level-row').innerHTML = LEVELS.map(
    (l) => `<label class="pill"><input type="radio" name="level" value="${l.id}"><span data-i18n="level.${l.id}">${t(`level.${l.id}`)}</span></label>`
  ).join('');
  const radios = (name) => Array.from(doc.querySelectorAll(`input[name="${name}"]`));

  function renderChoices() {
    for (const r of radios('source')) r.checked = r.value === state.settings.source;
    for (const r of radios('level')) r.checked = r.value === state.settings.level;
    const fromEvents = state.settings.source === 'events' && state.events.length > 0;
    // よていで・あと なんぷん は むずかしさを使わないので、見せない（押せない選択肢を出さない）
    $('level-set').hidden = fromEvents || state.settings.source === 'until';
    $('until-level-set').hidden = state.settings.source !== 'until';
    for (const r of radios('untilHard')) r.checked = (r.value === '1') === state.settings.untilHard;
  }
  for (const r of radios('source')) {
    r.addEventListener('change', () => {
      if (!r.checked) return;
      state = setSettings(state, { source: r.value });
      persist();
      renderChoices();
      nextQuestion();
    });
  }
  for (const r of radios('untilHard')) {
    r.addEventListener('change', () => {
      if (!r.checked) return;
      state = setSettings(state, { untilHard: r.value === '1' });
      persist();
      renderChoices();
      nextQuestion();
    });
  }
  for (const r of radios('level')) {
    r.addEventListener('change', () => {
      if (!r.checked) return;
      state = setSettings(state, { level: r.value });
      persist();
      renderChoices();
      nextQuestion();
    });
  }

  function renderQuestion() {
    if (round.kind === 'digital') {
      const d = digitalText(round);
      $('q-icon').innerHTML = uiIconSvg(ampmOf(round.total).key === 'gozen' ? 'sun' : 'moon');
      $('q-lead').textContent = d.lead;
      $('q-time').textContent = d.ask;
      $('until-choices').innerHTML = round.choices
        .map((v) => `<button type="button" class="btn btn-big until-choice digital-choice" data-v="${v}">${digitalLabel(v)}</button>`)
        .join('');
      renderDigitalQ();
      renderPlayButtons();
      return;
    }
    if (round.kind === 'read') {
      $('q-icon').innerHTML = '';
      $('q-lead').textContent = t('q.read');
      $('q-time').textContent = t('q.read.sub');
      $('until-choices').innerHTML = round.choices
        .map((c) => `<button type="button" class="btn btn-big until-choice" data-v="${choiceKey(c)}">${readLabel(c, round.level)}</button>`)
        .join('');
      renderDigitalQ();
      renderPlayButtons();
      return;
    }
    if (round.kind === 'until') {
      const t = untilText(round);
      $('q-icon').innerHTML = round.event ? iconSvg(round.event.icon, 'ev-icon q-svg') : '';
      $('q-lead').textContent = t.lead;
      $('q-time').textContent = t.ask;
      $('until-choices').innerHTML = round.choices
        .map((m) => `<button type="button" class="btn btn-big until-choice" data-v="${m}">${choiceLabel(m)}</button>`)
        .join('');
      renderDigitalQ();
      renderPlayButtons();
      return;
    }
    $('until-choices').innerHTML = '';
    const { q, event } = round;
    if (event) {
      $('q-icon').innerHTML = iconSvg(event.icon, 'ev-icon q-svg');
      $('q-lead').textContent = t('q.set.event', { name: event.name });
      $('q-time').textContent = fmt().clock(event.time, { ampm: true });
    } else {
      $('q-icon').innerHTML = '';
      $('q-lead').textContent = t('q.set');
      $('q-time').textContent = fmt().time(q.hour, q.minute, { half: q.minute === 30 });
    }
    renderDigitalQ();
    renderPlayButtons();
  }

  // デジタル表示（予定の問題・あと なんぷん のときだけ。いろいろ は ごぜん／ごご が決まらない）
  function renderDigitalQ() {
    const mode = state.settings.digital;
    let text = '';
    if (round && round.kind === 'digital') {
      text = ''; // 答えになってしまうので出さない
    } else if (round && round.kind === 'until') {
      const a = digitalTime(round.start, mode);
      const b = digitalTime(round.target, mode);
      text = a && b ? `${a} → ${b}` : '';
    } else if (round && round.event) {
      text = digitalTime(round.event.time, mode);
    }
    $('q-digital').textContent = text;
    $('q-digital').hidden = !text;
  }

  // 答え合わせ前: 「できた」「べつの もんだい」。正解のあと: 「つぎの もんだい」だけを大きく
  function renderPlayButtons() {
    const done = !!(round && round.answered);
    const choose = isChoiceRound(round);
    $('btn-check').hidden = done || choose;
    $('btn-check').disabled = done || choose;
    $('until-choices').hidden = !choose || done;
    const next = $('btn-next');
    next.textContent = done ? t('play.next') : t('play.other');
    next.classList.toggle('btn-primary', done);
    next.classList.toggle('btn-big', done);
    $('clock-play').classList.toggle('is-done', done);
  }

  function nextQuestion() {
    round = newRound(state, Math.random, round);
    hideLevelUp();
    playClock.setStep(round.step);
    playClock.setSector(null);
    // あと なんぷん・なんじ？: 時計は止めて見せるだけ
    playClock.setInteractive(!isChoiceRound(round));
    playClock.setTotal(round.kind === 'read' || round.kind === 'digital' ? round.total : round.start);
    const sourceNote =
      state.settings.source === 'events' && state.events.length === 0
        ? t('q.noevents')
        : '';
    $('feedback').textContent = sourceNote;
    $('say-play-msg').textContent = '';
    correctText = '';
    renderQuestion();
  }

  // よてい画面で予定を変えてから戻ってきたら、古い問題は作りなおす
  function enterPlay() {
    if (isRoundStale(state, round)) nextQuestion();
    else renderPlayButtons();
  }

  $('btn-check').addEventListener('click', () => {
    if (!round) return;
    const answer = playClock.getTotal();
    const before = summarize(state.stickers);
    const key = roundKey(round, state.settings);
    const attempt = { missed: !!round.missed, already: !!round.answered };
    const res = checkAnswer(state, round, answer);
    round = res.correct ? res.round : { ...res.round, missed: true };
    // res.state はシールを足した state（まちがいなら そのまま）。そこへ きろくを足す
    state = { ...res.state, progress: recordAttempt(res.state.progress, key, { ...attempt, correct: res.correct }) };
    persist();
    renderProgress();
    if (res.correct) {
      const { hour, minute } = splitTotal(answer);
      const words = fmt().time(hour % 12 || 12, minute);
      const who = round.event ? t('fb.correct.who', { name: round.event.name }) : '';
      correctText = t('fb.correct', { who, words });
      $('feedback').textContent = `${correctText}${gap()}${t('fb.sticker')}${res.sticker ? awardText(before) : ''}`;
      if (!attempt.already) offerLevelUp(key);
      playClock.setInteractive(false);
      if (res.sticker && state.settings.sound) chime.play(); // ボタンを押したときなので音を鳴らせる
      renderStickers(res.sticker ? true : false);
      renderPlayButtons();
      $('btn-next').focus();
    } else {
      const far = res.hint.minutes > 15 ? 'far' : 'near';
      const way = res.hint.direction === 'forward' ? 'fwd' : 'back';
      $('feedback').textContent = t(`fb.hint.${far}.${way}`);
    }
  });
  $('btn-next').addEventListener('click', nextQuestion);

  // 1かいで せいかい が 5もん つづいたら、つぎの むずかしさを すすめる（いろいろ のときだけ）
  let levelUpTo = null;
  function offerLevelUp(key) {
    if (state.settings.source !== 'random') return;
    const next = suggestNextLevel(state.progress, key);
    if (!next) return;
    levelUpTo = next.id;
    $('level-up-text').textContent = t('play.levelup', { n: state.progress[key].streak, level: t(`level.${next.id}`) });
    $('level-up').hidden = false;
  }
  function hideLevelUp() {
    levelUpTo = null;
    $('level-up').hidden = true;
  }
  $('btn-level-up').addEventListener('click', () => {
    if (!levelUpTo) return;
    state = setSettings(state, { level: levelUpTo });
    persist();
    hideLevelUp();
    renderChoices();
    nextQuestion();
  });

  // おうちの かたへ の きろく
  function renderProgress() {
    const rows = progressRows(state.progress);
    $('progress-empty').hidden = rows.length > 0;
    $('progress-table').hidden = rows.length === 0;
    $('progress-body').innerHTML = rows
      .map((r) => `<tr><th scope="row">${r.label}</th><td>${r.correct}</td><td>${r.first}</td></tr>`)
      .join('');
  }

  // 新しい しゅるい・メダル・ずかん コンプリート のひとこと
  function awardText(before) {
    const got = newlyEarned(before, summarize(state.stickers));
    let extra = '';
    const sp = gap();
    if (got.complete) extra += sp + t('fb.complete');
    else if (got.kind) extra += sp + t('fb.newkind');
    if (got.medal) extra += sp + t('fb.medal');
    return extra;
  }

  // あと なんぷん: 3つの ボタンから えらぶ
  $('until-choices').addEventListener('click', (e) => {
    const btn = e.target.closest('.until-choice');
    if (!btn || !round || round.answered || !isChoiceRound(round)) return;
    if (btn.getAttribute('aria-disabled') === 'true') return; // もう えらんだ まちがい
    const choice = Number(btn.dataset.v);
    const before = summarize(state.stickers);
    const attempt = { missed: !!round.missed, already: !!round.answered };
    const isRead = round.kind === 'read';
    const isDigital = round.kind === 'digital';
    const res = isDigital ? checkDigital(state, round, choice) : isRead ? checkRead(state, round, choice) : checkUntil(state, round, choice);
    const key = roundKey(round, state.settings);
    round = res.correct ? res.round : { ...res.round, missed: true };
    state = { ...res.state, progress: recordAttempt(res.state.progress, key, { ...attempt, correct: res.correct }) };
    persist();
    renderProgress();
    if (res.correct) {
      const words = isDigital ? digitalLabel(round.total) : isRead ? readLabel(round.q, round.level) : choiceLabel(round.minutes);
      correctText = t('fb.correct', { who: '', words });
      $('feedback').textContent = `${correctText}${gap()}${t('fb.sticker')}${res.sticker ? awardText(before) : ''}`;
      if (round.kind === 'until') playClock.setSector(untilArc(round));
      if (res.sticker && state.settings.sound) chime.play();
      renderStickers(!!res.sticker);
      renderPlayButtons();
      $('btn-next').focus();
    } else {
      // disabled にすると キーボードの人のフォーカスが消えるので、aria-disabled と見た目だけ変える
      btn.setAttribute('aria-disabled', 'true');
      $('feedback').textContent = t('fb.miss', { hint: isDigital ? digitalHint(round) : isRead ? readHint(round) : untilHint(round) });
    }
  });
  $('say-play').addEventListener('click', () => {
    if (!round) return;
    const text =
      round.kind === 'until'
        ? speakUntilQuestion(round)
        : round.kind === 'digital'
          ? speakDigitalQuestion(round)
          : round.kind === 'read'
          ? t('q.read.speak')
          : round.event
            ? t('q.set.event.speak', { name: round.event.name, time: fmt().speakClock(round.event.time, { ampm: true }) })
            : t('q.set.speak', { time: fmt().speakTimeHM(round.q.hour, round.q.minute, { half: round.q.minute === 30 }) });
    say(text, 'say-play-msg');
  });

  function renderStickers(justGot = false) {
    const all = state.stickers;
    const sum = summarize(all);
    $('sticker-summary').innerHTML = summaryLines(sum).map((l) => `<p>${l}</p>`).join('');
    const medals = Math.min(sum.medals, MEDALS_SHOWN);
    $('medal-row').innerHTML =
      sum.medals === 0
        ? ''
        : Array.from({ length: medals }, () => `<span class="medal-cell">${medalSvg()}</span>`).join('') +
          `<span class="medal-count">${t('stickers.medals', { n: sum.medals })}</span>`;
    $('zukan-title').textContent = t('stickers.zukan', { have: sum.kindsCount, all: sum.kindsTotal });
    const lastKind = justGot && all.length ? kindIndex(all[all.length - 1]) : -1;
    const cells = [];
    for (let s = 0; s < STICKER_SHAPES.length; s++) {
      for (let c = 0; c < STICKER_COLORS.length; c++) {
        const k = kindIndex({ s, c });
        const isNew = k === lastKind && justGot ? ' is-new' : '';
        cells.push(`<span class="zukan-cell${isNew}">${zukanSvg(s, c, sum.kinds.has(k))}</span>`);
      }
    }
    $('zukan-grid').innerHTML = cells.join('');
    $('sticker-count').textContent = all.length === 0 ? '' : t('stickers.recent', { n: Math.min(all.length, STICKERS_SHOWN) });
    const shown = all.slice(-STICKERS_SHOWN);
    $('sticker-grid').innerHTML = shown
      .map((s, i) => `<span class="sticker-cell${justGot && i === shown.length - 1 ? ' is-new' : ''}">${stickerSvg(s)}</span>`)
      .join('');
  }

  // ================================================================ まとめて描く
  function renderAll() {
    renderEvents();
    renderMain();
    renderChoices();
  }

  /** 言語を変えたとき: 決まった文を入れかえ、ぜんぶ描きなおす */
  function applyLanguage() {
    setLang(resolveLang(state.settings.lang, navLangs()));
    speaker.cancel();
    applyStatic();
    renderSayButtons();
    langSelect.options[0].textContent = t('settings.lang.auto');
    mainClock.setLabel(t('clock.main.label'));
    playClock.setLabel(t('clock.play.label'));
    renderFormTitles();
    dayKey = '';
    renderAll();
    renderStickers();
    renderProgress();
    renderSpeechUi();
    if (round) {
      renderQuestion();
      $('feedback').textContent = '';
    }
  }

  applyStatic();
  renderStep();
  renderAll();
  renderStickers();
  renderProgress();
  renderSpeechUi();
  showTab('tokei');

  // オフラインで開けるように（http / https のときだけ）
  // 新しい版が待っているときは、上に「いれかえる」を出す（押すまで入れかえない）
  registerServiceWorker(win, (worker) => {
    $('update-bar').hidden = false;
    $('btn-update').onclick = () => {
      $('btn-update').disabled = true;
      applyUpdate(worker, win.navigator.serviceWorker, () => win.location.reload());
    };
  });

  // テスト用に中を少し見せる
  return {
    getState: () => state,
    getRound: () => round,
    mainClock,
    playClock,
    speaker,
    chime,
    iconByKey,
    levelById,
  };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__TOKEIYOMI_NO_AUTOSTART__) {
  const start = () => init(window);
  if (window.document.readyState === 'loading') {
    window.document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}

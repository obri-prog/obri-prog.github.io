// よみあげ: 端末の中にある日本語の声（voice.localService が true）だけを使う。
// 外に送る声（オンラインの声）は選ばない。声を決めずに読ませると端末が外の声を使うことがあるので、
// 声が見つからないときは読まない。

/** 言語ごとに、先に選ぶ地域（ja → ja-JP など） */
const PREFERRED = { ja: 'ja-jp', en: 'en-us', zh: 'zh-cn', ko: 'ko-kr', es: 'es-es', fr: 'fr-fr' };

/** 声の一覧から、端末の中の その言語の声を 1 つ選ぶ。無ければ null */
export function pickLocalVoice(voices, lang = 'ja') {
  if (!Array.isArray(voices)) return null;
  const base = String(lang).toLowerCase().split(/[-_]/)[0];
  const re = new RegExp(`^${base}(?:[-_]|$)`, 'i');
  const list = voices.filter((v) => v && v.localService === true && typeof v.lang === 'string' && re.test(v.lang.trim()));
  if (list.length === 0) return null;
  const pref = PREFERRED[base];
  return (
    list.find((v) => v.default === true) ||
    (pref && list.find((v) => v.lang.trim().toLowerCase().replace('_', '-') === pref)) ||
    list[0]
  );
}

/** 端末の中の日本語の声（前からある名前） */
export function pickLocalJapaneseVoice(voices) {
  return pickLocalVoice(voices, 'ja');
}

function listVoices(synth) {
  try {
    const list = synth.getVoices();
    return Array.isArray(list) ? list : Array.from(list || []);
  } catch {
    return [];
  }
}

/**
 * 読み上げの係をつくる。win には window を渡す（テストでは偽物）。
 * status(): 'unsupported'（読み上げが無い）/ 'unknown'（声の一覧がまだ来ていない）/ 'none'（日本語の声が無い）/ 'ok'
 * speak(text): 'spoken' / 'novoice' / 'unsupported' / 'error'
 */
export function createSpeaker(win, { onStatus, getLang } = {}) {
  const langNow = () => (typeof getLang === 'function' ? getLang() : 'ja');
  let synth = null;
  let Utterance = null;
  try {
    synth = win && win.speechSynthesis ? win.speechSynthesis : null;
    Utterance = win && typeof win.SpeechSynthesisUtterance === 'function' ? win.SpeechSynthesisUtterance : null;
  } catch {
    synth = null;
  }
  const supported = !!(synth && Utterance && typeof synth.speak === 'function');

  function status() {
    if (!supported) return 'unsupported';
    const voices = listVoices(synth);
    if (voices.length === 0) return 'unknown';
    return pickLocalVoice(voices, langNow()) ? 'ok' : 'none';
  }

  if (supported && typeof onStatus === 'function') {
    const notify = () => {
      try {
        onStatus(status());
      } catch {
        /* 画面の更新に失敗しても読み上げは止めない */
      }
    };
    try {
      if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', notify);
      else synth.onvoiceschanged = notify;
    } catch {
      /* 声の一覧の知らせが無い端末もある */
    }
  }

  function cancel() {
    if (!supported) return;
    try {
      synth.cancel();
    } catch {
      /* 無視 */
    }
  }

  function speak(text) {
    if (!supported) return 'unsupported';
    const voice = pickLocalVoice(listVoices(synth), langNow());
    if (!voice) return 'novoice';
    try {
      synth.cancel();
      const u = new Utterance(String(text));
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.9;
      u.pitch = 1;
      synth.speak(u);
      return 'spoken';
    } catch {
      return 'error';
    }
  }

  return { status, speak, cancel, supported };
}

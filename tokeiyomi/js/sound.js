// せいかいの おと: Web Audio で短い音を合成する（音のファイルは使わない）。
// AudioContext は、はじめて鳴らすとき（ボタンを押したとき）にだけ作る。失敗しても画面は止めない。

/** 鳴らす音の並び（秒）。ド→ミ→ソ のように上がる短い音 */
export const CHIME_NOTES = [
  { freq: 784, start: 0, dur: 0.12 },
  { freq: 988, start: 0.1, dur: 0.12 },
  { freq: 1319, start: 0.2, dur: 0.26 },
];

export const CHIME_VOLUME = 0.18;

/** 音が鳴り終わるまでの長さ（秒） */
export function chimeLength(notes = CHIME_NOTES) {
  return notes.reduce((end, n) => Math.max(end, n.start + n.dur), 0);
}

export function createChime(win) {
  let ctx = null;
  let broken = false;

  function context() {
    if (ctx || broken) return ctx;
    try {
      const AC = win && (win.AudioContext || win.webkitAudioContext);
      if (typeof AC !== 'function') {
        broken = true;
        return null;
      }
      ctx = new AC();
    } catch {
      broken = true;
      ctx = null;
    }
    return ctx;
  }

  /** 鳴らせたら true。鳴らせない環境・失敗は false（例外は外に出さない） */
  function play() {
    const ac = context();
    if (!ac) return false;
    try {
      if (ac.state === 'suspended' && typeof ac.resume === 'function') {
        const p = ac.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      const t0 = ac.currentTime + 0.02;
      for (const n of CHIME_NOTES) {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, t0 + n.start);
        gain.gain.setValueAtTime(0.0001, t0 + n.start);
        gain.gain.exponentialRampToValueAtTime(CHIME_VOLUME, t0 + n.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t0 + n.start);
        osc.stop(t0 + n.start + n.dur + 0.02);
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 音は出さずに用意だけする（ボタンを押したときに呼ぶ）。あとでボタン以外のとき（タイマーのおわり）に鳴らせるように。
   * 用意できたら true
   */
  function unlock() {
    const ac = context();
    if (!ac) return false;
    try {
      if (ac.state === 'suspended' && typeof ac.resume === 'function') {
        const p = ac.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  return { play, unlock, hasContext: () => ctx !== null };
}

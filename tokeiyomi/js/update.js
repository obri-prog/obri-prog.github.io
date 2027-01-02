// 新しい版の入れかえ。Service Worker の登録と「あたらしい ばん」の知らせだけを受け持つ（DOM なし）。
// 新しい sw.js は install のあと待つ。画面で「いれかえる」を押したときだけ SKIP_WAITING を送り、
// 切り替わったら1回だけ再読み込みする（古い画面と新しいキャッシュが混ざらないように）。

export const SKIP_WAITING = 'SKIP_WAITING';

/**
 * 待っている新しい版を見つけたら onWaiting(worker) を呼ぶ。
 * いまの画面を動かしている版（controller）が無いとき＝はじめて入れたときは知らせない。
 */
export function watchUpdate(reg, container, onWaiting) {
  if (!reg) return;
  const hasController = () => Boolean(container && container.controller);
  if (reg.waiting && hasController()) onWaiting(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && hasController()) onWaiting(worker);
    });
  });
}

/** 「いれかえる」: 待っている版に合図し、切り替わったら1回だけ reload する */
export function applyUpdate(worker, container, reload) {
  let done = false;
  container.addEventListener('controllerchange', () => {
    if (done) return;
    done = true;
    reload();
  });
  worker.postMessage({ type: SKIP_WAITING });
}

/** 登録して watchUpdate につなぐ。使えない環境では何もしない。戻り値は Promise（失敗しても reject しない） */
export function registerServiceWorker(win, onWaiting) {
  try {
    const proto = win.location && win.location.protocol;
    const container = win.navigator && win.navigator.serviceWorker;
    if (!container || (proto !== 'https:' && proto !== 'http:')) return Promise.resolve(null);
    return container
      .register('./sw.js')
      .then((reg) => {
        watchUpdate(reg, container, onWaiting);
        return reg;
      })
      .catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

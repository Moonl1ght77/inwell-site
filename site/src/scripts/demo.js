const BASE_PLAYLIST = ['/', '/technology', '/fabrics', '/about'];
const KEY = 'iw-demo';
// 跟 i18n/t.js 的 localePath 同逻辑，本地复制一份（demo.js 没有 node:test 直接跑的
// 顾虑，但保持跟 inquiry.js 一致的零依赖风格，不为一行函数新增 import）。
const localePath = (lang, path) => (lang === 'en' ? path : `/${lang}${path}`);

export function initDemo() {
  const q = new URLSearchParams(location.search);
  if (q.get('demo') === '1') sessionStorage.setItem(KEY, '1');
  if (q.get('demo') === '0') sessionStorage.removeItem(KEY);
  if (sessionStorage.getItem(KEY) !== '1') return;

  const lang = document.documentElement.lang || 'en';
  const PLAYLIST = BASE_PLAYLIST.map((p) => localePath(lang, p));

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      sessionStorage.removeItem(KEY);
      location.href = localePath(lang, '/');
    }
  });

  const SPEED = 0.6; // px/frame ≈ 36px/s
  let y = 0;
  function tick() {
    if (sessionStorage.getItem(KEY) !== '1') return;
    y += SPEED;
    scrollTo(0, y);
    const bottom = document.documentElement.scrollHeight - innerHeight;
    if (y >= bottom) {
      const here = location.pathname.replace(/\/+$/, '') || '/';
      const i = PLAYLIST.indexOf(here);
      const next = PLAYLIST[(i + 1 + PLAYLIST.length) % PLAYLIST.length];
      setTimeout(() => { location.href = next; }, 4000);
      return;
    }
    requestAnimationFrame(tick);
  }
  setTimeout(() => requestAnimationFrame(tick), 5000);
}

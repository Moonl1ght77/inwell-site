const PLAYLIST = ['/', '/technology', '/fabrics', '/about'];
const KEY = 'iw-demo';

export function initDemo() {
  const q = new URLSearchParams(location.search);
  if (q.get('demo') === '1') sessionStorage.setItem(KEY, '1');
  if (q.get('demo') === '0') sessionStorage.removeItem(KEY);
  if (sessionStorage.getItem(KEY) !== '1') return;

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      sessionStorage.removeItem(KEY);
      location.href = '/';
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

// InWELL Hero — 虚化过渡版（2026-08-24 Joe 定：去掉泼墨，改视频虚化→清晰过渡）。
// 流程：全屏宣发视频先虚化播放 + "点击进入" → 点击：视频虚化→清晰（defocus→focus）
// → 滚轮：镜头拉远成展厅屏框、停留、再上移让位给正文。
// 保留了原玩墨版的"拉远成展厅"整段（scrollMode + panelFit），只把揭示机制从
// canvas 泼墨换成 CSS 虚化。用法见 InkHero.astro；派发 window 'iw:loaded'。

// 展厅停留行程（单位：视口高）。跑道总高 = 1(拉远) + HOLD(停留) + 1(让位)，
// 改这个数要同步改 InkHero.astro 里 .ih-root 的 height（260svh）。
const HOLD = 0.6;

// 展厅渲染图（/hero/stage.png）里那块嵌墙黑屏的几何，比例实测：
// 图 1536×1024，黑屏 x 27.9%~72.3%（宽 44.4%）、y 33.5%~64.8%（高 31.3%）。
// 背景 cover 铺满，按同样 cover 缩放把比例换算成视口像素；屏框比视口扁，
// 面板宽高分别缩放才嵌得进（视频 object-fit:cover，任何比例都填满不变形）。
const STAGE = { ratio: 1536 / 1024, sw: 0.444, sh: 0.313, cx: 0.501, cy: 0.492 };

// 虚化过渡参数
const BLUR_PX = 26;      // 进入前的虚化强度（px）
const FOCUS_DUR = 1.0;   // 虚化→清晰时长（秒）

export class InkHero {
  constructor(root, opts = {}) {
    this.root = root;
    this.o = root.querySelector('[data-ih-overlay]');
    this.video = root.querySelector('[data-ih-video]');
    this.stage = root.querySelector('.ih-stage');
    this.hint = root.querySelector('[data-ih-hint]');
    this.opts = Object.assign({ word: 'INWELL' }, opts);
    this.entered = false;
    this.scrollMode = false; this.smoothScroll = 0;
    this.w = 0; this.h = 0;
    this.TRANS = 'transform .95s cubic-bezier(.65,0,.15,1),border-radius .95s cubic-bezier(.65,0,.15,1),box-shadow .95s cubic-bezier(.65,0,.15,1)';
    this.init();
  }
  init() {
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.style.overflow = 'hidden'; // 进入前锁滚动
    document.body.classList.add('ih-open');              // 面板期间藏 header（CSS 在 InkHero.astro）
    // 宣发视频起播（静音循环），进入前先虚化。scale 1.06：blur 会把边缘糊出
    // 透明羽化，放大一点盖住、四周不露白边。
    if (this.video) {
      this.video.style.opacity = '1';
      this.video.style.filter = 'blur(' + BLUR_PX + 'px)';
      this.video.style.transform = 'scale(1.06)';
      const pr = this.video.play && this.video.play();
      if (pr && pr.catch) pr.catch(() => {}); // 自动播放被拦：首次点击的用户手势会带起来
    }
    this.onResize = () => { this.w = innerWidth; this.h = innerHeight; };
    this.onResize();
    addEventListener('resize', this.onResize, { passive: true });
    this.onKey = (e) => { if (e.key === 'Escape' && this.entered) this.replay(); };
    addEventListener('keydown', this.onKey);
    this.o.addEventListener('click', () => (this.entered ? this.replay() : this.enter()));
    this.last = performance.now();
    if (this.reduced) { this.enter(true); return; } // 减动效：直接进入、不放虚化动画
    this.raf = requestAnimationFrame(() => this.frame());
  }
  destroy() {
    document.body.classList.remove('ih-open');
    cancelAnimationFrame(this.raf);
    clearTimeout(this.enterTimer);
    removeEventListener('resize', this.onResize);
    removeEventListener('keydown', this.onKey);
    document.documentElement.style.overflow = '';
  }
  enter(instant) {
    if (this.entered) return;
    this.entered = true;
    this.o.style.transform = 'none';
    this.o.style.borderRadius = '0';
    this.o.style.boxShadow = 'none';
    if (this.hint) this.hint.style.opacity = '0';
    // 虚化 → 清晰（这就是替代泼墨的"虚化过渡"）
    if (this.video) {
      this.video.style.transition = instant ? 'none'
        : 'filter ' + FOCUS_DUR + 's ease, transform ' + FOCUS_DUR + 's ease';
      this.video.style.filter = 'blur(0px)';
      this.video.style.transform = 'scale(1)';
      this.playVideo();
    }
    const arm = () => {
      // 提示换成"下滑"，拉远开始后由 scrollMode 淡掉
      if (this.hint) {
        this.hint.textContent = this.hint.dataset.scrollText || this.hint.textContent;
        this.hint.style.opacity = '1';
      }
      window.dispatchEvent(new Event('iw:loaded'));
      this.o.style.transition = 'none';
      this.smoothScroll = 0;
      this.scrollMode = true;
      document.documentElement.style.overflow = '';
    };
    if (instant) { arm(); return; }
    this.enterTimer = setTimeout(arm, FOCUS_DUR * 1000 * 0.85);
  }
  replay() {
    if (!this.entered) return;
    this.scrollMode = false; this.smoothScroll = 0;
    document.documentElement.style.overflow = 'hidden';
    document.body.classList.add('ih-open');
    (document.scrollingElement || document.documentElement).scrollTop = 0;
    clearTimeout(this.enterTimer);
    this.entered = false;
    // 退回虚化态：视频重新虚化，提示回"点击进入"
    if (this.video) {
      this.video.style.transition = 'none';
      this.video.style.filter = 'blur(' + BLUR_PX + 'px)';
      this.video.style.transform = 'scale(1.06)';
      this.playVideo();
    }
    this.o.style.transition = this.TRANS;
    this.o.style.transform = 'none';
    this.o.style.borderRadius = '0';
    this.o.style.boxShadow = 'none';
    if (this.stage) this.stage.style.transform = 'translateY(0)';
    if (this.hint) {
      this.hint.textContent = this.hint.dataset.enterText || this.hint.textContent;
      this.hint.style.opacity = '1';
    }
  }
  // 起播（幂等）
  playVideo() {
    const v = this.video;
    if (!v || !v.play) return;
    const pr = v.play();
    if (pr && pr.catch) pr.catch(() => {});
  }
  // 算面板该缩到多大、移到哪，才正好落在背景图那块黑屏上（背景 cover 铺，
  // 先还原 cover 后图在视口里的实际尺寸和偏移，再把黑屏比例换算成视口像素）。
  panelFit() {
    const vw = this.w || innerWidth, vh = this.h || innerHeight;
    const cover = Math.max(vw / STAGE.ratio, vh);
    const iw = cover * STAGE.ratio, ih = cover;
    const ox = (vw - iw) / 2, oy = (vh - ih) / 2;
    const sx = (iw * STAGE.sw) / vw;   // 屏框宽 ÷ 视口宽
    const sy = (ih * STAGE.sh) / vh;   // 屏框高 ÷ 视口高（比 sx 小，屏框更扁）
    const cx = ox + iw * STAGE.cx, cy = oy + ih * STAGE.cy;
    return { sx, sy, dx: Math.round(cx - vw / 2), dy: Math.round(cy - vh / 2) };
  }
  frame() {
    if (this.scrollMode && this.entered) {
      const sc = (document.scrollingElement || document.documentElement).scrollTop;
      this.smoothScroll += (sc - this.smoothScroll) * 0.14;
      if (Math.abs(sc - this.smoothScroll) < 0.4) this.smoothScroll = sc;
      const H = this.h || 800;
      const grow = H;          // 第 1 屏：镜头从全屏拉远到展厅屏框
      const hold = H * HOLD;   // 第 2 段：展厅停住给人看清，之后才让位
      const p = Math.min(this.smoothScroll / grow, 1);
      const e = p * p * p * (p * (p * 6 - 15) + 10);
      const f = this.panelFit();
      const sx = 1 + (f.sx - 1) * e;
      const sy = 1 + (f.sy - 1) * e;
      const off = Math.max(0, this.smoothScroll - grow - hold); // 停留结束才让位
      const x = Math.round(f.dx * e);
      const y = Math.round(f.dy * e) - off;
      // 展厅 fixed，让位阶段跟面板一起滑走
      if (this.stage) this.stage.style.transform = 'translateY(' + (-off) + 'px)';
      // 全屏沉浸时提示可下滑，开始拉远就淡掉
      if (this.hint) this.hint.style.opacity = e < 0.06 ? '1' : '0';
      // 让位行程过半才把 header 还回来
      document.body.classList.toggle('ih-open', this.smoothScroll < grow + hold + H * 0.5);
      this.o.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
      this.o.style.borderRadius = (2 * e).toFixed(1) + 'px';
      // 屏幕溢光随拉远渐显
      this.o.style.boxShadow = '0 0 ' + Math.round(90 * e) + 'px ' + Math.round(12 * e)
        + 'px rgba(160,110,255,' + (0.3 * e).toFixed(2) + ')';
    }
    this.raf = requestAnimationFrame(() => this.frame());
  }
}
export function mountInkHero(sel, opts) {
  const root = document.querySelector(sel || '[data-ink-hero]');
  return root ? new InkHero(root, opts) : null;
}

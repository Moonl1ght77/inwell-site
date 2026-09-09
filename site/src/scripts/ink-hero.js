// InWELL Ink Hero — 独立站版（无依赖 vanilla JS，从 Design Component 原型移植）
// 流程：全屏白底黑巨字 + 鼠标墨迹透出字母动画视频（视频里的字对齐巨字）
// → 点击：玩墨层整片虚化淡出、品牌宣发片同时虚化淡入（Joe 2026-08-30 定：
//    只要虚化过渡，不要泼墨铺满那一段）
// → 滚轮：面板随滚动 1:1 上移让位给正文（展厅拉远已撤，2026-08-29）。
// 用法见 InkHero.astro；派发 window 'iw:loaded'（与原 Loader 契约一致）。

// 视频起播后墨层强制溶解的时长（秒）：与视频墙的 .7s 淡入大致同步，
// 墨溶在视频里，不会有残留描边挂在画面上
const INK_OUT_DUR = 0.55;

// 点击进入的虚化交接时长（秒）：玩墨层虚化淡出 与 视频墙虚化淡入 同步跑完
const ENTER_DUR = 0.7;

// 窄屏断点：换小码宣发片（-m）用，跟 InkHero.astro 的媒体查询同一个值。
// 2026-08-31：四联斜切视频墙（wallLayout 那套几何）已整体撤掉，换成一支满屏
// 宣发片；旧几何要翻的话在 git 历史里。
const WALL_BREAKPOINT = '(max-width: 768px)';

// 玩墨阶段墨里露的字母动画视频（/hero/hero-letters-v2.mp4）里，字组占画面的比例，
// 实测 17 帧（0.5s 一帧，用 PIL 扫非黑像素）。字组横向居中、竖向中心在 0.49。
// 动画里字会 2.5 倍变大变小，这里锚定中段"成品字形"那几帧（t 4~6.5）：字组宽
// 占 0.76、竖向中心在 0.49。视频字体跟 Poppins 900 的宽高比不一样，宽高不可能
// 同时对齐，**按宽对齐**（三种方案都截图比过：按宽对齐时字母基本压在巨字上，
// 按高对齐和 cover 都会缩成明显小一号的第二个词，看着像重影）。
const TEX_LETTER_W = 0.76;
const TEX_LETTER_CY = 0.49;

// 卡顿看门狗的参数与判定（纯函数，见 watchStall）。
// 采样每 STALL_TICK 秒一拍，dts = 最近各拍视频真正播过去的秒数。
// 判据是"最近这段窗口里的播放效率"，不是"连着几拍走不动"：慢网真实表现是
// 走走停停（1.5s 里播 0.2s、再播 0.9s、再播 0.3s……），逐拍计数会被中间那些
// 稍好的拍不断清零，永远凑不齐连续几拍 —— 2026-09-10 在 1.5Mbps 实测，30 秒
// 只播了 13.9 秒（46%）却一次都没触发降级，Joe 看到的就是这个「定格不动」。
// 效率口径把好拍坏拍一起算，走走停停照样判得出来。
export const STALL_TICK = 1.5;    // 采样间隔（秒）
export const STALL_WINDOW = 4;    // 判定窗口 = 4 拍 = 6 秒
export const STALL_RATIO = 0.7;   // 窗口内播放效率低于这个数就算卡
export function stalled(dts) {
  if (dts.length < STALL_WINDOW) return false; // 样本不够不判
  const w = dts.slice(-STALL_WINDOW);
  // dt < 0 = loop 绕回第 0 秒，那一拍确实播到了片尾，按整拍算；
  // 上限也压在 STALL_TICK，免得 seek 跳跃把效率虚高盖住真卡顿。
  const played = w.reduce((sum, d) => sum + (d < 0 ? STALL_TICK : Math.min(d, STALL_TICK)), 0);
  return played / (STALL_WINDOW * STALL_TICK) < STALL_RATIO;
}

export class InkHero {
  constructor(root, opts = {}) {
    this.root = root;
    this.o = root.querySelector('[data-ih-overlay]');
    this.canvas = root.querySelector('[data-ih-canvas]');
    this.wall = root.querySelector('[data-ih-wall]');
    this.videos = Array.from(root.querySelectorAll('[data-ih-wall-video]'));
    this.film = this.videos[0] || null;
    this.filmLogo = root.querySelector('[data-ih-wall-logo]');
    this.wallMq = matchMedia(WALL_BREAKPOINT);
    this.tex = root.querySelector('[data-ih-tex]');
    this.hint = root.querySelector('[data-ih-hint]');
    this.opts = Object.assign({ word: 'INWELL', lingerSec: 3, autoSweep: true }, opts);
    this.INK = '#191026'; this.FABRIC_BASE = '#EFEAF7'; this.TAU = Math.PI * 2;
    this.pts = []; this.sweep = null; this.wipe = null;
    this.everStroked = false; this.entered = false;
    this.scrollMode = false;
    this.t = 0; this.lastPtrT = -1; this.lx = 0; this.ly = 0;
    this.w = 0; this.h = 0; this.cy = 0; this.bandTop = 0; this.bandBottom = 0;
    this.dirty = true; this.wordReady = false;
    // background 无延迟快速渐墨：原 .8s ease .2s 那 0.2s 延迟在收框时露白（Joe: 不要闪白）
    this.TRANS = 'transform .95s cubic-bezier(.65,0,.15,1),border-radius .95s cubic-bezier(.65,0,.15,1),box-shadow .95s cubic-bezier(.65,0,.15,1),background .45s ease';
    this.init();
  }
  init() {
    if (!this.canvas || !this.canvas.getContext) return;
    this.ctx = this.canvas.getContext('2d');
    this.word = document.createElement('canvas'); this.wctx = this.word.getContext('2d');
    this.fab = document.createElement('canvas'); this.fctx = this.fab.getContext('2d');
    // metaball 融合层：墨圆先画这儿，blur+对比阈值把一堆硬边圆融成有机墨块
    // （不做这步，圆与圆之间会夹出星形尖角缝，边缘几何感重、不像墨）
    this.mb = document.createElement('canvas'); this.mctx = this.mb.getContext('2d');
    // 字母动画视频当取帧源：静音+循环，从挂载起就一直在播（autoplay 属性已给，
    // 这里补一次 play() 兜住"属性没生效"的浏览器；被自动播放策略拦了就吞掉，
    // 首次点击时 enter() 那次用户手势会把它带起来）
    if (this.tex && this.tex.play) {
      const pr = this.tex.play();
      if (pr && pr.catch) pr.catch(() => {});
    }
    // 宣发片串行下载，不抢首屏带宽：它（preload="none"）等字母视频
    // 缓冲够了再开始拉。一起拉的话，玩墨阶段要用的字母视频迟迟没帧，
    // 首次进站看着就是"卡住不动"。2s 兜底，免得字母视频一直不 canplay 就永远不拉。
    if (this.videos.length) {
      // 手机/触屏换小码视频：窄屏画面宽只有约 375px，1920×1080 的源白解码。
      // -m 版 1280×720 / 1.24Mbps / 3.5MB，桌面版 1080p / 2.23Mbps / 6.3MB。
      const kick = () => {
        clearTimeout(this.preloadTimer);
        // 在 kick 里取：this.coarse 要到 init 后半段才赋值，在这上面算会拿到 undefined
        const small = this.wallMq.matches || this.coarse;
        for (const v of this.videos) {
          if (v.preload === 'auto') continue;
          v.preload = 'auto';
          if (small && !/-m\.mp4$/.test(v.getAttribute('src') || '')) {
            v.setAttribute('src', (v.getAttribute('src') || '').replace(/\.mp4$/, '-m.mp4'));
          }
          if (v.load) v.load();
          // 预热解码器：数据到了就悄悄起播再暂停回第 0 秒。首屏期间就把首帧
          // 解出来，点击进入时才是"立刻有画面"——否则点下去要现解码，
          // 第一下必然发涩（Joe：hero 视频加载不够丝滑）。静音视频不受自动播放策略限制。
          // 只在还没点进去时预热。数据到得晚、用户已经进来了的话，这段必须
          // 整个跳过——否则它会在视频正播的时候 pause 回第 0 秒，画面直接定住
          // （Joe：点进来视频不动了）。play() 是异步的，settle 里要再查一次。
          v.addEventListener('canplay', () => {
            if (this.entered) return;
            const pr = v.play();
            const settle = () => {
              if (this.entered) return;
              try { v.pause(); v.currentTime = 0; } catch (e) {}
            };
            if (pr && pr.then) pr.then(settle).catch(() => {});
            else settle();
          }, { once: true });
        }
      };
      if (this.tex) this.tex.addEventListener('canplaythrough', kick, { once: true });
      this.preloadTimer = setTimeout(kick, 1200);
    }
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.coarse = matchMedia('(pointer: coarse)').matches;
    document.documentElement.style.overflow = 'hidden'; // 进入前锁滚动
    // 归零滚动：iOS 刷新会恢复上次滚动位置（overlay fixed 盖满看不出页面其实
    // 停在中部），带着残留 scrollTop 进 arm 会把面板钉错文档位置——Joe iPhone
    // 实测顶部凭空多出一屏空白就是这么来的。
    (document.scrollingElement || document.documentElement).scrollTop = 0;
    document.body.classList.add('ih-splash'); // 巨字首屏藏导航，arm 里撤
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas);
    this.onMove = (e) => this.pointer(e);
    if (!this.coarse && !this.reduced) addEventListener('pointermove', this.onMove, { passive: true });
    this.onKey = (e) => { if (e.key === 'Escape' && this.entered) this.replay(); };
    addEventListener('keydown', this.onKey);
    this.o.addEventListener('click', () => (this.entered ? this.replay() : this.enter()));
    const go = () => this.resize();
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(go); }
    // Poppins 只被这块 canvas 用、DOM 里没有任何元素引用它——浏览器不会主动下载，
    // canvas 会一直拿 Inter 兜底。fonts.load 强制触发加载，到了再重排一次巨字。
    if (document.fonts && document.fonts.load) {
      document.fonts.load('900 100px Poppins').then(go).catch(() => {});
    }
    this.resize();
    this.last = performance.now();
    if (this.reduced) { this.enter(true); return; } // 减动效：直接进入内容
    this.sweepTimer = setTimeout(() => this.startSweep(1), 700);
    this.dirState = 1;
    this.loopTimer = setInterval(() => {
      if (this.entered) return;
      if (this.coarse || this.lastPtrT < 0 || performance.now() - this.lastPtrT > 7000) {
        this.dirState = -this.dirState;
        this.startSweep(this.dirState);
      }
    }, 8200);
    this.raf = requestAnimationFrame(() => this.frame());
  }
  destroy() {
    document.body.classList.remove('ih-splash');
    cancelAnimationFrame(this.raf);
    [this.sweepTimer, this.enterTimer, this.floodTimer, this.coverTimer, this.dwellTimer, this.videoTimer, this.cleanTimer, this.preloadTimer].forEach(clearTimeout);
    clearInterval(this.loopTimer);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('keydown', this.onKey);
    if (this.ro) this.ro.disconnect();
    document.documentElement.style.overflow = '';
  }
  linger() { return this.opts.lingerSec; }
  resize() {
    this.w = this.canvas.clientWidth | 0; this.h = this.canvas.clientHeight | 0;
    // DPR 适配：backing store 按物理像素建，坐标系用 setTransform 缩回逻辑像素——
    // 不做这步，屏幕缩放/浏览器缩放下巨字整体发糊。封顶 2，高分屏别烧 4 倍以上光栅。
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    for (const k of [this.canvas, this.word, this.fab, this.mb]) {
      k.width = this.w * this.dpr; k.height = this.h * this.dpr;
      k.getContext('2d').setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    this.layoutWord();
    this.dirty = true;
  }
  layoutWord() {
    if (!this.w || !this.h) return;
    const g = this.wctx, W = this.opts.word;
    g.clearRect(0, 0, this.w, this.h);
    this.cy = this.h * 0.52;
    try { g.letterSpacing = '-0.03em'; } catch (e) {}
    const font = (s) => '900 ' + s + 'px Poppins, Inter, system-ui, sans-serif';
    g.font = font(100);
    const probe = g.measureText(W).width || 1;
    const size = Math.min((this.w * 0.94 / probe) * 100, this.h * 0.44);
    g.font = font(size);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = this.INK;
    g.fillText(W, this.w / 2, this.cy);
    const m = g.measureText(W);
    this.wordW = m.width || this.w * 0.94;
    const asc = m.actualBoundingBoxAscent || size * 0.72, desc = m.actualBoundingBoxDescent || size * 0.06;
    const pad = size * 0.06;
    this.bandTop = Math.max(0, Math.floor(this.cy - asc - pad));
    this.bandBottom = Math.min(this.h, Math.ceil(this.cy + desc + pad));
    this.wordReady = true;
  }
  baseR() { return Math.max(18, Math.min(this.w * 0.06, this.h * 0.14)); }
  spawn(x, y, speed, extra) {
    const sp = Math.min(1, speed / 1900);
    this.pts.push(Object.assign({ x, y, born: this.t, seed: Math.random() * 1000, r0: this.baseR() * (0.68 + 0.75 * sp), drop: Math.random() < 0.12 }, extra));
    if (this.pts.length > 260) this.pts.shift();
    this.dirty = true;
  }
  pointer(e) {
    if (this.entered) return;
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || e.clientY < r.top || e.clientY > r.bottom) return;
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const now = performance.now();
    const gap = this.lastPtrT < 0 ? 1e9 : now - this.lastPtrT;
    if (gap > 600) {
      this.everStroked = true;
      this.sweep = null;
      this.lx = x; this.ly = y;
      this.spawn(x, y, 0);
    } else {
      const dx = x - this.lx, dy = y - this.ly;
      const dist = Math.hypot(dx, dy);
      const speed = dist / Math.max(gap, 1) * 1000;
      const steps = Math.floor(dist / 12);
      for (let i = 1; i <= steps; i++) this.spawn(this.lx + dx * i / steps, this.ly + dy * i / steps, speed);
      if (steps > 0) { this.lx = x; this.ly = y; }
    }
    this.lastPtrT = now;
  }
  startSweep(dir) {
    if (this.reduced || !this.wordReady || !this.opts.autoSweep) return;
    this.everStroked = true;
    this.sweep = { p: 0, emitted: 0, dir, dur: 1.15 };
  }
  // dur 0.55→0.85：Joe 要泼墨铺开慢一点点（这个数就是泼满全屏的秒数）
  startWipe() { this.wipe = { p: 0, emitted: 0, dur: 0.85 }; }
  enter(instant) {
    if (this.entered) return;
    this.entered = true;
    // 进入即全屏沉浸，往下滑面板直接上移让位——见 scrollMode。
    // 面板底保持白：正式视频是白底素材，转墨色会让视频铺满时跳一下、四周还露深边。
    // 墨迹本身仍是深色（白底泼黑墨，更像水墨），过渡全程无色跳。
    this.o.style.background = '#FFFFFF';
    this.o.style.transform = 'none';
    this.o.style.borderRadius = '0';
    this.o.style.boxShadow = 'none';
    if (this.hint) this.hint.style.opacity = '0';
    const arm = () => {
      document.body.classList.remove('ih-splash'); // 进来了，导航从这里开始常驻
      // 提示文案换成"下滑"（进入前是"点击进入"），让位开始后由 scrollMode 淡掉。
      // 进入态压在视频墙上，灰字看不清——转白+投影，replay 时还原回灰
      if (this.hint) {
        this.hint.textContent = this.hint.dataset.scrollText || this.hint.textContent;
        this.hint.style.opacity = '1';
        this.hint.style.color = '#fff';
        this.hint.style.textShadow = '0 1px 14px rgba(8,4,18,.55)';
      }
      // 兜底再起播一次：预热、缓冲等时序都可能让某一段还停着，play() 幂等
      this.playVideo();
      window.dispatchEvent(new Event('iw:loaded'));
      this.o.style.transition = 'none';
      this.scrollMode = true;
      document.documentElement.style.overflow = '';
      // canvas 基态 touch-action:none（玩墨要独占触摸）。进入后它仍满屏盖顶，
      // 不放开的话 iOS 触屏手势全被吃掉、页面滑不动（桌面滚轮不走 touch-action，
      // 只有真机触屏踩得到）。replay 会还原。
      this.canvas.style.touchAction = 'pan-y';
      // 让位改走文档流：overlay 从 fixed 切 absolute 钉进跑道，随滚动滑走的事
      // 交给合成器线程——JS 每帧读 scrollTop 写 transform 在 iOS 上跟不上滚动
      // 线程，Joe iPhone 实测掉帧。root 顶距文档顶有 header 占位（sticky 占流），
      // top 负补偿对齐视口顶；跑道高度同步扣掉占位，正文顶恰好接住 overlay 底。
      // off 用文档坐标（rect.top + scrollTop），任何残留滚动都污染不了测量；
      // replay 全部还原。
      const sc0 = (document.scrollingElement || document.documentElement).scrollTop;
      const off = Math.round(this.root.getBoundingClientRect().top + sc0);
      this.o.style.position = 'absolute';
      this.o.style.top = -off + 'px';
      this.o.style.height = '100svh';
      this.root.style.height = 'calc(100svh - ' + off + 'px)';
    };
    if (instant) { this.showVideo(true); arm(); return; }
    // 过场 = 纯虚化交接（Joe 2026-08-30 定）：玩墨那层整片虚化淡出，视频墙同时
    // 从虚化淡入。原先点击后是「泼墨铺满 + 墨形里露视频」，Joe 判它是墨团在溶解，
    // 整段撤掉——点击后不再产生任何墨（不 startWipe），玩墨阶段的墨迹原样保留。
    this.sweep = null; this.wipe = null;
    // 玩墨层已定住，字母视频（hero-letters-v2.mp4）再解码就是纯浪费，而且它正好
    // 跟宣发片抢同一批硬解资源——进入这一下的卡顿有它一份。停掉。
    if (this.tex && this.tex.pause) { try { this.tex.pause(); } catch (e) {} }
    // 预热已把宣发片停在第 0 秒，这里直接 play：不带 seek，起播那一下没有额外开销
    this.playVideo(true);
    // 定住画面再虚化：canvas 每帧重画的话，blur 就得逐帧重算一遍，进入那一下必顿。
    // 定住后 GPU 只对一张静止位图做一次模糊，几乎零成本。
    this.frozen = true;
    this.dirty = false;
    this.canvas.style.willChange = 'filter, opacity';
    this.canvas.style.transition = 'filter ' + ENTER_DUR + 's ease, opacity ' + ENTER_DUR + 's ease';
    this.canvas.style.filter = 'blur(26px)';
    this.canvas.style.opacity = '0';
    this.showVideo();
    // 虚化完再清点，免得清早了 canvas 上先秃一块
    this.cleanTimer = setTimeout(() => { this.pts = []; this.dirty = true; }, ENTER_DUR * 1000 + 120);
    this.enterTimer = setTimeout(arm, ENTER_DUR * 1000 + 250);
  }
  replay() {
    if (!this.entered) return;
    this.scrollMode = false;
    document.documentElement.style.overflow = 'hidden';
    document.body.classList.add('ih-splash'); // 退回巨字首屏，导航跟着收起
    (document.scrollingElement || document.documentElement).scrollTop = 0;
    this.o.style.transition = this.TRANS;
    [this.enterTimer, this.floodTimer, this.coverTimer, this.dwellTimer, this.videoTimer, this.cleanTimer].forEach(clearTimeout);
    this.entered = false; this.wipe = null; this.videoOn = false; this.inkOutAt = null;
    // 退回玩墨态：停播并归零，下次点进去必定又是完整的一遍
    if (this.wall) { this.wall.style.transition = ''; this.wall.style.filter = ''; this.wall.style.opacity = '0'; }
    this.frozen = false;
    this.last = performance.now(); // 冻结期间时间没往前走，不重置的话解冻这一帧会跳一大步
    this.canvas.style.transition = 'none';
    this.canvas.style.filter = 'none';
    this.canvas.style.opacity = '1';
    this.canvas.style.willChange = '';
    for (const v of this.videos) {
      if (v.pause) v.pause();
      try { v.currentTime = 0; } catch (e) {}
    }
    // 品牌章收回：下次点进去要重新走到片尾那一刻才浮出来
    if (this.filmLogo) this.filmLogo.classList.remove('is-on');
    this.pts = []; this.lastPtrT = -1;
    this.canvas.style.touchAction = '';
    this.o.style.position = '';
    this.o.style.top = '';
    this.o.style.height = '';
    this.root.style.height = '';
    this.o.style.transform = 'none';
    this.o.style.background = '#FFFFFF';
    this.o.style.borderRadius = '0';
    this.o.style.boxShadow = 'none';
    if (this.hint) {
      this.hint.style.opacity = '1';
      this.hint.style.color = '';
      this.hint.style.textShadow = '';
    }
    this.dirty = true;
    this.sweepTimer = setTimeout(() => this.startSweep(1), 1000);
  }
  // 泼墨盖满即直接淡入宣发视频（泼墨过程中墨里露的就是宣发视频当前帧，见 paintTex）
  onCovered() { this.showVideo(); }

  // 起播（幂等）。fromStart=true 时先归零：每次点进入都从第 0 秒开始
  // （元数据没就绪时 currentTime 赋值会抛，吞掉）。
  playVideo(fromStart) {
    for (const v of this.videos) {
      if (!v.play) continue;
      // 已经停在开头就别再 seek：currentTime=0 是一次真 seek，会让解码管线重来，
      // 起播那一下就是一个明显的卡顿（Joe：卡一下才播）。
      // 首屏预热已经把它停在 0，正常路径下这里一次 seek 都不做。
      if (fromStart && v.currentTime > 0.05) { try { v.currentTime = 0; } catch (e) {} }
      const pr = v.play();
      if (pr && pr.catch) pr.catch(() => {});
    }
    this.watchFilmLogo();
    this.watchStall();
  }

  // 卡死兜底：进入后每 1.5s 查一次宣发片是不是真的在往前走。两种卡法在这里一起收口——
  // ① 被浏览器按停：无音轨的静音视频在标签页隐藏/窗口被遮挡时会被挂起省电
  //    （2026-08-31 已实测确认，与本站代码无关），回到前台它自己不会续播 → paused 就 play()。
  // ② 带宽不够：桌面版 brand-film-v2.mp4 码率 2.23Mbps，链路低于这个数就一直在缓冲，
  //    paused 始终是 false、画面走走停停或干脆定格，永远追不回来 → 窗口内播放效率
  //    低于 STALL_RATIO 就换 -m 小码版（1.24Mbps）接着播。判据见 stalled()。
  watchStall() {
    const v = this.film;
    if (!v || this.stallTimer) return;
    let lastT = -1, dts = [];
    this.stallTimer = setInterval(() => {
      if (!this.entered) { lastT = -1; dts = []; return; }
      if (v.paused) {
        const pr = v.play();
        if (pr && pr.catch) pr.catch(() => {});
        lastT = -1; dts = []; return;
      }
      if (lastT < 0) { lastT = v.currentTime; return; } // 第一拍只取基准
      dts.push(v.currentTime - lastT);
      lastT = v.currentTime;
      if (dts.length > STALL_WINDOW) dts.shift();
      if (!stalled(dts)) return;
      dts = [];                 // 降完重新攒样本，别拿降级前的旧账再判一次
      this.downgradeFilm();
    }, STALL_TICK * 1000);
  }

  // 换小码版续播：记住当前秒数，换 src 重载，元数据到了跳回原处接着放。
  // 只降一次——再往下没有更小的码了，反复换 src 只会把画面切得更碎。
  downgradeFilm() {
    const v = this.film;
    if (!v || this.downgraded) return;
    this.downgraded = true;
    const src = v.getAttribute('src') || '';
    if (/-m\.mp4$/.test(src)) return; // 已经是小码版
    const at = v.currentTime;
    v.setAttribute('src', src.replace(/\.mp4$/, '-m.mp4'));
    v.addEventListener('loadedmetadata', () => {
      try { v.currentTime = at; } catch (e) {}
      const pr = v.play();
      if (pr && pr.catch) pr.catch(() => {});
    }, { once: true });
    v.load();
  }

  // 片尾"走斑马线"镜头（data-logo-at 秒）到点浮出品牌章，撑到片尾；片子循环，
  // 下一轮回到第 0 秒时同一个 toggle 把它收回去，走到点再来一次。
  // timeupdate 每秒约 4 次，最多迟 250ms 出现，1s 的淡入本来就柔，看不出来。
  watchFilmLogo() {
    const v = this.film;
    if (!v || !this.filmLogo || this.logoWatching) return;
    this.logoWatching = true;
    const at = parseFloat(v.dataset.logoAt || '0');
    v.addEventListener('timeupdate', () => {
      this.filmLogo.classList.toggle('is-on', this.entered && v.currentTime >= at);
    });
  }

  // 宣发片淡入，跟玩墨层的虚化淡出对着走，两层在中途交接。
  // instant=true 走减少动效路径：直接就位，不做过渡。
  showVideo(instant) {
    this.videoOn = true;
    if (!this.wall) return;
    if (instant) {
      this.wall.style.transition = 'none';
      this.wall.style.filter = 'none';
      this.wall.style.opacity = '1';
      this.playVideo();
      return;
    }
    // 只做透明度淡入，不给它加 blur：视频一直在播，模糊正在播的视频是逐帧重算，
    // 进入那一下会明显掉帧（Joe 反馈的「顿一下」）。虚化观感由上面那层定住的
    // 玩墨画面负责，这层跟着淡进来就够。
    this.wall.style.transition = 'none';
    this.wall.style.opacity = '0';
    this.wall.style.willChange = 'opacity';
    void this.wall.offsetWidth; // 先把起点定死，再开过渡，否则浏览器会合并成不动
    this.wall.style.transition = 'opacity ' + ENTER_DUR + 's ease';
    this.wall.style.opacity = '1';
    this.playVideo();
    // 过渡跑完就撤 will-change，别让这两层长期占着合成层
    setTimeout(() => {
      this.wall.style.willChange = '';
      this.canvas.style.willChange = '';
    }, ENTER_DUR * 1000 + 200);
  }
  ptR(p) {
    const age = this.t - p.born;
    const a = Math.min(1, age / 0.16), grow = a * (2 - a);
    const L = p.life != null ? p.life : this.linger(), hold = L * 0.3, fade = L * 0.7;
    // 冻结态（盖满后）：每滴墨都不再各自衰减，整层交给 computeCircles 均匀淡出
    const d = age <= hold ? 1 : Math.pow(Math.max(0, 1 - (age - hold) / fade), 1.7);
    p._d = d; // 存衰减系数：computeCircles 拿它算整层淡出
    if (d <= 0) return 0;
    const wob = 1 + 0.15 * Math.sin(p.seed + this.t * 2.1) + 0.09 * Math.sin(p.seed * 2.7 - this.t * 3.3);
    const bl = p.bloom ? 1 + (p.bloom - 1) * Math.min(1, age / 2.6) : 1;
    return p.r0 * grow * d * wob * bl;
  }
  computeCircles() {
    const out = [];
    // 小于 goo 模糊半径量级的圆要丢掉：滤镜的 alpha 放大会把这种小圆的模糊边
    // 重新推成硬边细环，消散尾声就会在画面上留一层灰色轮廓网（Joe: "墨快消失
    // 时又出现一次"）。同时记录最大衰减系数，用来给整层做淡出。
    const minR = Math.max(7, this.baseR() * 0.11);
    let fade = 0;
    for (const p of this.pts) {
      const r = this.ptR(p);
      if (p._d > fade) fade = p._d;
      if (r < minR) continue;
      const x = p.x + Math.sin(p.seed * 3 + this.t * 0.7) * 3, y = p.y + Math.cos(p.seed * 2 + this.t * 0.6) * 2;
      out.push({ x, y, r });
      if (p.drop) {
        const fl = 1.35 + (this.t - p.born) * 0.25;
        const dr = r * 0.18;
        if (dr >= minR) out.push({ x: x + Math.sin(p.seed) * r * fl, y: y + Math.cos(p.seed * 1.3) * r * fl, r: dr });
      }
    }
    // 尾声整层淡出：最"新鲜"的墨滴决定整层不透明度，全部临近消散时整层归零，
    // 不会出现"缩到很小忽然还看得见"的回光。
    // 视频起播后再叠一层强制溶解，确保墨不会挂在视频上。
    let k = Math.min(1, fade * 1.35);
    if (this.inkOutAt != null) {
      k *= Math.max(0, 1 - (this.t - this.inkOutAt) / INK_OUT_DUR);
    }
    this._fade = k;
    this._circles = out;
    return out;
  }
  traceTrail(g, k) {
    const s = k || 1;
    g.beginPath();
    for (const c of this._circles) {
      const r = c.r * s;
      g.moveTo(c.x + r, c.y);
      g.arc(c.x, c.y, r, 0, this.TAU);
    }
  }

  // 把墨圆融成有机墨块：相接处鼓成平滑的颈、孤立小滴收成圆头、尖角缝消失。
  // 返回带 alpha 的 metaball 画布（品牌墨色），调用方直接贴或当遮罩都行。
  inkMask(scale) {
    // 走 InkHero.astro 里的 SVG goo 滤镜（feGaussianBlur + feColorMatrix 拉 alpha）。
    // **不能用 CSS filter 的 contrast**：它只作用 RGB 不作用 alpha，结果是墨色被
    // 冲淡、边缘留一圈灰轮廓（试过两轮，见 git 历史）。
    const g = this.mctx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.filter = 'url(#ih-goo)';
    g.fillStyle = this.INK; // 品牌墨色：主画布直接贴这张即可，遮罩用途只看 alpha
    this.traceTrail(g, scale || 1);
    g.fill();
    g.filter = 'none';
    return this.mb;
  }
  paintTex(g, x0, y0, bw, bh) {
    // 进入态墨滴内的兜底色跟面板底一致（白），视频没帧时也不会闪出深色块
    g.fillStyle = this.entered ? '#FFFFFF' : this.FABRIC_BASE;
    g.fillRect(x0, y0, bw, bh);
    if (this.entered) {
      // 进入态墨滴里露"正在播的宣发片当前帧"：跟 DOM 里的 object-fit:cover 同一
      // 套算法（满屏等比铺、居中裁），真视频淡入时画面完全重合 = 无缝；
      // 没帧就留白底。
      const v = this.film;
      if (!(v && v.readyState >= 2 && v.videoWidth)) return;
      const s = Math.max(this.w / v.videoWidth, this.h / v.videoHeight);
      const dw = v.videoWidth * s, dh = v.videoHeight * s;
      g.drawImage(v, (this.w - dw) / 2, (this.h - dh) / 2, dw, dh);
      return;
    }
    // 玩墨态：墨里露字母动画视频。视频里的字宽按 TEX_LETTER_W 换算成"整段视频
    // 要画多宽"，让它和 canvas 巨字同宽 —— 等比放大（不拉伸，3D 字变形很明显），
    // 横竖都以巨字中心对齐。视频是黑底，兜底也铺黑，没帧时不闪。
    const v = this.tex;
    if (!(v && v.readyState >= 2 && v.videoWidth)) return;
    g.fillStyle = '#000'; g.fillRect(x0, y0, bw, bh);
    const ar = v.videoWidth / v.videoHeight;
    const dw = (this.wordW || this.w * 0.94) / TEX_LETTER_W;
    const dh = dw / ar;
    // 视频字组竖向中心（0.49dh）对准巨字字带中心
    const cy = (this.bandTop + this.bandBottom) / 2;
    const dx = this.w / 2 - dw / 2, dy = cy - dh * TEX_LETTER_CY;
    // 只画墨盖住的那一小块：把目标矩形反算回源视频像素，用 9 参 drawImage。
    // 原来每帧都把整张 4K 帧画成 1780×1000 再靠遮罩裁掉，白烧一整屏光栅。
    const k = dw / v.videoWidth; // 每个源像素画成多少个 CSS 像素
    let sx = (x0 - dx) / k, sy = (y0 - dy) / k, sw = bw / k, sh = bh / k;
    // 目标矩形可能超出视频画面（视频比字带高，两侧也可能露出去）：裁进源范围，
    // 目标矩形同步按裁掉的比例缩，露在外面的部分留黑底
    let tx = x0, ty = y0, tw = bw, th = bh;
    if (sx < 0) { tx += -sx * k; tw -= -sx * k; sw += sx; sx = 0; }
    if (sy < 0) { ty += -sy * k; th -= -sy * k; sh += sy; sy = 0; }
    if (sx + sw > v.videoWidth) { const cut = sx + sw - v.videoWidth; sw -= cut; tw -= cut * k; }
    if (sy + sh > v.videoHeight) { const cut = sy + sh - v.videoHeight; sh -= cut; th -= cut * k; }
    if (sw <= 0 || sh <= 0 || tw <= 0 || th <= 0) return;
    this.drawDownscaled(g, v, sx, sy, sw, sh, tx, ty, tw, th);
  }

  // 缩小倍数超过 2 倍时分两步画：一步 bilinear 缩 4K 会把针织纹这种高频细节
  // 混叠成网点（Joe 反馈的"糊"就是这个摩尔纹，DPR1 屏必现、DPR2 因为接近
  // 1:1 采样反而干净）。先缩到目标的 2 倍存进 scratch，再缩到目标 = 逐级降采样。
  drawDownscaled(g, src, sx, sy, sw, sh, dx, dy, dw, dh) {
    const eff = (dw * (this.dpr || 1)) / sw; // 目标设备像素 ÷ 源像素
    if (eff >= 0.5) { g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh); return; }
    if (!this.tmp) { this.tmp = document.createElement('canvas'); this.tctx = this.tmp.getContext('2d'); }
    const hw = Math.max(1, Math.ceil(dw * (this.dpr || 1) * 2));
    const hh = Math.max(1, Math.ceil(dh * (this.dpr || 1) * 2));
    if (this.tmp.width !== hw || this.tmp.height !== hh) { this.tmp.width = hw; this.tmp.height = hh; }
    this.tctx.drawImage(src, sx, sy, sw, sh, 0, 0, hw, hh);
    g.drawImage(this.tmp, 0, 0, hw, hh, dx, dy, dw, dh);
  }
  drawFabric(x0, y0, x1, y1) {
    if (!this.wordReady) return null;
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(this.w, Math.ceil(x1));
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(this.h, Math.ceil(y1));
    if (x1 - x0 < 1 || y1 - y0 < 1) return null;
    const g = this.fctx, bw = x1 - x0, bh = y1 - y0;
    g.clearRect(x0, y0, bw, bh);
    this.paintTex(g, x0, y0, bw, bh);
    // 用融合后的墨形当遮罩（不是一堆硬边圆），墨块边缘才有机
    g.globalCompositeOperation = 'destination-in';
    const k = this.dpr || 1;
    g.drawImage(this.inkMask(0.88), x0 * k, y0 * k, bw * k, bh * k, x0, y0, bw, bh);
    g.globalCompositeOperation = 'source-over';
    return [x0, y0, bw, bh];
  }
  render() {
    const { ctx, w, h } = this;
    if (!ctx || !w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const cs = this.computeCircles();
    const live = cs.length;
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (const c of cs) {
      if (c.x - c.r < bx0) bx0 = c.x - c.r;
      if (c.x + c.r > bx1) bx1 = c.x + c.r;
      if (c.y - c.r < by0) by0 = c.y - c.r;
      if (c.y + c.r > by1) by1 = c.y + c.r;
    }
    // 墨身：融合成有机墨块后整块贴上（直接 fill 一堆圆会露星形尖角缝）。
    // inkMask 画的就是黑色墨形，主画布的墨色 INK 与它同色系，直接 drawImage
    // 即可——不用 source-in（那会擦掉主画布上后面要画的字和图）。
    if (live) {
      const mask = this.inkMask(1);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = this._fade; // 消散尾声整层淡出，不留回光
      ctx.drawImage(mask, 0, 0);
      ctx.restore();
    }
    // 跨 canvas 的 9 参 drawImage：源矩形按源画布的物理像素算（×dpr），
    // 目标矩形在 transform 下按逻辑像素——两边混着写就会糊或错位。
    const k = this.dpr || 1;
    if (this.wordReady && !this.entered) {
      const bh = this.bandBottom - this.bandTop;
      ctx.drawImage(this.word, 0, this.bandTop * k, w * k, bh * k, 0, this.bandTop, w, bh);
    }
    // 墨里透画面只留给玩墨阶段（墨迹跟着鼠标露出字母动画，这是首屏的看点）。
    // 点击之后的泼墨阶段不再往墨里贴视频：那会让四联画面从一团团墨形里露出来，
    // 就是 Joe 不要的「墨团溶解」。进入后墨是整片实心的，盖满即整片退开。
    if (live && !this.entered) {
      const reg = this.drawFabric(bx0, by0, bx1, by1);
      if (reg) {
        ctx.globalAlpha = this._fade; // 与墨身同步淡出
        ctx.drawImage(this.fab, reg[0] * k, reg[1] * k, reg[2] * k, reg[3] * k, reg[0], reg[1], reg[2], reg[3]);
        ctx.globalAlpha = 1;
      }
    }
    if (!live && !this.sweep && !this.wipe) this.dirty = false;
  }
  frame() {
    // 进入过场后画面已定住（frozen）：不再重画，blur 只对一张静止位图算一次。
    // 继续挂 rAF 是为了 replay 解冻后能立刻接着跑。
    if (this.frozen) { this.raf = requestAnimationFrame(() => this.frame()); return; }
    const now = performance.now();
    this.t += Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    const L = this.linger();
    while (this.pts.length && this.t - this.pts[0].born > 0.16 + Math.max(L, this.pts[0].life || 0) * 1.01 + 1.6) this.pts.shift();
    // 取帧源在动：只要还有墨在，每帧都要重画，不然墨里露的是上一帧的定格
    if (this.pts.length) this.dirty = true;
    if (this.wipe) {
      const f = this.wipe;
      f.p = Math.min(1, f.p + Math.min((now - (f.lastT || now)) / 1000, 0.05) / f.dur);
      f.lastT = now;
      while (f.emitted < f.p) {
        this.pts.push({ x: Math.random() * this.w, y: Math.random() * this.h, born: this.t + Math.random() * 0.1, seed: Math.random() * 1000, r0: this.baseR() * (0.55 + Math.random() * 0.6), drop: Math.random() < 0.4, life: 1.6, bloom: 1.25 + Math.random() * 1.3 });
        f.emitted += 0.0038;
      }
      if (f.p >= 1) {
        this.wipe = null;
        this.coverTimer = setTimeout(() => this.onCovered(), 300);
      }
      this.dirty = true;
    }
    if (this.sweep) {
      const s = this.sweep;
      s.p = Math.min(1, s.p + Math.min((now - (s.lastT || now)) / 1000, 0.05) / s.dur);
      s.lastT = now;
      const bandH = Math.max(40, this.bandBottom - this.bandTop);
      while (s.emitted < s.p) {
        const q = s.emitted;
        const x = s.dir > 0 ? -0.1 * this.w + q * 1.2 * this.w : 1.1 * this.w - q * 1.2 * this.w;
        const y = this.cy + Math.sin(q * 5.2 + 0.6) * bandH * 0.55 - bandH * 0.05;
        this.spawn(x, y, 900 * Math.sin(q * Math.PI));
        s.emitted += 0.018;
      }
      if (s.p >= 1) this.sweep = null;
      this.dirty = true;
    }
    if (this.scrollMode && this.entered) {
      // 让位本体已交给文档流（见 arm 里的 absolute 切换），这里只剩低频状态：
      // 提示淡出 + header 还回时机。同值写入无样式失效，rAF 里跑没有开销。
      const sc = (document.scrollingElement || document.documentElement).scrollTop;
      const H = this.h || 800;
      if (this.hint) this.hint.style.opacity = sc < H * 0.06 ? '1' : '0';
    }
    if (this.pts.length || this.dirty) this.render();
    this.raf = requestAnimationFrame(() => this.frame());
  }
}
export function mountInkHero(sel, opts) {
  const root = document.querySelector(sel || '[data-ink-hero]');
  return root ? new InkHero(root, opts) : null;
}

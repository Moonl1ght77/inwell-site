// noth.in 式首屏：白底 → 深色有机墨团 → 同色巨字压在墨团上（同色处融为一体）
// → 「字 ∩ 墨团」那块透出浅色布纹。墨团扫过字，扫到哪哪的字就"变成布"。
//
// 三块 canvas：主画布 + 布纹离屏 + 巨字离屏。巨字只在 resize / 字体就绪时 fillText
// 一次，之后主画布和布纹遮罩都靠 drawImage 复用它——比每帧重排一次巨字便宜得多。
//
// 性能红线（2026-08-21 真机掉帧后定的，改前先看踩坑记录）：
// - DPR 定 1（高分屏 DPR2 = 4 倍光栅量，是上次掉帧主因）
// - 线宽一律 ≤1，走 Skia hairline 快路径（>1 贵 4~5 倍）
// - 不用渐变描边（约等于实色的 6 倍开销），布纹靠实色交替拉层次
// - 离屏合成只在「墨团 bbox ∩ 字带」这一小块矩形里做：全屏 destination-in 是纯
//   光栅开销，砍成小矩形能省一多半

const WORD_FALLBACK = 'InWELL';
const INK = '#191026'; // 深紫黑：墨团和巨字同色，重叠处天然融为一体
const FABRIC_BASE = '#F3EFFB';
// 布纹线色阶：暗 → 亮。每条线按一条慢速正弦在这个色阶上取色，就得到一片宽窄
// 不一的明暗带（布褶阴影）沿着字缓缓流动。实色交替就够，别上渐变。
const WEAVE = ['rgba(25, 16, 38, 0.30)', 'rgba(25, 16, 38, 0.14)', '#C4B5FD',
  '#DDD3F5', '#F3EFFB', '#FFFFFF', '#FFFFFF', '#F3EFFB'];

const LINES = 46, LINES_LITE = 28; // 布纹线条数（降级档减半）
const PTS = 64, PTS_LITE = 40;     // 墨团采样点数
const STEP = 12;                   // px，布纹折线采样步长

const DRIFT_PERIOD = 18, DRIFT_X = 0.30; // 整团横向来回：18s 一个来回，幅度 30% 屏宽
const BOB_PERIOD = 23, BOB_Y = 0.06;
const BREATHE_PERIOD = 13, BREATHE = 0.06; // 尺寸呼吸
// 极坐标谐波 [频率, 幅度, 相位速度, 初相] ×3，叠出不规则又圆润的大墨滴
const HARM = [3, 0.16, 0.70, 0.0, 5, 0.11, -0.50, 1.3, 7, 0.07, 0.31, 2.1];
const BULGE = 0.34; // = Σ 幅度，算保守 bbox 用
const KX = 1.32, KY = 0.92; // 横向拉宽一点，别像个圆

const MOUSE_MAX = 0.06, MOUSE_PULL = 0.12, MOUSE_LERP = 0.06;
const ENTER_DUR = 1.4, ENTER_FALLBACK_MS = 1200;
const DEGRADE_MS = 8, DEGRADE_WARMUP = 120;
const TAU = Math.PI * 2;

export class IwHeroWord {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.word = document.createElement('canvas'); // 巨字（既当主画布的字，又当布纹的字形遮罩）
    this.wctx = this.word.getContext('2d');
    this.fab = document.createElement('canvas');  // 布纹层
    this.fctx = this.fab.getContext('2d');
    this.text = canvas.dataset?.iwHeroWord || WORD_FALLBACK;

    this.t = 0; this.last = performance.now();
    this.level = 0; this.frames = 0; this.ema = 0; // 自适应降级：0 全效 → 1 lite → 2 冻结
    this.fontsReady = false; this.wordReady = false;
    this.bandTop = 0; this.bandBottom = 0;
    this.px = new Float64Array(PTS); this.py = new Float64Array(PTS);
    this.mx = this.my = this.tmx = this.tmy = 0;
    this.visible = true;

    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.interactive = !matchMedia('(pointer: coarse)').matches && !this.reduced;
    this.entered = this.reduced; // 静态模式不做滑入，墨团直接在中间
    // reduced 下把进场时间推到过去，滑入进度直接算满（否则静态帧的墨团停在屏外）
    this.enterAt = this.reduced ? -ENTER_DUR : 0;

    this.resize();
    // 用 ResizeObserver 而不是 window resize：init 时布局还没稳（h1 兜底还在流里、
    // loader 还盖着），窗口尺寸没变但 canvas 盒子会变，只听 window 会画歪 8% 左右
    new ResizeObserver(() => { this.resize(); if (this.reduced) this.render(); }).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
    if (this.interactive) {
      addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        this.tmx = clamp((e.clientX - r.left - this.w / 2) * MOUSE_PULL, this.w * MOUSE_MAX);
        this.tmy = clamp((e.clientY - r.top - this.h / 2) * MOUSE_PULL, this.h * MOUSE_MAX);
      });
    }

    // 字体没就绪前只画墨团不画字：先用 system-ui 画一版再换 Inter，排版会当场跳一下
    const go = () => { this.fontsReady = true; this.layoutWord(); this.render(); };
    if (document.fonts?.ready) document.fonts.ready.then(go); else go();

    if (this.reduced) { this.render(); return; } // 静态一帧，不进 rAF
    setTimeout(() => this.enter(), ENTER_FALLBACK_MS); // 进场编排没喊 enter() 时的兜底
    requestAnimationFrame(() => this.frame());
  }

  resize() {
    this.w = this.c.clientWidth || 0;
    this.h = this.c.clientHeight || 0;
    // DPR 定 1；离屏画布尺寸跟主画布一致，drawImage 才能同坐标对齐
    for (const c of [this.c, this.word, this.fab]) { c.width = this.w; c.height = this.h; }
    this.layoutWord();
  }

  // 巨字排版 + fillText：只在 resize / 字体就绪时跑，参数和位图都缓存下来
  layoutWord() {
    if (!this.fontsReady || !this.w || !this.h) return;
    const g = this.wctx;
    g.clearRect(0, 0, this.w, this.h);
    g.font = '800 100px Inter, system-ui, sans-serif';
    const probe = g.measureText(this.text).width || 1;
    // 按实测宽度缩放到几乎占满屏宽（≈22vw 的观感），再用高度封顶
    const size = Math.min((this.w * 0.92 / probe) * 100, this.h * 0.86);
    g.font = `800 ${size}px Inter, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = INK;
    const cy = this.h / 2;
    g.fillText(this.text, this.w / 2, cy);

    // 字带（字形的上下边界）：布纹线只铺在这条带子里 → 46 条线间距才够密
    const m = g.measureText(this.text);
    const asc = m.actualBoundingBoxAscent || size * 0.72;
    const desc = m.actualBoundingBoxDescent || size * 0.06;
    const pad = size * 0.06;
    this.bandTop = Math.max(0, Math.floor(cy - asc - pad));
    this.bandBottom = Math.min(this.h, Math.ceil(cy + desc + pad));
    this.wordReady = true;
  }

  // 进场：墨团起始在屏外左侧，enter() 后 easeOutCubic 滑到位
  enter() {
    if (this.entered) return;
    this.entered = true;
    this.enterAt = this.t;
  }

  enterOffset() {
    if (!this.entered) return -this.w * 1.6;
    const p = Math.min(1, (this.t - this.enterAt) / ENTER_DUR);
    return -this.w * 1.6 * Math.pow(1 - p, 3);
  }

  center() {
    const { w, h, t } = this;
    return {
      cx: w / 2 + Math.sin((t / DRIFT_PERIOD) * TAU) * w * DRIFT_X + this.mx + this.enterOffset(),
      cy: h / 2 + Math.sin((t / BOB_PERIOD) * TAU + 1.1) * h * BOB_Y + this.my,
      R: Math.min(w * 0.42, h * 0.78) * (1 + BREATHE * Math.sin((t / BREATHE_PERIOD) * TAU)),
    };
  }

  // 极坐标谐波取点 → 过相邻点中点的二次贝塞尔（控制点用采样点本身），闭合平滑
  traceBlob(ctx, cx, cy, R) {
    const n = this.level >= 1 ? PTS_LITE : PTS;
    const { px, py, t } = this;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      let k = 1;
      for (let j = 0; j < HARM.length; j += 4) {
        k += HARM[j + 1] * Math.sin(HARM[j] * a + t * HARM[j + 2] + HARM[j + 3]);
      }
      px[i] = cx + Math.cos(a) * R * k * KX;
      py[i] = cy + Math.sin(a) * R * k * KY;
    }
    ctx.beginPath();
    ctx.moveTo((px[n - 1] + px[0]) / 2, (py[n - 1] + py[0]) / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      ctx.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2);
    }
    ctx.closePath();
  }

  // 布纹层：密集起伏细线 → destination-in 字形 → destination-in 墨团 → 得到 布∩字∩墨团。
  // 全程只在「墨团 bbox ∩ 字带」这块矩形里做。返回该矩形（主画布按它 blit）。
  drawFabric(cx, cy, R) {
    if (!this.wordReady) return null;
    const reach = R * (1 + BULGE);
    const x0 = Math.max(0, Math.floor(cx - reach * KX));
    const x1 = Math.min(this.w, Math.ceil(cx + reach * KX));
    const y0 = Math.max(this.bandTop, Math.floor(cy - reach * KY));
    const y1 = Math.min(this.bandBottom, Math.ceil(cy + reach * KY));
    if (x1 - x0 < 1 || y1 - y0 < 1) return null; // 墨团还在屏外 / 没盖到字带
    const g = this.fctx, bw = x1 - x0, bh = y1 - y0;

    g.clearRect(x0, y0, bw, bh);
    g.fillStyle = FABRIC_BASE; // 打底再铺线：只靠线的话缝隙占比太大，整块会发黑
    g.fillRect(x0, y0, bw, bh);

    const n = this.level >= 1 ? LINES_LITE : LINES;
    const gap = (this.bandBottom - this.bandTop) / n;
    g.lineWidth = 1; // 红线：>1 掉出 hairline 快路径
    for (let i = 0; i < n; i++) {
      const base = this.bandTop + gap * (i + 0.5);
      if (base < y0 - gap || base > y1 + gap) continue;
      // 明暗带：一条慢正弦在色阶上取色，带子沿字缓缓下移 = 布褶在动
      const shade = (Math.sin(i * 0.42 - this.t * 0.5) + 1) * 0.5;
      g.strokeStyle = WEAVE[Math.min(WEAVE.length - 1, (shade * WEAVE.length) | 0)];
      g.beginPath();
      // 双频正弦 + 慢速横向流动；相邻线相位只差一点点，整片像一块布在起伏
      for (let x = x0; x < x1 + STEP; x += STEP) {
        const xx = x > x1 ? x1 : x;
        const y = base
          + Math.sin(xx * 0.0080 + this.t * 0.55 + i * 0.16) * gap * 1.7
          + Math.sin(xx * 0.0260 - this.t * 0.90 + i * 0.10) * gap * 0.7;
        xx === x0 ? g.moveTo(xx, y) : g.lineTo(xx, y);
      }
      g.stroke();
    }

    // 两次遮罩都在 destination-in 下：先只留字形，再只留墨团内部
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(this.word, x0, y0, bw, bh, x0, y0, bw, bh);
    this.traceBlob(g, cx, cy, R);
    g.fillStyle = '#000'; // destination-in 只看 alpha，颜色无所谓
    g.fill();
    g.globalCompositeOperation = 'source-over';
    return [x0, y0, bw, bh];
  }

  render() {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    const { cx, cy, R } = this.center();
    ctx.clearRect(0, 0, w, h);
    this.traceBlob(ctx, cx, cy, R);
    ctx.fillStyle = INK;
    ctx.fill();
    if (this.wordReady) {
      const bh = this.bandBottom - this.bandTop;
      ctx.drawImage(this.word, 0, this.bandTop, w, bh, 0, this.bandTop, w, bh);
    }
    const r = this.drawFabric(cx, cy, R);
    if (r) ctx.drawImage(this.fab, r[0], r[1], r[2], r[3], r[0], r[1], r[2], r[3]);
  }

  frame() {
    if (this.visible && this.level < 2) {
      const now = performance.now();
      this.t += Math.min((now - this.last) / 1000, 0.05); // 切标签页回来别跳一大段
      this.last = now;
      this.mx += (this.tmx - this.mx) * MOUSE_LERP;
      this.my += (this.tmy - this.my) * MOUSE_LERP;

      const t0 = performance.now();
      this.render();
      this.frames++;
      const cost = performance.now() - t0;
      this.ema = this.ema === 0 ? cost : this.ema * 0.95 + cost * 0.05;
      // 单向降档不回升：参展机宁可素一点也不能卡
      if (this.frames > DEGRADE_WARMUP && this.ema > DEGRADE_MS) {
        this.level++; this.frames = 0; this.ema = 0;
      }
    }
    if (this.level >= 2) return; // 冻结档：保留最后一帧，彻底停 rAF
    requestAnimationFrame(() => this.frame());
  }
}

function clamp(v, max) {
  return v > max ? max : v < -max ? -max : v;
}

export function initHeroWord(selector = 'canvas[data-iw-hero-word]') {
  const canvas = document.querySelector(selector);
  if (!canvas || !canvas.getContext) return null;
  const inst = new IwHeroWord(canvas);
  // canvas 真起来了才藏 h1 兜底：JS 挂了/被拦了就保留纯文字巨字，语义和 SEO 不丢
  document.querySelector('.iw-hero-word-fallback')?.classList.add('iw-hero-word-fallback--off');
  return inst;
}

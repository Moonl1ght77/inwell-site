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
const FABRIC_BASE = '#EFEAF7';
// 布褶用"枕头贴图盖章"：resize 时预渲染一枚高光枕（径向渐变，白心→紫灰边）和
// 一枚软阴影，每帧只做几十次小 drawImage 盖章——比逐针画线又便宜又立体。
const PILLOW_LIGHT = '#FFFFFF', PILLOW_EDGE = '#AE9DCB', PILLOW_MID = '#E9E2F5';

const ROWS = 4, ROWS_LITE = 3;   // 布褶行数：少而大才像抓皱的布，多了像泡泡纸
const PTS = 96, PTS_LITE = 56;   // 墨团采样点数

const DRIFT_PERIOD = 18, DRIFT_X = 0.34; // 整团横向来回：18s 一个来回
const BOB_PERIOD = 23, BOB_Y = 0.05;
const BREATHE_PERIOD = 13, BREATHE = 0.07; // 尺寸呼吸
// 极坐标谐波 [频率, 幅度, 相位速度, 初相]：低频给大起伏、高频给墨边细节，
// 幅度压低（Σ≈0.27）——上一版 0.34 配超大 R 看着像撕纸，圆润为先
const HARM = [2, 0.11, 0.42, 0.0, 3, 0.08, -0.33, 1.3, 5, 0.05, 0.51, 2.1, 9, 0.03, -0.74, 0.6];
const BULGE = 0.27; // = Σ 幅度，算保守 bbox 用
const KX = 1.18, KY = 1.0;
// 副瓣（跟在主团斜后方的小墨团）和绕行墨滴：让它像一摊活墨不是一个圆
const LOBE = { dx: -0.62, dy: 0.40, r: 0.46, seed: 2.4 };
const DROPS = [ // [角度速度, 轨道半径/R, 滴半径/R, 初相]
  [0.21, 1.34, 0.085, 0.4], [-0.16, 1.46, 0.055, 2.5], [0.12, 1.28, 0.045, 4.4],
];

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
    this.makeSprites();
    this.layoutWord();
  }

  // 预渲染两枚小贴图：高光枕（布褶的鼓包）和软阴影（褶缝）。渐变只在这里建一次，
  // 每帧全是 drawImage 盖章，不踩"渐变描边贵 6 倍"的坑。
  makeSprites() {
    const mk = (w, h, paint) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      paint(c.getContext('2d'), w, h);
      return c;
    };
    // 竖长枕：参考图的布是竖向抓皱的鼓褶，高光偏上、下缘和侧缘压得比较深
    this.pillow = mk(88, 128, (g, w, h) => {
      g.translate(w / 2, h / 2); g.scale(w / h, 1);
      const rg = g.createRadialGradient(0, -h * 0.14, h * 0.04, 0, 0, h / 2);
      rg.addColorStop(0, PILLOW_LIGHT);
      rg.addColorStop(0.42, PILLOW_MID);
      rg.addColorStop(0.78, PILLOW_EDGE);
      rg.addColorStop(1, 'rgba(174, 157, 203, 0)');
      g.fillStyle = rg;
      g.fillRect(-h / 2, -h / 2, h, h);
    });
    // 竖褶缝：列与列之间的深色窄条，明暗对比全靠它拉开
    this.crease = mk(48, 128, (g, w, h) => {
      g.translate(w / 2, h / 2); g.scale(w / h, 1);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, h / 2);
      rg.addColorStop(0, 'rgba(25, 16, 38, 0.50)');
      rg.addColorStop(0.7, 'rgba(25, 16, 38, 0.18)');
      rg.addColorStop(1, 'rgba(25, 16, 38, 0)');
      g.fillStyle = rg;
      g.fillRect(-h / 2, -h / 2, h, h);
    });
  }

  // 巨字排版 + fillText：只在 resize / 字体就绪时跑，参数和位图都缓存下来
  layoutWord() {
    if (!this.fontsReady || !this.w || !this.h) return;
    const g = this.wctx;
    g.clearRect(0, 0, this.w, this.h);
    // noth.in 那种重而挤的字：字距收紧（Chromium 支持 ctx.letterSpacing，不支持就算了）
    try { g.letterSpacing = '-0.045em'; } catch (e) {}
    g.font = '800 100px Inter, system-ui, sans-serif';
    const probe = g.measureText(this.text).width || 1;
    // 按实测宽度缩放到几乎占满屏宽（≈22vw 的观感），再用高度封顶
    const size = Math.min((this.w * 0.94 / probe) * 100, this.h * 0.86);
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
      // R 比上一版小一大截：原 0.42w 拉宽后整团一屏宽，字全被吞，参考站里
      // 大部分字形保持黑色、墨只盖住一段——覆盖感靠"扫过"而不是"糊满"
      cx: w / 2 + Math.sin((t / DRIFT_PERIOD) * TAU) * w * DRIFT_X + this.mx + this.enterOffset(),
      cy: h / 2 + Math.sin((t / BOB_PERIOD) * TAU + 1.1) * h * BOB_Y + this.my,
      R: Math.min(w * 0.26, h * 0.52) * (1 + BREATHE * Math.sin((t / BREATHE_PERIOD) * TAU)),
    };
  }

  // 极坐标谐波取点 → 过相邻点中点的二次贝塞尔，闭合平滑。seed 移谐波相位，
  // 主团/副瓣用不同 seed 长得不一样。subpath=true 时不 beginPath（并进同一路径做并集）
  traceBlob(ctx, cx, cy, R, seed = 0, subpath = false) {
    const n = this.level >= 1 ? PTS_LITE : PTS;
    const { px, py, t } = this;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      let k = 1;
      for (let j = 0; j < HARM.length; j += 4) {
        k += HARM[j + 1] * Math.sin(HARM[j] * a + t * HARM[j + 2] + HARM[j + 3] + seed);
      }
      px[i] = cx + Math.cos(a) * R * k * KX;
      py[i] = cy + Math.sin(a) * R * k * KY;
    }
    if (!subpath) ctx.beginPath();
    ctx.moveTo((px[n - 1] + px[0]) / 2, (py[n - 1] + py[0]) / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      ctx.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2);
    }
    ctx.closePath();
  }

  // 整摊墨 = 主团 + 斜后方副瓣 + 几颗绕行墨滴，并进同一条路径一次 fill（非零环绕自然并集）
  traceInk(ctx, cx, cy, R) {
    this.traceBlob(ctx, cx, cy, R);
    this.traceBlob(ctx, cx + R * LOBE.dx, cy + R * LOBE.dy, R * LOBE.r, LOBE.seed, true);
    for (const [spd, orbit, dr, ph] of DROPS) {
      const a = this.t * spd * TAU * 0.1 + ph;
      ctx.moveTo(cx + Math.cos(a) * R * orbit * KX + R * dr, cy + Math.sin(a) * R * orbit * KY);
      ctx.arc(cx + Math.cos(a) * R * orbit * KX, cy + Math.sin(a) * R * orbit * KY, R * dr, 0, TAU);
    }
  }

  // 布褶层：底色 + 褶缝阴影 + 交错的高光枕盖章（鼓胀布褶）→ destination-in 字形
  // → destination-in 整摊墨 → 得到 布∩字∩墨。全程只在「墨 bbox ∩ 字带」矩形里做。
  drawFabric(cx, cy, R) {
    if (!this.wordReady) return null;
    const reach = R * (1 + BULGE) * 1.55; // ×1.55 把副瓣和墨滴也罩进 bbox
    const x0 = Math.max(0, Math.floor(cx - reach * KX));
    const x1 = Math.min(this.w, Math.ceil(cx + reach * KX));
    const y0 = Math.max(this.bandTop, Math.floor(cy - reach * KY));
    const y1 = Math.min(this.bandBottom, Math.ceil(cy + reach * KY));
    if (x1 - x0 < 1 || y1 - y0 < 1) return null; // 墨还在屏外 / 没盖到字带
    const g = this.fctx, bw = x1 - x0, bh = y1 - y0;

    g.clearRect(x0, y0, bw, bh);
    g.fillStyle = FABRIC_BASE;
    g.fillRect(x0, y0, bw, bh);

    // 交错网格盖章。行内错半格像叠起来的布卷；每枚章各自慢速squash/摆动=布在蠕动
    const rows = this.level >= 1 ? ROWS_LITE : ROWS;
    const band = this.bandBottom - this.bandTop;
    const rowH = band / rows;
    const colW = rowH * 0.9; // 列距略小于行高：竖长枕横向紧挨（枕宽 1.9×colW 有富余重叠）
    const t = this.t;
    // 章心在这个椭圆外的直接跳过——反正会被墨遮罩吃掉，画了也白画。
    // 椭圆取主团+谐波最大外扩再放一点余量，副瓣/墨滴在主团近旁也罩得住。
    const ex = R * KX * (1 + BULGE) * 1.25, ey = R * KY * (1 + BULGE) * 1.25;
    for (let r = -1; r <= rows; r++) {
      const yBase = this.bandTop + rowH * (r + 0.5);
      if (yBase < y0 - rowH || yBase > y1 + rowH) continue;
      const stag = (r % 2) * colW * 0.5;
      const c0 = Math.floor((x0 - colW * 2 - stag) / colW), c1 = Math.ceil((x1 + colW * 2 - stag) / colW);
      for (let c = c0; c <= c1; c++) {
        const seed = r * 37.7 + c * 11.3;
        const x = c * colW + stag + Math.sin(seed * 3.1) * colW * 0.22;
        const y = yBase + Math.sin(seed * 5.7) * rowH * 0.18;
        const dx = (x - cx) / ex, dy = (y - cy) / ey;
        if (dx * dx + dy * dy > 1) continue;
        const sq = 1 + 0.14 * Math.sin(t * 0.4 + seed);              // 呼吸 squash
        const vary = 1 + 0.30 * Math.sin(seed * 7.9);                // 每枕尺寸差异拉大
        const pw = colW * 1.9 * vary / sq, ph = rowH * 1.6 * vary * sq;
        // 先竖褶缝再高光枕：缝垫在枕的右侧缘，列与列之间就有了深沟
        g.drawImage(this.crease, x + pw * 0.30, y - ph * 0.55, pw * 0.55, ph * 1.1);
        g.drawImage(this.pillow, x - pw / 2, y - ph / 2, pw, ph);
      }
    }

    // 两次遮罩都在 destination-in 下：先只留字形，再只留整摊墨内部
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(this.word, x0, y0, bw, bh, x0, y0, bw, bh);
    this.traceInk(g, cx, cy, R);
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
    this.traceInk(ctx, cx, cy, R);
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

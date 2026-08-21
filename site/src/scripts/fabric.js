// 白底上的"流光丝带"：三簇线做景深、整体波幅呼吸、每 6s 一道柔光带扫过，
// 鼠标附近起涟漪（只在 Hero 那块 canvas 开）。
// this.t 单位是秒（按真实时钟累加），下面所有常数都按秒/像素写，方便对着设计参数调。

const RAMP = ['#C4B5FD', '#7C3AED', '#A78BFA']; // 横向渐变的循环色序
const GRAD_STEPS = 24; // 渐变相位量化档数：同档复用缓存的渐变对象，别每帧重建

// 三簇：后簇细而淡、波长长、漂移大（远），前簇粗而亮、波长短、跑得快（近）。18+14+8=40 条
// 性能约束（2026-08-21 真机掉帧后定的，改前先看踩坑记录）：
// - 线宽一律 ≤1：>1 掉出 Skia hairline 快速路径，光栅贵 4~5 倍
// - 渐变描边只给前簇（grad:true）：渐变描边约是实色的 6 倍开销，32 条底线用实色
const CLUSTERS = [
  { n: 18, lw: 0.7, a: 0.05, color: '#C4B5FD', waveSpeed: 0.55, waveLen: 0.0030, amp: 22, drift: 26, driftSpeed: 0.18, gradSpeed: 0.035 },
  { n: 14, lw: 0.9, a: 0.09, color: '#A78BFA', waveSpeed: 0.80, waveLen: 0.0045, amp: 16, drift: 16, driftSpeed: 0.26, gradSpeed: 0.055 },
  { n: 8, lw: 1.0, a: 0.20, grad: true, waveSpeed: 1.15, waveLen: 0.0065, amp: 11, drift: 9, driftSpeed: 0.34, gradSpeed: 0.080 },
];

const STEP = 10; // px，折线采样步长
const BREATHE_PERIOD = 9; // s，整体波幅 0.75~1.25 慢周期呼吸
const SWEEP_CYCLE = 6; // s，每隔多久来一道光带
const SWEEP_DUR = 2.5; // s，一道光带扫完全屏用时
const SWEEP_SIGMA = 240; // px，高亮区半宽（平方衰减的半强度点）
const SWEEP_SPAN = SWEEP_SIGMA * 1.5; // px，覆盖层实际重绘的半宽（再往外衰减到看不见）
const SWEEP_CHUNKS = 6; // 覆盖层按 x 分档，同档所有线共用一档 alpha/线宽 → 一次 stroke
const SWEEP_ALPHA = 1.2; // 覆盖层最多再叠 1.2 倍 → 光带正中合计约 2.2 倍
const SWEEP_WIDTH = 0; // 线宽增量归零：加宽会掉出 hairline 快速路径，光带只靠 alpha 抬亮

// 自适应降级阈值：绘制耗时的滑动平均超过它就往下降一档（先丢后簇+光带，再不行冻结成静帧）。
// 一路单向降，不回升——参展机宁可素一点也不能卡。
const DEGRADE_MS = 8;
const DEGRADE_WARMUP = 120; // 帧，起步预热期不判定（首帧 JIT/缓存冷）

const X_SIGMA = 180; // px，鼠标 x 方向扰动的水平衰减半宽
const ROW_SIGMA = 70; // px，扰动在垂直方向只影响鼠标所在行附近的几条线
const RIPPLE_AMP = 24; // px，涟漪抬升幅度

export class IwFabric {
  constructor(canvas, { interactive = false, dim = false } = {}) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.t = 0; this.last = performance.now();
    this.alphaK = dim ? 0.5 : 1; // Cta 那块非交互 canvas 整体压一半
    // dim 实例（Cta 背景）本来就压得很淡，动不动肉眼几乎分不出——画一帧当静态底纹，
    // 不进 rAF 循环，白省一整块 canvas 的每帧开销
    this.static = dim;
    this.frames = 0; this.ema = 0; this.level = 0; // 自适应降级：0 全效 → 1 lite → 2 冻结
    // 触屏没有悬停手感，鼠标跟随扰动只在桌面开
    this.interactive = interactive && !window.matchMedia('(pointer: coarse)').matches;
    this.mx = this.my = this.tmx = this.tmy = -9999;
    this.grads = new Map();
    this.resize(); addEventListener('resize', () => this.resize());
    this.visible = true;
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
    if (this.interactive) {
      // canvas 本身 pointer-events:none（文字要能点击），监听只能挂 window，
      // 再用 getBoundingClientRect 换算成 canvas 本地坐标。
      addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        this.tmx = e.clientX - r.left;
        this.tmy = e.clientY - r.top;
      });
    }
    requestAnimationFrame(() => this.frame());
  }

  resize() {
    // 定死 DPR=1：高分屏上 2 倍 DPR 意味着 4 倍像素光栅量，是掉帧主因之一；
    // 半透明细线效果在 1 倍下的轻微柔化完全可接受
    const dpr = 1;
    this.w = this.c.clientWidth; this.h = this.c.clientHeight;
    this.c.width = this.w * dpr; this.c.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.grads.clear(); // 渐变几何是按画布宽度建的，尺寸变了缓存作废
  }

  // 每簇一条横向渐变，相位随时间缓慢平移。渐变几何铺 2 倍画布宽、颜色周期正好
  // 1 倍画布宽，所以相位走满一圈能无缝接上；相位量化成 GRAD_STEPS 档后缓存复用。
  grad(ci) {
    const cl = CLUSTERS[ci];
    const phase = (this.t * cl.gradSpeed) % 1;
    const bucket = Math.floor(((phase + 1) % 1) * GRAD_STEPS);
    const key = ci * GRAD_STEPS + bucket;
    let g = this.grads.get(key);
    if (!g) {
      const shift = (bucket / GRAD_STEPS) * this.w;
      g = this.ctx.createLinearGradient(-shift, 0, -shift + this.w * 2, 0);
      for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, RAMP[k % 3]);
      this.grads.set(key, g);
    }
    return g;
  }

  // 这条线的"行中心"：等分位置 + 本簇自己的垂直漂移
  rowY(cl, i) {
    return (this.h / (cl.n + 1)) * (i + 1) + Math.sin(this.t * cl.driftSpeed + i * 0.7) * cl.drift;
  }

  // 鼠标涟漪在这条线上的幅度（0 表示这条线离鼠标太远，内层 x 衰减整段免算）
  rippleFor(cl, i) {
    if (!this.interactive) return 0;
    const rd = (this.rowY(cl, i) - this.my) / ROW_SIGMA;
    const f = 1 / (1 + rd * rd); // 平方衰减近似高斯，省 Math.exp
    return f > 0.01 ? RIPPLE_AMP * f : 0;
  }

  // br：本帧的呼吸系数；ripple：本行的涟漪幅度（rippleFor 算好传进来，别逐点重算）
  yAt(cl, i, x, br, ripple) {
    const t = this.t;
    let y = this.rowY(cl, i)
      + (Math.sin(x * cl.waveLen + t * cl.waveSpeed + i * 0.35) * cl.amp
       + Math.sin(x * cl.waveLen * 2.7 + t * cl.waveSpeed * 1.7 + i * 0.6) * cl.amp * 0.4) * br;
    if (ripple > 0) {
      const dx = (x - this.mx) / X_SIGMA;
      y -= ripple / (1 + dx * dx);
    }
    return y;
  }

  // 光带此刻的中心 x（从左侧屏外扫到右侧屏外）；不在扫描窗口内返回 null
  sweepX() {
    const p = (this.t % SWEEP_CYCLE) / SWEEP_DUR;
    return p > 1 ? null : -SWEEP_SPAN + p * (this.w + SWEEP_SPAN * 2);
  }

  frame() {
    if (this.visible && this.level < 2) {
      const now = performance.now();
      this.t += Math.min((now - this.last) / 1000, 0.05); // 标签页切回来别跳一大段
      this.last = now;
      if (this.interactive) {
        // lerp 平滑鼠标位置，扰动跟手但不生硬
        this.mx += (this.tmx - this.mx) * 0.12;
        this.my += (this.tmy - this.my) * 0.12;
      }
      const t0 = performance.now();
      const { ctx, w, h } = this;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      const br = 1 + 0.25 * Math.sin((this.t / BREATHE_PERIOD) * Math.PI * 2);
      const sx = this.level >= 1 ? null : this.sweepX(); // lite 起停光带

      for (let ci = this.level >= 1 ? 1 : 0; ci < CLUSTERS.length; ci++) { // lite 起丢后簇
        const cl = CLUSTERS[ci];
        ctx.strokeStyle = cl.grad ? this.grad(ci) : cl.color;

        for (let i = 0; i < cl.n; i++) {
          const ripple = this.rippleFor(cl, i);
          ctx.beginPath();
          for (let x = 0; x <= w; x += STEP) {
            const y = this.yAt(cl, i, x, br, ripple);
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.globalAlpha = this.alphaK * cl.a * (0.7 + 0.6 * (i / cl.n)); // 簇内也拉一点层次
          ctx.lineWidth = cl.lw;
          ctx.stroke();
        }

        // 光带覆盖层：在原线之上把带内那段重描一遍，alpha 按到光带中心的
        // 距离平方衰减。按 x 分档 → 一档一次 stroke（40 条线各切一次太贵）。
        // 只描前簇（ci=2）：它最亮，光带效果全在它身上；中后簇抬亮了肉眼
        // 也分不出，却要多描 32 条线，省在这最划算。
        if (sx !== null && ci === 2) {
          const cw = (SWEEP_SPAN * 2) / SWEEP_CHUNKS;
          for (let k = 0; k < SWEEP_CHUNKS; k++) {
            const x0 = Math.max(0, sx - SWEEP_SPAN + k * cw);
            const x1 = Math.min(w, sx - SWEEP_SPAN + (k + 1) * cw);
            if (x1 - x0 < STEP) continue; // 屏幕边缘被切剩一丁点的档直接跳过，别留一排圆点
            const d = ((x0 + x1) / 2 - sx) / SWEEP_SIGMA;
            const f = 1 / (1 + d * d);
            ctx.beginPath();
            for (let i = 0; i < cl.n; i++) {
              const ripple = this.rippleFor(cl, i);
              for (let x = x0; x <= x1; x += STEP) {
                const y = this.yAt(cl, i, x, br, ripple);
                x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
              }
            }
            // 覆盖层用本簇平均 alpha（同档一次 stroke，逐线 alpha 只能取一个）
            ctx.globalAlpha = this.alphaK * cl.a * SWEEP_ALPHA * f;
            ctx.lineWidth = cl.lw + SWEEP_WIDTH * f;
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;

      // 自适应降级：绘制耗时 EMA 超阈值就降一档，单向不回升。
      // 注意只量到 JS+命令录制这半（GPU 光栅量不到），所以阈值给得保守。
      this.frames++;
      const cost = performance.now() - t0;
      this.ema = this.ema === 0 ? cost : this.ema * 0.95 + cost * 0.05;
      if (this.frames > DEGRADE_WARMUP && this.ema > DEGRADE_MS) {
        this.level++;
        this.frames = 0; this.ema = 0; // 降档后重新预热再判
      }
      this.drewOnce = true;
    }
    // dim 实例：真正画出过一帧才停（初始在屏外时 visible=false，要等滚到可见画上第一帧）
    if (this.static && this.drewOnce) return;
    if (this.level >= 2) return; // 冻结档：保留最后一帧，彻底停 rAF
    requestAnimationFrame(() => this.frame());
  }
}

export function initFabric(selector = 'canvas[data-iw-fabric]') {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll(selector).forEach((c) => {
    new IwFabric(c, {
      interactive: c.hasAttribute('data-iw-fabric-interactive'),
      dim: c.hasAttribute('data-iw-fabric-dim'),
    });
  });
}

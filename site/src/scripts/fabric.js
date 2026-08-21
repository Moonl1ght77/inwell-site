const LINES = 40;
const X_SIGMA = 180; // px，鼠标 x 方向扰动的水平衰减半宽
const ROW_SIGMA = 70; // px，扰动在垂直方向只影响鼠标所在行附近的几条线
const RIPPLE_AMP = 24; // px，涟漪抬升幅度

export class IwFabric {
  constructor(canvas, { interactive = false } = {}) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.t = 0;
    // 触屏没有悬停手感，鼠标跟随扰动只在桌面开
    this.interactive = interactive && !window.matchMedia('(pointer: coarse)').matches;
    this.mx = this.my = this.tmx = this.tmy = -9999;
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
    const dpr = Math.min(devicePixelRatio, 2);
    this.w = this.c.clientWidth; this.h = this.c.clientHeight;
    this.c.width = this.w * dpr; this.c.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  frame() {
    if (this.visible) {
      this.t += 0.006;
      if (this.interactive) {
        // lerp 平滑鼠标位置，扰动跟手但不生硬
        this.mx += (this.tmx - this.mx) * 0.12;
        this.my += (this.tmy - this.my) * 0.12;
      }
      const { ctx, w, h, t } = this;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < LINES; i++) {
        const yBase = (h / (LINES + 1)) * (i + 1);

        // 这条线离鼠标所在行多远——离得远的线直接跳过内层 x 衰减计算，
        // 40 条线 + 每帧逐点计算，省掉不相关线的开销。
        let rowFalloff = 0;
        if (this.interactive) {
          const rd = (yBase - this.my) / ROW_SIGMA;
          rowFalloff = 1 / (1 + rd * rd); // 平方衰减近似高斯，省 Math.exp
        }

        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          let y = yBase
            + Math.sin(x * 0.004 + t * 2 + i * 0.35) * 18
            + Math.sin(x * 0.011 + t * 3.1 + i * 0.6) * 7;
          if (rowFalloff > 0.01) {
            const dx = (x - this.mx) / X_SIGMA;
            const xFalloff = 1 / (1 + dx * dx);
            y -= RIPPLE_AMP * xFalloff * rowFalloff;
          }
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(124, 58, 237, ${0.04 + (i / LINES) * 0.09})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    requestAnimationFrame(() => this.frame());
  }
}

export function initFabric(selector = 'canvas[data-iw-fabric]') {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll(selector).forEach((c) => {
    new IwFabric(c, { interactive: c.hasAttribute('data-iw-fabric-interactive') });
  });
}

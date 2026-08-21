export class IwFabric {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.t = 0;
    this.resize(); addEventListener('resize', () => this.resize());
    this.visible = true;
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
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
      const { ctx, w, h, t } = this;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const yBase = (h / 27) * (i + 1);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = yBase
            + Math.sin(x * 0.004 + t * 2 + i * 0.35) * 18
            + Math.sin(x * 0.011 + t * 3.1 + i * 0.6) * 7;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(124, 58, 237, ${0.05 + (i / 26) * 0.10})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    requestAnimationFrame(() => this.frame());
  }
}

export function initFabric(selector = 'canvas[data-iw-fabric]') {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll(selector).forEach((c) => new IwFabric(c));
}

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initMotion() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.registerPlugin(ScrollTrigger);
  document.querySelectorAll('[data-iw-reveal]').forEach((el) => {
    gsap.from(el, {
      y: 44, opacity: 0, duration: 0.9, ease: 'power3.out',
      delay: (el.dataset.iwDelay || 0) * 0.12,
      scrollTrigger: { trigger: el, start: 'top 86%' },
    });
  });
  document.querySelectorAll('[data-iw-count]').forEach((el) => {
    const target = parseFloat(el.dataset.iwCount);
    const suffix = el.dataset.iwSuffix || '';
    if (!Number.isFinite(target)) return; // 数据坏了保底：留服务端渲染的原文
    // tween 一个普通对象，别把自定义属性 tween 到 DOM 元素上——GSAP 的 CSSPlugin
    // 会拦截 DOM 目标的未知属性，回读是 undefined，一路算成 NaN 打到屏上。
    const obj = { val: 0 };
    gsap.to(obj, {
      val: target, duration: 1.8, ease: 'power1.out',
      scrollTrigger: { trigger: el, start: 'top 86%' },
      onUpdate() { el.textContent = Math.round(obj.val) + suffix; },
    });
  });
}

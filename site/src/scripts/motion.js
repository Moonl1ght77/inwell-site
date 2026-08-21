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
    gsap.fromTo(el, { val: 0 }, {
      val: target, duration: 1.8, ease: 'power1.out',
      scrollTrigger: { trigger: el, start: 'top 86%' },
      onUpdate() { el.textContent = Math.round(this.targets()[0].val) + suffix; },
    });
  });
}

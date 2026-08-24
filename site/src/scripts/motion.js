import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

export function initMotion() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);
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

  // 大标题逐行入场（借 noth.in textReveal）。只加"入场那一下"，静止排版一像素不变：
  // 用完 split.revert() 把 DOM 复原成原标题。**懒 split**——滚到视口才拆行，避开
  // 字体未加载时按 fallback 字宽错误断行。**不做 opacity**：在 data-iw-reveal 包裹里
  // 的标题由父块负责淡入，这里只叠加"遮罩内逐行上滑"，两者不打架不双淡入；
  // 独立标题（不在 reveal 包裹里）靠 mask 裁切本身完成揭示。reduced-motion 已在
  // 函数开头早退，减少动态/无 JS 时标题就是服务端渲染的静止原样。
  document.querySelectorAll('[data-iw-splitreveal]').forEach((el) => {
    // 先 autoAlpha 预隐藏（跟现有 data-iw-reveal 一致，防"先可见再跳拆分态"的闪烁）；
    // 不在这里拆——拖到 onEnter（滚到视口）才 split，那时字体必已加载，断行才准。
    gsap.set(el, { autoAlpha: 0 });
    ScrollTrigger.create({
      trigger: el, start: 'top 86%', once: true,
      onEnter() {
        const split = new SplitText(el, {
          type: 'lines', mask: 'lines', linesClass: 'iw-split-line',
        });
        gsap.set(el, { autoAlpha: 1 }); // 容器现身，行仍藏在 mask 后
        gsap.from(split.lines, {
          yPercent: 110, duration: 0.9, stagger: 0.06, ease: 'power4.out',
          onComplete() { split.revert(); }, // 复原 DOM，静止态 = 原标题（el 保持 autoAlpha:1）
        });
      },
    });
  });

  // 图片揭示（借 noth.in works.imageReveal）。clip-path 从"裁切"补到"全露"，
  // 图框/尺寸/位置全程不变（clip 不进盒模型、不引起回流）。静止态 inset(0)=整图全露，
  // 与不加时逐像素一致。方向由 data-iw-clip 值决定（up/down/left/right，默认 up）。
  const clipFrom = {
    up: 'inset(100% 0 0 0)', down: 'inset(0 0 100% 0)',
    left: 'inset(0 0 0 100%)', right: 'inset(0 100% 0 0)',
  };
  document.querySelectorAll('[data-iw-clip]').forEach((el) => {
    const from = clipFrom[el.dataset.iwClip] || clipFrom.up;
    gsap.fromTo(el,
      { clipPath: from },
      {
        clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease: 'power4.inOut',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
  });
}

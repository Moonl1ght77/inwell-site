import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// 三条早退：reduced-motion；触屏为主设备（移动端原生滚动手感更好，Lenis 只开桌面，
// pointer:coarse 兜住触屏平板/手机）；演示模式（demo.js 自己逐帧 scrollTo，Lenis 会打架）。
// 早退时科技页的 <a href="#tech-N"> 锚点靠 TechShowcase.astro 里保留的
// `scroll-behavior: smooth` CSS 兜底，体验不丢。
export function initSmooth() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(pointer: coarse)').matches) return;
  if (sessionStorage.getItem('iw-demo') === '1') return;

  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis({ lerp: 0.1, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  return lenis;
}

// 手动推进法（见记忆库踩坑记录）：不指望 rAF 跑起来，直接 new 实例 + 手动调
// render()/frame()，用 stub 的 ctx 记录每一条绘制指令再断言。
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ---- 浏览器环境 stub（必须在 new 实例前装好） ----
const rafCalls = [];
function stubCtx() {
  const log = [];
  const ctx = { log, _gco: 'source-over' };
  for (const m of ['clearRect', 'fillRect', 'beginPath', 'moveTo', 'lineTo',
    'quadraticCurveTo', 'closePath', 'fill', 'stroke', 'drawImage', 'fillText',
    'translate', 'scale', 'arc']) {
    ctx[m] = (...a) => log.push([m, ...a]);
  }
  ctx.createRadialGradient = (...a) => { log.push(['createRadialGradient', ...a]); return { addColorStop() {} }; };
  ctx.createLinearGradient = (...a) => { log.push(['createLinearGradient', ...a]); return { addColorStop() {} }; };
  Object.defineProperty(ctx, 'globalCompositeOperation', {
    get() { return ctx._gco; },
    set(v) { ctx._gco = v; log.push(['gco', v]); },
  });
  Object.defineProperty(ctx, 'lineWidth', {
    get() { return ctx._lw; },
    set(v) { ctx._lw = v; log.push(['lineWidth', v]); },
  });
  ctx.measureText = (s) => ({
    width: s.length * 60, actualBoundingBoxAscent: 70, actualBoundingBoxDescent: 6,
  });
  return ctx;
}
function stubCanvas(w = 1280, h = 520) {
  const c = { width: 0, height: 0, clientWidth: w, clientHeight: h, dataset: {} };
  c._ctx = stubCtx();
  c.getContext = () => c._ctx;
  c.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h });
  c.classList = { add() {} };
  return c;
}
let reducedMotion = false;
globalThis.matchMedia = (q) => ({ matches: q.includes('reduced-motion') ? reducedMotion : false });
globalThis.addEventListener = () => {};
globalThis.IntersectionObserver = class { observe() {} };
globalThis.ResizeObserver = class { observe() {} };
globalThis.requestAnimationFrame = (fn) => { rafCalls.push(fn); return rafCalls.length; };
globalThis.document = { createElement: () => stubCanvas(), querySelector: () => null, fonts: null };

const { IwHeroWord } = await import('./hero-word.js');

function make(opts = {}) {
  reducedMotion = !!opts.reduced;
  rafCalls.length = 0;
  const c = stubCanvas(opts.w, opts.h);
  const inst = new IwHeroWord(c);
  inst.main = c._ctx;
  return inst;
}
const count = (log, name) => log.filter((r) => r[0] === name).length;
const DRIFT_LIMIT = 0.31; // 墨团横向漂移幅度上限（源码 DRIFT_X=0.30，留一点余量）
const clear = (inst) => { inst.main.log.length = 0; inst.fctx.log.length = 0; inst.wctx.log.length = 0; };

// ---- 断言 ----

test('主画布：整摊墨 = 主团+副瓣 各 96 点 + 3 颗墨滴，巨字走 drawImage 不走 fillText', () => {
  const w = make();
  w.enter(); w.t = 5;
  clear(w);
  w.render();
  assert.equal(count(w.main.log, 'quadraticCurveTo'), 192, '主团+副瓣 = 96×2 个采样点');
  assert.equal(count(w.main.log, 'arc'), 3, '3 颗绕行墨滴');
  assert.equal(count(w.main.log, 'fillText'), 0, '主画布每帧不许 fillText');
  assert.equal(count(w.main.log, 'drawImage'), 2, '巨字位图 + 布褶层各 blit 一次');
});

test('巨字只在 resize / 字体就绪时 fillText 一次，连画 5 帧不再重排', () => {
  const w = make();
  w.enter(); w.t = 3;
  assert.equal(count(w.wctx.log, 'fillText'), 1, '构造时（字体就绪）排版一次');
  clear(w);
  for (let i = 0; i < 5; i++) { w.t += 0.2; w.render(); }
  assert.equal(count(w.wctx.log, 'fillText'), 0, '逐帧不碰巨字画布');
  w.resize();
  assert.equal(count(w.wctx.log, 'fillText'), 1, 'resize 才重排一次');
});

test('布纹层：两次遮罩都在 destination-in 下，顺序是先字形后墨团', () => {
  const w = make();
  w.enter(); w.t = 5;
  clear(w);
  w.render();
  const log = w.fctx.log;
  const on = log.findIndex((r) => r[0] === 'gco' && r[1] === 'destination-in');
  const off = log.findIndex((r) => r[0] === 'gco' && r[1] === 'source-over');
  assert.ok(on > 0 && off > on, '进出 destination-in 各一次');
  const inside = log.slice(on, off);
  assert.equal(count(inside, 'drawImage'), 1, '遮罩一：字形位图');
  assert.equal(count(inside, 'quadraticCurveTo'), 192, '遮罩二：整摊墨路径（96×2）');
  assert.equal(count(inside, 'fill'), 1, '墨 fill');
  // 顺序：drawImage(字) 必须在 墨 fill 之前 —— 反了就成了「布∩墨」不受字约束
  assert.ok(inside.findIndex((r) => r[0] === 'drawImage')
    < inside.findIndex((r) => r[0] === 'fill'), '先字后墨');
  // destination-in 之外不许再有绘制指令（布褶画完就进遮罩）
  assert.equal(count(log.slice(off), 'drawImage'), 0);
});

test('布褶：全是贴图盖章（drawImage），无逐针描线，章心不越出字带', () => {
  const w = make();
  w.enter(); w.t = 5;
  clear(w);
  w.render();
  const log = w.fctx.log;
  const off = log.findIndex((r) => r[0] === 'gco' && r[1] === 'destination-in');
  const before = log.slice(0, off); // 遮罩前 = 布褶绘制段
  assert.equal(count(before, 'stroke'), 0, '布褶不再逐针描线');
  const stamps = count(before, 'drawImage');
  // 上限按本测试桩的几何算：stub 的 measureText 字带偏窄导致行更多，真实视口约 150~250。
  // 真正的性能闸门是下面"单帧 ≤4ms"那条；这里只防"椭圆剔除整个失效"级别的回归。
  assert.ok(stamps >= 8 && stamps <= 450, `盖章 ${stamps} 次，应在 8~450（超了先查椭圆剔除是不是失效）`);
  // 章的落点（drawImage 的 y + h/2 ≈ 章心）大致落在字带扩一行的范围里
  const band = [w.bandTop, w.bandBottom];
  assert.ok(band[1] > band[0] && band[1] - band[0] < w.h, '字带比整块画布窄');
  const rowH = (band[1] - band[0]) / 4;
  for (const r of before.filter((r) => r[0] === 'drawImage')) {
    // 5 参 drawImage(img, dx, dy, dw, dh)：log 里 r[3]=dy、r[5]=dh
    const cyStamp = r[3] + r[5] / 2;
    assert.ok(cyStamp > band[0] - rowH * 2 && cyStamp < band[1] + rowH * 2, '章不远离字带');
  }
});

test('降级档：lite 砍到 56 个墨团点（×2 瓣）+ 3 行布褶，冻结档停 rAF', () => {
  const w = make();
  w.enter(); w.t = 5;
  w.level = 1;
  clear(w);
  w.render();
  assert.equal(count(w.main.log, 'quadraticCurveTo'), 112, 'lite: 56×2');
  const full = make(); full.enter(); full.t = 5; clear(full); full.render();
  const liteStamps = count(w.fctx.log, 'drawImage');
  const fullStamps = count(full.fctx.log, 'drawImage');
  assert.ok(liteStamps < fullStamps, `lite 盖章数(${liteStamps})应少于全效(${fullStamps})`);
  // EMA 超阈值自动降档
  const w2 = make();
  w2.enter(); w2.frames = 999; w2.ema = 20;
  w2.frame();
  assert.equal(w2.level, 1, 'EMA>8ms 降一档');
  w2.level = 2;
  rafCalls.length = 0;
  w2.frame();
  assert.equal(rafCalls.length, 0, '冻结档不再排下一帧');
});

test('reduced-motion：只画一帧静态，不进 rAF，墨团居中', () => {
  const w = make({ reduced: true });
  assert.equal(rafCalls.length, 0, '不进 rAF 循环');
  assert.ok(count(w.main.log, 'fill') >= 1, '画了一帧');
  assert.equal(w.center().cx, w.w / 2, '静态帧墨团居中（无滑入偏移）');
});

test('进场：enter() 前墨团整团在屏外左侧，1.4s 后偏移归零', () => {
  const w = make();
  assert.ok(w.center().cx + w.h < 0, `未进场时中心 ${w.center().cx} 应远在屏外`);
  w.enter();
  assert.ok(w.enterOffset() < -w.w, '刚进场仍在屏外');
  w.t = 1.4;
  assert.ok(Math.abs(w.enterOffset()) < 0.5, '1.4s 后归位');
  assert.ok(Math.abs(w.center().cx - w.w / 2) < w.w * DRIFT_LIMIT, '归位后回到漂移范围内');
});

test('单帧 JS 开销 ≤4ms @1280×720', () => {
  const w = make({ w: 1280, h: 720 });
  w.enter(); w.t = 5;
  for (let i = 0; i < 30; i++) { w.t += 0.016; w.render(); } // 预热
  const t0 = performance.now();
  const N = 200;
  for (let i = 0; i < N; i++) { w.t += 0.016; w.render(); }
  const per = (performance.now() - t0) / N;
  assert.ok(per <= 4, `单帧 JS ${per.toFixed(3)}ms 超 4ms 红线`);
  console.log(`    单帧 JS（不含光栅）：${per.toFixed(3)}ms`);
});

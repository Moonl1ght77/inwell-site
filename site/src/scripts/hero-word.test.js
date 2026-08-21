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
    'quadraticCurveTo', 'closePath', 'fill', 'stroke', 'drawImage', 'fillText']) {
    ctx[m] = (...a) => log.push([m, ...a]);
  }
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

test('主画布：一帧画 64 个墨团点，且巨字走 drawImage 不走 fillText', () => {
  const w = make();
  w.enter(); w.t = 5;
  clear(w);
  w.render();
  assert.equal(count(w.main.log, 'quadraticCurveTo'), 64, '墨团 64 个采样点');
  assert.equal(count(w.main.log, 'fillText'), 0, '主画布每帧不许 fillText');
  assert.equal(count(w.main.log, 'drawImage'), 2, '巨字位图 + 布纹层各 blit 一次');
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
  assert.equal(count(inside, 'quadraticCurveTo'), 64, '遮罩二：墨团路径');
  assert.equal(count(inside, 'fill'), 1, '墨团 fill');
  // 顺序：drawImage(字) 必须在 墨团 fill 之前 —— 反了就成了「布∩墨团」不受字约束
  assert.ok(inside.findIndex((r) => r[0] === 'drawImage')
    < inside.findIndex((r) => r[0] === 'fill'), '先字后墨团');
  // destination-in 之外不许再有绘制指令（布纹画完就进遮罩）
  assert.equal(count(log.slice(off), 'stroke'), 0);
});

test('布纹线：条数 ≤46、线宽 ≤1、只铺在字带里', () => {
  const w = make();
  w.enter(); w.t = 5;
  clear(w);
  w.render();
  const lines = count(w.fctx.log, 'stroke');
  assert.ok(lines > 0 && lines <= 46, `布纹线 ${lines} 条，应在 1~46`);
  for (const r of w.fctx.log.filter((r) => r[0] === 'lineWidth')) {
    assert.ok(r[1] <= 1, `线宽 ${r[1]} 超过 hairline 红线`);
  }
  const ys = w.fctx.log.filter((r) => r[0] === 'moveTo' || r[0] === 'lineTo').map((r) => r[2]);
  const band = [w.bandTop, w.bandBottom];
  assert.ok(band[1] > band[0] && band[1] - band[0] < w.h, '字带比整块画布窄');
  assert.ok(Math.min(...ys) > band[0] - 20 && Math.max(...ys) < band[1] + 20, '布纹不越出字带');
});

test('降级档：lite 砍到 40 个墨团点 + 28 条布纹线，冻结档停 rAF', () => {
  const w = make();
  w.enter(); w.t = 5;
  w.level = 1;
  clear(w);
  w.render();
  assert.equal(count(w.main.log, 'quadraticCurveTo'), 40);
  assert.equal(count(w.fctx.log, 'stroke'), 28);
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

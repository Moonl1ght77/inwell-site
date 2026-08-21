// hero-gl.js 里唯一能脱离 WebGL 测的纯逻辑：指针帧间位移 → 流场注入向量。
// 位移效果本身靠 Playwright 截图验收（见记忆库踩坑记录）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { injectVel } from './hero-gl.js';

test('没动就不注入；宽度为 0 不炸', () => {
  assert.deepEqual(injectVel(0, 0, 1600).map(Math.abs), [0, 0]); // -0 也算 0
  assert.deepEqual(injectVel(50, 50, 0), [0, 0]);
});

test('y 轴取反（屏幕 y 向下、uv y 向上），两轴同除视口宽保证方向不被拉伸', () => {
  const [vx, vy] = injectVel(16, 16, 1600);
  assert.ok(vx > 0 && vy < 0);
  assert.equal(vx, -vy); // 45° 扫动进流场还是 45°
});

test('瞬移按模长限幅，方向不变', () => {
  const [vx, vy] = injectVel(3000, 4000, 1600);
  assert.ok(Math.abs(Math.hypot(vx, vy) - 1) < 1e-6);
  assert.ok(Math.abs(vx / vy + 3 / 4) < 1e-6); // 原方向 3:-4
});

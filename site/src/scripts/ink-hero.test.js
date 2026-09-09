import test from 'node:test';
import assert from 'node:assert/strict';
import { stalled, STALL_TICK, STALL_WINDOW } from './ink-hero.js';

// 采样每 STALL_TICK(1.5) 秒一拍，dts = 各拍视频真正播过去的秒数。
// stalled 看的是最近 STALL_WINDOW(4) 拍的播放效率，低于 70% 算卡。
const full = n => Array(n).fill(STALL_TICK);

test('样本不够窗口宽度不判', () => {
  assert.equal(stalled(full(STALL_WINDOW - 1)), false);
});

test('健康播放不算卡（每拍都播满 1.5s）', () => {
  assert.equal(stalled(full(STALL_WINDOW)), false);
});

test('偶尔顿一拍不算卡（三拍满 + 一拍 0.2s，效率 78%）', () => {
  assert.equal(stalled([1.5, 1.5, 0.2, 1.5]), false);
});

test('走走停停算卡（1.5Mbps 实测那串，效率 34%）', () => {
  assert.equal(stalled([0.91, 0.26, 0.51, 0.36]), true);
});

test('完全定格算卡', () => {
  assert.equal(stalled([0, 0, 0, 0]), true);
});

test('loop 绕回第 0 秒的那一拍按整拍算，不算卡', () => {
  assert.equal(stalled([1.5, 1.5, -20.6, 1.5]), false);
});

test('只看最近一个窗口：早先卡过、现在恢复了不算卡', () => {
  assert.equal(stalled([0, 0, 0, 1.5, 1.5, 1.5, 1.5]), false);
});

test('seek 跳跃不会把效率虚高盖住真卡顿（大 dt 压到一拍上限）', () => {
  assert.equal(stalled([20, 0, 0, 0]), true);
});

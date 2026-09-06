import test from 'node:test';
import assert from 'node:assert/strict';
import { stallStrike } from './ink-hero.js';

// 拍间隔 1.5s。dt = 这一拍视频真正播过去的秒数。
test('健康播放不算卡（1.5s 播了 1.5s）', () => {
  assert.equal(stallStrike(1.5, false), false);
});

test('轻微顿挫不算卡（1.5s 播了 0.8s，缓冲还追得上）', () => {
  assert.equal(stallStrike(0.8, false), false);
});

test('带宽不够算卡（1.5s 只播了 0.15s，Joe 在 Mac 上看到的定格）', () => {
  assert.equal(stallStrike(0.15, false), true);
});

test('完全定格算卡', () => {
  assert.equal(stallStrike(0, false), true);
});

test('loop 绕回第 0 秒不算卡（dt 是负的）', () => {
  assert.equal(stallStrike(-20.6, false), false);
});

test('第一拍没有基准，不算卡', () => {
  assert.equal(stallStrike(0, true), false);
});

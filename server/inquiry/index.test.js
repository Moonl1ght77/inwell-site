import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, isRateLimited } from './index.js';

test('validate: 缺 name 不通过', () => {
  const r = validate({ email: 'a@b.com' });
  assert.equal(r.ok, false);
});

test('validate: 邮箱格式不对不通过', () => {
  const r = validate({ name: 'Joe', email: 'not-an-email' });
  assert.equal(r.ok, false);
});

test('validate: 合法字段通过', () => {
  const r = validate({ name: 'Joe', email: 'joe@example.com' });
  assert.equal(r.ok, true);
});

test('isRateLimited: 窗口内前 5 次 false，第 6 次 true', () => {
  const map = new Map();
  const now = Date.now();
  const results = [];
  for (let i = 0; i < 6; i++) {
    results.push(isRateLimited(map, '1.2.3.4', now));
  }
  assert.deepEqual(results, [false, false, false, false, false, true]);
});

test('isRateLimited: 过窗口重置', () => {
  const map = new Map();
  const now = Date.now();
  for (let i = 0; i < 5; i++) isRateLimited(map, '5.6.7.8', now);
  assert.equal(isRateLimited(map, '5.6.7.8', now), true); // 第 6 次，窗口内
  assert.equal(isRateLimited(map, '5.6.7.8', now + 10 * 60 * 1000 + 1), false); // 过窗口，重置
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, isRateLimited, RATE_LIMIT_MAX } from './index.js';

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

test('isRateLimited: 窗口内前 RATE_LIMIT_MAX 次 false，超出后 true', () => {
  const map = new Map();
  const now = Date.now();
  const results = [];
  for (let i = 0; i < RATE_LIMIT_MAX + 1; i++) {
    results.push(isRateLimited(map, '1.2.3.4', now));
  }
  assert.deepEqual(results, [...Array(RATE_LIMIT_MAX).fill(false), true]);
});

test('isRateLimited: 过窗口重置', () => {
  const map = new Map();
  const now = Date.now();
  for (let i = 0; i < RATE_LIMIT_MAX; i++) isRateLimited(map, '5.6.7.8', now);
  assert.equal(isRateLimited(map, '5.6.7.8', now), true); // 第 RATE_LIMIT_MAX+1 次，窗口内
  assert.equal(isRateLimited(map, '5.6.7.8', now + 10 * 60 * 1000 + 1), false); // 过窗口，重置
});

test('isRateLimited: 过期条目会被清理（Map 不无界增长）', () => {
  const map = new Map();
  const now = Date.now();
  isRateLimited(map, '9.9.9.9', now);
  assert.equal(map.size, 1);
  // 另一个 IP 在窗口过期后来一次请求，触发清理，旧条目应被删除
  isRateLimited(map, '1.1.1.1', now + 10 * 60 * 1000 + 1);
  assert.equal(map.has('9.9.9.9'), false);
});

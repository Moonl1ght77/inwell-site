import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addItem, removeItem } from './inquiry.js';

const a = { handle: 'iw-8021', title: '轻弹针织', img: '' };
const b = { handle: 'iw-8022', title: '速干圆机', img: '/img/products/iw-8022-1-640.webp' };

test('addItem 添加新条目', () => {
  assert.deepEqual(addItem([], a), [a]);
  assert.deepEqual(addItem([a], b), [a, b]);
});

test('addItem 按 handle 去重，已存在则原样返回', () => {
  const l = [a];
  assert.deepEqual(addItem(l, { ...a, title: '改了标题也不会重复加' }), l);
  assert.equal(addItem(l, a), l); // 命中去重分支时直接返回原数组引用，不新建
});

test('removeItem 按 handle 过滤', () => {
  assert.deepEqual(removeItem([a, b], 'iw-8021'), [b]);
  assert.deepEqual(removeItem([a, b], 'not-exist'), [a, b]);
});

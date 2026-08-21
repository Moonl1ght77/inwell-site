import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matches } from './filter.js';

const item = { category: '瑜伽面料', functions: ['速干', '四面弹'] };

test('cat=all + 无功能筛选 = 全部命中', () => {
  assert.equal(matches(item, 'all', []), true);
});

test('分类精确匹配才命中', () => {
  assert.equal(matches(item, '瑜伽面料', []), true);
  assert.equal(matches(item, '泳装面料', []), false);
});

test('已选功能是 item.functions 子集才命中（AND 语义）', () => {
  assert.equal(matches(item, 'all', ['速干']), true);
  assert.equal(matches(item, 'all', ['速干', '四面弹']), true);
  assert.equal(matches(item, 'all', ['速干', '防晒']), false);
});

test('fns 传 Set 也能正确判断', () => {
  assert.equal(matches(item, '瑜伽面料', new Set(['速干'])), true);
  assert.equal(matches(item, '瑜伽面料', new Set(['防晒'])), false);
});

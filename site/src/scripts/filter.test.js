import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matches, countMatches } from './filter.js';

const item = { category: '瑜伽面料', functions: ['速干', '四面弹'] };

const items = [
  { category: '瑜伽面料', functions: ['速干', '四面弹'] },
  { category: '瑜伽面料', functions: ['四面弹'] },
  { category: '泳装面料', functions: ['速干'] },
];

test('countMatches：分类+功能组合的实时款数', () => {
  assert.equal(countMatches(items, 'all', []), 3);
  assert.equal(countMatches(items, '瑜伽面料', []), 2);
  assert.equal(countMatches(items, '瑜伽面料', ['四面弹']), 2);
  assert.equal(countMatches(items, '瑜伽面料', ['速干']), 1);
  assert.equal(countMatches(items, '泳装面料', ['四面弹']), 0);
  assert.equal(countMatches(items, '保暖套装面料', []), 0);
  assert.equal(countMatches(items, 'all', new Set(['速干', '四面弹'])), 1);
});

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

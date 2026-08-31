import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, gauge, fabricArt } from './fabric-art.js';

test('按品名里的织法分族', () => {
  assert.equal(classify('N三明治1#'), 'sandwich'); // 三明治优先于「网/孔」类泛词
  assert.equal(classify('摇粒绒'), 'fleece');
  assert.equal(classify('蜂巢珠地'), 'honeycomb'); // 蜂巢优先于珠地
  assert.equal(classify('单珠地'), 'pique');
  assert.equal(classify('玉米网'), 'mesh');
  assert.equal(classify('精致格'), 'check');
  assert.equal(classify('冰凉罗纹'), 'rib');
  assert.equal(classify('T风车提花'), 'jacquard');
  assert.equal(classify('T棉感平纹'), 'plain');
  assert.equal(classify(''), 'plain');
});

test('粗细词决定结构疏密', () => {
  assert.equal(gauge('N泳布大孔'), 'coarse');
  assert.equal(gauge('纳米小方格'), 'fine');
  assert.equal(gauge('动感珠地'), 'medium');
});

test('同一 handle 每次构建结果一致，不同 handle 要能区分开', () => {
  const p = { handle: 'kc8606', nameZh: 'T棉感平纹', gsm: 140 };
  assert.deepEqual(fabricArt(p), fabricArt({ ...p }));
  assert.notEqual(fabricArt(p).tone.bgTop, fabricArt({ ...p, handle: "jai0031" }).tone.bgTop);
});

test('克重越大结构画得越粗', () => {
  const light = fabricArt({ handle: 'a', nameZh: '平纹', gsm: 130 });
  const heavy = fabricArt({ handle: 'a', nameZh: '平纹', gsm: 300 });
  assert.ok(heavy.tile > light.tile, `${heavy.tile} 应大于 ${light.tile}`);
});

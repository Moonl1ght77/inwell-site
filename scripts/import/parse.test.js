import test from 'node:test';
import assert from 'node:assert/strict';
import { rowToProductSetInput, CAT_MAP, FN_MAP } from './parse.js';

const row = {
  '货号': 'IW-8021', '名称EN': 'AeroFlex Knit', '名称ZH': '轻弹针织',
  '分类': '瑜伽面料', '成分': '80% Nylon 20% Spandex',
  '克重gsm': 220, '幅宽cm': 150, '功能标签': '速干,四面弹',
  '应用场景': 'Yoga, Leggings', 'MOQ': '500m',
  '图片文件名': 'iw-8021-a.jpg;iw-8021-b.jpg', '描述EN': '',
};

test('row maps to productSet input', () => {
  const p = rowToProductSetInput(row);
  assert.equal(p.handle, 'iw-8021');
  assert.equal(p.title, 'AeroFlex Knit');
  assert.ok(p.tags.includes('cat:yoga'));
  assert.ok(p.tags.includes('fn:quick-dry'));
  assert.equal(p.metafields.find(m => m.key === 'weight_gsm').value, '220');
  assert.deepEqual(JSON.parse(p.metafields.find(m => m.key === 'functions').value), ['速干', '四面弹']);
});

test('missing required field throws with row id', () => {
  assert.throws(() => rowToProductSetInput({ ...row, '名称EN': '' }), /IW-8021/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { rowToProduct, CATEGORIES } from './parse.js';

const row = {
  '货号': 'IW-8021', '名称EN': 'AeroFlex Knit', '名称ZH': '轻弹针织',
  '分类': '瑜伽面料', '成分': '80% Nylon 20% Spandex',
  '克重gsm': 220, '幅宽cm': 150, '功能标签': '速干,四面弹',
  '应用场景': 'Yoga, Leggings', 'MOQ': '500m',
  '图片文件名': 'iw-8021-a.jpg;iw-8021-b.jpg', '描述EN': '',
};

test('row maps to product json', () => {
  const p = rowToProduct(row);
  assert.equal(p.handle, 'iw-8021');
  assert.equal(p.nameEn, 'AeroFlex Knit');
  assert.equal(p.category, '瑜伽面料');
  assert.deepEqual(p.functions, ['速干', '四面弹']);
  assert.equal(p.gsm, 220);
  assert.deepEqual(p.sourceImages, ['iw-8021-a.jpg', 'iw-8021-b.jpg']);
});

test('missing required field throws with row id', () => {
  assert.throws(() => rowToProduct({ ...row, '名称EN': '' }), /IW-8021/);
});

test('unknown category throws', () => {
  assert.throws(() => rowToProduct({ ...row, '分类': '不存在' }), /未知分类/);
});

test('货号为数字（Excel 数字单元格）能正常解析', () => {
  const p = rowToProduct({ ...row, '货号': 8021 });
  assert.equal(p.handle, '8021');
});

test('功能标签不在白名单内报错', () => {
  assert.throws(() => rowToProduct({ ...row, '功能标签': '速干,超能力' }), /IW-8021/);
});

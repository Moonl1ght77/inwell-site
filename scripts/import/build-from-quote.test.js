import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeComposition, parseSpec, deriveFunctions, toHandle, displayCode, buildProducts } from './build-from-quote.js';

test('成分：百分比在前、在后两种写法都认', () => {
  assert.equal(normalizeComposition('87% Nylon 13% Spandex'), 'Nylon 87% Spandex 13%');
  assert.equal(normalizeComposition('Viscose 24% Cotton 71% Spandex 5%'), 'Viscose 24% Cotton 71% Spandex 5%');
  assert.equal(normalizeComposition('87% Nylon13% Spandex'), 'Nylon 87% Spandex 13%'); // 没空格
  assert.equal(normalizeComposition('82.5% Nylon, 5% Polyester, \n12.5% Spandex'), 'Nylon 82.5% Polyester 5% Spandex 12.5%');
  assert.equal(normalizeComposition('80% nylon 20% spandex / 66.6% nylon 33.4% spandex'), 'Nylon 80% Spandex 20%'); // 复合布取第一层
});

test('成分：凑不满 100 的脏数据原样保留，不许猜', () => {
  const dirty = '72% cationic polyester 15% spandex 13%';
  assert.equal(normalizeComposition(dirty), dirty);
});

test('幅宽克重：三种写法 + 克重区间 + x 分隔', () => {
  assert.deepEqual(parseSpec('160*140'), { widthCm: 160, gsm: 140, gsmLabel: '140' });
  assert.deepEqual(parseSpec('160cm*160g/㎡'), { widthCm: 160, gsm: 160, gsmLabel: '160' });
  assert.deepEqual(parseSpec('实用160*170'), { widthCm: 160, gsm: 170, gsmLabel: '170' });
  assert.deepEqual(parseSpec('170cm*150-155g/㎡'), { widthCm: 170, gsm: 150, gsmLabel: '150-155' });
  assert.deepEqual(parseSpec('175cmx220g/㎡'), { widthCm: 175, gsm: 220, gsmLabel: '220' });
});

test('功能标签规则与 99 款那批一致，防晒/抗菌一律不打', () => {
  assert.deepEqual(deriveFunctions('冰凉蝴蝶孔1#', 'Nylon 87% Spandex 13%', 'T恤面料'), ['四面弹', '凉感', '透气']);
  assert.deepEqual(deriveFunctions('冰丝防晒', 'Nylon 88% Spandex 12%', '防晒面料'), ['四面弹', '凉感']);
  assert.deepEqual(deriveFunctions('T棉感平纹', 'Polyester 100%', 'T恤面料'), ['吸湿排汗']);
  assert.deepEqual(deriveFunctions('摇粒绒', 'Cotton 33% Polyester 67%', '保暖套装面料'), ['保暖']);
});

test('handle 由真货号来，非法字符转横杠', () => {
  assert.equal(toHandle('KC8606'), 'kc8606');
  assert.equal(toHandle('WJ001-7'), 'wj001-7');
  assert.equal(toHandle('JBI0021/随意裁细条'), 'jbi0021');
});

test('价格永远不进 JSON', () => {
  const rows = [{ sheet: '泳装系列', category: '泳装面料', code: 'X1', name: '大拉丝', spec: '160*180', composition: '84% polyester 16% spandex' }];
  const { products, errors } = buildProducts(rows, { 大拉丝: { en: 'Coarse Brushed' } });
  assert.deepEqual(errors, []);
  assert.equal(JSON.stringify(products).includes('￥'), false);
  assert.equal('price' in products[0], false);
});

test('英文名查不到就报错，不静默兜底', () => {
  const rows = [{ sheet: '泳装系列', category: '泳装面料', code: 'X2', name: '没登记的布', spec: '160*180', composition: '100% polyester' }];
  const { products, errors } = buildProducts(rows, {});
  assert.equal(products.length, 0);
  assert.match(errors[0], /没有英文名/);
});

test('货号「真号/厂里俗名」只对外显示斜杠前那半，别把中文带到英文页', () => {
  assert.equal(displayCode('JBI0021/随意裁细条'), 'JBI0021');
  assert.equal(displayCode('WAQ0031/N 高弹三明治'), 'WAQ0031');
  assert.equal(displayCode('4R01025 /T半光泳布'), '4R01025');
  assert.equal(displayCode('KC8606'), 'KC8606'); // 没斜杠的原样
});

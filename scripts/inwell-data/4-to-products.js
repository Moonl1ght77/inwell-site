// 99 个品 → site/src/data/products.json（换掉原来 66 款演示数据）。
// 规格（成分/克重/幅宽）来自商家资料，英文名/分类/功能标签是推断，MOQ 与图片缺。
const fs = require('fs');
const S = process.argv[2];
const SITE = 'E:/Projects/英维尔独立站（shopify平台）/site/';
const src = JSON.parse(fs.readFileSync(S + '/inwell-99.json', 'utf8'));
const demo = JSON.parse(fs.readFileSync(S + '/products-demo-backup.json', 'utf8'));

// —— 与 enrich.js 同一套推断规则（英文名词典等）——
const enrich = fs.readFileSync(S + '/enrich.js', 'utf8');
// 只取 enrich.js 里的纯函数段（从词典开始到 PREFIX 之前），跳过它顶部的 exceljs 依赖
const from = enrich.indexOf('const pct =');
const cut = enrich.slice(from, enrich.indexOf('const PREFIX ='));
const fns = new Function(cut + '; return { enName, category, fnTags, disambiguate, keepCode, USES, USES_EN, compEn, descEn };')();

// 公开站上不能出现别家品牌名：安踏条 → 跑道条（英文本来就是 Track Stripe）
const sanitizeZh = (s) => s.replace(/安踏条/g, '跑道条');

// 图片按分类循环复用现有图库图（商家实拍到货后同名替换）
const pool = {};
for (const d of demo) (pool[d.category] = pool[d.category] || []).push(d);
const pick = (cat, i) => {
  const list = pool[cat] && pool[cat].length ? pool[cat] : pool['运动休闲套装面料'];
  return list[i % list.length];
};

const PREFIX = { 主推: 'IW-1', T提花: 'IW-2', 印花底: 'IW-3', 复合: 'IW-4' };
const seq = {};
const catSeen = {};

const out = src.map((p) => {
  const pre = PREFIX[p.series];
  seq[pre] = (seq[pre] || 0) + 1;
  const handle = (pre + String(seq[pre]).padStart(3, '0')).toLowerCase();
  const cat = fns.category(p);
  const tags = fns.fnTags(p);
  const en = fns.keepCode(p.nameZh, fns.disambiguate(p.nameZh, fns.enName(p.nameZh)));
  catSeen[cat] = (catSeen[cat] || 0) + 1;
  const art = pick(cat, catSeen[cat] - 1);
  const gsmLabel = p.gsmMax && p.gsmMax !== p.gsm ? `${p.gsm}-${p.gsmMax}` : String(p.gsm);
  const desc = fns.descEn(p, en, cat);
  return {
    handle,
    nameEn: en,
    nameZh: sanitizeZh(p.nameZh),
    category: cat,
    composition: p.composition ? fns.compEn(p.composition) : '',
    gsm: p.gsm,
    gsmLabel,
    widthCm: p.widthCm,
    functions: tags,
    applications: (fns.USES[cat] || '').split('、').filter(Boolean),
    moq: '',
    images: art ? art.images : [],
    imagesLarge: art ? art.imagesLarge : [],
    descriptionEn: desc,
    backings: p.backs || [],
  };
});

fs.writeFileSync(SITE + 'src/data/products.json', JSON.stringify(out, null, 2) + '\n');
console.log('写出', out.length, '款');
const byCat = out.reduce((a, p) => ((a[p.category] = (a[p.category] || 0) + 1), a), {});
console.log('分类:', JSON.stringify(byCat));
console.log('缺成分:', out.filter((p) => !p.composition).length);
console.log('无图:', out.filter((p) => !p.images.length).length);
console.log('中文名仍带品牌:', out.filter((p) => /安踏|耐克|阿迪|李宁/.test(p.nameZh)).length);
console.log('样例:', JSON.stringify(out[0]).slice(0, 260));

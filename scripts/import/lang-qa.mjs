// 多语站的语言体检：扫 dist 里每个页面的可见文字，查语言串味。
// 跑法：node lang-qa.mjs [dist目录]
//
// 判定口径（照站上的实际约定，不是一刀切）：
// - 英文页 / 孟语页出现中文 = 错，除非在白名单里（品牌中文名、地址里的中文）
// - 孟语页几乎没有孟语字符 = 该页没翻
// - 中文页出现整句英文 = 可疑（面料英文名、成分、品牌名、单位不算）
import fs from 'node:fs';
import path from 'node:path';
import { TRANSLATED, HREFLANG } from '../../site/src/i18n/locales.js';

const DIST = process.argv[2] || path.resolve('../../site/dist');

const CJK = /[一-鿿]/;
const BENGALI = /[ঀ-৿]/;

// 三语都保留原文的东西：品牌、认证、纱线商标、行业缩写、单位
const ALLOW = [
  'InWELL', 'WhatsApp', 'MOQ', 'UPF', 'GSM', 'gsm', 'cm', 'OEKO-TEX', 'STANDARD', 'Class',
  'GRS', 'RCS', 'OCS', 'Higg', 'FEM', 'Verified', 'SGS', 'CMA', 'CNAS', 'ilac-MRA',
  'LYCRA', 'creora', 'Lenzing', 'HYOSUNG', 'NILIT', 'COOLMAX', 'THERMOLITE', 'SORONA',
  'Nylon', 'Polyester', 'Spandex', 'Cotton', 'Rayon', 'Viscose', 'Acrylic', 'Modal',
  'Polyamide', 'Cationic', 'Composite', 'Sea-Island', 'Silk', 'Semi-Dull', 'Filament',
  'Yarn', 'Rayon-Cotton', 'Dull', 'Shiny', 'Sp',
];

// 页脚地址三语都保持英文——这是决定不是漏翻（Joe 2026-08-31 定）。
// 地址是给国际客户寄样、填运单用的，英文才是有用的那个形态；中文页的受众是商家自己。
// 不加进白名单的话，每次体检都会吐 30 条同样的"问题"，真问题就被埋了。
const ADDRESS_LINE = 'Hao Ke Zhou East Street';
// 英维尔的中文名和地址在三语页面都会出现，属正常
// 「中文」是语言切换器的标签，三语页面都有，不算串味
const CJK_ALLOW = ['英维尔', '兴裕泰', '中国', '广州', '汕头', '中文'];

function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function langOf(rel) {
  return TRANSLATED.find((c) => rel === c || rel.startsWith(c + '/')) || 'en';
}

const pages = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) pages.push(p);
  }
})(DIST);

const issues = [];
for (const file of pages.sort()) {
  const rel = path.relative(DIST, file).replace(/\\/g, '/').replace(/\/?index\.html$/, '') || '/';
  const lang = langOf(rel);
  const html = fs.readFileSync(file, 'utf8');
  const text = visibleText(html);

  // html lang 属性
  const m = html.match(/<html[^>]*\blang="([^"]+)"/);
  const declared = m ? m[1] : '(缺)';
  const expect = HREFLANG[lang];
  if (declared !== expect) issues.push([rel, 'lang属性', `写的是 ${declared}，应为 ${expect}`]);

  // 未翻译的词条 key 直接渲染成了文字
  const rawKey = text.match(/\b(?:nav|hero|stats|categories|featured|tech|certs|factory|cta|footer|fabrics|detail|contact|about|blog|fn|app|demo)\.[a-zA-Z0-9.一-鿿]+/g);
  if (rawKey) issues.push([rel, '词条没翻译', [...new Set(rawKey)].slice(0, 5).join(', ')]);

  if (lang !== 'zh') {
    // 英文页 / 孟语页里的中文
    const cjkRuns = text.match(/[一-鿿][一-鿿　-〿，。、；：（）]*/g) || [];
    const bad = cjkRuns.filter((s) => !CJK_ALLOW.some((a) => s.includes(a)));
    if (bad.length) issues.push([rel, '出现中文', [...new Set(bad)].slice(0, 6).join(' / ')]);
  }

  if (lang === 'bn') {
    const bnChars = (text.match(/[ঀ-৿]/g) || []).length;
    const latin = (text.match(/[A-Za-z]/g) || []).length;
    if (bnChars < 40) issues.push([rel, '孟语字符太少', `孟语 ${bnChars} 个 / 拉丁 ${latin} 个`]);
    else if (latin > bnChars * 1.6) issues.push([rel, '孟语页英文偏多', `孟语 ${bnChars} / 拉丁 ${latin}`]);
  }

  if (lang === 'ru') {
    const cyr = (text.match(/[\u0400-\u04ff]/g) || []).length;
    const latin = (text.match(/[A-Za-z]/g) || []).length;
    if (cyr < 40) issues.push([rel, '俄语字符太少', `西里尔 ${cyr} 个 / 拉丁 ${latin} 个`]);
    else if (latin > cyr * 1.6) issues.push([rel, '俄语页英文偏多', `西里尔 ${cyr} / 拉丁 ${latin}`]);
  }

  if (lang === 'zh') {
    // 中文页里连续 5 个以上英文单词 = 整句英文
    const sentences = text.match(/\b(?:[A-Za-z][A-Za-z'’-]*\s+){4,}[A-Za-z][A-Za-z'’-]*/g) || [];
    const bad = sentences.filter((s) => {
      if (ADDRESS_LINE.includes(s.trim()) || s.includes("Hao Ke Zhou")) return false;
      const words = s.split(/\s+/);
      const known = words.filter((w) => ALLOW.some((a) => w.replace(/[^A-Za-z-]/g, '') === a)).length;
      return known < words.length * 0.5;
    });
    if (bad.length) issues.push([rel, '中文页有整句英文', [...new Set(bad)].slice(0, 3).map((s) => s.slice(0, 70)).join(' | ')]);
  }
}

// 源数据齐全检查：t()、博客取文、nameOf 全都缺译文静默回落英文，页面上看着「正常」——
// 法语这种拉丁字母语言光扫页面字符分不出漏翻，所以直接查源头。
const SRC = path.resolve(DIST, '../src');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const en = readJson(path.join(SRC, 'i18n/en.json'));
const bnDict = readJson(path.join(SRC, 'i18n/bn.json'));
const blogDir = path.join(SRC, 'content/blog');
const blogFiles = fs.readdirSync(blogDir);
const originals = blogFiles.filter((f) => f.endsWith('.md') && !TRANSLATED.some((c) => f.endsWith(`.${c}.md`)));
const live = readJson(path.join(SRC, 'data/products.json')).filter((p) => p.images.length > 0);
// 法语里和英文同形的正经译文（Blog / Contact / Yoga / 国名……），2026-11 人工逐条核过
const SAME_OK = {
  fr: ['nav.blog', 'nav.contact', 'nav.menu', 'footer.contact', 'stats.certs', 'categories.yoga',
    'categories.polo', 'categories.商务系列', 'detail.spec.composition', 'detail.spec.applications',
    'contact.f.message', 'app.T恤', 'country.Bangladesh', 'country.Pakistan', 'country.Sri Lanka', 'country.Vietnam', 'country.France', 'categories.golf'],
};
for (const lang of TRANSLATED) {
  const dict = readJson(path.join(SRC, `i18n/${lang}.json`));
  const missing = Object.keys(en).filter((k) => !(k in dict));
  if (missing.length) issues.push([`i18n/${lang}.json`, '词条缺键', missing.slice(0, 5).join(', ')]);
  // 值和英文一模一样、而孟语那条翻过了 = 漏翻（孟语也保持英文的是刻意不翻的品牌/单位）
  if (!['zh', 'bn'].includes(lang)) {
    const ok = SAME_OK[lang] || [];
    const same = Object.keys(en).filter((k) => dict[k] === en[k] && bnDict[k] !== en[k] && !ok.includes(k));
    if (same.length) issues.push([`i18n/${lang}.json`, '词条疑似没翻', same.slice(0, 5).join(', ')]);
  }
  const noPost = originals.filter((f) => !blogFiles.includes(f.replace(/\.md$/, `.${lang}.md`)));
  if (noPost.length) issues.push([`blog/*.${lang}.md`, '博客缺译文', noPost.join(', ')]);
  const field = 'name' + lang[0].toUpperCase() + lang.slice(1);
  const noName = live.filter((p) => !p[field]).map((p) => p.handle);
  if (noName.length) issues.push([`products.json ${field}`, '在线面料缺译名', noName.slice(0, 6).join(', ')]);
}

console.log(`扫了 ${pages.length} 个页面\n`);
if (!issues.length) {
  console.log('没发现语言问题');
} else {
  const byType = {};
  for (const [rel, type, detail] of issues) (byType[type] ||= []).push([rel, detail]);
  for (const [type, list] of Object.entries(byType)) {
    console.log(`## ${type}（${list.length} 处）`);
    for (const [rel, detail] of list.slice(0, 12)) console.log(`  ${rel.padEnd(34)} ${detail}`);
    if (list.length > 12) console.log(`  …另有 ${list.length - 12} 处同类`);
    console.log('');
  }
}

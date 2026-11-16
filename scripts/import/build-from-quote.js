// 样品册报价表（多 Sheet，商家自己的编排）→ site/src/data/products.json
//
// 跑法：node build-from-quote.js <报价表.xlsx> [--out <json路径>] [--dry]
//
// 和 build-data.js 的分工：build-data.js 吃的是我们发给商家的「产品录入模板」（单 Sheet、12 列、
// 带图片文件名）；这个脚本吃的是商家自己的样品册报价表（12 个业务 Sheet、6 列、无图片、带价格）。
// 两条管线并存，别互相改。
//
// 硬规矩：
// 1. 含税净布价那一列**永远不进 JSON**。站上是询盘制不显价，静态站的 JSON 会原样发到公网。
// 2. 功能标签只打「能从数据本身推出来」的四个：四面弹（氨纶含量）/ 凉感（品名带冰凉）/
//    保暖（商家自己的保暖系列）/ 透气（品名是网孔结构）。防晒、抗菌、速干、吸湿排汗一律不打——
//    没有检测报告，2026-08-31 宣传册批已定过这条规矩。
// 3. 英文名走 quote-names.json，查不到直接报错。不许拿拼音或中文兜底混上站。
import XLSX from 'xlsx';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_OUT = path.join(PROJECT_ROOT, 'site/src/data/products.json');

// Sheet 名 → 站上分类。上衣T恤系列 1-5 只是报价表的分页，合成一个分类。
export const SHEET_CATEGORY = {
  上衣T恤系列1: 'T恤面料',
  上衣T恤系列2: 'T恤面料',
  上衣T恤系列3: 'T恤面料',
  上衣T恤系列4: 'T恤面料',
  上衣T恤系列5: 'T恤面料',
  '内衣 贴身系列': '内衣贴身系列',
  泳装系列: '泳装面料',
  瑜伽美体系列: '瑜伽面料',
  休闲裤系列: '运动休闲套装面料',
  防晒系列: '防晒面料',
  保暖系列1: '保暖套装面料',
  保暖系列2: '保暖套装面料',
};

// 分类 → 应用场景（中文键，词条走 i18n 的 app.*）
// 与 scripts/inwell-data/3-enrich-xlsx.js 的 USES 表逐字一致（99 款那批就是这么打的），
// 只有「内衣贴身系列」是本次新增的分类。
export const CATEGORY_APPLICATIONS = {
  T恤面料: ['T恤', '休闲上衣'],
  内衣贴身系列: ['内衣', '打底衣', '外套内衬'],
  泳装面料: ['泳装', '冲浪衣', '速干沙滩裤'],
  瑜伽面料: ['瑜伽裤', '紧身衣', '运动内衣'],
  运动休闲套装面料: ['运动套装', '训练服', '休闲裤'],
  防晒面料: ['防晒外套', '户外运动服'],
  保暖套装面料: ['秋冬运动套装', '卫衣', '外套内衬'],
};

// 图片：扫 site/public/img/products/ 目录，<handle>-N-640.webp 存在就填上，没有就留空。
// 留空的走 components/FabricArt.astro 的组织结构示意图（按品名里的织法画，不冒充实拍）。
// 实拍由 add-photos.js 从商家给的文件夹压进来，按 handle 命名——所以这个脚本每次整体重建
// products.json 都不会把图弄丢，两个脚本谁先跑都行。
const IMG_DIR = path.join(PROJECT_ROOT, 'site/public/img/products');

function imagesFor(handle) {
  const images = [];
  const imagesLarge = [];
  for (let n = 1; ; n++) {
    if (!fs.existsSync(path.join(IMG_DIR, `${handle}-${n}-640.webp`))) break;
    images.push(`/img/products/${handle}-${n}-640.webp`);
    imagesLarge.push(`/img/products/${handle}-${n}-1600.webp`);
  }
  return { images, imagesLarge };
}

const MATERIAL_ALIASES = {
  sp: 'Spandex',
  spandex: 'Spandex',
  elastane: 'Spandex',
  nylon: 'Nylon',
  polyamide: 'Polyamide',
  'cationic polyamide': 'Cationic Polyamide',
  polyester: 'Polyester',
  'cationic polyester': 'Cationic Polyester',
  cotton: 'Cotton',
  rayon: 'Rayon',
  viscose: 'Viscose',
  acrylic: 'Acrylic',
  modal: 'Modal',
  m: 'Modal',
  rc: 'Rayon-Cotton',
  'composite yarn': 'Composite Yarn',
  'composite sea island silk': 'Composite Sea-Island Silk',
  'semi-dullpolyester filament': 'Semi-Dull Polyester Filament',
};

const titleCase = (s) => s.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');

function normalizeMaterial(raw) {
  const key = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return MATERIAL_ALIASES[key] || titleCase(key);
}

// 报价表的成分列有两种写法（「87% Nylon」和「Viscose 24%」），还有一堆纱支号混在里面的脏数据。
// 两种都试，取百分比合计最接近 100 的那个；都凑不够 100 就原样保留商家的文本——
// 宁可显示得糙一点，也不能把成分猜错。
export function normalizeComposition(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  const collect = (re, pctFirst) => {
    const pairs = [];
    for (const m of text.matchAll(re)) {
      const pct = Number(pctFirst ? m[1] : m[2]);
      const material = (pctFirst ? m[2] : m[1]).trim();
      if (!material || !Number.isFinite(pct)) continue;
      pairs.push({ pct, material: normalizeMaterial(material) });
    }
    return pairs;
  };

  const candidates = [
    collect(/(\d+(?:\.\d+)?)\s*%\s*([A-Za-z][A-Za-z\- ]*)/g, true),
    collect(/([A-Za-z][A-Za-z\- ]*?)\s*(\d+(?:\.\d+)?)\s*%/g, false),
  ];

  let best = null;
  for (const pairs of candidates) {
    if (!pairs.length) continue;
    const sum = pairs.reduce((a, p) => a + p.pct, 0);
    const off = Math.abs(sum - 100);
    if (off <= 2 && (best === null || off < best.off)) best = { pairs, off };
  }
  // 复合布把两层成分用 / 隔开写在一格里（"80% nylon 20% spandex / 66.6% nylon 33.4% spandex"），
  // 合计 200 凑不上，拆开取第一层。
  if (!best && text.includes('/')) {
    for (const half of text.split('/')) {
      const parsed = normalizeComposition(half);
      if (/%/.test(parsed) && parsed !== half.replace(/\s+/g, ' ').trim()) return parsed;
    }
  }
  if (!best) return text;

  // 同一成分出现两次（复合布写了两层）就合并，避免出 "Nylon 80% Nylon 66.6%"
  const merged = new Map();
  for (const { material, pct } of best.pairs) merged.set(material, (merged.get(material) || 0) + pct);
  return [...merged].map(([material, pct]) => `${material} ${Number(pct.toFixed(1))}%`).join(' ');
}

// 幅宽克重列写法三种混着：160*140 / 160cm*160g/㎡ / 实用160*170，还有 160*150-155 这种克重给区间的。
export function parseSpec(raw) {
  const text = String(raw || '').replace(/实用|cm|g\/㎡|g\/m2|\s/gi, '');
  const [wPart = '', gPart = ''] = text.split(/[*×xX]/);
  const width = Number((wPart.match(/\d+(?:\.\d+)?/) || [])[0] || 0);
  const gsmTokens = gPart.match(/\d+(?:\.\d+)?/g) || [];
  const gsm = Number(gsmTokens[0] || 0);
  const gsmLabel = gsmTokens.length > 1 ? gsmTokens.join('-') : String(gsm || '');
  return { widthCm: Math.round(width), gsm: Math.round(gsm), gsmLabel };
}

// 规则对齐 scripts/inwell-data/3-enrich-xlsx.js 的 fnTags()——99 款那批就是这么打的，
// 两批混在同一个筛选器里，标准必须一样。防晒、抗菌照旧一律不打（没有检测报告）。
export function deriveFunctions(name, composition, category) {
  const fns = [];
  const spandex = [...composition.matchAll(/Spandex (\d+(?:\.\d+)?)%/g)].reduce((a, m) => a + Number(m[1]), 0);
  if (spandex >= 8 || /四面弹/.test(name)) fns.push('四面弹');
  if (/冰|凉/.test(name)) fns.push('凉感');
  if (/孔|网|眼|华夫|泡泡|珠地|蜂巢|三明治/.test(name)) fns.push('透气');
  if (category === '保暖套装面料' || /绒|暖|抓毛|磨毛|拉丝/.test(name)) fns.push('保暖');
  if (name.includes('泳')) fns.push('速干');
  if (/棉感|牛奶丝/.test(name)) fns.push('吸湿排汗');
  return fns;
}

export function toHandle(code) {
  return String(code).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// 报价表里 35 条货号写成「真货号/厂里的俗名」（JBI0021/随意裁细条、WAQ0011/N三明治）。
// 斜杠后面那半是中文俗名，详情页「货号」栏原样显示会让英文页和孟语页冒出中文
// （2026-08-31 语言体检查出）。对外只显示斜杠前那半——那才是客户报的号。
// handle 仍按完整原始货号推导：URL 和实拍图文件名都已经按它落盘了，改了会全断。
export function displayCode(code) {
  return String(code).split('/')[0].trim();
}

export function readQuoteRows(xlsxPath) {
  const wb = XLSX.readFile(xlsxPath);
  const rows = [];
  for (const sheet of wb.SheetNames) {
    const category = SHEET_CATEGORY[sheet];
    if (!category) continue; // Sheet1 之类的空表
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '', raw: false });
    const head = grid.findIndex((r) => r.includes('产品编号'));
    if (head < 0) throw new Error(`Sheet「${sheet}」找不到表头行（应含「产品编号」）`);
    for (const r of grid.slice(head + 1)) {
      const code = String(r[2] || '').trim();
      if (!code) continue;
      rows.push({
        sheet,
        category,
        code,
        name: String(r[3] || '').trim().replace(/\s+/g, ' '),
        spec: String(r[4] || '').trim(),
        composition: String(r[5] || '').trim(),
        // r[6] 是含税净布价，故意不读
      });
    }
  }
  return rows;
}

export function buildProducts(rows, nameMap) {
  const products = [];
  const seen = new Map();
  const errors = [];

  rows.forEach((row, i) => {
    const entry = nameMap[row.name];
    if (!entry) {
      errors.push(`${row.code}「${row.name}」(${row.sheet}) 在 quote-names.json 里没有英文名`);
      return;
    }
    let handle = toHandle(row.code);
    if (!handle) {
      errors.push(`${row.code}: 产品编号转不出合法 handle`);
      return;
    }
    if (seen.has(handle)) {
      errors.push(`handle 撞车 ${handle}：${seen.get(handle)} 与 ${row.name}`);
      return;
    }
    seen.set(handle, row.name);

    const composition = normalizeComposition(row.composition);
    const { widthCm, gsm, gsmLabel } = parseSpec(row.spec);
    const nameZh = entry.zh || row.name;
    const nameEn = entry.en;
    // 孟语名先补了有实拍的那批，缺的留空，站上回落英文名（lib/products.js 的 nameOf）
    const nameBn = entry.bn || '';
    const nameFr = entry.fr || '';
    const nameRu = entry.ru || '';
    const applications = CATEGORY_APPLICATIONS[row.category] || [];

    products.push({
      handle,
      code: displayCode(row.code),
      nameEn,
      nameZh,
      nameBn,
      nameFr,
      nameRu,
      category: row.category,
      composition,
      gsm,
      gsmLabel,
      widthCm,
      functions: deriveFunctions(nameZh, composition, row.category),
      applications,
      moq: '',
      ...imagesFor(handle),
      descriptionEn: `${nameEn} (art. ${displayCode(row.code)}): ${gsmLabel || gsm} gsm, ${widthCm} cm usable width; ${composition}.`,
      // 中文页和孟语页的 <meta description> 原先也吐英文，一并按语言生成
      descriptionZh: `${nameZh}（货号 ${displayCode(row.code)}）：${gsmLabel || gsm} 克，幅宽 ${widthCm} 厘米；成分 ${composition}。`,
      descriptionBn: `${nameBn || nameEn} (আর্টিকেল ${displayCode(row.code)}): ${gsmLabel || gsm} gsm, প্রস্থ ${widthCm} cm; ${composition}।`,
      // 法/俄 2026-11 加，成分照例保持英文（询盘邮件、规格表通用）
      descriptionFr: `${nameFr || nameEn} (réf. ${displayCode(row.code)}) : ${gsmLabel || gsm} g/m², laize utile ${widthCm} cm ; ${composition}.`,
      descriptionRu: `${nameRu || nameEn} (арт. ${displayCode(row.code)}): ${gsmLabel || gsm} г/м², полезная ширина ${widthCm} см; ${composition}.`,
      backings: [],
    });
  });

  return { products, errors };
}

function main() {
  const argv = process.argv.slice(2);
  const dry = argv.includes('--dry');
  const outIdx = argv.indexOf('--out');
  const out = outIdx >= 0 ? argv[outIdx + 1] : DEFAULT_OUT;
  const xlsxPath = argv.find((a) => !a.startsWith('--') && a !== out);
  if (!xlsxPath) {
    console.error('用法: node build-from-quote.js <报价表.xlsx> [--out <json路径>] [--dry]');
    process.exit(1);
  }

  const nameMap = JSON.parse(fs.readFileSync(path.join(__dirname, 'quote-names.json'), 'utf8'));
  const rows = readQuoteRows(xlsxPath);
  const { products, errors } = buildProducts(rows, nameMap);

  if (errors.length) {
    console.error(`✗ ${errors.length} 条问题，未写入：`);
    errors.forEach((e) => console.error('  - ' + e));
    process.exit(1);
  }

  const byCat = {};
  for (const p of products) byCat[p.category] = (byCat[p.category] || 0) + 1;
  console.log(`✓ ${products.length} 款`, byCat);
  const raw = products.filter((p) => !/%/.test(p.composition));
  if (raw.length) console.log(`⚠ ${raw.length} 款成分解析不出百分比，保留商家原文：`, raw.map((p) => p.code).join(', '));
  const noGsm = products.filter((p) => !p.gsm || !p.widthCm);
  if (noGsm.length) console.log(`⚠ ${noGsm.length} 款幅宽/克重缺:`, noGsm.map((p) => `${p.code}(${p.widthCm}x${p.gsm})`).join(', '));

  if (dry) {
    console.log('--dry，没写文件');
    return;
  }
  fs.writeFileSync(out, JSON.stringify(products, null, 2) + '\n', 'utf8');
  console.log('已写入 ' + out);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

// 商家实拍文件夹 → site/public/img/products/<handle>-N-{640,1600}.webp
//
// 跑法：node add-photos.js <实拍根目录> [--dry]
//   例：node add-photos.js "E:/00-收件箱/英维尔视觉宣发/兴裕泰纺织"
//
// 文件夹名对不上货号，靠 photo-map.json 那张对照表（文件夹名有错别字和别名）。
//
// 为什么产物用 handle 命名：build-from-quote.js 每次重跑都会整体重建 products.json，
// 图片路径要是写在别处，重跑一次就丢。改成「按 handle 扫目录，有图就填」——
// 图片落盘即生效，两个脚本谁先跑都行。
//
// 每块布固定三张（按文件名排序）：① 平铺特写 ② 折光垂坠 ③ 旋涡。
// 上站顺序调成 ③①② —— 旋涡那张在列表页缩略图里最抓眼，平铺特写留给详情页看组织。
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(PROJECT_ROOT, 'site/public/img/products');

export const toHandle = (code) =>
  String(code).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// 三张一组时重排成「旋涡、平铺、折光」；不是三张就按文件名原序。
export function orderShots(files) {
  const sorted = [...files].sort();
  return sorted.length === 3 ? [sorted[2], sorted[0], sorted[1]] : sorted;
}

async function main() {
  const argv = process.argv.slice(2);
  const dry = argv.includes('--dry');
  const src = argv.find((a) => !a.startsWith('--'));
  if (!src) {
    console.error('用法: node add-photos.js <实拍根目录> [--dry]');
    process.exit(1);
  }

  const map = JSON.parse(fs.readFileSync(path.join(__dirname, 'photo-map.json'), 'utf8'));
  // 文件夹名直接就是站上 handle 时不用查表——补拍清单发出去就是让商家按 handle 建文件夹的，
  // 以后每来一批图都改 photo-map.json 太蠢。中文名/别名那批老文件夹继续走表。
  const handles = new Set(
    JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'site/src/data/products.json'), 'utf8')).map((p) => p.handle)
  );
  const byHandle = new Map(); // handle → 待处理的绝对路径列表（同一块布多个文件夹要合并）
  const skipped = [];

  for (const dir of fs.readdirSync(src)) {
    const abs = path.join(src, dir);
    if (!fs.statSync(abs).isDirectory()) continue;
    if (dir in map && map[dir] === null) {
      skipped.push(`${dir}（报价表里查无此布）`);
      continue;
    }
    const handle = dir in map ? toHandle(map[dir]) : handles.has(toHandle(dir)) ? toHandle(dir) : null;
    if (!handle) {
      skipped.push(`${dir}（既不是 handle，photo-map.json 里也没登记）`);
      continue;
    }
    const files = fs.readdirSync(abs).filter((f) => /\.(jpe?g|png)$/i.test(f));
    const list = byHandle.get(handle) || [];
    list.push(...orderShots(files).map((f) => path.join(abs, f)));
    byHandle.set(handle, list);
  }

  if (skipped.length) console.log('跳过：\n  ' + skipped.join('\n  '));
  console.log(`${byHandle.size} 块布有实拍，共 ${[...byHandle.values()].reduce((a, l) => a + l.length, 0)} 张`);
  if (dry) {
    for (const [h, l] of byHandle) console.log(' ', h, l.length + ' 张');
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const [handle, list] of byHandle) {
    let n = 0;
    for (const srcFile of list) {
      n += 1;
      // 原片 7008×4672 是 3:2，卡片位是 4:3——按 4:3 居中裁掉两边，别让 CSS 去拉伸
      const base = sharp(srcFile).rotate().resize({ width: 2400, height: 1800, fit: 'cover', position: 'centre' });
      await base.clone().resize({ width: 640 }).webp({ quality: 82 }).toFile(path.join(OUT_DIR, `${handle}-${n}-640.webp`));
      await base.clone().resize({ width: 1600 }).webp({ quality: 84 }).toFile(path.join(OUT_DIR, `${handle}-${n}-1600.webp`));
    }
    console.log(`✓ ${handle} ${n} 张`);
  }
  console.log('\n图片已落盘，重跑 build-from-quote.js 即可写进 products.json');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

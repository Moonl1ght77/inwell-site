// Excel（「产品」Sheet）+ 图片文件夹 → site/src/data/products.json + 压缩 WebP。
// 跑法：node build-data.js <xlsx路径> <图片文件夹> [--out <json路径>] [--imgout <图片输出目录>]
import ExcelJS from 'exceljs';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rowToProduct, CATEGORIES, cellText } from './parse.js';

const HANDLE_RE = /^[a-z0-9-]+$/;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_OUT = path.join(PROJECT_ROOT, 'site/src/data/products.json');
const DEFAULT_IMGOUT = path.join(PROJECT_ROOT, 'site/public/img/products');

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') args.out = argv[++i];
    else if (argv[i] === '--imgout') args.imgout = argv[++i];
    else args._.push(argv[i]);
  }
  return args;
}

async function readProductRows(xlsxPath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsxPath);
  const ws = wb.getWorksheet('产品');
  if (!ws) throw new Error('找不到「产品」Sheet');

  const headers = ws.getRow(1).values; // 1-indexed, [0] undefined
  const rows = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // 表头
    const obj = {};
    for (let i = 1; i < headers.length; i++) {
      if (headers[i]) obj[headers[i]] = cellText(row.getCell(i).value);
    }
    if (!String(obj['货号'] || '').trim()) return; // 空行跳过
    rows.push({ rowNumber, obj });
  });
  return rows;
}

async function findImageFile(imgFolder, filename) {
  const p = path.join(imgFolder, filename);
  try {
    await fs.access(p);
    return p;
  } catch {
    return null;
  }
}

async function buildImages(handle, sourceImages, imgFolder, imgOutDir, rowNumber, errors) {
  const images = [];
  const imagesLarge = [];
  let n = 0;
  for (const filename of sourceImages) {
    const srcPath = await findImageFile(imgFolder, filename);
    if (!srcPath) {
      console.log(`⚠ ${handle}: 图片未找到 ${filename}`);
      continue;
    }
    n += 1;
    // 单张坏图（损坏/非法格式导致 sharp 抛错）不该拖垮整批导入——记错误继续下一张。
    try {
      const out640 = path.join(imgOutDir, `${handle}-${n}-640.webp`);
      const out1600 = path.join(imgOutDir, `${handle}-${n}-1600.webp`);
      await sharp(srcPath).resize({ width: 640, withoutEnlargement: true }).webp({ quality: 82 }).toFile(out640);
      await sharp(srcPath).resize({ width: 1600, withoutEnlargement: true }).webp().toFile(out1600);
      images.push(`/img/products/${handle}-${n}-640.webp`);
      imagesLarge.push(`/img/products/${handle}-${n}-1600.webp`);
    } catch (err) {
      console.log(`⚠ ${handle}: 图片处理失败 ${filename} — ${err.message}`);
      errors.push({ rowNumber, id: handle, message: `图片处理失败 ${filename}: ${err.message}` });
    }
  }
  return { images, imagesLarge };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [xlsxPath, imgFolder] = args._;
  if (!xlsxPath || !imgFolder) {
    console.error('用法: node build-data.js <xlsx路径> <图片文件夹> [--out <json路径>] [--imgout <图片输出目录>]');
    process.exit(1);
  }
  const outPath = args.out ? path.resolve(args.out) : DEFAULT_OUT;
  const imgOutDir = args.imgout ? path.resolve(args.imgout) : DEFAULT_IMGOUT;

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.mkdir(imgOutDir, { recursive: true });

  const rows = await readProductRows(xlsxPath);
  const errors = [];
  const products = [];
  const seenHandles = new Set();

  for (const { rowNumber, obj } of rows) {
    let product;
    try {
      product = rowToProduct(obj);
    } catch (err) {
      errors.push({ rowNumber, id: obj['货号'], message: err.message });
      continue;
    }

    if (!HANDLE_RE.test(product.handle)) {
      errors.push({ rowNumber, id: product.handle, message: `货号「${product.handle}」含非法字符，只能用小写字母、数字和连字符` });
      continue;
    }
    if (seenHandles.has(product.handle)) {
      errors.push({ rowNumber, id: product.handle, message: `货号「${product.handle}」重复` });
      continue;
    }
    seenHandles.add(product.handle);

    const { sourceImages, ...rest } = product;
    const { images, imagesLarge } = await buildImages(product.handle, sourceImages, imgFolder, imgOutDir, rowNumber, errors);
    const finalProduct = { ...rest, images, imagesLarge };
    products.push(finalProduct);
    console.log(`✓ ${product.handle} (${images.length} images)`);
  }

  products.sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));

  await fs.writeFile(outPath, JSON.stringify(products, null, 2), 'utf8');
  console.log(`已写入 ${outPath}（${products.length} 款）`);

  if (errors.length > 0) {
    for (const e of errors) {
      console.log(`✗ 行${e.rowNumber} ${e.id || '?'}: ${e.message}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

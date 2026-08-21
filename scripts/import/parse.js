// Excel 行 → products.json 条目。15 分类须与 make-template.js 的 Sheet3（分类对照）逐字一致。
export const CATEGORIES = [
  '运动休闲套装面料',
  '商务休闲polo系列',
  'T恤面料',
  '瑜伽面料',
  '泳装面料',
  '防晒面料',
  '美体面料',
  '功能性面料',
  '保暖套装面料',
  '保暖内衣面料',
  '床上用品系列',
  '运动系列',
  '商务防晒系列',
  '商务系列',
  '印花系列',
];

const splitList = (s) => String(s || '').split(/[,，;；]/).map((x) => x.trim()).filter(Boolean);

export function rowToProduct(row) {
  const id = row['货号'];
  for (const k of ['货号', '名称EN', '分类', '成分', '克重gsm']) {
    if (!String(row[k] || '').trim()) throw new Error(`行 ${id || '?'}: 缺 ${k}`);
  }
  const category = row['分类'].trim();
  if (!CATEGORIES.includes(category)) throw new Error(`行 ${id}: 未知分类 ${category}`);

  return {
    handle: id.trim().toLowerCase(),
    nameEn: row['名称EN'].trim(),
    nameZh: row['名称ZH'] ? String(row['名称ZH']).trim() : '',
    category,
    composition: row['成分'].trim(),
    gsm: Number(row['克重gsm']),
    widthCm: row['幅宽cm'] ? Number(row['幅宽cm']) : 0,
    functions: splitList(row['功能标签']),
    applications: splitList(row['应用场景']),
    moq: row['MOQ'] ? String(row['MOQ']).trim() : '负责人确认',
    sourceImages: splitList(row['图片文件名']),
    descriptionEn: row['描述EN'] ? String(row['描述EN']).trim() : '',
  };
}

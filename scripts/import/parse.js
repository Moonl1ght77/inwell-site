// Excel 行 → products.json 条目。15 分类须与 make-template.js 的 Sheet3（分类对照）逐字一致。

// ExcelJS 单元格的 .value 不总是字符串：数字单元格给 number，富文本给 { richText: [...] }，
// 公式给 { formula, result }，空单元格给 null/undefined。build-data.js 读行时统一走这层归一化，
// 后面 parse.js 里的字段处理才能放心当字符串用。
export function cellText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((rt) => rt.text).join('');
    if ('result' in v) return v.result === null || v.result === undefined ? '' : String(v.result);
  }
  return String(v);
}

// 8 值白名单，须与 make-template.js 的 FUNCTION_TAGS 逐字一致。
export const FUNCTION_TAGS = ['速干', '四面弹', '防晒', '透气', '保暖', '吸湿排汗', '抗菌', '凉感'];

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
  '内衣贴身系列',
  '床上用品系列',
  '运动系列',
  '商务防晒系列',
  '商务系列',
  '印花系列',
];

const splitList = (s) => String(s || '').split(/[,，;；、]/).map((x) => x.trim()).filter(Boolean);

export function rowToProduct(row) {
  const id = row['货号'];
  for (const k of ['货号', '名称EN', '分类', '成分', '克重gsm']) {
    if (!String(row[k] || '').trim()) throw new Error(`行 ${id || '?'}: 缺 ${k}`);
  }
  const category = String(row['分类']).trim();
  if (!CATEGORIES.includes(category)) throw new Error(`行 ${id}: 未知分类 ${category}`);

  const functions = splitList(row['功能标签']);
  for (const fn of functions) {
    if (!FUNCTION_TAGS.includes(fn)) throw new Error(`行 ${id}: 功能标签「${fn}」不在白名单内`);
  }

  return {
    handle: String(id).trim().toLowerCase(),
    code: String(id).trim(), // 详情页规格表要显示的真货号，两条管线都得有

    nameEn: String(row['名称EN']).trim(),
    nameZh: row['名称ZH'] ? String(row['名称ZH']).trim() : '',
    category,
    composition: String(row['成分']).trim(),
    gsm: Number(row['克重gsm']),
    widthCm: row['幅宽cm'] ? Number(row['幅宽cm']) : 0,
    functions,
    applications: splitList(row['应用场景']),
    moq: row['MOQ'] ? String(row['MOQ']).trim() : '负责人确认',
    sourceImages: splitList(row['图片文件名']),
    descriptionEn: row['描述EN'] ? String(row['描述EN']).trim() : '',
  };
}

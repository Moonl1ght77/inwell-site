export const CAT_MAP = {
  '运动休闲套装面料': 'cat:sport-set', '商务休闲polo系列': 'cat:polo',
  'T恤面料': 'cat:tshirt', '瑜伽面料': 'cat:yoga', '泳装面料': 'cat:swim',
  '防晒面料': 'cat:sun-protect', '美体面料': 'cat:body-shape',
  '功能性面料': 'cat:functional', '保暖套装面料': 'cat:warm-set',
  '保暖内衣面料': 'cat:thermal', '床上用品系列': 'cat:bedding',
  '运动系列': 'cat:sport', '商务防晒系列': 'cat:biz-sun',
  '商务系列': 'cat:business', '印花系列': 'cat:print',
};
export const FN_MAP = {
  '速干': 'fn:quick-dry', '四面弹': 'fn:four-way-stretch', '防晒': 'fn:uv-protect',
  '透气': 'fn:breathable', '保暖': 'fn:thermal', '吸湿排汗': 'fn:moisture-wicking',
  '抗菌': 'fn:antibacterial', '凉感': 'fn:cooling',
};
const splitList = (s) => String(s || '').split(/[,，;；]/).map(x => x.trim()).filter(Boolean);
const mf = (key, value, type = 'single_line_text_field') =>
  ({ namespace: 'custom', key, type, value: String(value) });

export function rowToProductSetInput(row) {
  const id = row['货号'];
  for (const k of ['货号', '名称EN', '分类', '成分', '克重gsm']) {
    if (!String(row[k] || '').trim()) throw new Error(`行 ${id || '?'}: 缺 ${k}`);
  }
  const cat = CAT_MAP[row['分类'].trim()];
  if (!cat) throw new Error(`行 ${id}: 未知分类 ${row['分类']}`);
  const fns = splitList(row['功能标签']);
  return {
    handle: id.toLowerCase(),
    title: row['名称EN'].trim(),
    descriptionHtml: row['描述EN'] || '',
    status: 'ACTIVE',
    productType: 'Fabric',
    tags: [cat, ...fns.map(f => FN_MAP[f]).filter(Boolean)],
    metafields: [
      mf('composition', row['成分']),
      mf('weight_gsm', row['克重gsm'], 'number_integer'),
      mf('width_cm', row['幅宽cm'] || 0, 'number_integer'),
      mf('functions', JSON.stringify(fns), 'list.single_line_text_field'),
      mf('applications', JSON.stringify(splitList(row['应用场景'])), 'list.single_line_text_field'),
      mf('moq', row['MOQ'] || '负责人确认'),
    ],
  };
}
export const imagesOf = (row) => splitList(row['图片文件名']);

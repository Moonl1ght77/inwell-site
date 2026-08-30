const R = 'E:/Projects/英维尔独立站（shopify平台）/scripts/import/node_modules/';
const ExcelJS = require(R + 'exceljs');
const fs = require('fs');
const S = process.argv[2], OUT = process.argv[3];
const data = JSON.parse(fs.readFileSync(S + '/inwell-99.json', 'utf8'));

const pct = (c, re) => { const m = String(c).match(re); return m ? Number(m[1]) : 0; };
const spandex = (c) => pct(c, /氨[纶伦][：:]?\s*(\d+)/) || pct(c, /(\d+)\s*%?\s*氨[纶伦]/);

// 英文名词典：中文工艺词 → 买手看得懂的英文。顺序有意义，长词在前。
const TERMS = [
  [/冰凉蝴蝶孔/, 'IceFlow Butterfly Mesh'], [/冰凉罗纹/, 'IceFlow Rib'], [/冰凉丝/, 'IceFlow Yarn'],
  [/玉米网/, 'Corn Mesh'], [/纳米孔/, 'Nano Mesh'], [/动感珠地/, 'Active Piqué'], [/单珠地/, 'Single Piqué'],
  [/步步高/, 'Step Stripe'], [/安踏条/, 'Track Stripe'], [/精致格/, 'Fine Check'],
  [/经编罗纹条仔/, 'Warp Rib Stripe'], [/双经平/, 'Double Warp Plain'], [/单经平/, 'Single Warp Plain'],
  [/单经细条/, 'Fine Warp Stripe'], [/单经条仔/, 'Single Warp Stripe'], [/风车条仔/, 'Pinwheel Stripe'],
  [/皱皱条仔/, 'Crinkle Stripe'], [/竹节条/, 'Slub Stripe'], [/条仔格/, 'Stripe Check'],
  [/棉感条仔/, 'Cotton-Feel Stripe'],
  [/随意裁粗条/, 'Raw-Edge Wide Stripe'], [/随意裁细条/, 'Raw-Edge Fine Stripe'], [/随意裁条仔/, 'Raw-Edge Stripe'],
  [/随身裁单磨/, 'Raw-Edge Single-Brushed'], [/随身裁双磨/, 'Raw-Edge Double-Brushed'],
  [/随身裁（涤双面）/, 'Raw-Edge Double-Face'], [/随身裁/, 'Raw-Edge Knit'],
  [/亲肤裸感锦双面/, 'SkinTouch Nylon Double-Face'],
  [/裸感锦双面-双磨毛/, 'BareFeel Double-Face Double-Brushed'],
  [/裸感锦双面-单磨毛/, 'BareFeel Double-Face Brushed'], [/裸感锦双面/, 'BareFeel Nylon Double-Face'],
  [/华夫格/, 'Waffle Knit'], [/户外小皱/, 'Outdoor Crinkle'], [/水光泳布/, 'Glossy Swim Knit'],
  [/超薄泳布/, 'Ultralight Swim Knit'], [/泳布大孔/, 'Swim Mesh Large'], [/泳布小孔/, 'Swim Mesh Fine'],
  [/有光泳布/, 'Bright Swim Knit'], [/半光泳布/, 'Semi-Dull Swim Knit'], [/仿麻消光泳/, 'Linen-Look Matte Swim'],
  [/超细涤泳布/, 'Microfiber Swim Knit'], [/圆孔布/, 'Round Mesh'], [/透气孔/, 'Air Mesh'],
  [/泡泡网/, 'Bubble Mesh'], [/泡泡布/, 'Bubble Knit'], [/四面弹健康布/, '4-Way Stretch Interlock'],
  [/双面鲨鱼皮/, 'Sharkskin Double-Face'], [/大拉丝/, 'Coarse Brushed'], [/小拉丝/, 'Fine Brushed'],
  [/牛奶丝拉架/, 'Milk-Fiber Stretch'], [/牛奶丝抓毛/, 'Milk-Fiber Brushed'], [/牛奶丝/, 'Milk Fiber'],
  [/涤纺棉/, 'Poly-Cotton Feel'], [/棉感平纹/, 'Cotton-Feel Plain'], [/棉感提孔/, 'Cotton-Feel Eyelet'],
  [/棉感提花/, 'Cotton-Feel Jacquard'], [/小猫眼提花/, 'Cat-Eye Jacquard Fine'], [/猫眼提花/, 'Cat-Eye Jacquard'],
  [/宝利提花/, 'Ripple Jacquard'], [/风车提花/, 'Pinwheel Jacquard'], [/箭头提花/, 'Arrow Jacquard'],
  [/斜纹提花/, 'Twill Jacquard'], [/斜纹格仔/, 'Twill Check'], [/斜纹布/, 'Twill Knit'],
  [/菱形小格仔/, 'Diamond Check'], [/大方格/, 'Grid Check Large'], [/方格布/, 'Grid Check'],
  [/锦经编哥弟/, 'Nylon Warp Interlock'],
  [/奥粒绒/, 'Polar Fleece'], [/银狐绒/, 'Silver Fox Fleece'], [/抓毛/, 'Brushed'], [/拉架/, 'Stretch'],
];

function enName(zh) {
  if (zh.includes('复合')) {
    const i = zh.indexOf('复合');
    const face = zh.slice(0, i), back = zh.slice(i + 2);
    const f = TERMS.find(([re]) => re.test(face));
    const faceEn = f ? f[1] : face;
    // 收成「面布 + 复合系列」之后，后半截是「系列」而不是具体底布
    if (!back || back === '系列') return (faceEn + ' Bonded Series').replace(/\s+/g, ' ').trim();
    const b = TERMS.find(([re]) => re.test(back));
    return (faceEn + ' Bonded ' + (b ? b[1] : back)).replace(/\s+/g, ' ').trim();
  }
  for (const [re, en] of TERMS) {
    if (re.test(zh)) {
      const num = zh.match(/(\d)\s*#?$/);
      return num ? en + ' ' + num[1] : en;
    }
  }
  return zh;
}

// 分类：只允许 15 个白名单里的值
function category(p) {
  const n = p.nameZh, sp = spandex(p.composition);
  if (p.series === '复合') return '保暖套装面料';
  if (n.includes('泳')) return '泳装面料';
  if (n.includes('珠地')) return '商务休闲polo系列';
  if (n.includes('棉感')) return 'T恤面料';
  if (/裸感|罗纹|健康布/.test(n) || sp >= 20) return '瑜伽面料';
  if (p.series === '印花底') return '印花系列';
  if (/户外|皱/.test(n)) return '运动系列';
  return '运动休闲套装面料';
}

// 功能标签：8 值白名单。防晒/抗菌一律不打——数据里没有依据
function fnTags(p) {
  const n = p.nameZh, t = [];
  if (spandex(p.composition) >= 8) t.push('四面弹');
  if (/冰凉|凉/.test(n)) t.push('凉感');
  if (/孔|网|眼|华夫格|泡泡/.test(n)) t.push('透气');
  if (p.series === '复合' || /绒|抓毛|磨毛|拉丝/.test(n)) t.push('保暖');
  if (n.includes('泳')) t.push('速干');
  if (/棉感|牛奶丝/.test(n)) t.push('吸湿排汗');
  return [...new Set(t)];
}

const USES = {
  '保暖套装面料': '秋冬运动套装、卫衣、外套内衬',
  '泳装面料': '泳装、冲浪衣、速干沙滩裤',
  '商务休闲polo系列': 'Polo衫、商务休闲上衣',
  'T恤面料': 'T恤、休闲上衣',
  '瑜伽面料': '瑜伽裤、紧身衣、运动内衣',
  '印花系列': '印花运动服、定制图案单品',
  '运动系列': '户外运动服、机能夹克',
  '运动休闲套装面料': '运动套装、训练服、休闲裤',
};


const USES_EN = {
  '保暖套装面料': 'autumn/winter sportswear sets, hoodies and jacket linings',
  '泳装面料': 'swimwear, surf tops and quick-dry beach shorts',
  '商务休闲polo系列': 'polo shirts and business-casual tops',
  'T恤面料': 'T-shirts and casual tops',
  '瑜伽面料': 'yoga leggings, base layers and sports bras',
  '印花系列': 'printed sportswear and custom-graphic pieces',
  '运动系列': 'outdoor sportswear and technical jackets',
  '运动休闲套装面料': 'tracksuits, training wear and casual pants',
};

function compEn(c) {
  return String(c).replace(/锦纶/g, 'Nylon ').replace(/涤纶|聚酯纤维/g, 'Polyester ')
    .replace(/氨[纶伦]/g, 'Spandex ').replace(/[：:]/g, ' ').replace(/\s+/g, ' ').trim();
}

function descEn(p, en, cat) {
  const gsmTxt = p.gsmMax && p.gsmMax !== p.gsm ? p.gsm + '-' + p.gsmMax + ' gsm' : p.gsm + ' gsm';
  const parts = [gsmTxt + ', ' + p.widthCm + ' cm usable width'];
  if (p.composition) parts.push(compEn(p.composition));
  if (p.backs && p.backs.length) parts.push('bonded, ' + p.backs.length + ' backing options (face ' + p.faceGsm + ' gsm)');
  else if (p.series === '复合' && p.faceGsm) parts.push('bonded (face ' + p.faceGsm + ' gsm / back ' + p.backGsm + ' gsm)');
  return (en + ': ' + parts.join('; ') + '. For ' + (USES_EN[cat] || '') + '.').replace(/\s+/g, ' ');
}

// 中文名里的 T 前缀 = 涤纶版、锦 前缀 = 锦纶版，是同一织法的两种纤维。
// 不带进英文名就会撞车（T安踏条 和 安踏条 都译成 Track Stripe），买手分不出。
// 中文名开头的规格编号（75D 纤度、9933 型号）是买手认的东西，不能在翻译里丢掉
function keepCode(zh, en) {
  const m = zh.match(/^([0-9]+D|[0-9]{4})/);
  return m && !en.includes(m[1]) ? m[1] + ' ' + en : en;
}

function disambiguate(zh, en) {
  if (/^T\s*[一-龥]/.test(zh) && !/Poly/i.test(en)) return 'Poly ' + en;
  if (/^锦/.test(zh) && !/Nylon/i.test(en)) return 'Nylon ' + en;
  return en;
}

const PREFIX = { '主推': 'IW-1', 'T提花': 'IW-2', '印花底': 'IW-3', '复合': 'IW-4' };
const seq = {};
const rows = data.map((p) => {
  const pre = PREFIX[p.series];
  seq[pre] = (seq[pre] || 0) + 1;
  const handle = pre + String(seq[pre]).padStart(3, '0');
  const cat = category(p), tags = fnTags(p), en = keepCode(p.nameZh, disambiguate(p.nameZh, enName(p.nameZh)));
  return { handle, en, p, cat, tags, uses: USES[cat] || '', desc: descEn(p, en, cat) };
});

(async () => {
  const wb = new ExcelJS.Workbook();

  const ws = wb.addWorksheet('产品');
  ws.addRow(['是否在售', '货号', '名称EN', '名称ZH', '分类', '成分', '克重gsm', '幅宽cm', '功能标签', '应用场景', 'MOQ', '可选底布', '图片文件名', '描述EN']);
  for (const r of rows) {
    const gsmCell = r.p.gsmMax && r.p.gsmMax !== r.p.gsm ? `${r.p.gsm}-${r.p.gsmMax}` : r.p.gsm;
    ws.addRow(['', r.handle, r.en, r.p.nameZh, r.cat, r.p.composition || '', gsmCell, r.p.widthCm,
      r.tags.join(','), r.uses, '', (r.p.backs || []).join('、'), '', r.desc]);
  }
  ws.getRow(1).font = { bold: true };
  [10, 14, 32, 26, 20, 26, 12, 10, 22, 30, 10, 30, 16, 78].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const wi = wb.addWorksheet('内部对照（不上站）');
  wi.addRow(['英维尔货号', '中文名', '供应商编码', '来源Sheet', '跨表重复', '成分', '面布克重', '底布克重']);
  for (const r of rows) {
    wi.addRow([r.handle, r.p.nameZh, r.p.code || '', r.p.series,
      (r.p.seenIn || []).length > 1 ? '是' : '', r.p.composition ? '有' : '缺',
      r.p.faceGsm || '', r.p.backGsm || '']);
  }
  wi.getRow(1).font = { bold: true };
  [14, 28, 16, 14, 10, 8, 10, 10].forEach((w, i) => (wi.getColumn(i + 1).width = w));
  wi.views = [{ state: 'frozen', ySplit: 1 }];

  const wn = wb.addWorksheet('推断说明');
  const notes = [
    ['字段', '来源', '说明'],
    ['货号', '新生成', '英维尔自己的编号：IW-1xx 主推 / IW-2xx T提花 / IW-3xx 印花底 / IW-4xx 复合。供应商的「广州编码」只放内部对照表，不上站——公开等于把货源告诉所有人。'],
    ['名称ZH', '表里原文', '未改动，供内部识别。注意带「安踏条」的几款：中文原名保留，英文名已换成通用 Track Stripe，公开站不能出现别家品牌名。'],
    ['名称EN', '推断', '按中文工艺词逐条译，需商家核。'],
    ['分类', '推断', '规则：复合→保暖套装面料；名称含泳→泳装面料；含珠地→商务休闲polo系列；含棉感→T恤面料；含裸感/罗纹/健康布或氨纶≥20%→瑜伽面料；印花底系列→印花系列；含户外/皱→运动系列；其余→运动休闲套装面料。'],
    ['成分', '表里原文', '复合系列 40 款报价表里没给成分，空着待商家补。导入脚本遇到缺成分会直接报错，不补进不了站。'],
    ['克重gsm / 幅宽cm', '表里原文', '已把 160*160、165cm*200g/㎡、175cmx220g/㎡ 三种写法统一成两个数字。复合系列取复合成品克重，面布/底布克重见内部对照表。'],
    ['功能标签', '推断', '规则：氨纶≥8%→四面弹；含冰凉/凉→凉感；含孔/网/眼/华夫格/泡泡→透气；复合或含绒/抓毛/磨毛/拉丝→保暖；含泳→速干；含棉感/牛奶丝→吸湿排汗。防晒和抗菌一律不打——报价表里没有任何依据，这两项客户会要检测报告。'],
    ['应用场景', '推断', '按分类套的通用说法，需商家核。'],
    ['MOQ', '空', '报价表里没有，待商家给。留空时站点显示「负责人确认」。'],
    ['图片文件名', '空', '这 129 款没有实拍图。上站时先套现有图库图（Joe 2026-08-30 定）。'],
    ['描述EN', '推断', '只由规格拼出（克重/幅宽/成分/复合结构 + 分类对应用途），不含任何未经证实的性能宣称。'],
    ['价格', '已全部剔除', '原报价表四个 Sheet 全是已确认报价（大黑/黑白/彩色三档）。价格和供应商名称一个字都没进这份表。'],
    ['口径', '已定', '复合系列原表 40 行 = 10 种面布 × 4-5 种底布的排列。按「面布为品、底布为选项」收成 10 个品：克重写成区间、底布列进「可选底布」列。其中 7 个面布的成分从主推/T提花系列里同名的单层面料继承过来了，只剩 3 个仍缺。单层 89 + 复合 10 = 99 个品。'],
    ['是否在售', '待填', '第一列留空给商家逐行打勾或划掉——这份表来自商家另一个小程序的报价数据，不等于英维尔自己的在售目录，先划范围再核字段。'],
    ['去重', '说明', '原表 171 行里有 35 款同时出现在多个 Sheet（同一款面料重复报价），已按名称合并为 129 款，保留信息最全的一条，重复情况见内部对照表。'],
  ];
  notes.forEach((r) => wn.addRow(r));
  wn.getRow(1).font = { bold: true };
  [18, 12, 100].forEach((w, i) => (wn.getColumn(i + 1).width = w));
  wn.getColumn(3).alignment = { wrapText: true, vertical: 'top' };

  await wb.xlsx.writeFile(OUT);

  const catCount = rows.reduce((a, r) => ((a[r.cat] = (a[r.cat] || 0) + 1), a), {});
  const tagCount = rows.reduce((a, r) => { r.tags.forEach((t) => (a[t] = (a[t] || 0) + 1)); return a; }, {});
  console.log('写出 ' + rows.length + ' 款 → ' + OUT);
  console.log('分类分布: ' + JSON.stringify(catCount));
  console.log('标签分布: ' + JSON.stringify(tagCount));
  console.log('缺成分: ' + rows.filter((r) => !r.p.composition).length);
  console.log('英文名没译出（还留中文）: ' + rows.filter((r) => /[\u4e00-\u9fa5]/.test(r.en)).map((r) => r.p.nameZh).join(', ') || '无');
})();

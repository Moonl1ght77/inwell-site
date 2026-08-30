// 英文名复核表：按「工艺词」分组（改一个词，用到它的所有款一起生效），
// 按我的把握程度排序，红黄在前，商家只需要扫前两段。
const R = 'E:/Projects/英维尔独立站（shopify平台）/scripts/import/node_modules/';
const ExcelJS = require(R + 'exceljs');
const fs = require('fs');
const S = process.argv[2], OUT = process.argv[3];

const products = JSON.parse(fs.readFileSync('E:/Projects/英维尔独立站（shopify平台）/site/src/data/products.json', 'utf8'));
const enrich = fs.readFileSync(S + '/enrich.js', 'utf8');
const from = enrich.indexOf('const pct =');
const cut = enrich.slice(from, enrich.indexOf('const PREFIX ='));
const fns = new Function(cut + '; return { TERMS, enName, disambiguate, keepCode };')();

// 把握程度：红=没把握（可能是牌子名或音译）、黄=按字面直译、绿=行业标准译法
const LOW = {
  '锦经编哥弟': '「哥弟」不确定是织法还是牌子名（有女装品牌叫哥弟）。若是牌子，和「安踏」一样不该出现在公开站上',
  '宝利提花': '「宝利」大概率是音译（Poly？），Ripple 是我猜的',
  '跑道条': '原名带「安踏」品牌，已改中文名为「跑道条」、英文 Track Stripe。怎么叫由商家定',
};
const MED = {
  '玉米网': '按字面译（玉米粒状网孔）',
  '银狐绒': '按字面译，行业里可能另有叫法',
  '步步高': '按字面理解成阶梯状条纹',
  '随身裁': '取「裁了不脱散」的意思，用行业词 Raw-Edge',
  '随意裁粗条': '同上',
  '随意裁细条': '同上',
  '随意裁条仔': '同上',
  '猫眼提花': '按字面译',
  '小猫眼提花': '按字面译',
  '风车提花': '按字面译',
  '风车条仔': '按字面译',
  '箭头提花': '按字面译',
  '竹节条': '按字面译（slub 是纱线竹节的行业词）',
  '泡泡布': '按字面译',
  '泡泡网': '按字面译',
  '皱皱条仔': '按字面译',
  '大方格': '按字面译',
  '方格布': '按字面译',
  '菱形小格仔': '按字面译',
  '冰凉蝴蝶孔': 'IceFlow 是我起的凉感前缀，不是标准词',
  '冰凉罗纹': '同上',
  '冰凉丝': '同上',
  '裸感锦双面': 'BareFeel 是我起的前缀',
  '亲肤裸感锦双面': 'SkinTouch 是我起的前缀',
  '动感珠地': 'Active 是我加的修饰',
  '精致格': '按字面译',
  '透气孔': '按字面译',
  '圆孔布': '按字面译',
  '四面弹健康布': '「健康布」按 interlock 处理，存疑',
  '涤纺棉': '按字面译（涤纶仿棉手感）',
  '大拉丝': '按字面译',
  '小拉丝': '按字面译',
  '仿麻消光泳': '按字面译',
  '户外小皱': '按字面译',
  '双面鲨鱼皮': 'Sharkskin 是通行叫法，但「双面」的处理存疑',
};

const rank = (zh) => {
  for (const k of Object.keys(LOW)) if (zh.includes(k)) return { lv: '❌ 没把握', ord: 0, why: LOW[k], term: k };
  for (const k of Object.keys(MED)) if (zh.includes(k)) return { lv: '⚠️ 字面直译', ord: 1, why: MED[k], term: k };
  const m = fns.TERMS.find(([re]) => re.test(zh));
  return { lv: '✅ 行业通用', ord: 2, why: '行业标准译法', term: m ? String(m[0]).replace(/^\/|\/$/g, '') : zh };
};

// 按工艺词归组
const groups = new Map();
for (const p of products) {
  const r = rank(p.nameZh);
  const key = r.term + '|' + r.lv;
  if (!groups.has(key)) groups.set(key, { ...r, zhs: [], ens: [], n: 0 });
  const g = groups.get(key);
  g.n++;
  if (g.zhs.length < 3) { g.zhs.push(p.nameZh); g.ens.push(p.nameEn); }
}

const rows = [...groups.values()].sort((a, b) => a.ord - b.ord || b.n - a.n);

(async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('英文名复核');
  ws.addRow(['把握程度', '工艺词', '涉及款数', '中文名（举例）', '我译的英文名', '我为什么这么译 / 存疑点', '改成（商家填）']);
  for (const r of rows) {
    ws.addRow([r.lv, r.term, r.n, r.zhs.join('、'), r.ens.join('、'), r.why, '']);
  }
  ws.getRow(1).font = { bold: true };
  [14, 20, 10, 34, 40, 52, 26].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.getColumn(6).alignment = { wrapText: true, vertical: 'top' };

  const wn = wb.addWorksheet('怎么用');
  [
    ['这张表干什么用的'],
    [''],
    ['站上 99 款面料的英文名是按中文工艺词翻的，没有懂面料的人复核过。'],
    ['这张表按「工艺词」分组——改一个词，用到它的所有款一起生效，不用逐款看。'],
    [''],
    ['❌ 没把握：' + rows.filter((r) => r.ord === 0).length + ' 个词，' + rows.filter((r) => r.ord === 0).reduce((a, b) => a + b.n, 0) + ' 款。请务必看。'],
    ['⚠️ 字面直译：' + rows.filter((r) => r.ord === 1).length + ' 个词，' + rows.filter((r) => r.ord === 1).reduce((a, b) => a + b.n, 0) + ' 款。有更地道的叫法就改。'],
    ['✅ 行业通用：' + rows.filter((r) => r.ord === 2).length + ' 个词，' + rows.filter((r) => r.ord === 2).reduce((a, b) => a + b.n, 0) + ' 款。不用看也行。'],
    [''],
    ['只填最后一列「改成」，其余不用动。空着就是照我的译法。'],
    ['改完发回来，改一行重跑就全站生效，三种语言一起更新。'],
  ].forEach((r) => wn.addRow(r));
  wn.getColumn(1).width = 96;

  await wb.xlsx.writeFile(OUT);
  console.log('工艺词 ' + rows.length + ' 组 → ' + OUT);
  ['❌ 没把握', '⚠️ 字面直译', '✅ 行业通用'].forEach((lv) => {
    const g = rows.filter((r) => r.lv === lv);
    console.log('  ' + lv + '：' + g.length + ' 词 / ' + g.reduce((a, b) => a + b.n, 0) + ' 款');
  });
})();

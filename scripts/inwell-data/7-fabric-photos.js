// 用宣传册里的真实面料实拍替换产品卡的图库图。
// 册子里那些竖长条是「产品详情图」：顶部约 19% 是一张干净的面料折叠实拍，
// 往下全是烧了字的营销版式（PRODUCT DISPLAY / 01 严格的品质把控 / 02 / 03）。
// 只取顶部那一截。模特/生活场景图一律不用——其中有别家品牌的广告图（DSQUARED2 等）。
const R = 'E:/Projects/英维尔独立站（shopify平台）/scripts/import/node_modules/';
const sharp = require(R + 'sharp');
const fs = require('fs');

const S = process.argv[2];
const SRC = S + '/pdfimg/';
const OUT = 'E:/Projects/英维尔独立站（shopify平台）/site/public/img/products/';

// 竖长条：顶部干净实拍占全高的比例（量自版式，PRODUCT DISPLAY 那条白带之前）
const TOP = 0.193;
const STRIPS = [
  'b-004-030.png', 'b-004-032.jpg', 'b-004-036.jpg', 'b-005-040.jpg',
  'b-006-047.jpg', 'b-006-052.jpg', 'b-006-054.png', 'b-007-057.jpg',
  'b-007-059.jpg', 'b-007-064.jpg', 'b-007-065.png', 'b-004-034.jpg',
];

(async () => {
  const made = [];
  for (const f of STRIPS) {
    if (!fs.existsSync(SRC + f)) { console.log('缺', f); continue; }
    const m = await sharp(SRC + f).metadata();
    const h = Math.round(m.height * TOP);
    if (h < 200) { console.log('跳过（顶块太矮）', f); continue; }
    const base = sharp(SRC + f).extract({ left: 0, top: 0, width: m.width, height: h });
    const buf = await base.toBuffer();
    const n = made.length + 1;
    const name = 'fabric-' + String(n).padStart(2, '0');
    for (const [suffix, w] of [['-640', 640], ['-1600', 1600]]) {
      const out = await sharp(buf)
        .resize(w, Math.round(w * 0.75), { fit: 'cover', position: 'centre' })
        .webp({ quality: 84 })
        .toBuffer();
      fs.writeFileSync(OUT + name + suffix + '.webp', out);
    }
    made.push(name);
    console.log(name, '←', f, m.width + '×' + h);
  }
  fs.writeFileSync(S + '/fabric-list.json', JSON.stringify(made));
  console.log('共', made.length, '张面料实拍');
})();

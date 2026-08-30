// 用官方宣传册里的真实工厂照替换站上的 Unsplash 图库图。文件名保持不变，代码不用动。
const R = 'E:/Projects/英维尔独立站（shopify平台）/scripts/import/node_modules/';
const sharp = require(R + 'sharp');
const fs = require('fs');
const path = require('path');

const S = process.argv[2];
const SRC = S + '/pdfimg/';
const OUT = 'E:/Projects/英维尔独立站（shopify平台）/site/public/img/factory/';
const BAK = S + '/factory-stock-backup/';

fs.mkdirSync(BAK, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.copyFileSync(OUT + f, BAK + f);

const JOBS = [
  // 关于页大图：经编车间实拍。航拍那张左下角烧着紫色「PHASE II EXPANSION」标注，
  // 占了画面一半，裁不出干净的横幅，只能弃用。
  { out: 'hero.webp', src: 'b-002-012.jpg', w: 1600, h: 700 },
  // 首页工厂预览：汕头兴裕泰厂区门头（英维尔自有工厂）
  { out: 'preview.webp', src: 'b-001-003.jpg', w: 800, h: 600 },
  // 三联车间：大圆机 / 纱线仓 / 成品清点品控
  { out: 'shop1.webp', src: 'b-002-011.jpg', w: 800, h: 600 },
  { out: 'shop2.webp', src: 'b-002-013.jpg', w: 800, h: 600 },
  { out: 'shop3.webp', src: 'b-009-131.jpg', w: 800, h: 600 },
];

(async () => {
  for (const j of JOBS) {
    let img = sharp(SRC + j.src);
    if (j.crop) img = img.extract(j.crop);
    const buf = await img
      .resize(j.w, j.h, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82 })
      .toBuffer();
    fs.writeFileSync(OUT + j.out, buf);
    console.log(j.out, '←', j.src, (buf.length / 1024 | 0) + 'KB');
  }
  console.log('图库图已备份到', BAK);
})();

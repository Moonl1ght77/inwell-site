// 演示目录生成器（2026-08-25，Joe 定：商家不提供产品 Excel/图，素材自建）。
// 在现有 8 款手写样例后追加 58 款演示品（共 66 款、8 大类），规格按各品类行业
// 常规范围生成（证书 scope 印证商家真实在产涤纶/锦纶/氨纶针织面料——这是能力
// 目录，不是库存清单）。图片映射到 Unsplash 免费商用图，由 download-demo-images
// 清单配套下载。确定性生成（无随机），改完重跑结果一致。
//
// 跑法：node generate-demo-catalog.js            —— 重写 site/src/data/products.json
//       node generate-demo-catalog.js --manifest —— 只打印 handle→unsplash id 下载清单
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PRODUCTS_PATH = path.join(__dirname, '../../site/src/data/products.json');

// 每类：中文分类名、名字池（EN/ZH 一一对应）、成分池、gsm 范围、功能池、用途、Unsplash 图 id
const CATS = {
  yoga: {
    category: '瑜伽面料',
    names: [
      ['LunaSoft Jersey', '云柔针织'],
      ['CoreMotion Rib', '律动罗纹'],
      ['ZenStretch Knit', '禅意弹力'],
      ['AuraFlow Jersey', '流光亲肤'],
      ['VelaForm Knit', '塑形微磨毛'],
      ['NudeFeel Interlock', '裸感双面'],
      ['CloudRise Knit', '云升针织'],
    ],
    comps: ['75% Nylon 25% Spandex', '80% Nylon 20% Spandex', '72% Nylon 28% Spandex', '78% Polyester 22% Spandex'],
    gsm: [180, 260],
    fns: ['速干', '四面弹', '吸湿排汗', '透气'],
    apps: ['Yoga', 'Leggings'],
    desc: 'A four-way stretch knit with a second-skin hand feel, built for studio sessions and all-day wear.',
    imgs: ['1581602835355-ef01c46a2fd1', '1617713965270-c03d54c6ded9', '1628431668031-6e3db588c9e3', '1682875392533-0b6812b2fa4a', '1706192048402-48256565a0a6', '1606259457945-67dc66271ee6', '1631031764677-ac3b5d127f07'],
  },
  swim: {
    category: '泳装面料',
    names: [
      ['AquaSheen Tricot', '水光经编'],
      ['TideLine Lycra', '潮线莱卡'],
      ['RoyalDive Knit', '深潜蓝针织'],
      ['LagoonSilk Tricot', '泻湖缎光'],
      ['CoralGlow Swim', '珊瑚光感'],
      ['PearlSwim Satin', '珍珠泳缎'],
      ['MarineFlex Knit', '海洋弹力'],
      ['SurfStream Lycra', '浪流莱卡'],
    ],
    comps: ['82% Nylon 18% Spandex', '80% Nylon 20% Spandex', '85% Polyester 15% Spandex'],
    gsm: [170, 210],
    fns: ['四面弹', '速干', '抗菌'],
    apps: ['Swimwear', 'Beachwear'],
    desc: 'A chlorine-resistant stretch tricot with a lustrous surface and excellent shape retention in and out of water.',
    imgs: ['1518893063132-36e46dbe2428', '1594734415578-00fc9540929b', '1611242133994-78696d90da8d', '1612743847346-b8e7313694c4', '1617055407123-3d7130c1f940', '1619043518800-7f14be467dca', '1640265887116-421562eb241d', '1707914703085-906063afc20d'],
  },
  sun: {
    category: '防晒面料',
    names: [
      ['ShadeMesh Air', '遮阳网眼'],
      ['PureShield Weave', '纯净盾织'],
      ['SilkVeil Guard', '丝幕防护'],
      ['NightMesh Guard', '墨网防护'],
      ['OpenAir Mesh', '透氧大网眼'],
      ['AquaBreeze Voile', '水漾轻纱'],
      ['CrinkleShield Cloth', '细褶防晒布'],
    ],
    comps: ['88% Nylon 12% Spandex', '90% Nylon 10% Spandex', '92% Polyester 8% Spandex'],
    gsm: [120, 165],
    fns: ['防晒', '透气', '凉感', '速干'],
    apps: ['Sun-protective wear', 'Outdoor'],
    desc: 'A high-density lightweight weave rated for UV protection while staying cool and breathable in full sun.',
    imgs: ['1613132933857-e2f330cd44fb', '1615799998603-7c6270a45196', '1619252584172-a83a949b6efd', '1634640243198-f1dddab5f677', '1634640249833-7307e385f148', '1651488829517-95af02975dd5', '1658633099140-046b45ee7f38'],
  },
  tshirt: {
    category: 'T恤面料',
    names: [
      ['CrimsonSoft Knit', '绯红软针织'],
      ['SunbeamJersey', '晨光平纹'],
      ['MicroDot Jersey', '微孔平纹'],
      ['DrapePore Knit', '垂感透孔'],
      ['SageTouch Knit', '鼠尾草亲肤'],
      ['InkWash Cotton-Feel', '墨染棉感'],
      ['TerraJersey', '陶土平纹'],
      ['HeatherMarl Knit', '麻灰混纺'],
      ['StoneMelange Jersey', '石纹混色'],
    ],
    comps: ['100% Polyester', '95% Polyester 5% Spandex', '92% Polyester 8% Spandex', '60% Cotton 40% Polyester'],
    gsm: [140, 200],
    fns: ['吸湿排汗', '透气', '速干', '抗菌', '凉感'],
    apps: ['T-shirts', 'Casual tops'],
    desc: 'A soft-hand jersey that wicks fast and holds its shape wash after wash — the workhorse of everyday tops.',
    imgs: ['1584371632528-60e154034672', '1592467674756-a834c5010612', '1636715986303-aa44299328c4', '1636715990353-51406537506c', '1643313262988-cdc5f50c6019', '1662050533644-29955ae125ec', '1671530191715-b1019db3944a', '1696937061205-604698c8c4a9', '1699245111017-658557db0abb'],
  },
  sets: {
    category: '运动休闲套装面料',
    names: [
      ['CarbonMesh Interlock', '碳网双面'],
      ['VarsityMesh Knit', '学院网眼'],
      ['NavyDrape Ponte', '藏青庞蒂'],
      ['OliveTech Knit', '橄榄机能'],
      ['GreyMatter Mesh', '灰质网布'],
      ['JacquardMotion Knit', '提花律动'],
      ['CharcoalEye Knit', '炭点双珠地'],
      ['UrbanMoss Knit', '城市苔绿'],
      ['ProCourt Jersey', '赛场速干'],
    ],
    comps: ['87% Polyester 13% Spandex', '90% Polyester 10% Spandex', '85% Nylon 15% Spandex'],
    gsm: [220, 300],
    fns: ['四面弹', '吸湿排汗', '透气', '速干'],
    apps: ['Tracksuits', 'Athleisure sets'],
    desc: 'A structured interlock with clean recovery and a matte technical face, made for co-ord sets that keep their line.',
    imgs: ['1563941834856-28d62afffe50', '1567791445071-bcae3cff6b5e', '1617238749996-ab4c0f9fba57', '1632195670211-9e46e8c772c7', '1632621525252-26ed288b4352', '1636716019138-750a1b011e3f', '1650406268594-c5d310f6fbce', '1671624756418-22126da50dc3', '1695141683703-72ff11f64051'],
  },
  polo: {
    category: '商务休闲polo系列',
    names: [
      ['ClaretPique', '赤霞珠珠地'],
      ['OceanPique Knit', '海蓝珠地'],
      ['RubyBird Pique', '红宝石鸟眼'],
      ['OrchidPique', '兰紫珠地'],
      ['EmberPique Knit', '炭火珠地'],
    ],
    comps: ['96% Cotton 4% Spandex', '65% Cotton 35% Polyester', '100% Polyester', '92% Polyester 8% Spandex'],
    gsm: [170, 220],
    fns: ['透气', '吸湿排汗', '抗菌'],
    apps: ['Polo shirts', 'Business casual'],
    desc: 'A classic pique with a crisp micro-texture that reads business on top and breathes like sportswear underneath.',
    imgs: ['1614061650474-e3e715e45001', '1619459074340-2ad2fbba3014', '1619459075136-2b53c6153d4f', '1650406262076-c3444b5be6f6', '1650406264829-baf4f242a4de'],
  },
  thermal: {
    category: '保暖套装面料',
    names: [
      ['LayerStack Rib', '叠暖罗纹'],
      ['HearthMelange Knit', '炉暖混色'],
      ['WaffleCore Thermal', '华夫保暖'],
      ['GreyStone Fleece', '岩灰摇粒'],
      ['SageBrush Fleece', '灰绿刷毛'],
    ],
    comps: ['100% Polyester', '92% Polyester 8% Spandex'],
    gsm: [240, 320],
    fns: ['保暖', '透气', '吸湿排汗'],
    apps: ['Thermal sets', 'Loungewear'],
    desc: 'A brushed-back thermal knit that traps a stable layer of warm air without adding bulk or weight.',
    imgs: ['1602706294170-1fed8eecd9f9', '1636716018960-eb737dccb185', '1643313260651-9c335822ecde', '1643313262763-4056bfa99dd7', '1705837861201-dd000d929a31'],
  },
  prints: {
    category: '印花系列',
    names: [
      ['VioletShimmer Print', '紫晶闪印'],
      ['ScarletLuxe Print', '绯红流光'],
      ['AmethystPleat Print', '紫晶百褶'],
      ['RetroBlock Print', '复古色块'],
      ['DotPop Mesh Print', '波点网印'],
      ['GlacierPleat Print', '冰川百褶'],
      ['BloomTrail Print', '花径印花'],
      ['MedallionAir Print', '藻井纹印'],
    ],
    comps: ['92% Polyester 8% Spandex', '88% Polyester 12% Spandex', '82% Nylon 18% Spandex'],
    gsm: [150, 220],
    fns: ['速干', '四面弹', '透气', '凉感'],
    apps: ['Printed activewear', 'Fashion sports'],
    desc: 'A digitally printed stretch fabric with high colour fastness — patterns stay sharp through repeated wash and wear.',
    imgs: ['1606978802549-3276d4199859', '1612863234179-7e51d74c28a4', '1633786207050-e1e183d06217', '1681057574337-114f262ffaa8', '1683106185218-25af86754a9e', '1710678832358-c1f3e85939c7', '1720982018744-0be735374ad9', '1779384242657-f67bedc138f9'],
  },
};

const WIDTHS = [150, 152, 155, 160, 165];
const MOQS = ['300m', '500m'];

function buildProducts() {
  const existing = JSON.parse(fs.readFileSync(PRODUCTS_PATH, 'utf8'));
  const base = existing.filter((p) => p.handle.startsWith('iw-80')); // 保留手写 8 款
  const generated = [];
  let seq = 9001;
  const manifest = [];

  for (const key of Object.keys(CATS)) {
    const c = CATS[key];
    if (c.names.length !== c.imgs.length) throw new Error(`${key}: names ${c.names.length} != imgs ${c.imgs.length}`);
    c.names.forEach(([nameEn, nameZh], i) => {
      const handle = `iw-${seq++}`;
      const [lo, hi] = c.gsm;
      const gsm = lo + Math.round(((hi - lo) * ((i * 37) % 100)) / 100 / 5) * 5;
      // 功能取 2~3 个：起点随 i 滑动，保证同类不同款组合有差异
      const fnCount = 2 + (i % 2);
      const fns = Array.from({ length: fnCount }, (_, k) => c.fns[(i + k) % c.fns.length]);
      generated.push({
        handle,
        nameEn,
        nameZh,
        category: c.category,
        composition: c.comps[i % c.comps.length],
        gsm,
        widthCm: WIDTHS[(i * 3) % WIDTHS.length],
        functions: fns,
        applications: c.apps,
        moq: MOQS[i % MOQS.length],
        images: [`/img/products/${handle}-1-640.webp`],
        descriptionEn: c.desc,
        imagesLarge: [`/img/products/${handle}-1-1600.webp`],
      });
      manifest.push(`${handle}\t${c.imgs[i]}`);
    });
  }
  return { products: [...base, ...generated], manifest };
}

const { products, manifest } = buildProducts();
if (process.argv.includes('--manifest')) {
  console.log(manifest.join('\n'));
} else {
  fs.writeFileSync(PRODUCTS_PATH, JSON.stringify(products, null, 2) + '\n');
  console.log(`written ${products.length} products (${products.length - 8} generated)`);
}

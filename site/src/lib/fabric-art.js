// 面料组织结构示意图的取值逻辑（画法在 components/FabricArt.astro）。
//
// 为什么有这东西：272 款只有 10 张宣传册实拍，一张挂 27 款——同一张照片同时代表
// 「冰凉蝴蝶孔」和「摇粒绒」，B 端买手一眼看穿。与其拿假的实拍冒充，不如画组织结构
// 示意：品名里本来就写着织法（网/孔/珠地/蜂巢/条仔/格/提花/绒/三明治），按词分族画，
// 白底紫线，长得就像示意图，不冒充照片。商家真图到了直接填 images，这层自动让位。
//
// 规则只吃 nameZh + gsm，纯函数，不碰 DOM。

// 判定顺序有意义：先判结构特征强的（三明治/蜂巢/珠地），再判泛词（孔/网/格/条）。
// 「平纹」垫底当兜底族，什么都不像时也有个正经画法。
const KIND_RULES = [
  ['sandwich', /三明治|夹层/],
  ['fleece', /绒|磨毛|抓毛|拉丝|烫毛/],
  ['honeycomb', /蜂巢|华夫/],
  ['pique', /珠地/],
  ['mesh', /网|孔|眼/],
  ['check', /格/],
  ['rib', /条|罗纹|棱|经平|皱/],
  ['jacquard', /提花|花|星|波浪|蚂蚁|箭头|风车|猫眼|竹节|链条/],
  ['plain', /./],
];

export function classify(nameZh) {
  const n = String(nameZh || '');
  for (const [kind, re] of KIND_RULES) if (re.test(n)) return kind;
  return 'plain';
}

// 品名里的粗细词决定结构画多密：「大孔」「粗条」画疏，「小」「细」「微」「纳米」「超薄」画密。
export function gauge(nameZh) {
  const n = String(nameZh || '');
  if (/大|粗/.test(n)) return 'coarse';
  if (/小|细|微|纳米|超薄|迷你/.test(n)) return 'fine';
  return 'medium';
}

const hashOf = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100000, 7);

// 克重决定组织的疏密尺度——厚布结构粗，薄布结构细。画布是 400×300，一格 26px 约 15 个循环，
// 看着像布样特写；再密就成墙纸花纹了（第一版取 14-32px 太碎，实际渲染后调大）。
function tileFor(gsm, g) {
  const base = Math.max(22, Math.min(52, 22 + ((Number(gsm) || 160) - 120) * 0.16));
  const k = g === 'coarse' ? 1.35 : g === 'fine' ? 0.74 : 1;
  return Math.round(base * k);
}

// 面料色盘 [hue, saturation, lightness]。全锁在品牌紫试过，272 张卡排在列表页满屏一个色，
// 看着像图没加载出来（2026-08-31 与线上实拍版并排比对后改）。取的是宣传册那批实拍的色域：
// 沙、鼠尾草、雾蓝、藕、陶土这类低饱和成衣色，卡片之间有色差，又不会花。
const PALETTE = [
  [38, 24, 86], // 沙
  [96, 16, 84], // 鼠尾草
  [262, 22, 87], // 藕紫（品牌色的浅版）
  [205, 20, 86], // 雾蓝
  [12, 22, 87], // 血色藕
  [48, 30, 86], // 奶油
  [22, 20, 83], // 陶土
  [186, 16, 85], // 雾青
  [78, 18, 82], // 橄榄
  [340, 16, 87], // 玫瑰灰
  [214, 24, 88], // 天青
  [30, 12, 84], // 灰褐
];

export function fabricArt(product) {
  const nameZh = product.nameZh || product.nameEn || '';
  const seed = hashOf(product.handle || nameZh);
  const g = gauge(nameZh);
  const [h, s, l] = PALETTE[seed % PALETTE.length];
  return {
    kind: classify(nameZh),
    gauge: g,
    tile: tileFor(product.gsm, g),
    tone: {
      bgTop: `hsl(${h}, ${s}%, ${l}%)`,
      bgBottom: `hsl(${h}, ${s}%, ${l - 6}%)`,
      stroke: `hsl(${h}, ${s + 10}%, ${l - 32}%)`,
      strokeSoft: `hsl(${h}, ${s + 4}%, ${l - 16}%)`,
    },
    seed,
    id: `fa-${product.handle}`,
  };
}

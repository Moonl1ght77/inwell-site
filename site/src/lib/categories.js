// 分类 key（= products.json 的 category 字段、URL 的 ?cat= 参数）与 i18n 词条的对照。
//
// 原来这张表在 Categories.astro / FabricsList.astro / ProductDetail.astro 各抄了一份。
// 2026-08-31 加「内衣贴身系列」时要改第三处才发现——漏掉详情页那份的话，英文页和孟语页
// 的分类标签会掉回中文。抄第三遍就是该收成一处的信号，收在这里。
// 首页分类环额外要配图，那份 img 映射留在 Categories.astro 自己身上，不进这张表。
//
// introKey = 商家主推系列（2026-11-16 商家点名要露出）。这些系列即使还没有带实拍的面料也照样
// 出卡片和筛选 chip，点进去是系列介绍 + 询价，不出空列表；实拍到了导入后自动出面料。
// 没有 introKey 的分类维持老规矩：0 件不露出。
export const CATEGORIES = [
  { key: '运动休闲套装面料', labelKey: 'categories.activeSets' },
  { key: '休闲套装系列', labelKey: 'categories.casualSets', introKey: 'series.intro.casualSets' },
  { key: '商务休闲polo系列', labelKey: 'categories.polo', introKey: 'series.intro.polo' },
  { key: '高尔夫系列', labelKey: 'categories.golf', introKey: 'series.intro.golf' },
  { key: 'T恤面料', labelKey: 'categories.tshirt' },
  { key: '瑜伽面料', labelKey: 'categories.yoga' },
  { key: '泳装面料', labelKey: 'categories.swimwear', introKey: 'series.intro.swimwear' },
  { key: '防晒面料', labelKey: 'categories.sunProtection' },
  { key: '美体面料', labelKey: 'categories.美体面料' },
  { key: '功能性面料', labelKey: 'categories.功能性面料' },
  { key: '保暖套装面料', labelKey: 'categories.thermal' },
  { key: '保暖内衣面料', labelKey: 'categories.保暖内衣面料' },
  { key: '内衣贴身系列', labelKey: 'categories.内衣贴身系列' },
  { key: '床上用品系列', labelKey: 'categories.床上用品系列' },
  { key: '运动系列', labelKey: 'categories.运动系列' },
  { key: '商务防晒系列', labelKey: 'categories.商务防晒系列' },
  { key: '商务系列', labelKey: 'categories.商务系列' },
  { key: '印花系列', labelKey: 'categories.prints' },
];

export const labelKeyOf = (key) => CATEGORIES.find((c) => c.key === key)?.labelKey;
export const introKeyOf = (key) => CATEGORIES.find((c) => c.key === key)?.introKey;

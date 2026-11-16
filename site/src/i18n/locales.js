// 全站唯一的语言列表。加语言只改这里（+ 词条 json + pages/<code>/ 目录 + 博客译文）。
// 2026-11 加法语/俄语时收拢：之前语言列表散在 Base / Header / blog.js / products.js /
// astro.config / lang-qa / smoke 七处，「非中文页显示错」前后出过 4 次，都是某处漏了一个语言。
//
// 零 import：node --test 和 scripts/import 下的脚本会直接 import 这个文件（见踩坑记录 JSON import 那条）。
//
// hreflang 同时用于 <html lang>、<link hreflang> 和 sitemap，三处必须逐字一致。
// label = 页头下拉触发器和手机抽屉里的短标签；name = 下拉菜单里的自称全名（各用本语言写）。
export const LOCALES = [
  { code: 'en', label: 'EN', name: 'English', hreflang: 'en', date: 'en-US' },
  { code: 'zh', label: '中文', name: '中文', hreflang: 'zh-CN', date: 'zh-CN' },
  { code: 'bn', label: 'বাংলা', name: 'বাংলা', hreflang: 'bn-BD', date: 'bn-BD' },
  { code: 'fr', label: 'FR', name: 'Français', hreflang: 'fr', date: 'fr-FR' },
  { code: 'ru', label: 'RU', name: 'Русский', hreflang: 'ru', date: 'ru-RU' },
];

export const CODES = LOCALES.map((l) => l.code);
export const HREFLANG = Object.fromEntries(LOCALES.map((l) => [l.code, l.hreflang]));
export const DATE_LOCALE = Object.fromEntries(LOCALES.map((l) => [l.code, l.date]));
// 非英文语言（URL 带前缀、博客译文带后缀、产品数据带 nameXx 字段）
export const TRANSLATED = CODES.filter((c) => c !== 'en');

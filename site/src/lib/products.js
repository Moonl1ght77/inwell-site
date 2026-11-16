// 全站唯一的产品列表入口。别再直接 import ../data/products.json——那样这里的过滤会被绕过。
//
// 2026-08-31 Joe 定：**站上只出有商家实拍的款**，没图的不显示。
// products.json 里 272 条一条不删（货号、成分、克重都留着，管线也照常整体重建），
// 只在这一层挡住。商家补拍的图一落进 site/public/img/products/，
// build-from-quote.js 重跑就把 images 填上，对应的款自动回到站上——不用改代码。
//
// 要临时看全量（比如核对数据），把下面这行改成 export const products = allProducts;
import allProducts from '../data/products.json';

export const products = allProducts.filter((p) => p.images.length > 0);

export { allProducts };

// 品名和描述按语言取，缺译文回落英文。
// 之前只有 zh 有分支，孟语页的面料名全是英文（Joe 2026-08-31 指出）。
// 成分（Nylon 88% Spandex 12%）刻意不翻——孟加拉制衣行业的规格表本来就走英文，
// 翻成孟语买手反而要倒译回去，询盘邮件里也是英文。
// 字段名按语言码拼（nameZh / nameBn / nameFr / nameRu），加语言不用再改这里。
const cap = (lang) => lang.charAt(0).toUpperCase() + lang.slice(1);
export const nameOf = (p, lang) => p['name' + cap(lang)] || p.nameEn;
export const descriptionOf = (p, lang) => p['description' + cap(lang)] || p.descriptionEn;

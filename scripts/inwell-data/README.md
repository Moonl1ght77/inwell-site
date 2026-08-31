# 英维尔真实数据管线（2026-08-30/31）

把商家报价表和官方宣传册变成站上产品数据与图片的一次性脚本。**留档是为了商家
把《英文名复核表》改完发回来时能一键重跑**——不然就得从头再推一遍。

## 输入（都不在仓里，各机器路径不同，跑之前先改脚本顶部的常量）

| 输入 | 说明 |
|---|---|
| `2026年6-17日报价表.xls` | 商家报价表，四个 sheet。Joe 2026-08-30 给 |
| `InWell Brochure (36.4 x 25.7 厘米)_.pdf` | 官方宣传册 9 页。真实工厂照、面料实拍、认证、设备清单都在里面 |

宣传册图片先用 `pdfimages -j -png -p <pdf> <输出目录>/b` 拆出来（本机装了 poppler），
`6-` 和 `7-` 两个脚本吃的是拆出来的文件名。

## 顺序

```
1-extract-quote.js   报价表四个 sheet → data-129.json（171 行去重成 129 个不重名的品）
2-collapse-bonded.js data-129 → data-99.json（复合系列 40 行按面布收成 10 个品）
3-enrich-xlsx.js     data-99 + 推断规则 → 给商家核的录入表 xlsx
4-to-products.js     data-99 + 推断规则 → site/src/data/products.json（直接上站）
5-name-review.js     products.json → 英文名复核表 xlsx（按工艺词分组，红黄绿三档）
6-factory-photos.js  宣传册图 → site/public/img/factory/*.webp（覆盖同名文件）
7-fabric-photos.js   宣传册图 → site/public/img/products/fabric-NN-{640,1600}.webp
```

`3-` 和 `4-` 共用同一套推断规则：`4-` 是把 `3-` 顶部那段纯函数直接读进来执行的，
所以**改译名/分类规则只改 `3-enrich-xlsx.js` 一处**，两边一起生效。

## 推断规则写在哪

`3-enrich-xlsx.js` 里：

- `TERMS`——中文工艺词 → 英文名的词典（长词在前，顺序有意义）
- `disambiguate()`——中文名开头的 `T` = 涤纶版、`锦` = 锦纶版，不带进英文名会撞车
- `keepCode()`——保留开头的规格编号（`75D`、`9933`），那是买手认的东西
- `category()` / `fnTags()`——分类与功能标签。**防晒和抗菌一律不打**：报价表里
  没有依据，这两项客户会要检测报告

## 已知缺口

- 5 款没有成分（复合 3 款 + `NT安踏条3#`、`NT精致格3#`），导入脚本对缺成分会报错
- MOQ 全空，站上显示「负责人确认」
- 中文名里的「安踏条」在 `4-to-products.js` 里改写成「跑道条」——别家品牌名不上公开站

## 2026-08-31 追加：新样品册报价表（272 款）

Joe 给了第二份表 `新的样品册报价.xlsx`（12 个业务 Sheet，本目录有留档），结构和
6-17 那份完全不同，上面 1-/2- 两步吃不下。走另一条脚本：

```
node scripts/import/build-from-quote.js scripts/inwell-data/新的样品册报价.xlsx
```

- 英文名走 `scripts/import/quote-names.json`（271 条手工对照，71 条与旧库重名的
  直接沿用旧英文名，保证同一块布两批数据叫法一致），查不到就报错退出
- 分类/功能标签规则对齐本目录 `3-enrich-xlsx.js`：防晒、抗菌照旧不打
- **含税净布价那一列永远不进 JSON**，站上是询盘制
- 图片仍是 10 张宣传册实拍轮着复用（Joe 2026-08-31 定：这轮先不管图）

products.json 已由这条脚本整体重建（99 → 272 款），旧的 99 款版本在 git 历史里。

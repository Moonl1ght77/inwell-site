# InWELL 英维尔独立站实施计划 v2（Astro 自建 · 演示先行）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2026-09-02 前交付 InWELL 科技面料 B 端自建静态站；**最先产出可直接看的首页+科技页全效果演示版给商家过目**。

**Architecture:** Astro 静态站（JSON 数据构建期生成页面）+ GSAP/ScrollTrigger 本地打包；三语 i18n 路由；询盘走同服务器小 Node 邮件接口；香港轻量服务器 + Caddy 部署。v1（Shopify）作废：商家无外卡付不了订阅。

**Tech Stack:** Astro 5 / GSAP 3.12 + ScrollTrigger / Node.js ≥20 / sharp（压图）/ exceljs（读 Excel）/ node:test

**设计文档:** `docs/superpowers/specs/2026-08-21-inwell-site-design.md`（v2 修订版为准）

**排期:** D1 阶段0+1 开工 ｜ D2-4 阶段1+2（**D4 演示检查点：商家看片**）｜ D5-6 阶段3+4 ｜ D7-8 阶段5 ｜ D9 阶段6 ｜ D10-11 阶段7 部署+QA ｜ D12 彩排交接

**风险登记:**
- 客户 Excel 填表速度（外部）；样例数据顶着开发
- 商家看演示版后可能翻视觉方向（B 未定稿）——首页做完先给看，翻车损失最小
- 服务器/域名购买（Joe 人民币操作）可拖到 D9，不卡开发

---

## 文件结构

```
E:\Projects\英维尔独立站（shopify平台）\
├── site/                          # Astro 项目
│   ├── astro.config.mjs           # i18n: en 默认 / zh / bn
│   ├── src/
│   │   ├── styles/
│   │   │   ├── tokens.css         # 设计 token（唯一颜色/间距来源）
│   │   │   └── base.css           # iw- 组件通用样式
│   │   ├── scripts/
│   │   │   ├── motion.js          # GSAP 滚动动画统一入口
│   │   │   ├── fabric.js          # Hero 面料波动 canvas
│   │   │   ├── inquiry.js         # 询盘单（localStorage）
│   │   │   └── demo.js            # 大屏演示模式
│   │   ├── layouts/Base.astro     # html 骨架 + Header/Footer/WhatsApp + 脚本挂载
│   │   ├── components/            # Header/Footer/Whatsapp/ProductCard/SpecsTable/…（一件事一个文件）
│   │   ├── sections/              # 首页 8 段 + 科技页 panel（Hero.astro, Stats.astro, …）
│   │   ├── i18n/
│   │   │   ├── en.json  zh.json  bn.json   # 界面文案字典
│   │   │   └── t.js               # t(lang, key) 取词 + 语言路径助手
│   │   ├── data/products.json     # 产品单一数据源
│   │   ├── content/blog/          # 博客 .md
│   │   └── pages/
│   │       ├── index.astro  fabrics/index.astro  fabrics/[handle].astro
│   │       ├── technology.astro  about.astro  contact.astro  blog/…
│   │       └── zh/…  bn/…         # 同构三语路由（薄壳复用同组件）
│   └── public/
│       ├── img/products/          # 压好的 WebP
│       └── fonts/                 # Noto Sans Bengali 本地字体
├── scripts/import/                # 已有 make-template.js；新增 build-data.js（Excel→JSON+压图）
├── server/inquiry/                # 询盘邮件接口（部署期任务）
├── deploy/                        # Caddyfile + deploy 脚本（部署期任务）
└── assets-src/                    # logo 原件
```

---

## 阶段 0：脚手架（D1）

### Task 0.1: Astro 项目 + token + GSAP

**Files:** Create: `site/`（脚手架）, `site/src/styles/tokens.css`, `site/src/styles/base.css`, `site/src/scripts/motion.js`

- [ ] **Step 1:** 项目根：`npm create astro@latest site -- --template minimal --no-install --no-git --typescript strict`；`cd site && npm i && npm i gsap`
- [ ] **Step 2:** `astro.config.mjs` 配 i18n：

```js
export default defineConfig({
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'zh', 'bn'],
    routing: { prefixDefaultLocale: false },
  },
});
```

- [ ] **Step 3: tokens.css**（v1 计划同款，原样）：

```css
:root {
  --iw-purple: #7C3AED;
  --iw-purple-deep: #5B21B6;
  --iw-purple-300: #C4B5FD;
  --iw-purple-100: #EDE9FE;
  --iw-ink: #111827;
  --iw-gray-600: #6B7280;
  --iw-gray-200: #E5E7EB;
  --iw-bg: #FAFAFA;
  --iw-dark: #0F0F14;
  --iw-radius: 14px;
  --iw-radius-sm: 8px;
  --iw-pad: clamp(48px, 8vw, 110px);
  --iw-gutter: clamp(20px, 4vw, 64px);
  --iw-shadow: 0 20px 50px rgba(124, 58, 237, 0.10);
}
```

- [ ] **Step 4: base.css**：`.iw-section` `.iw-container`(max-width 1280) `.iw-kicker`(紫色小号字距4px大写眉题) `.iw-h2`(clamp(28px,4vw,52px)) `.iw-btn`(紫底白字胶囊, hover 上浮2px+shadow) `.iw-btn--ghost` `.iw-card`(白卡 hover translateY(-4px), transition .35s cubic-bezier(.22,1,.36,1)) `.iw-dark-section`；字体 `font-family: 'Inter', system-ui, sans-serif`，Inter 可变字体 woff2 下载放 `public/fonts/` `@font-face` 本地引，`:lang(bn)` 加 `'Noto Sans Bengali'`（字体文件阶段 6 再放，先写好声明）
- [ ] **Step 5: motion.js**（GSAP 用 npm 包 import）：

```js
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initMotion() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.registerPlugin(ScrollTrigger);
  document.querySelectorAll('[data-iw-reveal]').forEach((el) => {
    gsap.from(el, {
      y: 44, opacity: 0, duration: 0.9, ease: 'power3.out',
      delay: (el.dataset.iwDelay || 0) * 0.12,
      scrollTrigger: { trigger: el, start: 'top 86%' },
    });
  });
  document.querySelectorAll('[data-iw-count]').forEach((el) => {
    const target = parseFloat(el.dataset.iwCount);
    const suffix = el.dataset.iwSuffix || '';
    gsap.fromTo(el, { val: 0 }, {
      val: target, duration: 1.8, ease: 'power1.out',
      scrollTrigger: { trigger: el, start: 'top 86%' },
      onUpdate() { el.textContent = Math.round(this.targets()[0].val) + suffix; },
    });
  });
}
```

- [ ] **Step 6:** `npm run dev` 起动无报错；`npm run build` 过
- [ ] **Step 7: Commit** `git add site && git commit -m "feat: Astro 脚手架 + 设计 token + GSAP 动画入口"`

### Task 0.2: Base 布局 + Header/Footer/WhatsApp

**Files:** Create: `site/src/layouts/Base.astro`, `site/src/components/{Header,Footer,Whatsapp}.astro`, `site/src/i18n/{en,zh,bn}.json`, `site/src/i18n/t.js`

- [ ] **Step 1: t.js**：`export const t = (lang, key) => dict[lang]?.[key] ?? dict.en[key] ?? key;` + `export const localePath = (lang, path) => lang === 'en' ? path : `/${lang}${path}`;`；三个 json 先只放导航/页脚/按钮词条（en 全量写好，zh 我翻，bn 先复制 en 占位阶段 6 换）
- [ ] **Step 2: Base.astro**：props `{ lang='en', title, description }`；`<html lang>`、meta、tokens/base css import、Header/Footer/Whatsapp、`<slot/>`、`<script>` 里 `initMotion()` + import inquiry.js/demo.js（inquiry/demo 文件先建空壳 export，阶段 5/6 填肉）
- [ ] **Step 3: Header**：logo（iw-logo.png 从 assets-src 转存 `public/img/`）+ 导航 Fabrics/Technology/About/Blog/Contact + 语言切换（EN/中文/বাংলা 三链接互指同页异语路径）+ Get a Quote 按钮 + 询盘徽标占位（`data-iw-inquiry-count` hidden）；滚动超 60px 加毛玻璃背景（IntersectionObserver 或 scroll 监听）；移动端汉堡展开
- [ ] **Step 4: Footer**：三栏（品牌句+logo/快速链接/联系方式）+ 认证文字徽章占位 + 版权；Whatsapp.astro：右下角固定圆钮 wa.me 链接（号码从 `site/src/data/site.json` 读，空则不渲染）
- [ ] **Step 5:** dev 预览：三语路径 `/`、`/zh/`、`/bn/` 各建一个占位 index 验证路由与切换；桌面+375 宽截图检查
- [ ] **Step 6: Commit** `git commit -am "feat: 三语基础布局 header/footer/whatsapp"`

---

## 阶段 1：首页全效果（D1-3，商家演示核心）

> 通用验收：dev 预览桌面 1280 + 手机 375 截图；动画不掉帧；`npm run build` 过；每 Task 一 commit。样例产品数据未到位前，首页涉及产品处用阶段 1 内造的 8 款硬编码样例（阶段 3 换 JSON）。

### Task 1.1: Hero 面料波动

**Files:** Create: `site/src/scripts/fabric.js`, `site/src/sections/Hero.astro`; Modify: `site/src/pages/index.astro`

- [ ] **Step 1: fabric.js**（canvas 织物流线，v1 同款类 IwFabric：26 条正弦流线、双频叠加、紫色 alpha 渐层、DPR≤2、IntersectionObserver 离屏暂停——完整代码见 v1 计划 git 历史 `git show 464dfed:docs/superpowers/plans/2026-08-21-inwell-shopify-theme.md` Task 3.1，逐行照搬，改成 `export class IwFabric` + `export function initFabric(selector)`）
- [ ] **Step 2: Hero.astro**：100svh；层：canvas 铺底（reduced-motion 时换静态渐变）→ 内容：kicker "PERFORMANCE FABRIC TECHNOLOGY" + H1 "Engineered for Movement"（Movement 紫渐变字）+ 副题 + 双按钮（Explore Fabrics→/fabrics、Get a Quote→/contact）；进场 timeline：kicker→H1 逐词→副题→按钮依次上浮（gsap.timeline, stagger 0.08）；底部滚动箭头呼吸
- [ ] **Step 3:** index.astro 挂 Hero；验收 + canvas fps≥50（DevTools Performance）
- [ ] **Step 4: Commit**

### Task 1.2: 数字带 + 分类入口

**Files:** Create: `site/src/sections/{Stats,Categories}.astro`

- [ ] **Step 1: Stats.astro**：`.iw-dark-section`；4 枚数字（170+ Fabrics / 15 Categories / 2 Certifications / 24h Quote Reply）用 `data-iw-count`；背景慢速紫色径向光晕 keyframes 漂移
- [ ] **Step 2: Categories.astro**：标题区 + 8 卡网格（瑜伽/泳装/防晒/T恤/运动套装/polo/保暖/印花）；卡 = 面料质感 SVG 渐变占位图（每类一个 `<linearGradient>` 色相变化 + 纹理线条，阶段 3 换真图）+ 渐变遮罩 + 类名 + 款数；hover 图 scale(1.08) 遮罩加深箭头滑入；≤768px scroll-snap 横滑；`data-iw-reveal` + `data-iw-delay` 交错
- [ ] **Step 3:** 挂 index；验收
- [ ] **Step 4: Commit**

### Task 1.3: 明星面料 + 产品卡

**Files:** Create: `site/src/components/ProductCard.astro`, `site/src/sections/Featured.astro`, `site/src/data/products.json`（8 款手写样例）

- [ ] **Step 1: products.json** 手写 8 款样例（字段：handle,nameEn,nameZh,category,composition,gsm,widthCm,functions[],applications[],moq,images[],descriptionEn；images 先填占位 SVG 路径）
- [ ] **Step 2: ProductCard.astro**：props `product`；白卡：图 + 标题 + 成分行 + 克重/幅宽小字 + 功能 chips（≤3，紫100底）；**无价格**；hover 浮起；整卡链接 `/fabrics/{handle}`
- [ ] **Step 3: Featured.astro**：横向 scroll-snap（桌面露 3.5 卡）+ 左右箭头 scrollBy；数据取 products.json 前 6 款
- [ ] **Step 4:** 挂 index；验收
- [ ] **Step 5: Commit**

### Task 1.4: 科技预览 + 认证带 + 工厂预览 + CTA（首页收尾）

**Files:** Create: `site/src/sections/{TechPreview,Certs,Factory,Cta}.astro`

- [ ] **Step 1: TechPreview**：紫100浅底；4 功能卡（速干/四面弹/防晒/透气），图标内联 SVG hover 微动（水滴落/网格拉伸/射线挡/气流穿）；按钮→/technology
- [ ] **Step 2: Certs**：灰度文字徽章横排（OEKO-TEX® STANDARD 100 / GRS，认证清单到了换图）hover 恢复色
- [ ] **Step 3: Factory**：左右分栏，左图（渐变占位）GSAP 视差 `yPercent:-10 scrub`，右文案+两枚数据+按钮→/about
- [ ] **Step 4: Cta**：暗底居中 "Get a quote in 24h" + 按钮 + WhatsApp 次按钮；背景低透明度 fabric canvas
- [ ] **Step 5:** index 八段全挂，整页滚动录屏自查节奏；验收
- [ ] **Step 6: Commit** `git commit -am "feat: 首页八段完整"`

---

## 阶段 2：科技页（D3-4）→ 演示检查点

### Task 2.1: 科技页滚动驱动动画

**Files:** Create: `site/src/pages/technology.astro`, `site/src/sections/TechPanel.astro`

- [ ] **Step 1:** 5 个全屏 panel（速干/四面弹/防晒UPF/透气/保暖）：左内联 SVG 演示 + 右文案（标题/原理一句/相关分类链接）；SVG 动画 GSAP `scrub:0.5` 绑 panel 进度：速干=水滴聚散、四面弹=网格四向拉伸、防晒=射线被弧挡、透气=粒子穿网、保暖=波浪蓄热渐变
- [ ] **Step 2:** 页头 + 右侧固定进度点导航（当前高亮，点击平滑跳）；≤768px panel 上下堆叠、scrub 降级为 reveal
- [ ] **Step 3:** 验收（通用）+ 5 段动画方向正确
- [ ] **Step 4: Commit**

### Task 2.2: 演示检查点（控制端执行，非子代理）

- [ ] **Step 1:** `npm run build && npm run preview` 全站过一遍；Browser pane 里首页+科技页完整走查录屏
- [ ] **Step 2:** 交给 Joe：本地预览地址 + 操作说明，Joe 录屏或现场给商家看；**收集商家对 B 视觉方向的定夺**
- [ ] **Step 3:** 商家反馈落 spec 决策表；翻方向则回炉 tokens/配色（结构动画全保留），不翻继续

---

## 阶段 3：数据管线（D5）

### Task 3.1: build-data.js（Excel→JSON+压图，TDD）

**Files:** Create: `scripts/import/parse.js`, `scripts/import/parse.test.js`, `scripts/import/build-data.js`；`npm i sharp`（scripts/import 内）

- [ ] **Step 1: 先写 parse.test.js**（节选自 v1，断言改 JSON 目标）：

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { rowToProduct, CATEGORIES } from './parse.js';

const row = {
  '货号': 'IW-8021', '名称EN': 'AeroFlex Knit', '名称ZH': '轻弹针织',
  '分类': '瑜伽面料', '成分': '80% Nylon 20% Spandex',
  '克重gsm': 220, '幅宽cm': 150, '功能标签': '速干,四面弹',
  '应用场景': 'Yoga, Leggings', 'MOQ': '500m',
  '图片文件名': 'iw-8021-a.jpg;iw-8021-b.jpg', '描述EN': '',
};

test('row maps to product json', () => {
  const p = rowToProduct(row);
  assert.equal(p.handle, 'iw-8021');
  assert.equal(p.nameEn, 'AeroFlex Knit');
  assert.equal(p.category, '瑜伽面料');
  assert.deepEqual(p.functions, ['速干', '四面弹']);
  assert.equal(p.gsm, 220);
  assert.deepEqual(p.sourceImages, ['iw-8021-a.jpg', 'iw-8021-b.jpg']);
});

test('missing required field throws with row id', () => {
  assert.throws(() => rowToProduct({ ...row, '名称EN': '' }), /IW-8021/);
});

test('unknown category throws', () => {
  assert.throws(() => rowToProduct({ ...row, '分类': '不存在' }), /未知分类/);
});
```

- [ ] **Step 2:** `node --test parse.test.js` 亲眼看 FAIL
- [ ] **Step 3: parse.js**：`CATEGORIES` = 15 中文分类数组（与模板 Sheet3 一致）；`rowToProduct(row)` 必填校验（货号/名称EN/分类/成分/克重gsm，报错带货号）、分类白名单校验、splitList 逗号分号中英文全吃、输出 `{handle,nameEn,nameZh,category,composition,gsm,widthCm,functions,applications,moq,sourceImages,descriptionEn}`
- [ ] **Step 4:** 测试 3 PASS
- [ ] **Step 5: build-data.js**：`node build-data.js <xlsx> <图片夹>`——exceljs 读「产品」表 → rowToProduct 逐行（错误行汇总打印不中断）→ sharp 把每张源图出两档 WebP（列表 640w、详情 1600w，质量 82）写 `site/public/img/products/{handle}-{n}.webp` → product.images 填生成路径 → 排序按分类 → 写 `site/src/data/products.json`；跑模板自带 3 行示例 + 3 张测试图验证全链路
- [ ] **Step 6: Commit** `git commit -am "feat: Excel→JSON+WebP 数据管线（含测试）"`

---

## 阶段 4：列表 + 详情（D5-6）

### Task 4.1: 产品列表页

**Files:** Create: `site/src/pages/fabrics/index.astro`, `site/src/scripts/filter.js`

- [ ] **Step 1:** 页头（大字+款数）+ 分类 chips 横滑（15 类+All，当前高亮）+ 功能标签多选筛选行 + ProductCard 网格（4/2 列响应）
- [ ] **Step 2: filter.js**：全部产品构建期渲染进 DOM（170 卡无压力），JS 按 `data-category`/`data-functions` 显隐 + URL 参数同步（`?cat=瑜伽面料&fn=速干`）；无命中显示空态
- [ ] **Step 3:** 网格 reveal 交错；筛选切换时卡片 FLIP 微动画（gsap.utils，超 20 分钟做不顺就淡入淡出，别恋战）
- [ ] **Step 4:** 验收 + 筛选/URL 直达测试
- [ ] **Step 5: Commit**

### Task 4.2: 产品详情页

**Files:** Create: `site/src/pages/fabrics/[handle].astro`, `site/src/components/SpecsTable.astro`

- [ ] **Step 1:** `getStaticPaths` 从 products.json 生成；布局：左画廊（主图+缩略图点击切换，纯 JS）右信息列：标题/成分行/SpecsTable（成分/克重/幅宽/功能/应用/MOQ，空行不渲染）/功能 chips/"Add to Inquiry" 大按钮（`data-iw-add-inquiry` + data-handle/title/img）/WhatsApp 按钮
- [ ] **Step 2:** 下方 Related：同分类取 4 款 ProductCard
- [ ] **Step 3:** 验收：任意 3 款页面数据正确、无价格
- [ ] **Step 4: Commit**

---

## 阶段 5：关于/联系/博客 + 询盘（D7-8）

### Task 5.1: 关于页 + 博客

**Files:** Create: `site/src/pages/about.astro`, `site/src/content/blog/`（3 篇 .md）, `site/src/pages/blog/{index,[slug]}.astro`, `site/src/content.config.ts`

- [ ] **Step 1: about**：Hero 带（占位大图+定位句）→ 数字带复用 Stats → 时间线（滚动逐条亮起）→ 车间图三联（占位）→ CTA
- [ ] **Step 2: 博客**：content collection 定义（title/date/cover/excerpt）；列表卡片 + 文章页（排版样式）；写 3 篇英文种子文：How to Read GSM / Nylon vs Polyester for Activewear / What Is Four-Way Stretch
- [ ] **Step 3:** 验收；Commit

### Task 5.2: 联系页 + 询盘全流程

**Files:** Create: `site/src/pages/contact.astro`; Modify: `site/src/scripts/inquiry.js`（填肉）

- [ ] **Step 1: contact.astro**：左联系信息（邮箱/WhatsApp/地址/微信码占位，读 site.json）右表单：name/company/country(下拉)/email/phone/隐藏 textarea products/message + 蜜罐 `website` 字段（CSS 移出视口 tabindex=-1）；`<form data-iw-inquiry-form action="/api/inquiry" method="post">`——**本地无接口阶段**：JS 拦截 submit，暂弹 "已记录（演示环境）" 并 console 打印 payload；阶段 7 接真接口
- [ ] **Step 2: inquiry.js 填肉**（v1 逻辑照搬适配）：localStorage 增删、徽标计数、联系页清单渲染、提交时把清单写入 products 字段、蜜罐有值拦截
- [ ] **Step 3:** 端到端：详情页加 2 款→徽标 2→联系页见清单→删 1→提交 console 见 payload；蜜罐赋值被拦
- [ ] **Step 4:** 验收；Commit `git commit -am "feat: 询盘单全流程（前端）"`

---

## 阶段 6：三语 + 演示模式（D9）

### Task 6.1: 三语页面 + 翻译

- [ ] **Step 1:** `src/pages/zh/`、`src/pages/bn/` 薄壳页逐一建（import 同组件传 lang）；界面词条 zh/bn 字典填满（我产译文；bn 产品描述可留英文，导航/按钮/表单/首页/科技页文案必翻）
- [ ] **Step 2:** Noto Sans Bengali woff2 下载入 `public/fonts/`，`:lang(bn)` 生效；bn 页面字形渲染检查
- [ ] **Step 3:** 语言切换器三向互切保持当前页面；验收三语 × 首页/列表/详情/联系
- [ ] **Step 4: Commit**

### Task 6.2: 大屏演示模式

**Files:** Modify: `site/src/scripts/demo.js`（填肉，v1 iw-demo.js 逻辑照搬：`?demo=1` 开 sessionStorage 持久、自动慢滚 0.6px/帧、页底停 4s 换下一页、播放列表 `['/', '/technology', '/fabrics', '/about']`、ESC 退出、`?demo=0` 清除）

- [ ] **Step 1:** 填肉；`/?demo=1` 四页循环走通；ESC 退
- [ ] **Step 2: Commit**

---

## 阶段 7：数据、部署、QA、交接（D10-12）

### Task 7.1: 正式数据导入

- [ ] **Step 1:** 收客户 Excel+图片包，抽查 5 行 → `node --test` 全绿 → `node build-data.js` 跑正式数据，错误行报 Joe 修
- [ ] **Step 2:** 首页 Featured/Categories 换真图真款；`npm run build` 过；抽查 10 款详情页
- [ ] **Step 3: Commit**

### Task 7.2: 服务器 + 询盘接口 + 上线（依赖 Joe 买服务器/域名，D9 前发购买清单）

**Files:** Create: `server/inquiry/{index.js,package.json,.env.example}`, `deploy/{Caddyfile,deploy.sh}`, `docs/服务器购买步骤.md`

- [ ] **Step 1:** 写 `docs/服务器购买步骤.md`（腾讯云轻量香港 2C2G、人民币、SSH 密钥、域名购买+解析 A 记录）发 Joe
- [ ] **Step 2: server/inquiry/index.js**：原生 `node:http`，POST /api/inquiry：校验必填+蜜罐拒收+简单限流（IP 每分钟 5 次内存计数）→ nodemailer SMTP 发信到收件邮箱 → 追加一行 JSONL 到 `inquiries.log`；`.env`：SMTP_HOST/PORT/USER/PASS/TO_EMAIL（Joe 填授权码）
- [ ] **Step 3: Caddyfile**：静态目录 + `/api/*` 反代 127.0.0.1:8787 + 域名自动 HTTPS；deploy.sh：本地 build → rsync dist + server → 远端 systemd 重启 inquiry 服务
- [ ] **Step 4:** 上服务器部署；真实提交一单询盘，邮箱收到为过
- [ ] **Step 5:** contact 表单去掉演示拦截改真 POST；Commit
- [ ] **Step 6:** 展位彩排：`域名/?demo=1` 跑 20 分钟；手机热点备网；全屏快捷键写交接
- [ ] **Step 7:** 写 `docs/交接手册.md`（改产品=改Excel重跑/收询盘/改文案/演示模式，中文）；Commit + 记忆收工存档

### Task 7.3: QA + 性能（D11 穿插）

- [ ] **Step 1:** 全页 × 三语 × 桌面/375 过一遍：链接/图 alt/表单/筛选/询盘/演示模式
- [ ] **Step 2:** Lighthouse：桌面 Performance ≥90、手机 ≥75，LCP<2.5s；图片 lazy（首屏除外）；reduced-motion 降级复查
- [ ] **Step 3:** 修完 Commit

---

## Self-Review 结论（已执行）

1. **Spec v2 覆盖：** §4 架构→阶段0；§5 七页→阶段1/2/4/5；§6 数据→阶段3+7.1；§7 询盘→5.2+7.2；§8 动画六项→1.1(波动)/0.1+1.2(数字reveal)/1.2(分类hover)/2.1(科技scrub)/6.2(演示模式)；§9→7.3；§10→0.1 之外的 Joe 项在 7.2 Step 1 与风险登记；演示先行要求→阶段 2.2 检查点。无缺口
2. **占位符扫描：** 无 TBD；占位图/占位文案均指明形态与替换时机（阶段 3/7.1）
3. **一致性：** 数据字段名（handle/nameEn/gsm/functions/sourceImages→images）在 1.3 样例、3.1 parse、4.x 页面间一致；`data-iw-*` 命名沿用 v1；fabric/demo/inquiry 代码复用 v1 git 历史有明确取处（commit 464dfed）

# InWELL 英维尔独立站实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 2026-09-02 前交付 InWELL 科技面料 B 端 Shopify 独立站：定制主题、6 页+博客、三语、询盘制、参展级动画。

**Architecture:** Shopify 基础版 + Dawn 骨架定制主题（新 section 全部 `iw-` 前缀），GSAP/ScrollTrigger 本地打包做动画，产品数据走 Excel → Node 脚本 → Admin GraphQL API 批量导入，筛选用官方免费 Search & Discovery 应用，三语用 Translate & Adapt（孟加拉语 D1 实测，兜底手工填）。

**Tech Stack:** Shopify CLI ≥3.x / Liquid / GSAP 3.12 + ScrollTrigger / Node.js ≥20（import 脚本，`xlsx` + 原生 fetch + node:test）

**设计文档:** `docs/superpowers/specs/2026-08-21-inwell-site-design.md`（需求以它为准）

**12 天排期参照:** D1 阶段0 ｜ D2-3 阶段1+2 ｜ D4-8 阶段3 ｜ D9 阶段4+5 ｜ D10 导入+三语 ｜ D11 QA ｜ D12 彩排交接

**风险登记:**
- 产品 Excel 填表速度（外部依赖，D2 必须把模板发出去）
- Translate & Adapt 孟加拉语支持未验证（D1 实测，兜底：T&A 手工填我产出的译文）
- 商家素材（认证/工厂图/WhatsApp号/邮箱）未到位 → 全部做成可后台配置，缺料用占位

---

## 文件结构

```
E:\Projects\英维尔独立站（shopify平台）\
├── theme/                        # Shopify 主题（Dawn 克隆后定制）
│   ├── assets/
│   │   ├── iw-tokens.css         # 设计 token（唯一颜色/间距来源）
│   │   ├── iw-base.css           # iw- 组件通用样式（按钮/卡片/标题）
│   │   ├── gsap.min.js           # 本地打包，不走 CDN
│   │   ├── ScrollTrigger.min.js
│   │   ├── iw-motion.js          # 全站滚动动画统一入口
│   │   ├── iw-fabric.js          # Hero 面料波动 canvas
│   │   ├── iw-inquiry.js         # 询盘单（localStorage）
│   │   └── iw-demo.js            # 大屏演示模式
│   ├── sections/                 # 每个 iw-*.liquid 一个职责
│   │   ├── iw-hero.liquid
│   │   ├── iw-stats.liquid
│   │   ├── iw-categories.liquid
│   │   ├── iw-featured.liquid
│   │   ├── iw-tech-preview.liquid
│   │   ├── iw-certs.liquid
│   │   ├── iw-factory.liquid
│   │   ├── iw-cta.liquid
│   │   ├── iw-tech-page.liquid
│   │   ├── iw-about.liquid
│   │   └── iw-contact.liquid
│   ├── snippets/
│   │   ├── iw-product-card.liquid
│   │   ├── iw-specs-table.liquid
│   │   └── iw-whatsapp.liquid
│   └── templates/                # index.json / product.json / page.*.json / blog.json
├── scripts/import/
│   ├── package.json
│   ├── parse.js                  # Excel 行 → productSet input（纯函数，可测）
│   ├── parse.test.js
│   ├── import.js                 # 读 xlsx → GraphQL 建品 + 传图
│   └── 产品录入模板.xlsx          # 发给 Joe/客户
├── assets-src/                   # logo 等原始素材（不进主题的原件）
└── docs/superpowers/…            # spec 与本计划
```

---

## 阶段 0：环境与店铺（D1，含 Joe 操作项）

### Task 0.1: Joe 操作清单（阻塞项，当天发出）

**Files:** Create: `docs/店铺注册步骤.md`

- [ ] **Step 1: 写步骤文档**（内容：① shopify.com 注册免费试用店，店名 inwell-dev，商家邮箱优先、Joe 邮箱代持亦可 ② 后台 Settings → Apps and sales channels → Develop apps → 创建 app `inwell-import`，勾选 Admin API 权限 `write_products, read_products, write_translations, read_translations, write_publications`，生成 Admin API access token ③ token 存到 `scripts/import/.env` 的 `SHOPIFY_TOKEN=`，店铺域名存 `SHOPIFY_STORE=xxx.myshopify.com` ④ 后台 Settings → Languages 添加 Chinese (Simplified) 和 Bengali ⑤ 安装免费应用 Translate & Adapt 和 Search & Discovery）
- [ ] **Step 2: SendUserFile 发给 Joe**，口头强调 D1 内完成 ①，其余可到 D3
- [ ] **Step 3: Commit** `git add docs/ && git commit -m "docs: 店铺注册步骤清单"`

### Task 0.2: 本地环境

**Files:** Create: `theme/`（Dawn 克隆）

- [ ] **Step 1:** `shopify version` 确认 CLI ≥3.x；没有则 `npm i -g @shopify/cli@latest`
- [ ] **Step 2:** 项目根执行 `shopify theme init theme`（默认克隆 Dawn 最新版）
- [ ] **Step 3:** `cd theme && shopify theme check` 预期 0 error（warning 忽略）
- [ ] **Step 4:** 复制 logo：`cp "E:\00-收件箱\英维尔科技logo.jpg" assets-src/`；用图像工具抠出透明底 PNG 存 `theme/assets/iw-logo.png`（做不了透明就先用白底原图）
- [ ] **Step 5: Commit** `git add -A && git commit -m "chore: Dawn 骨架 + logo 素材入库"`

### Task 0.3: 店铺连通 + 孟加拉语实测（依赖 Task 0.1①）

- [ ] **Step 1:** `cd theme && shopify theme dev --store=xxx.myshopify.com`（浏览器弹登录，Joe 授权）预期输出本地预览 URL
- [ ] **Step 2:** 后台确认 Languages 里能添加并发布 Bengali；打开 Translate & Adapt 看 Bengali 是否出现在语言列表、有无 Auto-translate 按钮
- [ ] **Step 3:** 结论写入 `docs/superpowers/specs/…design.md` 第 2 节备注（支持→走 T&A；无自动翻译→T&A 手工粘贴我产出的译文；完全不支持→改 Weglot，需 Joe 确认预算）
- [ ] **Step 4: Commit** `git commit -am "docs: 孟加拉语支持实测结论"`

---

## 阶段 1：主题基建（D2）

### Task 1.1: 设计 token + 基础样式

**Files:** Create: `theme/assets/iw-tokens.css`, `theme/assets/iw-base.css`; Modify: `theme/layout/theme.liquid`

- [ ] **Step 1: 写 iw-tokens.css**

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
  --iw-pad: clamp(48px, 8vw, 110px);   /* section 上下留白 */
  --iw-gutter: clamp(20px, 4vw, 64px); /* 左右留白 */
  --iw-shadow: 0 20px 50px rgba(124, 58, 237, 0.10);
}
```

- [ ] **Step 2: 写 iw-base.css**（`.iw-section{padding:var(--iw-pad) var(--iw-gutter)}`、`.iw-container{max-width:1280px;margin:0 auto}`、`.iw-kicker`（小号紫色字距 4px 全大写眉题）、`.iw-h2`（clamp(28px,4vw,52px) 粗标题）、`.iw-btn`（紫底白字圆角胶囊，hover 上浮 2px + shadow）、`.iw-btn--ghost`、`.iw-card`（白底 radius shadow，hover translateY(-4px)，transition .35s cubic-bezier(.22,1,.36,1)）、`.iw-dark-section`（--iw-dark 底白字））
- [ ] **Step 3: theme.liquid 的 `</head>` 前加**

```liquid
{{ 'iw-tokens.css' | asset_url | stylesheet_tag }}
{{ 'iw-base.css' | asset_url | stylesheet_tag }}
```

- [ ] **Step 4:** `shopify theme dev` 预览首页无样式报错；`shopify theme check` 0 error
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: 设计 token 与 iw 基础组件样式"`

### Task 1.2: GSAP 本地打包 + 全站动画入口

**Files:** Create: `theme/assets/gsap.min.js`, `theme/assets/ScrollTrigger.min.js`, `theme/assets/iw-motion.js`; Modify: `theme/layout/theme.liquid`

- [ ] **Step 1:** 下载 3.12.x：`curl -o theme/assets/gsap.min.js https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js` 和同版本 `ScrollTrigger.min.js`
- [ ] **Step 2: 写 iw-motion.js**

```js
window.addEventListener('DOMContentLoaded', () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap) return;
  gsap.registerPlugin(ScrollTrigger);

  document.querySelectorAll('[data-iw-reveal]').forEach((el, i) => {
    gsap.from(el, {
      y: 44, opacity: 0, duration: 0.9, ease: 'power3.out',
      delay: (el.dataset.iwDelay || 0) * 0.12,
      scrollTrigger: { trigger: el, start: 'top 86%' },
    });
  });

  document.querySelectorAll('[data-iw-count]').forEach((el) => {
    const target = parseFloat(el.dataset.iwCount);
    gsap.fromTo(el, { innerText: 0 }, {
      innerText: target, duration: 1.8, ease: 'power1.out',
      snap: { innerText: 1 },
      scrollTrigger: { trigger: el, start: 'top 86%' },
      onUpdate() { el.innerText = Math.round(parseFloat(el.innerText)) + (el.dataset.iwSuffix || ''); },
    });
  });
});
```

- [ ] **Step 3: theme.liquid `</body>` 前加**

```liquid
<script src="{{ 'gsap.min.js' | asset_url }}" defer></script>
<script src="{{ 'ScrollTrigger.min.js' | asset_url }}" defer></script>
<script src="{{ 'iw-motion.js' | asset_url }}" defer></script>
```

- [ ] **Step 4:** 预览页任意元素临时加 `data-iw-reveal` 验证渐入动画生效后移除
- [ ] **Step 5: Commit** `git commit -am "feat: GSAP 本地打包 + 滚动动画统一入口"`

### Task 1.3: Header / Footer / WhatsApp / 语言切换

**Files:** Modify: `theme/sections/header.liquid`, `theme/sections/footer.liquid`; Create: `theme/snippets/iw-whatsapp.liquid`; Modify: `theme/layout/theme.liquid`

- [ ] **Step 1:** Header 定制：logo 用 `iw-logo.png`（后台可换）；导航 Fabrics / Technology / About / Blog / Contact；右侧语言切换（Dawn 自带 localization form，确认启用）+ "Get a Quote" `.iw-btn`；隐藏 Dawn 的购物车/搜索图标（询盘制无购物车），搜索保留
- [ ] **Step 2:** Footer 定制：三栏（品牌一句话+logo ｜ 快速链接 ｜ 联系方式+WhatsApp+邮箱），底部认证小图标行 + 版权；全部字段走 section settings 后台可配
- [ ] **Step 3: 写 iw-whatsapp.liquid**（右下角固定圆钮，WhatsApp 官方绿 #25D366，SVG 图标，`https://wa.me/{{ settings.iw_whatsapp | remove: '+' | remove: ' ' }}`，无号码时不渲染）；`config/settings_schema.json` 加 `iw_whatsapp` 文本设置；theme.liquid `</body>` 前 `{% render 'iw-whatsapp' %}`
- [ ] **Step 4:** 预览：导航/页脚/悬浮钮三端（桌面+手机宽度）正常；`shopify theme check` 0 error
- [ ] **Step 5: Commit** `git commit -am "feat: header/footer 定制 + WhatsApp 悬浮按钮"`

---

## 阶段 2：数据模型与导入（D2-3）

### Task 2.1: Metafield 定义 + 分类

- [ ] **Step 1:** 后台 Settings → Custom data → Products 建定义（namespace 全用 `custom`）：`composition` 单行文本 / `weight_gsm` 整数 / `width_cm` 整数 / `functions` 单行文本列表 / `applications` 单行文本列表 / `moq` 单行文本。全部勾 Storefront access
- [ ] **Step 2:** 建 15 个 **automated collections**，条件 = Product tag 等于 `cat:sport-set`、`cat:polo`、`cat:tshirt`、`cat:yoga`、`cat:swim`、`cat:sun-protect`、`cat:body-shape`、`cat:functional`、`cat:warm-set`、`cat:thermal`、`cat:bedding`、`cat:sport`、`cat:biz-sun`、`cat:business`、`cat:print`（中文名对照写在 Excel 模板"分类"表内）
- [ ] **Step 3:** Search & Discovery 应用里把 `functions` metafield 和 tag 配置为 collection 页筛选项
- [ ] **Step 4:** 手工在后台建 1 个样品产品验证 metafields 出现在编辑页

### Task 2.2: Excel 模板

**Files:** Create: `scripts/import/产品录入模板.xlsx`

- [ ] **Step 1:** 用脚本或手工生成 xlsx，Sheet1 "产品" 表头：`货号 | 名称EN | 名称ZH | 分类 | 成分 | 克重gsm | 幅宽cm | 功能标签 | 应用场景 | MOQ | 图片文件名 | 描述EN`；Sheet2 "填表说明"：分类只能填 Sheet3 下拉值；功能标签用逗号分隔（速干,四面弹,防晒,透气,保暖,吸湿排汗,抗菌,凉感）；图片文件名 = 实际文件名分号分隔，图片统一放一个文件夹与 Excel 一起回传；Sheet3 "分类对照"：15 个中文分类 ↔ `cat:` tag
- [ ] **Step 2:** 填 3 行示例数据
- [ ] **Step 3:** `SendUserFile` 发给 Joe，说明：**D5 前回传首批 ≥20 款**（首页+演示用），其余 D9 前
- [ ] **Step 4: Commit** `git add scripts/ && git commit -m "feat: 产品录入 Excel 模板"`

### Task 2.3: 解析函数（TDD）

**Files:** Create: `scripts/import/package.json`, `scripts/import/parse.js`, `scripts/import/parse.test.js`

- [ ] **Step 1:** `cd scripts/import && npm init -y && npm i xlsx dotenv`；package.json 加 `"type": "module"`
- [ ] **Step 2: 写失败测试 parse.test.js**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { rowToProductSetInput, CAT_MAP, FN_MAP } from './parse.js';

const row = {
  '货号': 'IW-8021', '名称EN': 'AeroFlex Knit', '名称ZH': '轻弹针织',
  '分类': '瑜伽面料', '成分': '80% Nylon 20% Spandex',
  '克重gsm': 220, '幅宽cm': 150, '功能标签': '速干,四面弹',
  '应用场景': 'Yoga, Leggings', 'MOQ': '500m',
  '图片文件名': 'iw-8021-a.jpg;iw-8021-b.jpg', '描述EN': '',
};

test('row maps to productSet input', () => {
  const p = rowToProductSetInput(row);
  assert.equal(p.handle, 'iw-8021');
  assert.equal(p.title, 'AeroFlex Knit');
  assert.ok(p.tags.includes('cat:yoga'));
  assert.ok(p.tags.includes('fn:quick-dry'));
  assert.equal(p.metafields.find(m => m.key === 'weight_gsm').value, '220');
  assert.deepEqual(JSON.parse(p.metafields.find(m => m.key === 'functions').value), ['速干', '四面弹']);
});

test('missing required field throws with row id', () => {
  assert.throws(() => rowToProductSetInput({ ...row, '名称EN': '' }), /IW-8021/);
});
```

- [ ] **Step 3:** `node --test` 预期 FAIL（parse.js 不存在）
- [ ] **Step 4: 写 parse.js**

```js
export const CAT_MAP = {
  '运动休闲套装面料': 'cat:sport-set', '商务休闲polo系列': 'cat:polo',
  'T恤面料': 'cat:tshirt', '瑜伽面料': 'cat:yoga', '泳装面料': 'cat:swim',
  '防晒面料': 'cat:sun-protect', '美体面料': 'cat:body-shape',
  '功能性面料': 'cat:functional', '保暖套装面料': 'cat:warm-set',
  '保暖内衣面料': 'cat:thermal', '床上用品系列': 'cat:bedding',
  '运动系列': 'cat:sport', '商务防晒系列': 'cat:biz-sun',
  '商务系列': 'cat:business', '印花系列': 'cat:print',
};
export const FN_MAP = {
  '速干': 'fn:quick-dry', '四面弹': 'fn:four-way-stretch', '防晒': 'fn:uv-protect',
  '透气': 'fn:breathable', '保暖': 'fn:thermal', '吸湿排汗': 'fn:moisture-wicking',
  '抗菌': 'fn:antibacterial', '凉感': 'fn:cooling',
};
const splitList = (s) => String(s || '').split(/[,，;；]/).map(x => x.trim()).filter(Boolean);
const mf = (key, value, type = 'single_line_text_field') =>
  ({ namespace: 'custom', key, type, value: String(value) });

export function rowToProductSetInput(row) {
  const id = row['货号'];
  for (const k of ['货号', '名称EN', '分类', '成分', '克重gsm']) {
    if (!String(row[k] || '').trim()) throw new Error(`行 ${id || '?'}: 缺 ${k}`);
  }
  const cat = CAT_MAP[row['分类'].trim()];
  if (!cat) throw new Error(`行 ${id}: 未知分类 ${row['分类']}`);
  const fns = splitList(row['功能标签']);
  return {
    handle: id.toLowerCase(),
    title: row['名称EN'].trim(),
    descriptionHtml: row['描述EN'] || '',
    status: 'ACTIVE',
    productType: 'Fabric',
    tags: [cat, ...fns.map(f => FN_MAP[f]).filter(Boolean)],
    metafields: [
      mf('composition', row['成分']),
      mf('weight_gsm', row['克重gsm'], 'number_integer'),
      mf('width_cm', row['幅宽cm'] || 0, 'number_integer'),
      mf('functions', JSON.stringify(fns), 'list.single_line_text_field'),
      mf('applications', JSON.stringify(splitList(row['应用场景'])), 'list.single_line_text_field'),
      mf('moq', row['MOQ'] || '负责人确认'),
    ],
  };
}
export const imagesOf = (row) => splitList(row['图片文件名']);
```

- [ ] **Step 5:** `node --test` 预期 2 PASS
- [ ] **Step 6: Commit** `git add -A && git commit -m "feat: Excel 行解析（含测试）"`

### Task 2.4: 导入脚本（API 侧）

**Files:** Create: `scripts/import/import.js`, `scripts/import/.env.example`

- [ ] **Step 1: 写 import.js**：`node import.js <xlsx路径> <图片文件夹>`。流程：xlsx 读"产品"表 → 逐行 `rowToProductSetInput` → GraphQL `productSet`（API 版本 2025-07，端点 `https://${STORE}/admin/api/2025-07/graphql.json`，头 `X-Shopify-Access-Token`）→ 每款图片走 `stagedUploadsCreate` 取上传地址 → HTTP PUT 传文件 → `productCreateMedia` 挂到产品。已存在同 handle 则 productSet 自带幂等更新。每行结果打一行日志 `✓ IW-8021 (2 images)` 或 `✗ IW-8021: <错误>`，失败行汇总到末尾，不中断整批。限速：每请求间 `await sleep(600)`
- [ ] **Step 2:** `.env.example` 写 `SHOPIFY_STORE=` `SHOPIFY_TOKEN=`；确认 `.gitignore` 含 `.env`
- [ ] **Step 3:** 用模板里 3 行示例 + 3 张任意测试图实跑：`node import.js 产品录入模板.xlsx ./test-images` 预期 3 行 ✓，后台见 3 个产品、图挂上、metafields 有值、自动进对应 collection
- [ ] **Step 4:** 后台删除 3 个测试品（或留作占位）
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: 产品批量导入脚本"`

---

## 阶段 3：页面（D4-8，视觉核心）

> 通用验收（每个 Task 都执行，下面不再重复）：`shopify theme dev` 桌面 1280 + 手机 375 两档截图检查；滚动动画不掉帧；`shopify theme check` 0 error；每 Task 一 commit。

### Task 3.1: Hero 面料波动 + 首页骨架 ①

**Files:** Create: `theme/assets/iw-fabric.js`, `theme/sections/iw-hero.liquid`; Modify: `theme/templates/index.json`

- [ ] **Step 1: 写 iw-fabric.js**（canvas 织物流线）

```js
class IwFabric {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.t = 0;
    this.resize(); addEventListener('resize', () => this.resize());
    this.visible = true;
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
    requestAnimationFrame(() => this.frame());
  }
  resize() {
    const dpr = Math.min(devicePixelRatio, 2);
    this.w = this.c.clientWidth; this.h = this.c.clientHeight;
    this.c.width = this.w * dpr; this.c.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  frame() {
    if (this.visible) {
      this.t += 0.006;
      const { ctx, w, h, t } = this;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const yBase = (h / 27) * (i + 1);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = yBase
            + Math.sin(x * 0.004 + t * 2 + i * 0.35) * 18
            + Math.sin(x * 0.011 + t * 3.1 + i * 0.6) * 7;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(124, 58, 237, ${0.05 + (i / 26) * 0.10})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    requestAnimationFrame(() => this.frame());
  }
}
document.querySelectorAll('canvas[data-iw-fabric]').forEach((c) => new IwFabric(c));
```

- [ ] **Step 2: 写 iw-hero.liquid**：`<section class="iw-hero">` 100svh；层次：canvas 铺底（`prefers-reduced-motion` 时 display:none 换静态渐变）→ 可选背景图/视频（section setting，商家给素材后换）→ 内容：`.iw-kicker`"PERFORMANCE FABRIC TECHNOLOGY" + H1 大字（settings，默认 "Engineered for Movement"，`Movement` 套紫色渐变字）+ 副标题 + 双按钮（Explore Fabrics → /collections/all，Get a Quote → /pages/contact）；进场动画：GSAP timeline 逐行上浮（写在 section 内联 script，`defer` 后执行）；底部滚动提示箭头呼吸动画。schema settings：标题/副标题/两按钮文字与链接/背景图
- [ ] **Step 3:** `templates/index.json` 重写：sections 顺序 iw-hero（其余七段后续 Task 逐个追加）
- [ ] **Step 4:** 验收（通用流程）+ 专项：canvas 在 375 宽不卡（Performance 面板 fps ≥ 50）

### Task 3.2: 首页 ②数字带 + ③分类入口

**Files:** Create: `theme/sections/iw-stats.liquid`, `theme/sections/iw-categories.liquid`; Modify: `theme/templates/index.json`

- [ ] **Step 1: iw-stats.liquid**：`.iw-dark-section`，4 个 block（schema blocks，每 block：数字/后缀/标签，默认 170+ Fabrics、15 Categories、2 Certifications、24h Quote Reply——数字全部后台可改）；数字用 `data-iw-count` 接 iw-motion.js 滚动计数；背景加一层慢速紫色径向光晕 keyframes
- [ ] **Step 2: iw-categories.liquid**：标题区（kicker + H2"Fabric Collections"）+ 8 卡网格（schema blocks：collection 引用 + 自定义图），卡片 = 面料图 + 渐变遮罩 + 分类名 + 款数（`{{ block.settings.collection.products_count }}`）；hover：图 scale(1.08) 、遮罩加深、箭头滑入（纯 CSS transition）；≤768px 改横滑 scroll-snap；卡片 `data-iw-reveal` + `data-iw-delay` 交错入场
- [ ] **Step 3:** index.json 追加两段，配好默认 blocks
- [ ] **Step 4:** 验收（通用流程）

### Task 3.3: 首页 ④明星面料 + 产品卡片 snippet

**Files:** Create: `theme/snippets/iw-product-card.liquid`, `theme/sections/iw-featured.liquid`; Modify: `theme/templates/index.json`

- [ ] **Step 1: iw-product-card.liquid**（全站唯一产品卡，列表页复用）：参数 `product`；白卡：主图（hover 换第二张图，CSS opacity 切换）+ 标题 + 成分行（`product.metafields.custom.composition`）+ 克重/幅宽小字 + 功能标签 chips（最多 3 个，紫色 100 底）；**无价格**；整卡链接详情页
- [ ] **Step 2: iw-featured.liquid**：标题区 + 横向滚动容器（scroll-snap，桌面露 3.5 卡）+ 左右箭头按钮（原生 scrollBy，平滑）；数据源 schema 选 collection（默认 frontpage，Joe 后台把明星款加进该 collection）
- [ ] **Step 3:** index.json 追加；用 Task 2.4 的测试品或手建 4 个占位品验证
- [ ] **Step 4:** 验收（通用流程）+ 专项：卡片信息完整、无价格出现

### Task 3.4: 首页 ⑤科技预览 + ⑥认证带 + ⑦工厂预览 + ⑧CTA

**Files:** Create: `theme/sections/iw-tech-preview.liquid`, `iw-certs.liquid`, `iw-factory.liquid`, `iw-cta.liquid`; Modify: `theme/templates/index.json`

- [ ] **Step 1: iw-tech-preview.liquid**：紫 100 浅底；4 功能卡（blocks：图标 SVG 内联可选 quick-dry/stretch/uv/breathable + 标题 + 一句话），图标 hover 时 SVG 内部元素动一下（CSS，如水滴下落、箭头拉伸）；底部按钮 → /pages/technology
- [ ] **Step 2: iw-certs.liquid**：一行灰度 logo（blocks 传图），hover 恢复彩色；无图时渲染文字徽章占位（OEKO-TEX® / GRS 文本）
- [ ] **Step 3: iw-factory.liquid**：左右分栏，左大图（setting，占位用渐变）右文案 + 数据两枚 + 按钮 → /pages/about；图滚动视差（GSAP `yPercent: -10` scrub）
- [ ] **Step 4: iw-cta.liquid**：`.iw-dark-section` 居中大字 "Get a quote in 24h" + `.iw-btn` + WhatsApp 次按钮；背景复用 iw-fabric canvas（透明度调低）
- [ ] **Step 5:** index.json 补全 8 段完整顺序；整页从头滚到尾录屏自查节奏
- [ ] **Step 6:** 验收（通用流程）

### Task 3.5: 产品列表页

**Files:** Modify: `theme/sections/main-collection-product-grid.liquid`（Dawn 原件改造）, `theme/templates/collection.json`

- [ ] **Step 1:** 集合页头：分类名大字 + 描述 + 款数；网格换 `iw-product-card`（每行 4/2 响应式）；网格入场 `data-iw-reveal` 交错
- [ ] **Step 2:** 确认 Dawn facets 筛选 UI 吃到 Search & Discovery 配的 `functions`/tag 筛选；筛选控件按 iw 风格调样式（紫色 active 态）
- [ ] **Step 3:** 顶部加分类横滑 chips（15 collections 链接，当前高亮）
- [ ] **Step 4:** 验收（通用流程）+ 专项：筛选一次能命中、URL 参数变化正常

### Task 3.6: 产品详情页

**Files:** Create: `theme/snippets/iw-specs-table.liquid`; Modify: `theme/sections/main-product.liquid`, `theme/templates/product.json`

- [ ] **Step 1:** 布局：左媒体画廊（Dawn 原生，缩略图纵列）右信息列：标题、成分行、**iw-specs-table**（成分/克重/幅宽/功能/应用场景/MOQ，metafields 驱动，空值行不渲染）、功能标签 chips、"Add to Inquiry" 大按钮（`data-iw-add-inquiry` 挂 handle/title/图，JS 在阶段 4 接）、WhatsApp 直达按钮；**隐藏价格与购买按钮**（Dawn 的 price/buy-buttons block 从 product.json 移除）
- [ ] **Step 2:** 下方"Related fabrics"：复用 iw-featured 逻辑，数据源 `recommendations`（Shopify 原生推荐接口，Dawn 有现成 related-products section，改用 iw-product-card）
- [ ] **Step 3:** 验收（通用流程）+ 专项：metafields 全显示、无价格、按钮点了不报错（暂时无动作可接受）

### Task 3.7: 面料科技页（第二动效秀场）

**Files:** Create: `theme/sections/iw-tech-page.liquid`, `theme/templates/page.technology.json`; 后台建 page "Technology"（handle `technology`）

- [ ] **Step 1: iw-tech-page.liquid**：5 个全屏 panel（速干/四面弹/防晒 UPF/透气/保暖，blocks 可增删），每 panel：左演示图形 + 右文案（标题/原理一句话/相关分类链接）。演示图形全部内联 SVG + GSAP scrub 动画：速干=水滴聚散、四面弹=网格四向拉伸、防晒=射线被弧线挡、透气=气流粒子穿网、保暖=波浪蓄热渐变。ScrollTrigger `scrub: 0.5` 绑各 panel 进度
- [ ] **Step 2:** 顶部页头 + 右侧固定进度点导航（当前 panel 高亮，点击平滑跳）
- [ ] **Step 3:** `page.technology.json` 模板挂 section；后台建页面选此模板
- [ ] **Step 4:** 验收（通用流程）+ 专项：5 段 scrub 动画方向正确、手机端 panel 改上下堆叠动画降级为 reveal

### Task 3.8: 关于页 + 联系/询盘页 + 博客

**Files:** Create: `theme/sections/iw-about.liquid`, `iw-contact.liquid`, `theme/templates/page.about.json`, `page.contact.json`; Modify: `theme/sections/main-blog.liquid` 样式

- [ ] **Step 1: iw-about.liquid**：Hero 带（工厂大图+定位句）→ 数字带复用 iw-stats → 发展时间线（blocks：年份+事件，滚动逐条亮起，GSAP）→ 车间图三联（blocks）→ CTA。素材没到全用占位渐变 + 文案 settings
- [ ] **Step 2: iw-contact.liquid**：左联系信息（邮箱/WhatsApp/地址/微信二维码图 settings）右表单：`{% form 'contact' %}` 字段 name / company / country(下拉常见国家) / email / phone(WhatsApp) / 隐藏 textarea `contact[products]`（阶段 4 由询盘单填充）/ message；蜜罐：`<input name="contact[website]" class="iw-hp" tabindex="-1" autocomplete="off">`（CSS 移出视口），提交时 JS 检查有值则拦截
- [ ] **Step 3:** 两个 page 模板 + 后台建 About / Contact 页面；提交一次测试表单，确认店铺邮箱收到
- [ ] **Step 4:** 博客：main-blog / article 套 iw 卡片样式；写 3 篇英文种子文（面料知识：How to read GSM / Nylon vs Polyester for activewear / What is four-way stretch）后台发布
- [ ] **Step 5:** 验收（通用流程）

---

## 阶段 4：询盘流（D9）

### Task 4.1: 询盘单 JS

**Files:** Create: `theme/assets/iw-inquiry.js`; Modify: `theme/layout/theme.liquid`, `theme/sections/header.liquid`, `theme/sections/iw-contact.liquid`

- [ ] **Step 1: 写 iw-inquiry.js**

```js
const IW_KEY = 'iw-inquiry';
const iwList = () => JSON.parse(localStorage.getItem(IW_KEY) || '[]');
const iwSave = (l) => { localStorage.setItem(IW_KEY, JSON.stringify(l)); iwBadge(); };
const iwBadge = () => {
  document.querySelectorAll('[data-iw-inquiry-count]').forEach((el) => {
    const n = iwList().length;
    el.textContent = n; el.hidden = n === 0;
  });
};
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-iw-add-inquiry]');
  if (!btn) return;
  const item = { handle: btn.dataset.handle, title: btn.dataset.title, img: btn.dataset.img };
  const l = iwList();
  if (!l.some((i) => i.handle === item.handle)) iwSave([...l, item]);
  btn.textContent = btn.dataset.addedText || 'Added ✓';
});
document.addEventListener('click', (e) => {
  const rm = e.target.closest('[data-iw-remove-inquiry]');
  if (!rm) return;
  iwSave(iwList().filter((i) => i.handle !== rm.dataset.handle));
  rm.closest('[data-iw-inquiry-row]')?.remove();
});
window.addEventListener('DOMContentLoaded', () => {
  iwBadge();
  const box = document.querySelector('[data-iw-inquiry-render]');
  if (box) {
    box.innerHTML = iwList().map((i) => `
      <div class="iw-inquiry-row" data-iw-inquiry-row>
        <img src="${i.img}" alt="" width="64" height="64">
        <a href="/products/${i.handle}">${i.title}</a>
        <button type="button" data-iw-remove-inquiry data-handle="${i.handle}">×</button>
      </div>`).join('') || '<p>No fabrics selected yet.</p>';
  }
  const field = document.querySelector('[data-iw-products-field]');
  if (field) field.value = iwList().map((i) => `${i.title} (/products/${i.handle})`).join('\n');
  document.querySelector('form.iw-contact-form')?.addEventListener('submit', (e) => {
    if (e.target.querySelector('.iw-hp')?.value) e.preventDefault(); // 蜜罐
    if (field) field.value = iwList().map((i) => `${i.title} (/products/${i.handle})`).join('\n');
  });
});
```

- [ ] **Step 2:** theme.liquid 挂载脚本；header 加询盘图标 + `data-iw-inquiry-count` 徽标（链接 /pages/contact）；iw-contact.liquid 表单上方加 `[data-iw-inquiry-render]` 清单区、隐藏 textarea 加 `data-iw-products-field`、form 加 class `iw-contact-form`
- [ ] **Step 3:** 端到端手测：详情页加 2 款 → 徽标=2 → 联系页见清单 → 删 1 款 → 提交 → 店铺邮箱收到含产品链接的询盘
- [ ] **Step 4:** 蜜罐测试：控制台给 `.iw-hp` 赋值再提交，预期被拦截
- [ ] **Step 5: Commit** `git commit -am "feat: 询盘单全流程"`

---

## 阶段 5：大屏演示模式（D9）

### Task 5.1: iw-demo.js

**Files:** Create: `theme/assets/iw-demo.js`; Modify: `theme/layout/theme.liquid`

- [ ] **Step 1: 写 iw-demo.js**

```js
(() => {
  const PLAYLIST = ['/', '/pages/technology', '/collections/all', '/pages/about'];
  const q = new URLSearchParams(location.search);
  if (q.get('demo') === '1') sessionStorage.setItem('iw-demo', '1');
  if (q.get('demo') === '0') sessionStorage.removeItem('iw-demo');
  if (sessionStorage.getItem('iw-demo') !== '1') return;

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { sessionStorage.removeItem('iw-demo'); location.href = '/'; }
  });

  const SPEED = 0.6; // px per frame ≈ 36px/s，参展慢速
  let y = 0;
  function tick() {
    if (sessionStorage.getItem('iw-demo') !== '1') return;
    y += SPEED; scrollTo(0, y);
    const bottom = document.documentElement.scrollHeight - innerHeight;
    if (y >= bottom) {
      const i = PLAYLIST.indexOf(location.pathname);
      const next = PLAYLIST[(i + 1 + PLAYLIST.length) % PLAYLIST.length];
      setTimeout(() => { location.href = next; }, 4000); // 底部停 4s
      return;
    }
    requestAnimationFrame(tick);
  }
  setTimeout(() => requestAnimationFrame(tick), 5000); // 每页头部停 5s
})();
```

- [ ] **Step 2:** theme.liquid 挂载（defer）
- [ ] **Step 3:** 访问 `/?demo=1` 全程走完 4 页循环回首页；ESC 退出；`?demo=0` 清除
- [ ] **Step 4: Commit** `git commit -am "feat: 大屏自动演示模式"`

---

## 阶段 6：数据、三语、QA（D10-11）

### Task 6.1: 正式数据导入

- [ ] **Step 1:** 收 Joe 回传的 Excel + 图片包，抽查 5 行数据合法性（分类下拉值、图片文件名对得上）
- [ ] **Step 2:** `node --test` 全绿后跑 `node import.js <正式.xlsx> <图片夹>`，盯日志；失败行修数据重跑（幂等）
- [ ] **Step 3:** 后台抽查 10 款：图/参数/分类正确；15 个 collection 款数与 Excel 分组数一致
- [ ] **Step 4:** 首页明星 collection 挑 6-8 款加入；分类入口 8 卡换成真实面料图

### Task 6.2: 三语翻译

- [ ] **Step 1:** 中文：Translate & Adapt 自动翻译 EN→ZH 后逐页人工过（我过，重点术语：锦纶 Nylon/氨纶 Spandex/克重/幅宽）
- [ ] **Step 2:** 孟加拉语：按 Task 0.3 结论执行（T&A 自动或我产出译文手工粘贴；产品描述可保留英文，导航/按钮/表单/首页文案必须翻）
- [ ] **Step 3:** 语言切换器三语可切；bn 页面检查字体渲染（Windows/Android 各看一眼，缺字形就在 iw-base.css 给 `:lang(bn)` 配 `font-family: 'Noto Sans Bengali', sans-serif` 并本地打包该字体）
- [ ] **Step 4: Commit**（若有代码/字体变更）

### Task 6.3: QA + 性能

- [ ] **Step 1:** 全页面 × 三语 × 桌面/手机过一遍：链接、图 alt、表单、筛选、询盘、演示模式
- [ ] **Step 2:** 图片压缩：确认全站 `image_url` 带宽度参数 + `loading="lazy"`（首屏除外）；Lighthouse 桌面 Performance ≥ 85、手机 ≥ 70（Shopify 托管现实基线），LCP < 2.5s
- [ ] **Step 3:** `prefers-reduced-motion` 全站走静态降级复查
- [ ] **Step 4:** 修完 Commit

---

## 阶段 7：上线交接（D12）

### Task 7.1: 上线

- [ ] **Step 1:** `shopify theme push` 到店铺并 Publish；移除店铺密码页（需订阅生效，Joe 按 0.1 清单升基础版）
- [ ] **Step 2:** 域名：Joe 在后台买域名并设主域（我远程指导）；HTTPS 自动签发确认
- [ ] **Step 3:** 展位彩排：目标电脑开 `域名/?demo=1` 跑 20 分钟不中断；准备手机热点备网；浏览器全屏快捷键写进交接文档
- [ ] **Step 4:** 写 `docs/交接手册.md`：改产品/改文案/收询盘/换语言/演示模式用法（全中文截图版）
- [ ] **Step 5:** Commit + 记忆收工存档

---

## Self-Review 结论（已执行）

1. **Spec 覆盖：** 设计文档 §4 架构→阶段0-1；§5 七个页面→Task 3.1-3.8；§6 数据→阶段2+6.1；§7 询盘→Task 4.1+3.8；§8 动画六项→Task 3.1(Hero/波动)、1.2+3.2(数字/reveal)、3.2(分类hover)、3.7(科技scrub)、5.1(演示模式)；§9 测试→6.3+各 Task 验收；§10 待提供→0.1/2.2 已排；§11 不做→未出现。无缺口
2. **占位符扫描：** 无 TBD/TODO；"素材未到用占位"均指明了占位形态（渐变/文字徽章）且后台可换，属设计决策非占位符
3. **类型一致性：** `data-iw-*` 命名、`iw-` 前缀、CAT_MAP/FN_MAP tag 格式（`cat:`/`fn:`）、metafields namespace `custom` 全计划一致

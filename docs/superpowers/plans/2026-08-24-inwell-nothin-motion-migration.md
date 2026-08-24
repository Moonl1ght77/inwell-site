# 英维尔独立站 · noth.in 动效迁移计划（审计版）

> 产出日期：2026-08-24　·　分支：`motion-enhance`（main 不动）
> 来源审计包：`E:\00-收件箱\claude-handoff-nothin-ui-motion-audit\`（noth.in 逆向拆解 + 可跑 Vite demo）
> 本文档只做计划，**不动 site 代码**。实施在本分支上分阶段做，验收合格再合回 main。

---

## 0. 一句话

借 noth.in 的**动效技术**，不搬它的**风格**。所有改动只加「入场那一下」的动画，**你的静止排版一个像素不变**。展前只上两项小而安全的。

## 1. 铁律（约束，凌驾于一切之上）

1. **原排版绝不变**：版式、字号、间距、网格、内容顺序、留白，全部保持现在设计好的样子。动画放完，元素停在它现在就在的位置、就是的大小。改布局的东西一律不做。
2. **性质不同**：英维尔是 B 端面料询盘站；noth.in 是创意工作室的自我秀场。正因不同，只借技术，不搬那套「不安定感」艺术调性。
3. **展前稳定优先**：站已过全站 QA，距 9-2 参展 9 天。每一项都必须能一键回退（删属性即恢复）。

## 2. 现状盘点（英维尔已有 vs noth.in）

| noth.in 能力 | 英维尔现状 | 结论 |
|---|---|---|
| Lenis 平滑/惯性滚动 | 已有（`smooth.js`，lerp 0.1，桌面 only，reduced-motion/触屏/演示三重早退） | ✅ 已覆盖，不动 |
| GSAP + ScrollTrigger | 已有（`motion.js`） | ✅ 已覆盖 |
| 开场 loader | 已有（referrer 判定，直开必播） | ✅ 已覆盖 |
| Hero 主视觉动效 | 已有（流光丝带 canvas + 玩墨/视频揭示，高度定制） | ✅ 品牌化等价物，**绝不碰**（noth.in 的 Three.js 流体不引入） |
| reduced-motion 处理 | 已有（`motion.js`/`smooth.js` 早退） | ✅ 新增项一并走这个闸 |
| 文字滚动揭示 | 只有整块 `data-iw-reveal`（y+opacity，power3.out，top 86%） | 🔶 **可升级**：加逐行/逐字入场 → 见 4.1 |
| 图片揭示 | 无（图直接出现） | 🔶 **可补**：clip-path 掀开 → 见 4.2 |
| SplitText / Flip / Inertia 插件 | 包里已带（GSAP 3.15，3.13 起全免费），未用 | ✅ 零新依赖、零授权成本 |
| 非对称网格 + 视差 | 无 | ❌ 会改版式，**不搬** |
| 自定义光标 / Showreel 收束 / pin-scale 视频 / Flip 跨版位 | 无 | ⏸ 展后候选，见第 6 节 |
| Glitch 文本 / 静物躲避 / 纯黑白 | 无 | ❌ 伤 B 端品牌，**不搬** |

## 3. 术语表（本项目对这批工作的定义，防理解跑偏）

| 词 | 在本项目里的意思 |
|---|---|
| **入场动画** | 元素滚动进视口时「到位那一下」的动画。放完即停在静止排版的原位原样。 |
| **静止排版 / resting layout** | 动画全部结束后页面的样子。这次工作**保证它 = 现在的样子**。 |
| **借技术不搬风格** | 只取 noth.in 的动效手法与参数；不取它的黑白/荒诞/网格重排等视觉调性。 |
| **展前小拨** | 只上 SplitText 大标题入场 + clip-path 图片揭示两项。 |
| **行级 / 字级 split** | SplitText 把一段文字拆成「每行」或「每个字」，逐个入场。本项目大标题用字级或行级，正文不拆。 |
| **opt-in 属性** | 新加的动画靠一个新 HTML 属性（如 `data-iw-splitreveal`）触发。不加属性的元素完全不受影响；删属性即回退。 |

## 4. 展前范围（只这两项，详细做法）

两项共同点：**新加 opt-in 属性**触发，逻辑写进现有 `motion.js` 的 `initMotion()`，**天然走它开头的 reduced-motion 早退闸**（减少动态的用户、和移动端弱设备自动降级为「无动画、直接到位」，排版仍不变）。

### 4.1 SplitText 大标题入场

- **加在哪**：只给各 section 的**主标题**（约 13 个，H2/H3）。正文、卡片、网格块继续用现有整块 `data-iw-reveal`。**Hero 标题不碰**（已有 `ink-hero.js` 逐字动画，会打架）。
- **候选文件**（有大标题的 section）：`TechPreview` `TechShowcase` `TechPanel` `Featured` `Categories` `Certs` `Factory` `Cta` `HomeIntro` `AboutContent` `BlogList`（逐个挑，不是全铺）。
- **怎么做**：给这些标题加 `data-iw-splitreveal="lines"`（或 `chars`）。`initMotion()` 里 `new SplitText(el, {type})` → `gsap.from(split.lines, {yPercent:100, opacity:0, ...})`，配 ScrollTrigger。**用完 `split.revert()`**，防止残留 wrapper span 影响后续排版/复制。
- **参数**（借 noth.in `motion.textReveal`，触发点对齐英维尔现有 86% 保持全站一致）：
  - 行级：`duration 1`、`stagger 0.05`、`ease power4.out`、`start "top 86%"`
  - 字级：`duration 0.9`、`stagger 0.03`、`ease power4.out`（仅超大标题用，字多的别用字级）
- **为什么不伤排版**：`yPercent:100→0`、`opacity:0→1`，终态就是原位原样；`revert()` 后 DOM 复原。
- **验收**：标题滚入时逐行/逐字滑入；静止后与改动前**逐像素一致**（截图 diff）；reduced-motion 下直接显示、无动画；键盘/复制文本正常。

### 4.2 clip-path 图片揭示

- **加在哪**：**产品卡图** + **明星面料/科技展示图**。工厂照、分类小图、认证 logo、图标**不加**。
- **候选文件**：`ProductCard.astro`、`Featured`、`TechShowcase` / `TechPanel` / `TechPreview` 里的大图。
- **怎么做**：给这些 `<img>`（或其图框）加 `data-iw-clip`。`initMotion()` 里 `gsap.from(el, {clipPath: "inset(0 0 100% 0)" → "inset(0 0 0% 0)"})`，配 ScrollTrigger。方向可循环（上/下/左）制造错落，但**图框本身不动、图不缩放不位移**。
- **参数**（借 noth.in `motion.works.imageReveal`）：`duration 1`、`ease power4.inOut`、`start "top 88%"`。
- **为什么不伤排版**：clip-path 只裁「可见区域」，图元素的盒模型/尺寸/位置全程不变。终态 `inset(0)` = 整图全露。
- **验收**：图滚入时像被掀开；静止后与改动前一致；reduced-motion 下直接全露；懒加载（现有 `loading=lazy`）不冲突。

## 5. 明确不搬（anti-scope，会改版式或伤品牌）

| 不搬 | 理由 |
|---|---|
| 非对称 12/6 栏网格重排 + 卡片视差偏移 | **改静止排版**，违反铁律。 |
| 纯黑白换色 | 英维尔是白+紫 #7C3AED 实验室调，换色 = 换品牌。 |
| Glitch 乱码文本 | 「不安定感」艺术调，B 端面料科技站显得不专业。 |
| 静物鼠标躲避 | 同上，荒诞超现实，不符品牌。 |
| Three.js WebGL 流体遮罩 | 英维尔 Hero 的流光丝带 canvas 就是品牌化等价物；引入 three.js 只增包重、无收益。 |

## 6. 展后候选（本次只登记，不做；展后 Joe 再定）

这些是「动效增强、不改静止排版」的第二层技术，风险/工作量比展前两项大，留到展后：

- **自定义光标**（跟随插值、Explore 圆标）——taste 决定，B 端未必要。
- **Showreel 收束**（全屏媒体滚动缩成小窗）——需要有一段「主视频/主图」适配。
- **pin-scale 视频段**（视频滚动固定并缩放）——英维尔有面料视频位时可考虑。
- **Flip 跨版位标题**——需要重新编排两组版位，接近改版式，谨慎。
- **下一项目滚动推进**——更适合有「项目详情页序列」的站。

## 7. 实施纪律（到实施阶段执行）

1. **先做分支**：本 `motion-enhance` 分支上做，main 全程不动，验收合格再合。
2. **分阶段提交**：4.1 一个提交、4.2 一个提交，各自能独立回退。
3. **每阶段三查**：`npm run build` 过 → 浏览器控制台无报错 → **桌面端 + 移动端分别测**。
4. **回归三项**：reduced-motion（动画全关、排版不变）、键盘可达/文本可复制、触屏无 hover 依赖。
5. **排版守卫**：改动前后对关键页做**截图 diff**，静止态必须逐像素一致。

## 8. 风险与回退

- **风险**：站已 QA、距展 9 天、商家素材未全到（真实产品图/数量未定），大范围回测窗口有限。
- **控制**：两项都是 opt-in 属性，**删属性 = 秒回退**；SplitText 用 `revert()` 防 DOM 残留；触发逻辑集中在 `motion.js` 一处。
- **底线**：任一项在真机上表现不稳，展前直接不加该属性，站回到当前已 QA 状态，零损失。

## 9. 验收清单（实施后逐条打勾）

- [ ] `npm run build` 通过，无新增控制台报错
- [ ] 桌面端：大标题逐行/字入场、产品/面料图掀开揭示，观感顺
- [ ] 移动端：同样生效且不卡；无 hover 依赖
- [ ] reduced-motion：动画全关，页面直接到位，**排版与现状一致**
- [ ] 截图 diff：关键页静止态与改动前逐像素一致
- [ ] 键盘可达、文本可选可复制（SplitText 已 revert）
- [ ] 演示模式（`demo.js`）与 Lenis 早退逻辑未被破坏
- [ ] 合回 main 前，本分支 rebase/merge 无冲突

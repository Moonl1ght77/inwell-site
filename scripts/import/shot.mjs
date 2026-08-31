// 截某个 section：先点掉开场 loader（站上每次直开必播），再滚到目标等懒加载+入场动画
import { chromium } from 'playwright';
const [url, selector, out, w = '1440', h = '900'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: +h } });
await p.goto(url, { waitUntil: 'networkidle' });
// 点左上角空白处关掉开场 loader：点屏幕中间在列表类页面会正好点中卡片，直接跳走
 await p.mouse.click(5, 5);
await p.waitForTimeout(1800);
await p.locator(selector).first().scrollIntoViewIfNeeded();
await p.waitForTimeout(2500);
await p.screenshot({ path: out });
await b.close();
console.log('已截', out);

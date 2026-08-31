// 线上冒烟：真浏览器跑一遍全站，收控制台报错、失败请求、图片没加载出来的。
// 跑法：node smoke.mjs [站点根地址]
import { chromium } from 'playwright';

const BASE = (process.argv[2] || 'https://inwelltex.com').replace(/\/$/, '');

// 每种语言都走一遍主要路由 + 一个面料详情页
const ROUTES = [];
for (const prefix of ['', '/zh', '/bn']) {
  ROUTES.push(`${prefix}/`, `${prefix}/fabrics/`, `${prefix}/technology/`, `${prefix}/about/`,
    `${prefix}/blog/`, `${prefix}/blog/how-to-read-gsm/`, `${prefix}/contact/`, `${prefix}/fabrics/waj0031/`);
}
ROUTES.push('/no-such-page-404-check/');

const problems = [];
const browser = await chromium.launch();

for (const route of ROUTES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const consoleErrors = [];
  const failedReqs = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 120)));
  page.on('requestfailed', (r) => failedReqs.push(`${r.url().slice(-60)} ${r.failure()?.errorText}`));
  page.on('response', (r) => {
    if (r.status() >= 400 && !route.includes('404-check')) failedReqs.push(`${r.status()} ${r.url().slice(-60)}`);
  });

  const resp = await page.goto(BASE + route, { waitUntil: 'networkidle' });
  const status = resp?.status();
  const expect404 = route.includes('404-check');
  if (expect404 ? status !== 404 : status !== 200) problems.push([route, `HTTP ${status}`]);

  // 点掉开场 loader，滚到底把懒加载全触发
  await page.mouse.click(720, 450);
  await page.waitForTimeout(600);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
  });
  await page.waitForTimeout(1200);

  // 有没有加载失败的图
  const brokenImgs = await page.evaluate(() =>
    [...document.images].filter((i) => i.currentSrc && !i.complete).length +
    [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length
  );
  if (brokenImgs) problems.push([route, `${brokenImgs} 张图没加载出来`]);
  if (consoleErrors.length) problems.push([route, '控制台报错: ' + consoleErrors.slice(0, 2).join(' | ')]);
  if (failedReqs.length) problems.push([route, '请求失败: ' + [...new Set(failedReqs)].slice(0, 2).join(' | ')]);

  await page.close();
  process.stdout.write(problems.some((p) => p[0] === route) ? '✗' : '.');
}
await browser.close();

console.log(`\n\n跑了 ${ROUTES.length} 个路由`);
if (!problems.length) console.log('全过：无 4xx/5xx、无控制台报错、无失败请求、无坏图');
else {
  console.log(`${problems.length} 处问题：`);
  for (const [route, detail] of problems) console.log(`  ${route.padEnd(32)} ${detail}`);
  process.exitCode = 1;
}

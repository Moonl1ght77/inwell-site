import { chromium } from 'playwright';
const B = 'https://inwelltex.com';
const stamp = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();

// 先加两款进询盘清单，把 products 字段也一起验了
for (const h of ['waj0031', 'wan0021']) {
  await p.goto(`${B}/fabrics/${h}/`, { waitUntil: 'networkidle' });
  await p.mouse.click(720, 450); await p.waitForTimeout(400);
  await p.locator('[data-iw-add-inquiry]').first().click();
  await p.waitForTimeout(300);
}

await p.goto(B + '/contact/', { waitUntil: 'networkidle' });
await p.mouse.click(720, 450); await p.waitForTimeout(1000);

const f = p.locator('[data-iw-inquiry-form]');
await f.locator('[name=name]').fill('【测试】网站链路测试，请勿回复');
await f.locator('[name=company]').fill('InWELL 网站测试 / website test');
await f.locator('[name=email]').fill('test@example.com');
await f.locator('[name=phone]').fill('+86 000 0000 0000');
await f.locator('[name=country]').selectOption('China');
await f.locator('[name=message]').fill(
  `这是一封网站询盘功能的测试邮件，不是真实客户询盘，请勿回复、勿跟进。\n` +
  `目的：确认展会前询盘表单能把邮件送到这个邮箱。收到后请告知 Joe 一声即可。\n` +
  `发送时间：${stamp}\n\n` +
  `This is an automated TEST of the website inquiry form. Not a real customer. Please ignore.`
);

const before = Date.now();
await f.locator('button[type=submit]').first().click();
await p.waitForTimeout(6000);

const result = await p.evaluate(() => {
  const f = document.querySelector('[data-iw-inquiry-form]');
  const msg = f?.parentElement?.innerText || '';
  return { text: msg.replace(/\s+/g, ' ').slice(-220), listLeft: document.querySelectorAll('[data-iw-inquiry-row]').length };
});
console.log('提交耗时约', ((Date.now() - before) / 1000).toFixed(1) + 's');
console.log('页面反馈:', result.text);
console.log('提交后清单剩余行数:', result.listLeft, '（成功会清空）');
await br.close();

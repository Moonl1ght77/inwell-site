// InWELL 询盘邮件接口 —— 原生 node:http，零框架。
// POST /api/inquiry：蜜罐拦截 → 限流 → 校验 → 落日志（先落盘再发信，邮件丢了日志还在）→ nodemailer 发信。
import 'dotenv/config';
import { createServer } from 'node:http';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_PATH = path.join(__dirname, 'inquiries.log');

const MAX_BODY_BYTES = 64 * 1024;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
// 40（原 5）——展馆/办公室常见的共享出口 IP 场景下，5 次/10 分钟太容易被多个访客一起误杀。
export const RATE_LIMIT_MAX = 40;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const rateLimitMap = new Map();

// ---- 纯逻辑，index.test.js 直接导入测试；SMTP 发送不在这里，不测 ----

export function validate(fields) {
  const name = (fields.name || '').trim();
  const email = (fields.email || '').trim();
  if (!name) return { ok: false, error: 'name_required' };
  if (!email || !EMAIL_RE.test(email)) return { ok: false, error: 'invalid_email' };
  return { ok: true };
}

// 每 IP 每 10 分钟最多 RATE_LIMIT_MAX 次；过窗口自动重置。
// 会 mutate map（记一次命中），调用一次即算一次请求。
// 顺手清理过期条目，防止 map 常驻进程里无界增长（每个不同 IP 一条记录）。
export function isRateLimited(map, ip, now = Date.now()) {
  for (const [key, rec] of map) {
    if (now - rec.start > RATE_LIMIT_WINDOW_MS) map.delete(key);
  }
  const rec = map.get(ip);
  if (!rec || now - rec.start > RATE_LIMIT_WINDOW_MS) {
    map.set(ip, { start: now, count: 1 });
    return false;
  }
  rec.count += 1;
  return rec.count > RATE_LIMIT_MAX;
}

// ---- 以下是 I/O 部分，不单测 ----

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) return xff.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function readBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('payload_too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// 写盘失败（磁盘满/权限问题）不该拖垮发信——只记一条错误日志，照常往下走。
function logInquiry(ip, fields) {
  try {
    const line = JSON.stringify({ time: new Date().toISOString(), ip, fields });
    appendFileSync(LOG_PATH, line + '\n');
  } catch (err) {
    console.error('[inquiry] log write failed:', err.message);
  }
}

async function sendInquiryMail(fields) {
  const port = Number(process.env.SMTP_PORT) || 465;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  const subject = `[InWELL 询盘] ${fields.name || ''} - ${fields.company || ''}`;
  const text = Object.entries(fields)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  await transporter.sendMail({
    from: process.env.SMTP_USER,
    to: process.env.MAIL_TO,
    replyTo: fields.email,
    subject,
    text,
  });
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(body));
}

async function handleInquiry(req, res) {
  const ip = getClientIp(req);
  if (isRateLimited(rateLimitMap, ip, Date.now())) {
    sendJson(res, 429, { ok: false, error: 'rate_limited' });
    return;
  }

  let bodyStr;
  try {
    bodyStr = await readBody(req, MAX_BODY_BYTES);
  } catch {
    sendJson(res, 413, { ok: false, error: 'payload_too_large' });
    return;
  }

  const fields = Object.fromEntries(new URLSearchParams(bodyStr));

  // 蜜罐命中：假装成功，不发信、不落日志——不给垃圾机器人任何区别信号。
  if ((fields.website || '').trim()) {
    sendJson(res, 200, { ok: true });
    return;
  }

  const result = validate(fields);
  if (!result.ok) {
    sendJson(res, 400, { ok: false, error: result.error });
    return;
  }

  // 先落盘再发信：SMTP 挂了/超时，询盘记录依然在。
  logInquiry(ip, fields);

  try {
    await sendInquiryMail(fields);
    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('[inquiry] send mail failed:', err.message);
    sendJson(res, 500, { ok: false, error: 'mail_send_failed' });
  }
}

const server = createServer((req, res) => {
  const pathname = (req.url || '').split('?')[0];

  if (pathname === '/api/inquiry' && req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (pathname === '/api/inquiry' && req.method === 'POST') {
    handleInquiry(req, res).catch((err) => {
      console.error('[inquiry] unexpected error:', err);
      sendJson(res, 500, { ok: false, error: 'internal_error' });
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, error: 'not_found' }));
});

const PORT = process.env.PORT || 8787;

// 仅当直接 `node index.js` 运行才监听端口；被 index.test.js import 时不启动服务。
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  server.listen(PORT, () => console.log(`[inquiry] listening on :${PORT}`));
}

export default server;

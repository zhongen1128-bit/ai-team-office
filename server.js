'use strict';
// AI 团队 3D 办公室 - 后端（无第三方依赖）
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = parseInt(process.env.PORT || '8788', 10);
// 设置了 PORT（云平台）时监听 0.0.0.0；本机默认只监听 127.0.0.1
const HOST = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const BOTS_FILE = path.join(DATA, 'bots.json');
const STATE_FILE = path.join(DATA, 'state.json');
const SECRETS_FILE = process.env.OFFICE_SECRETS || '/home/box/ai-office-secrets/tokens.json';

const STATES = { WORKING: '工作中', THINKING: '思考中', BROWSING: '浏览网页', HELP: '需要帮助', IDLE: '空闲', DONE: '已完成' };
const ALIASES = {};
for (const [k, v] of Object.entries(STATES)) { ALIASES[k] = k; ALIASES[v] = k; }
Object.assign(ALIASES, { '工作': 'WORKING', '思考': 'THINKING', '浏览': 'BROWSING', '求助': 'HELP', '帮助': 'HELP', '完成': 'DONE', '休息': 'IDLE', '待命': 'IDLE', 'BUSY': 'WORKING', 'BROWSE': 'BROWSING', 'THINK': 'THINKING', 'WORK': 'WORKING' });

// ---------- 数据 ----------
const bots = JSON.parse(fs.readFileSync(BOTS_FILE, 'utf8')).bots;
const botIds = new Set(bots.map(b => b.id));
// 启动时若没有 state.json（例如 Render 免费版磁盘是临时的），用干净的默认状态初始化
function defaultEntry(id) {
  const now = new Date().toISOString();
  return id === 'GROK' ? { state: 'DONE', note: '办公室上线', updatedAt: now } : { state: 'IDLE', note: '待命', updatedAt: now };
}
let state = {};
let seeded = false;
try { state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { state = {}; seeded = true; }
for (const b of bots) if (!state[b.id] || !STATES[state[b.id].state]) { state[b.id] = defaultEntry(b.id); seeded = true; }

let writing = Promise.resolve();
function saveState() {
  const snapshot = JSON.stringify(state, null, 2);
  writing = writing.then(async () => {
    const tmp = STATE_FILE + '.' + process.pid + '.' + Date.now() + '.tmp';
    await fs.promises.writeFile(tmp, snapshot, { mode: 0o640 });
    await fs.promises.rename(tmp, STATE_FILE);
  }).catch(e => console.error('state save failed:', e.message));
  return writing;
}

// ---------- 密钥（只在内存中保存哈希） ----------
let tokenTable = []; // {hash:Buffer, bot:string|null(admin)}
function sha(s) { return crypto.createHash('sha256').update(String(s), 'utf8').digest(); }
// 两种模式：
// 1) 云端：环境变量 OFFICE_TOKEN_HASHES = {"GROK":"<sha256hex>",...,"ADMIN":"<sha256hex>"}（只存哈希，不存密钥）
// 2) 本机：读取网站目录之外的密钥文件 SECRETS_FILE
function loadSecrets() {
  const t = [];
  if (process.env.OFFICE_TOKEN_HASHES) {
    const raw = JSON.parse(process.env.OFFICE_TOKEN_HASHES);
    for (const [id, hex] of Object.entries(raw)) {
      if (typeof hex !== 'string' || !/^[0-9a-f]{64}$/i.test(hex)) continue;
      const key = id.toUpperCase();
      if (key === 'ADMIN') t.push({ hash: Buffer.from(hex, 'hex'), bot: null });
      else if (botIds.has(key)) t.push({ hash: Buffer.from(hex, 'hex'), bot: key });
    }
    tokenTable = t;
    console.log('token hashes loaded from env: ' + t.length + ' entries');
    return;
  }
  const raw = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'));
  if (raw.admin) t.push({ hash: sha(raw.admin), bot: null });
  for (const [id, tok] of Object.entries(raw.bots || {})) if (botIds.has(id) && tok) t.push({ hash: sha(tok), bot: id });
  tokenTable = t;
  console.log('secrets loaded from file: ' + t.length + ' entries');
}
try { loadSecrets(); } catch (e) { console.error('no tokens loaded (reporting disabled): ' + e.message); }
if (seeded) saveState();
process.on('SIGHUP', () => { try { loadSecrets(); } catch (e) { console.error('reload failed'); } });
function authenticate(token) {
  const h = sha(token || '');
  let found = undefined;
  for (const e of tokenTable) { // 遍历全部条目，恒定时间比较
    if (crypto.timingSafeEqual(h, e.hash) && found === undefined) found = e;
  }
  return found;
}

// ---------- 限流 ----------
function limiter(limit, windowMs) {
  const m = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of m) if (now - v.start > windowMs) m.delete(k); }, windowMs).unref();
  return key => {
    const now = Date.now();
    let v = m.get(key);
    if (!v || now - v.start > windowMs) { v = { start: now, count: 0 }; m.set(key, v); }
    v.count++;
    return v.count <= limit;
  };
}
const readLimit = limiter(60, 60000);     // 每 IP 每分钟 60 次 API 读取
const staticLimit = limiter(300, 60000);  // 静态文件
const reportLimit = limiter(20, 60000);   // 每个密钥每分钟 20 次上报
const authFailLimit = limiter(20, 60000); // 每 IP 每分钟 20 次失败鉴权

function clientIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  if (cf) return String(cf).trim();
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

// ---------- 内容清理 ----------
function sanitizeNote(input) {
  let s = typeof input === 'string' ? input : '';
  s = s.normalize('NFKC');
  s = s.replace(/<[^>]*>/g, ' ').replace(/[<>]/g, ' ');
  s = s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ');
  s = s.replace(/\b(?:https?|ftp|file|javascript|data):\S*/gi, ' ');
  s = s.replace(/\bwww\.\S+/gi, ' ');
  s = s.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, ' ');
  s = s.replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:com|cn|net|org|io|ai|co|me|app|dev|xyz|top|info|biz|tv|cc|ly|gg|so|us|uk|hk|tw|jp)\b\S*/gi, ' ');
  // 金额：货币符号/单位 + 数字
  s = s.replace(/(?:[¥$€£₹₩]|US\$|HK\$|RMB|CNY|USD|EUR|HKD|GBP|JPY|BTC|USDT)\s*[\d][\d,.\s]*(?:万|千|百|k|K|m|M|亿)?/gi, ' ');
  s = s.replace(/[\d][\d,.]*\s*(?:万|千|百|亿)?\s*(?:元|块钱|块|美元|美金|人民币|港币|欧元|日元|英镑|刀|USD|RMB|CNY|EUR|HKD|GBP|JPY|BTC|USDT)/gi, ' ');
  s = s.replace(/(?:[一二三四五六七八九十百千万亿两]+)\s*(?:元|块钱|美元|美金|人民币)/g, ' ');
  // 电话号码与长数字串
  s = s.replace(/\+?\d[\d\s()\-]{6,}\d/g, ' ');
  s = s.replace(/\d{5,}/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  if (chars.length > 60) s = chars.slice(0, 60).join('');
  return s;
}

// ---------- BTC 行情 ----------
let btcCache = null, btcFetching = null;
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'ai-office/1.0', Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const BTC_SOURCES = [
  async () => { const j = await getJson('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true'); return { price: +j.bitcoin.usd, change24h: +j.bitcoin.usd_24h_change, source: 'CoinGecko' }; },
  async () => { const j = await getJson('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT'); return { price: +j.lastPrice, change24h: +j.priceChangePercent, source: 'Binance' }; },
  async () => { const j = await getJson('https://api.exchange.coinbase.com/products/BTC-USD/stats'); const last = +j.last, open = +j.open; return { price: last, change24h: (last - open) / open * 100, source: 'Coinbase' }; },
  async () => { const j = await getJson('https://api.kraken.com/0/public/Ticker?pair=XBTUSD'); const t = Object.values(j.result)[0]; const last = +t.c[0], open = +t.o; return { price: last, change24h: (last - open) / open * 100, source: 'Kraken' }; },
];
async function refreshBtc() {
  for (const src of BTC_SOURCES) {
    try {
      const d = await src();
      if (isFinite(d.price) && d.price > 0 && isFinite(d.change24h)) { btcCache = { ...d, price: Math.round(d.price * 100) / 100, change24h: Math.round(d.change24h * 100) / 100, updatedAt: new Date().toISOString(), fetchedAt: Date.now() }; return; }
    } catch (e) { /* 尝试下一个来源 */ }
  }
}
async function getBtc() {
  if (!btcCache || Date.now() - btcCache.fetchedAt > 45000) {
    if (!btcFetching) btcFetching = refreshBtc().finally(() => { btcFetching = null; });
    if (!btcCache) await btcFetching;
  }
  if (!btcCache) return null;
  const { fetchedAt, ...pub } = btcCache;
  return { ...pub, stale: Date.now() - fetchedAt > 180000 };
}

// ---------- HTTP ----------
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
function secHeaders(res) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
}
function sendJson(res, code, obj, extra) {
  const body = JSON.stringify(obj);
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extra || {}));
  res.end(body);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return sendJson(res, 400, { error: 'bad path' }); }
  if (rel.includes('\0') || rel.split('/').some(p => p.startsWith('.'))) return sendJson(res, 404, { error: 'not found' });
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(PUB, rel));
  if (!file.startsWith(PUB + path.sep)) return sendJson(res, 404, { error: 'not found' });
  const ext = path.extname(file).toLowerCase();
  if (!MIME[ext]) return sendJson(res, 404, { error: 'not found' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return sendJson(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[ext], 'Content-Length': st.size, 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    const cl = parseInt(req.headers['content-length'] || '0', 10);
    if (cl > limit) { req.resume(); return reject(Object.assign(new Error('too large'), { code: 413 })); }
    let over = false;
    req.on('data', c => { if (over) return; size += c.length; if (size > limit) { over = true; req.resume(); reject(Object.assign(new Error('too large'), { code: 413 })); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function publicState() {
  return bots.map(b => ({ id: b.id, name: b.name, role: b.role, color: b.color, state: state[b.id].state, note: state[b.id].note || '', updatedAt: state[b.id].updatedAt }));
}

async function handleReport(req, res, ip) {
  const auth = String(req.headers['authorization'] || '');
  const m = /^Bearer\s+(\S{16,200})$/.exec(auth);
  const who = m ? authenticate(m[1]) : undefined;
  if (!who) {
    if (!authFailLimit(ip)) return sendJson(res, 429, { error: '请求过于频繁' }, { 'Retry-After': '60' });
    return sendJson(res, 401, { error: '未授权' });
  }
  if (!reportLimit(who.bot || '__admin__')) return sendJson(res, 429, { error: '上报过于频繁，每分钟最多 20 次' }, { 'Retry-After': '60' });
  if (!/application\/json/i.test(String(req.headers['content-type'] || ''))) return sendJson(res, 415, { error: '需要 application/json' });
  let body;
  try { body = JSON.parse(await readBody(req, 2048)); } catch (e) { return sendJson(res, e.code === 413 ? 413 : 400, { error: e.code === 413 ? '内容过大' : 'JSON 格式错误' }); }
  if (!body || typeof body !== 'object') return sendJson(res, 400, { error: 'JSON 格式错误' });
  const bot = String(body.bot || '').trim().toUpperCase();
  if (!botIds.has(bot)) return sendJson(res, 400, { error: '未知 bot' });
  if (who.bot !== null && who.bot !== bot) return sendJson(res, 403, { error: '该密钥只能为自己的 bot 上报' });
  const rawState = String(body.state || '').trim();
  const st = ALIASES[rawState.toUpperCase()] || ALIASES[rawState];
  if (!st) return sendJson(res, 400, { error: '状态无效', allowed: Object.keys(STATES) });
  const note = sanitizeNote(body.note);
  state[bot] = { state: st, note, updatedAt: new Date().toISOString() };
  await saveState();
  return sendJson(res, 200, { ok: true, bot, state: st, label: STATES[st], note });
}

const server = http.createServer(async (req, res) => {
  let status = 0;
  const origWriteHead = res.writeHead;
  res.writeHead = function (code, ...rest) { status = code; return origWriteHead.call(this, code, ...rest); };
  res.on('finish', () => { if (process.env.ACCESS_LOG === '1') console.log(new Date().toISOString() + ' ' + req.method + ' ' + (req.url || '').split('?')[0].slice(0, 80) + ' ' + status); });
  try {
    secHeaders(res);
    const ip = clientIp(req);
    const url = new URL(req.url || '/', 'http://localhost');
    const p = url.pathname;
    if (p.startsWith('/api/')) {
      if (p === '/api/report') {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'POST' });
        return await handleReport(req, res, ip);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'GET' });
      if (!readLimit(ip)) return sendJson(res, 429, { error: '请求过于频繁' }, { 'Retry-After': '30' });
      if (p === '/api/state') return sendJson(res, 200, { bots: publicState(), states: STATES, serverTime: new Date().toISOString() });
      if (p === '/api/btc') { const b = await getBtc(); return b ? sendJson(res, 200, b) : sendJson(res, 503, { error: '行情暂不可用' }); }
      if (p === '/api/health') return sendJson(res, 200, { ok: true });
      return sendJson(res, 404, { error: 'not found' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'method not allowed' });
    if (!staticLimit(ip)) return sendJson(res, 429, { error: '请求过于频繁' });
    return serveStatic(req, res, p);
  } catch (e) {
    console.error('error:', e.message);
    if (!res.headersSent) sendJson(res, 500, { error: 'server error' }); else res.end();
  }
});
server.headersTimeout = 10000;
server.requestTimeout = 15000;
server.listen(PORT, HOST, () => { console.log('AI office listening on http://' + HOST + ':' + PORT); refreshBtc(); });

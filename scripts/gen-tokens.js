#!/usr/bin/env node
// 生成每个 bot 的上报密钥（已存在则只补缺失项），保存到网站目录之外，权限 600
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = process.env.OFFICE_SECRETS || '/home/box/ai-office-secrets/tokens.json';
const bots = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'bots.json'), 'utf8')).bots;
fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 });
fs.chmodSync(path.dirname(FILE), 0o700);
let cur = { admin: null, bots: {} };
try { cur = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const rotate = process.argv.includes('--rotate');
const tok = () => crypto.randomBytes(32).toString('base64url');
if (!cur.admin || rotate) cur.admin = tok();
cur.bots = cur.bots || {};
for (const b of bots) if (!cur.bots[b.id] || rotate) cur.bots[b.id] = tok();
const tmp = FILE + '.tmp';
fs.writeFileSync(tmp, JSON.stringify(cur, null, 2), { mode: 0o600 });
fs.renameSync(tmp, FILE);
fs.chmodSync(FILE, 0o600);
console.log('tokens ready for ' + Object.keys(cur.bots).length + ' bots + admin at ' + FILE + (rotate ? ' (rotated)' : ''));

import * as THREE from '/vendor/three.module.min.js';
import { OrbitControls } from '/vendor/OrbitControls.js';

// ---------------- 常量 ----------------
const STATE_META = {
  WORKING:  { label: '工作中',   icon: '💻', color: '#3b82f6' },
  THINKING: { label: '思考中',   icon: '🤔', color: '#a855f7' },
  BROWSING: { label: '浏览网页', icon: '🌐', color: '#06b6d4' },
  HELP:     { label: '需要帮助', icon: '❗', color: '#ef4444' },
  IDLE:     { label: '空闲',     icon: '☕', color: '#94a3b8' },
  DONE:     { label: '已完成',   icon: '✅', color: '#22c55e' },
};
const STATE_KEYS = Object.keys(STATE_META);
const isMobile = matchMedia('(max-width: 768px), (pointer: coarse)').matches;
const CORRIDOR_Z = 8.3;
const FONT = '-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';

// ---------------- 渲染器 ----------------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !isMobile;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(isMobile ? 58 : 48, window.innerWidth / window.innerHeight, 0.1, 300);
const HOME_CAM = isMobile ? new THREE.Vector3(-4.5, 64, 30) : new THREE.Vector3(4.5, 29, 34);
const HOME_TARGET = isMobile ? new THREE.Vector3(-4.5, 0, 2.5) : new THREE.Vector3(4.5, 0, 2);
camera.position.copy(HOME_CAM);
const controls = new OrbitControls(camera, canvas);
controls.target.copy(HOME_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.38;
controls.minDistance = 6;
controls.maxDistance = 75;
controls.update();

// ---------------- 灯光 ----------------
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7f70, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-18, 30, 16);
sun.castShadow = !isMobile;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 90 });
sun.shadow.bias = -0.0005;
scene.add(sun);
const lamps = [];
function addLamp(x, y, z, color, dist) {
  const l = new THREE.PointLight(color, 0, dist || 14, 1.6);
  l.position.set(x, y, z);
  scene.add(l); lamps.push(l);
}
addLamp(-13, 3.2, -8, 0xffd59a); addLamp(13, 3.2, -8, 0xbfdcff);
addLamp(0, 3.6, 2.5, 0xfff1d6, 22); addLamp(-12.5, 3, 12, 0xffc27a); addLamp(12.5, 3, 12, 0xffb36b);

// ---------------- 工具 ----------------
const matCache = new Map();
function mat(color, opts) {
  const key = color + JSON.stringify(opts || {});
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.05, flatShading: true }, opts || {})));
  return matCache.get(key);
}
function box(w, h, d, color, x, y, z, parent, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color instanceof THREE.Material ? color : mat(color, opts));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || scene).add(m); return m;
}
function cyl(rt, rb, h, seg, color, x, y, z, parent, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color instanceof THREE.Material ? color : mat(color, opts));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || scene).add(m); return m;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function textSprite(text, { size = 48, color = '#0f172a', bg = 'rgba(255,255,255,0.9)', border = null, scale = 1, pad = 18 } = {}) {
  const c = document.createElement('canvas'); const ctx = c.getContext('2d');
  ctx.font = '700 ' + size + 'px ' + FONT;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2, h = size + pad * 1.4;
  c.width = w; c.height = h;
  ctx.font = '700 ' + size + 'px ' + FONT;
  if (bg) { ctx.fillStyle = bg; roundRect(ctx, 2, 2, w - 4, h - 4, h / 3); ctx.fill(); }
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 4; roundRect(ctx, 2, 2, w - 4, h - 4, h / 3); ctx.stroke(); }
  ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const k = 0.012 * scale; sp.scale.set(w * k, h * k, 1);
  return sp;
}
function plantAt(x, z, s = 1) {
  const g = new THREE.Group();
  cyl(0.28 * s, 0.22 * s, 0.45 * s, 8, '#b45309', 0, 0.22 * s, 0, g);
  const leaf = mat('#16a34a');
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32 * s, 0), leaf);
    m.position.set((i - 1) * 0.16 * s, (0.7 + i % 2 * 0.25) * s, (i % 2 - 0.5) * 0.15 * s); m.castShadow = true; g.add(m);
  }
  g.position.set(x, 0, z); scene.add(g); return g;
}

// ---------------- 地面与区域 ----------------
const FLOOR_W = 40, FLOOR_D = 30;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, FLOOR_D), mat('#e7e1d6', { flatShading: false }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 1.5); floor.receiveShadow = true; scene.add(floor);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), mat('#9bbf84', { flatShading: false }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);
function rug(x, z, w, d, color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color, { flatShading: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, z); m.receiveShadow = true; scene.add(m); return m;
}
rug(-13, -8, 9.6, 7.6, '#d6c3a5');   // 总管室
rug(13, -8, 9.6, 7.6, '#c9d7e8');    // 会议室
rug(0, 2.2, 21.5, 10.5, '#dfe6ee');  // 开放工位
rug(-12.5, 12.3, 10.5, 5.8, '#e9d5c4'); // 休息区
rug(12.5, 12.3, 10.5, 5.8, '#efe3cf');  // 茶水间
rug(0, -8, 9, 7.6, '#e3ddd0');       // 大厅

// 外墙（低矮，方便俯视）
const wallMat = mat('#f8fafc');
const WALL_H = 1.4;
box(FLOOR_W, WALL_H * 2.2, 0.3, wallMat, 0, WALL_H * 1.1, -13.5);          // 后墙更高
box(0.3, WALL_H, FLOOR_D, wallMat, -FLOOR_W / 2, WALL_H / 2, 1.5);
box(0.3, WALL_H, FLOOR_D, wallMat, FLOOR_W / 2, WALL_H / 2, 1.5);
// 玻璃隔断
const glass = new THREE.MeshStandardMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.2, depthWrite: false });
const frameMat = mat('#64748b');
function glassWall(x, z, len, alongX, h = 2.4) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.08, h, alongX ? 0.08 : len), glass);
  g.position.set(x, h / 2, z); scene.add(g);
  box(alongX ? len : 0.12, 0.08, alongX ? 0.12 : len, frameMat, x, h, z);
}
// 总管室 x -18..-8, z -13.3..-4 ；门在前墙 x -11.5..-9.5
glassWall(-8, -8.7, 9.3, false);
glassWall(-14.85, -4, 6.3, true); glassWall(-8.75, -4, 1.5, true);
// 会议室 x 8..18
glassWall(8, -8.7, 9.3, false);
glassWall(14.85, -4, 6.3, true); glassWall(8.75, -4, 1.5, true);

// 区域标签
function zoneLabel(text, x, y, z) { const s = textSprite(text, { size: 44, bg: 'rgba(15,23,42,0.78)', color: '#fff', scale: 1.15 }); s.position.set(x, y, z); scene.add(s); return s; }
zoneLabel('👑 总管室', -13, 3.4, -11.5);
zoneLabel('📊 会议室', 13, 5.2, -11.6);
zoneLabel('💼 开放工位', 0, 3.2, -3.3);
zoneLabel('🛋️ 休息区', -12.5, 3, 15.6);
zoneLabel('☕ 茶水间', 12.5, 3, 15.6);

// 后墙大招牌
{
  const s = textSprite('AI 团队办公室', { size: 64, bg: 'rgba(245,158,11,0.95)', color: '#111', scale: 1.4 });
  s.position.set(0, 3.6, -13.2); scene.add(s);
  plantAt(-5.5, -12, 1.4); plantAt(5.5, -12, 1.4);
  // 大厅接待台
  box(3.6, 1, 1, '#475569', 0, 0.5, -9.5); box(3.8, 0.08, 1.2, '#f1f5f9', 0, 1.02, -9.5);
}

// ---------------- 家具 ----------------
function chair(x, z, color, rot = 0) {
  const g = new THREE.Group();
  box(0.6, 0.08, 0.6, color, 0, 0.45, 0, g);
  box(0.6, 0.6, 0.08, color, 0, 0.78, -0.28, g);
  cyl(0.04, 0.04, 0.42, 6, '#334155', 0, 0.22, 0, g);
  cyl(0.28, 0.28, 0.04, 8, '#334155', 0, 0.03, 0, g);
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); return g;
}
const screens = [];
function desk(x, z, color, wide = false) {
  const g = new THREE.Group();
  const W = wide ? 3 : 2.2;
  box(W, 0.08, 1.1, '#f5f5f4', 0, 0.76, 0, g);
  for (const sx of [-1, 1]) box(0.08, 0.74, 1.0, '#cbd5e1', sx * (W / 2 - 0.08), 0.37, 0, g);
  box(W - 0.2, 0.35, 0.04, color, 0, 0.55, 0.5, g); // 前挡板（角色颜色）
  // 显示器（屏幕朝向 -z，角色坐在 -z 一侧）
  box(0.9, 0.55, 0.06, '#1f2937', 0, 1.2, 0.2, g);
  cyl(0.03, 0.03, 0.25, 6, '#1f2937', 0, 0.9, 0.24, g);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.47), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: new THREE.Color(color), emissiveIntensity: 0.15 }));
  scr.position.set(0, 1.2, 0.165); scr.rotation.y = Math.PI; g.add(scr);
  box(0.6, 0.03, 0.2, '#334155', 0, 0.81, -0.15, g); // 键盘
  cyl(0.07, 0.06, 0.12, 8, color, W / 2 - 0.3, 0.86, -0.1, g); // 杯子
  g.position.set(x, 0, z); scene.add(g);
  screens.push(scr);
  return { group: g, screen: scr };
}

// 总管室
{
  box(0.6, 2.2, 3, '#7c5a3a', -17.3, 1.1, -10); // 书架
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) box(0.3, 0.38, 0.12, ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7'][(i + j) % 5], -17.1, 0.35 + i * 0.5, -11.2 + j * 0.5);
  plantAt(-17.2, -5.2, 1.2); plantAt(-9, -12.5, 1);
  // 沙发
  box(2.4, 0.45, 0.9, '#78350f', -15.5, 0.25, -5.2); box(2.4, 0.7, 0.25, '#78350f', -15.5, 0.6, -4.8);
  const t = textSprite('总管 · GROK 调度中心', { size: 30, bg: 'rgba(245,158,11,0.95)', color: '#111', scale: 0.8 });
  t.position.set(-13, 2.3, -12.9); scene.add(t);
}
// 会议室
let btcScreen;
{
  box(6, 0.1, 2.2, '#e2e8f0', 13, 0.78, -7.6);
  for (const sx of [-2.6, 2.6]) for (const sz of [-0.8, 0.8]) cyl(0.06, 0.06, 0.74, 6, '#64748b', 13 + sx, 0.38, -7.6 + sz);
  for (let i = 0; i < 4; i++) { chair(10.8 + i * 1.5, -9.2, '#475569'); chair(10.8 + i * 1.5, -6, '#475569', Math.PI); }
  // 大屏
  box(7.4, 3.8, 0.15, '#0f172a', 13, 2.9, -13.2);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.position.set(13, 2.9, -13.1); scene.add(m);
  btcScreen = { canvas: c, ctx: c.getContext('2d'), tex };
  plantAt(17.2, -5, 1.1); plantAt(8.8, -12.5, 1);
}
const btcHistory = [];
function drawBtcScreen(d) {
  const { ctx, canvas: c, tex } = btcScreen;
  const g = ctx.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#0b1226'); g.addColorStop(1, '#16213f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#f59e0b'; ctx.font = '800 54px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('₿ BTC / USD', 50, 90);
  ctx.fillStyle = '#94a3b8'; ctx.font = '500 30px ' + FONT; ctx.textAlign = 'right';
  ctx.fillText('实时行情 · 24小时', c.width - 50, 85);
  ctx.textAlign = 'left';
  if (!d) {
    ctx.fillStyle = '#e2e8f0'; ctx.font = '700 70px ' + FONT; ctx.fillText('行情加载中…', 50, 260);
  } else {
    const up = d.change24h >= 0;
    ctx.fillStyle = '#ffffff'; ctx.font = '800 130px ' + FONT;
    ctx.fillText('$' + d.price.toLocaleString('en-US', { maximumFractionDigits: 0 }), 50, 255);
    ctx.fillStyle = up ? '#22c55e' : '#ef4444'; ctx.font = '800 64px ' + FONT;
    ctx.fillText((up ? '▲ +' : '▼ ') + d.change24h.toFixed(2) + '%', 50, 345);
    // 迷你走势（本页面会话内采样）
    if (btcHistory.length > 1) {
      const xs = 560, xe = c.width - 50, ys = 200, ye = 340;
      const mn = Math.min(...btcHistory), mx = Math.max(...btcHistory), rng = mx - mn || 1;
      ctx.strokeStyle = up ? '#22c55e' : '#ef4444'; ctx.lineWidth = 5; ctx.beginPath();
      btcHistory.forEach((p, i) => { const x = xs + (xe - xs) * i / (btcHistory.length - 1); const y = ye - (p - mn) / rng * (ye - ys); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    }
    ctx.fillStyle = '#94a3b8'; ctx.font = '500 30px ' + FONT;
    const t = new Date(d.updatedAt);
    ctx.fillText('更新于 ' + t.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + ' · 数据来源 ' + d.source + (d.stale ? '（延迟）' : ''), 50, 440);
  }
  tex.needsUpdate = true;
}
drawBtcScreen(null);

// 开放工位：4 列 × 3 行（财务结算员 FINANCE 的桌子在财务室）
const DESK_SLOTS = [];
for (let i = 0; i < 12; i++) { const col = i % 4, row = Math.floor(i / 4); DESK_SLOTS.push({ x: -7.5 + col * 5, z: -0.6 + row * 3.4 }); }
// 休息区
{
  // 左侧沙发（面向 +x）
  box(0.9, 0.45, 5.2, '#2563eb', -17.6, 0.25, 12.3); box(0.25, 0.75, 5.2, '#1d4ed8', -18.05, 0.6, 12.3);
  // 后侧沙发（面向 -z）
  box(5.2, 0.45, 0.9, '#2563eb', -12.6, 0.25, 15); box(5.2, 0.75, 0.25, '#1d4ed8', -12.6, 0.6, 15.45);
  cyl(0.9, 0.9, 0.08, 16, '#a16207', -13.4, 0.5, 12.4); cyl(0.12, 0.12, 0.45, 8, '#713f12', -13.4, 0.24, 12.4);
  box(1.2, 0.8, 0.4, '#1f2937', -7.8, 1.5, 15.6); // 小电视
  for (const bx of [-15, -12.5, -10]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mat(['#f97316', '#14b8a6', '#e11d48'][(bx + 15) / 2.5 | 0])); b.scale.y = 0.6; b.position.set(bx, 0.28, 10.4); b.castShadow = true; scene.add(b); }
  const bb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mat('#8b5cf6')); bb.scale.y = 0.6; bb.position.set(-8.6, 0.28, 12.6); bb.castShadow = true; scene.add(bb);
  cyl(0.04, 0.04, 2.2, 6, '#334155', -8.4, 1.1, 14.6); const shade = cyl(0.25, 0.4, 0.4, 8, '#fde68a', -8.4, 2.2, 14.6, null, { emissive: '#fbbf24', emissiveIntensity: 0.3 });
  plantAt(-17.8, 9.4, 1); plantAt(-7.6, 9.6, 0.9);
}
const LOUNGE_SEATS = [
  { x: -17, z: 10.6, rot: Math.PI / 2, exit: [[-15.8, 10.6], [-15.8, CORRIDOR_Z]], seat: true },
  { x: -17, z: 11.8, rot: Math.PI / 2, exit: [[-15.8, 11.8], [-15.8, CORRIDOR_Z]], seat: true },
  { x: -17, z: 13.0, rot: Math.PI / 2, exit: [[-15.8, 13.0], [-15.8, CORRIDOR_Z]], seat: true },
  { x: -17, z: 14.2, rot: Math.PI / 2, exit: [[-15.8, 14.2], [-15.8, CORRIDOR_Z]], seat: true },
  { x: -14.4, z: 14.5, rot: Math.PI, exit: [[-14.4, 13.9], [-15.8, 13.9], [-15.8, CORRIDOR_Z]], seat: true },
  { x: -13.0, z: 14.5, rot: Math.PI, exit: [[-13.0, 13.9], [-11.2, 13.9], [-11.2, CORRIDOR_Z]], seat: true },
  { x: -11.6, z: 14.5, rot: Math.PI, exit: [[-11.6, 13.9], [-11.2, 13.9], [-11.2, CORRIDOR_Z]], seat: true },
  { x: -10.2, z: 14.5, rot: Math.PI, exit: [[-10.2, 13.9], [-9.6, 13.9], [-9.6, CORRIDOR_Z]], seat: true },
  { x: -15, z: 10.4, rot: 0, exit: [[-15, CORRIDOR_Z]], seat: true, low: true },
  { x: -12.5, z: 10.4, rot: 0, exit: [[-12.5, CORRIDOR_Z]], seat: true, low: true },
  { x: -10, z: 10.4, rot: 0, exit: [[-10, CORRIDOR_Z]], seat: true, low: true },
  { x: -8.6, z: 12.6, rot: -Math.PI / 2, exit: [[-8.6, CORRIDOR_Z]], seat: true, low: true },
];
// 财务室 x -19.85..-11.3, z -3.9..8.0（总管室前方、休息区后方、开放工位左侧）
// 右侧玻璃墙 z 5.4..7.4 为门口，通向开放工位左侧通道，再到走廊 z=8.3；只做装饰，不含任何金额或账户信息
rug(-15.6, 2.05, 8.5, 11.9, '#d3e6d3');
glassWall(-15.6, -3.9, 8.5, true);
glassWall(-11.3, -0.25, 7.3, false); glassWall(-11.3, 7.7, 0.6, false);
{
  // 后侧文件柜 + 文件夹
  box(3.2, 1.5, 0.6, '#94a3b8', -17.6, 0.75, -3.35);
  for (let i = 0; i < 3; i++) box(3.0, 0.04, 0.02, '#64748b', -17.6, 0.4 + i * 0.45, -3.04);
  for (let i = 0; i < 5; i++) box(0.12, 0.36, 0.4, ['#eab308', '#3b82f6', '#ef4444', '#22c55e', '#f97316'][i], -18.8 + i * 0.16, 1.68, -3.35);
  // 保险箱（装饰）
  box(1.0, 1.2, 0.9, '#334155', -12.3, 0.6, -3.15);
  box(0.8, 1.0, 0.04, '#475569', -12.3, 0.6, -2.68);
  cyl(0.13, 0.13, 0.06, 12, '#cbd5e1', -12.3, 0.66, -2.64).rotation.x = Math.PI / 2;
  box(0.22, 0.04, 0.05, '#e2e8f0', -12.02, 0.42, -2.64);
  // 墙上的柱状图（装饰，没有数字）
  box(2.2, 1.4, 0.06, '#ffffff', -14.6, 1.75, -3.82);
  box(2.3, 0.06, 0.08, '#64748b', -14.6, 1.02, -3.8);
  [0.35, 0.6, 0.48, 0.85, 0.7].forEach((h, i) => box(0.26, h, 0.04, ['#eab308', '#0ea5e9', '#22c55e', '#f97316', '#8b5cf6'][i], -15.4 + i * 0.4, 1.05 + h / 2, -3.77));
  // 绿植、访客椅
  plantAt(-19.2, -3.2, 1.0); plantAt(-12.0, 7.3, 0.9);
  chair(-13.2, 3.6, '#64748b', Math.PI); chair(-12.5, 2.4, '#64748b', Math.PI);
  // 门口地垫
  rug(-11.3, 6.4, 1.2, 1.8, '#a7c4a0');
}
zoneLabel('💰 财务室', -15.6, 3.3, -3.4);
const FINANCE_DESK = { x: -15.6, z: 1.6 };
// 茶水间（圣诞装饰）
const xmasLights = [];
let star;
{
  box(8, 1, 0.8, '#78716c', 12.5, 0.5, 15.3); box(8.2, 0.08, 0.9, '#e7e5e4', 12.5, 1.02, 15.3);
  // 咖啡机
  box(0.8, 0.9, 0.6, '#1f2937', 10, 1.5, 15.3); box(0.5, 0.15, 0.3, '#9ca3af', 10, 1.2, 15.0);
  const led = box(0.12, 0.12, 0.02, '#22c55e', 10.2, 1.75, 14.99, null, { emissive: '#22c55e', emissiveIntensity: 1 });
  cyl(0.08, 0.07, 0.14, 8, '#fff', 10, 1.13, 15.0);
  const coffee = textSprite('☕ 咖啡机', { size: 26, scale: 0.7 }); coffee.position.set(10, 2.3, 15.3); scene.add(coffee);
  box(0.9, 2, 0.8, '#e5e7eb', 17.4, 1, 15.2); box(0.04, 0.8, 0.04, '#9ca3af', 17.0, 1.2, 14.78); // 冰箱
  cyl(0.25, 0.25, 0.6, 10, '#93c5fd', 14.2, 1.35, 15.3, null, { transparent: true, opacity: 0.8 }); // 饮水机
  for (const [x, z] of [[11, 11.6], [14.4, 11.6]]) {
    cyl(0.7, 0.7, 0.06, 14, '#fafaf9', x, 0.78, z); cyl(0.06, 0.06, 0.75, 6, '#57534e', x, 0.38, z);
    for (const a of [0, 2.1, 4.2]) cyl(0.22, 0.22, 0.45, 8, '#f59e0b', x + Math.cos(a) * 1, 0.23, z + Math.sin(a) * 1);
  }
  plantAt(8.6, 15.2, 1.1); plantAt(17.6, 9.6, 1.2);
  // 圣诞树
  const tx = 16.8, tz = 12.2;
  cyl(0.15, 0.18, 0.5, 6, '#78350f', tx, 0.25, tz);
  const green = mat('#15803d');
  [[1.1, 1.2, 0.9], [0.85, 1.0, 1.6], [0.6, 0.8, 2.2]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), green); c.position.set(tx, y, tz); c.castShadow = true; scene.add(c); });
  star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#facc15', emissiveIntensity: 0.8 }));
  star.position.set(tx, 2.75, tz); scene.add(star);
  const colors = ['#ef4444', '#facc15', '#3b82f6', '#f472b6', '#22c55e', '#fff'];
  for (let i = 0; i < 22; i++) {
    const y = 0.6 + Math.random() * 1.8, r = (2.7 - y) * 0.42 + 0.05, a = i * 2.4;
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshStandardMaterial({ color: colors[i % 6], emissive: colors[i % 6], emissiveIntensity: 0.4 }));
    o.position.set(tx + Math.cos(a) * r, y, tz + Math.sin(a) * r); scene.add(o); xmasLights.push(o);
  }
  // 礼物盒
  [['#ef4444', 15.9, 11.4], ['#3b82f6', 17.6, 11.3], ['#a855f7', 16.2, 13.2]].forEach(([c, x, z]) => { box(0.45, 0.4, 0.45, c, x, 0.2, z); box(0.47, 0.06, 0.12, '#facc15', x, 0.41, z); });
  // 彩灯串（后柜上方）
  for (let i = 0; i < 16; i++) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshStandardMaterial({ color: colors[i % 5], emissive: colors[i % 5], emissiveIntensity: 0.5 }));
    o.position.set(8.8 + i * 0.5, 2.4 - Math.sin(i / 15 * Math.PI) * 0.25, 15.6); scene.add(o); xmasLights.push(o);
  }
  // 雪人
  const snow = mat('#ffffff');
  [[0.4, 0.4], [0.28, 0.95], [0.2, 1.35]].forEach(([r, y]) => { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), snow); s.position.set(8.9, y, 10.2); s.castShadow = true; scene.add(s); });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), mat('#f97316')); nose.rotation.x = Math.PI / 2; nose.position.set(8.9, 1.35, 10.45); scene.add(nose);
}

// 星空（夜晚）
const stars = (() => {
  const n = isMobile ? 400 : 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.random() * 0.45 * Math.PI, r = 140;
    pos[i * 3] = r * Math.cos(th) * Math.sin(ph); pos[i * 3 + 1] = r * Math.cos(ph) + 10; pos[i * 3 + 2] = r * Math.sin(th) * Math.sin(ph);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, sizeAttenuation: true, transparent: true, opacity: 0.9 }));
  p.visible = false; scene.add(p); return p;
})();

// ---------------- 角色 ----------------
function makeRobot(color) {
  const g = new THREE.Group();
  const body = mat(color);
  const light = mat(new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.45).getStyle());
  const dark = mat('#1e293b');
  const torso = cyl(0.3, 0.36, 0.62, 8, body, 0, 0.82, 0, g);
  const headPivot = new THREE.Group(); headPivot.position.set(0, 1.15, 0); g.add(headPivot);
  const head = box(0.56, 0.44, 0.48, light, 0, 0.24, 0, headPivot);
  box(0.46, 0.18, 0.04, dark, 0, 0.26, 0.24, headPivot);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#22d3ee', emissiveIntensity: 1.2 });
  for (const ex of [-0.1, 0.1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), eyeMat); e.position.set(ex, 0.26, 0.27); headPivot.add(e); }
  cyl(0.02, 0.02, 0.2, 4, dark, 0, 0.55, 0, headPivot);
  const ant = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }));
  ant.position.set(0, 0.67, 0); headPivot.add(ant);
  const limbs = {};
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.38, 1.05, 0); g.add(arm);
    box(0.12, 0.45, 0.12, body, 0, -0.2, 0, arm);
    const leg = new THREE.Group(); leg.position.set(side * 0.14, 0.5, 0); g.add(leg);
    box(0.14, 0.5, 0.14, dark, 0, -0.25, 0, leg);
    limbs[side < 0 ? 'armL' : 'armR'] = arm; limbs[side < 0 ? 'legL' : 'legR'] = leg;
  }
  return { group: g, headPivot, ant, ...limbs };
}
function makeBubble() {
  const c = document.createElement('canvas'); c.width = 560; c.height = 160; // 加宽，长名字（如 Claude Code工具人BOT）不再被截断
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  sp.renderOrder = 10; sp.scale.set(3.0 * 560 / 512, 0.94, 1); sp.center.set(0.5, 0);
  return { sprite: sp, canvas: c, ctx: c.getContext('2d'), tex };
}
function drawBubble(b, name, st, note) {
  const { ctx, canvas: c } = b; const meta = STATE_META[st];
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(255,255,255,0.95)'; roundRect(ctx, 6, 6, c.width - 12, 124, 28); ctx.fill();
  ctx.strokeStyle = meta.color; ctx.lineWidth = 7; roundRect(ctx, 6, 6, c.width - 12, 124, 28); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.moveTo(c.width / 2 - 16, 127); ctx.lineTo(c.width / 2, 154); ctx.lineTo(c.width / 2 + 16, 127); ctx.fill();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = '700 38px ' + FONT; ctx.fillStyle = '#0f172a';
  let line1 = meta.icon + ' ' + name;
  while (ctx.measureText(line1).width > c.width - 60 && line1.length > 3) line1 = line1.slice(0, -2) + '…';
  ctx.fillText(line1, 28, 46);
  ctx.font = '600 30px ' + FONT; ctx.fillStyle = meta.color;
  const lab = meta.label; ctx.fillText(lab, 28, 98);
  const lw = ctx.measureText(lab).width;
  if (note) {
    ctx.fillStyle = '#475569'; ctx.font = '500 28px ' + FONT;
    let n = '· ' + note; const maxW = c.width - 60 - lw - 12;
    if (ctx.measureText(n).width > maxW) { while (ctx.measureText(n + '…').width > maxW && n.length > 2) n = n.slice(0, -1); n += '…'; }
    ctx.fillText(n, 28 + lw + 12, 98);
  }
  b.tex.needsUpdate = true;
}
function makeHelpMarker() {
  const s = textSprite('!', { size: 70, color: '#fff', bg: '#ef4444', scale: 0.9, pad: 22 });
  s.material.depthTest = false; s.renderOrder = 11; s.visible = false; return s;
}

const bots = new Map(); // id -> bot object
let FINANCE_INDEX = Infinity; // FINANCE 在名单中的位置，之后的成员顺延补上空出的工位
const pickables = [];
function spotFor(bot, st) {
  if (st === 'IDLE') return bot.lounge;
  return bot.deskSpot;
}
function createBot(info, index) {
  const r = makeRobot(info.color);
  const isBoss = info.id === 'GROK';
  const isFinance = info.id === 'FINANCE';
  let deskSpot;
  if (isFinance) {
    // 财务结算员：桌子放在财务室里
    const { x, z } = FINANCE_DESK;
    desk(x, z, info.color);
    chair(x, z - 0.9, info.color);
    // 桌面装饰：计算器、账本、硬币（无数字）
    box(0.34, 0.04, 0.46, '#334155', x - 0.75, 0.82, -0.1 + z);
    for (let i = 0; i < 6; i++) box(0.06, 0.012, 0.06, '#cbd5e1', x - 0.83 + (i % 3) * 0.08, 0.846, z - 0.2 + Math.floor(i / 3) * 0.09);
    box(0.5, 0.05, 0.36, '#166534', x + 0.75, 0.825, z - 0.12);
    box(0.46, 0.012, 0.32, '#fefce8', x + 0.75, 0.856, z - 0.12);
    cyl(0.09, 0.09, 0.03, 12, '#facc15', x + 0.45, 0.815, z - 0.32);
    deskSpot = { x, z: z - 0.85, rot: 0, exit: [[x, 6.4], [-10.2, 6.4], [-10.2, CORRIDOR_Z]], seat: true };
    const plate = textSprite(info.name, { size: 28, bg: '#fff', border: info.color, scale: 0.7 });
    plate.position.set(x, 1.0, z + 0.62); scene.add(plate);
    const role = textSprite(info.role, { size: 20, bg: 'rgba(15,23,42,0.75)', color: '#fff', scale: 0.62 });
    role.position.set(x, 0.62, z + 0.62); scene.add(role);
  } else if (isBoss) {
    desk(-13, -7.6, info.color, true);
    chair(-13, -8.5, '#1f2937');
    deskSpot = { x: -13, z: -8.45, rot: 0, exit: [[-10.5, -8.45], [-10.5, -3.2], [-10.5, CORRIDOR_Z]], seat: true };
    const plate = textSprite('👑 ' + info.name + ' · ' + info.id, { size: 30, bg: '#fff', border: info.color, scale: 0.75 });
    plate.position.set(-13, 1.05, -6.85); scene.add(plate);
  } else {
    const slot = DESK_SLOTS[index - 1 - (index > FINANCE_INDEX ? 1 : 0)];
    desk(slot.x, slot.z, info.color);
    chair(slot.x, slot.z - 0.9, info.color);
    const aisle = slot.x + 2.5;
    deskSpot = { x: slot.x, z: slot.z - 0.85, rot: 0, exit: [[aisle, slot.z - 0.85], [aisle, CORRIDOR_Z]], seat: true };
    const plate = textSprite(info.name, { size: 28, bg: '#fff', border: info.color, scale: 0.7 });
    plate.position.set(slot.x, 1.0, slot.z + 0.62); scene.add(plate);
    const role = textSprite(info.role, { size: 20, bg: 'rgba(15,23,42,0.75)', color: '#fff', scale: 0.62 });
    role.position.set(slot.x, 0.62, slot.z + 0.62); scene.add(role);
  }
  const bubble = makeBubble(); const help = makeHelpMarker();
  r.group.add(bubble.sprite); bubble.sprite.position.set(0, 2.05, 0);
  r.group.add(help); help.position.set(0, 3.25, 0);
  scene.add(r.group);
  r.group.traverse(o => { if (o.isMesh) { o.userData.botId = info.id; pickables.push(o); } });
  const bot = { info, ...r, bubble, help, deskSpot, lounge: LOUNGE_SEATS[index % LOUNGE_SEATS.length], state: null, note: '', updatedAt: null, path: [], spot: null, sitting: false, phase: Math.random() * 10, screen: screens[screens.length - 1] };
  bots.set(info.id, bot);
  return bot;
}
function placeAt(bot, spot) {
  bot.group.position.set(spot.x, 0, spot.z); bot.group.rotation.y = spot.rot; bot.spot = spot; bot.path = []; bot.sitting = !!spot.seat;
}
function planPath(from, to) {
  if (from === to) return [];
  const pts = [];
  if (from) for (const p of from.exit) pts.push(p);
  if (to) { const rev = [...to.exit].reverse(); for (const p of rev) pts.push(p); }
  pts.push([to.x, to.z]);
  return pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
}
function setBotState(bot, st, note, updatedAt, initial) {
  const changed = bot.state !== st;
  const prev = bot.state;
  bot.state = st; bot.note = note || ''; bot.updatedAt = updatedAt;
  drawBubble(bot.bubble, bot.info.name, st, bot.note);
  bot.help.visible = st === 'HELP';
  if (bot.screen) bot.screen.material.emissiveIntensity = (st === 'WORKING' || st === 'BROWSING' || st === 'THINKING') ? 0.9 : st === 'IDLE' ? 0.08 : 0.4;
  const target = spotFor(bot, st);
  if (initial || !bot.spot) { placeAt(bot, target); }
  else if (target !== bot.spot) { bot.path = planPath(bot.spot, target); bot.spot = target; bot.sitting = false; }
  if (changed && !initial && st === 'DONE') bot.pendingConfetti = true;
  if (changed && !initial && st === 'DONE' && bot.path.length === 0) { confetti(bot.group.position); bot.pendingConfetti = false; bot.jump = 1; }
  return changed && prev !== null;
}

// ---------------- 彩带 ----------------
const bursts = [];
const confettiGeo = new THREE.PlaneGeometry(0.14, 0.07);
const confettiMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
function confetti(pos) {
  const n = isMobile ? 90 : 160;
  const mesh = new THREE.InstancedMesh(confettiGeo, confettiMat, n);
  const palette = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#facc15'].map(c => new THREE.Color(c));
  const parts = [];
  for (let i = 0; i < n; i++) {
    mesh.setColorAt(i, palette[i % palette.length]);
    const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
    parts.push({ p: new THREE.Vector3(pos.x, 2, pos.z), v: new THREE.Vector3(Math.cos(a) * sp, 4 + Math.random() * 4, Math.sin(a) * sp), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), rv: (Math.random() - 0.5) * 12 });
  }
  mesh.instanceColor.needsUpdate = true;
  scene.add(mesh); bursts.push({ mesh, parts, t: 0 });
}
const dummy = new THREE.Object3D();
function updateConfetti(dt) {
  for (let b = bursts.length - 1; b >= 0; b--) {
    const B = bursts[b]; B.t += dt;
    B.parts.forEach((q, i) => {
      q.v.y -= 9 * dt; q.v.multiplyScalar(0.985);
      if (q.p.y > 0.05) q.p.addScaledVector(q.v, dt); else q.p.y = 0.03;
      q.r.x += q.rv * dt; q.r.y += q.rv * 0.7 * dt;
      dummy.position.copy(q.p); dummy.rotation.copy(q.r); dummy.scale.setScalar(B.t > 3 ? Math.max(0, 1 - (B.t - 3)) : 1); dummy.updateMatrix();
      B.mesh.setMatrixAt(i, dummy.matrix);
    });
    B.mesh.instanceMatrix.needsUpdate = true;
    if (B.t > 4) { scene.remove(B.mesh); B.mesh.dispose(); bursts.splice(b, 1); }
  }
}

// ---------------- 动画 ----------------
const SPEED = 3.2;
function animateBot(bot, dt, t) {
  const g = bot.group;
  const walking = bot.path.length > 0;
  if (walking) {
    const tgt = bot.path[0];
    const dx = tgt.x - g.position.x, dz = tgt.z - g.position.z, d = Math.hypot(dx, dz);
    const step = SPEED * dt;
    if (d <= step) { g.position.x = tgt.x; g.position.z = tgt.z; bot.path.shift(); }
    else { g.position.x += dx / d * step; g.position.z += dz / d * step; }
    if (d > 0.01) { const want = Math.atan2(dx, dz); let diff = want - g.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); g.rotation.y += diff * Math.min(1, dt * 12); }
    if (bot.path.length === 0) {
      g.rotation.y = bot.spot.rot; bot.sitting = !!bot.spot.seat;
      if (bot.pendingConfetti) { confetti(g.position); bot.pendingConfetti = false; bot.jump = 1; }
    }
  }
  const sw = walking ? Math.sin(t * 10 + bot.phase) * 0.7 : 0;
  let baseY = 0;
  if (!walking && bot.sitting) {
    baseY = bot.spot && bot.spot.low ? -0.2 : -0.02;
    bot.legL.rotation.x = bot.legR.rotation.x = -Math.PI / 2 + 0.15;
  } else { bot.legL.rotation.x = sw; bot.legR.rotation.x = -sw; }
  let armL = -sw, armR = sw, headY = 0, headZ = 0;
  if (!walking) {
    switch (bot.state) {
      case 'WORKING': armL = -1.1 + Math.sin(t * 18 + bot.phase) * 0.15; armR = -1.1 + Math.cos(t * 18 + bot.phase) * 0.15; headZ = Math.sin(t * 2) * 0.03; break;
      case 'THINKING': armR = -2.3; headZ = 0.25 + Math.sin(t * 1.5) * 0.08; headY = Math.sin(t * 0.8) * 0.2; break;
      case 'BROWSING': armL = -1; armR = -1.05 + Math.sin(t * 6) * 0.1; headY = Math.sin(t * 1.3 + bot.phase) * 0.45; break;
      case 'HELP': armR = -2.9 + Math.sin(t * 8) * 0.25; armL = -0.2; headZ = Math.sin(t * 6) * 0.08; break;
      case 'DONE': armL = armR = -2.6 + Math.sin(t * 5) * 0.2; break;
      case 'IDLE': armL = armR = 0.1; headZ = Math.sin(t * 0.7 + bot.phase) * 0.12; break;
    }
  }
  bot.armL.rotation.x = armL; bot.armR.rotation.x = armR;
  bot.headPivot.rotation.y = headY; bot.headPivot.rotation.z = headZ;
  let jumpY = 0;
  if (bot.jump > 0) { bot.jump -= dt * 0.8; jumpY = Math.abs(Math.sin((1 - bot.jump) * Math.PI * 3)) * 0.6; if (bot.jump <= 0) bot.jump = 0; }
  g.position.y = baseY + jumpY + (walking ? Math.abs(Math.sin(t * 10 + bot.phase)) * 0.06 : 0);
  if (bot.help.visible) { const s = 1 + Math.sin(t * 7) * 0.18; bot.help.scale.set(0.5 * s, 0.6 * s, 1); bot.help.material.opacity = 0.7 + Math.sin(t * 7) * 0.3; }
  bot.ant.material.emissiveIntensity = bot.state === 'IDLE' ? 0.2 : 0.6 + Math.sin(t * 4 + bot.phase) * 0.4;
  bot.bubble.sprite.position.y = 2.05 + Math.sin(t * 2 + bot.phase) * 0.04;
}

// ---------------- 昼夜 ----------------
const DN_MODES = ['auto', 'day', 'night'];
let dnMode = localStorage.getItem('dnMode') || 'auto';
if (!DN_MODES.includes(dnMode)) dnMode = 'auto';
let isNight = null;
function applyDayNight() {
  const h = new Date().getHours();
  const night = dnMode === 'night' || (dnMode === 'auto' && (h < 7 || h >= 18));
  document.getElementById('btnDayNight').textContent = (dnMode === 'auto' ? (night ? '🌙' : '☀️') + ' 自动' : dnMode === 'day' ? '☀️ 白天' : '🌙 夜晚');
  if (night === isNight) return;
  isNight = night;
  document.body.classList.toggle('night', night);
  scene.background = new THREE.Color(night ? '#0b1026' : '#bfe0ff');
  scene.fog = new THREE.Fog(night ? '#0b1026' : '#bfe0ff', 70, 170);
  hemi.intensity = night ? 0.35 : 1.1;
  hemi.color.set(night ? '#8fa6ff' : '#ffffff');
  sun.intensity = night ? 0.35 : 1.6;
  sun.color.set(night ? '#9db4ff' : '#fff6e5');
  lamps.forEach((l, i) => { l.intensity = night ? (isMobile && i > 2 ? 0 : 18) : 0; });
  stars.visible = night;
  ground.material.color.set(night ? '#2c3d2a' : '#9bbf84');
  xmasLights.forEach(o => o.material.emissiveIntensity = night ? 1.4 : 0.4);
}
document.getElementById('btnDayNight').addEventListener('click', () => {
  dnMode = DN_MODES[(DN_MODES.indexOf(dnMode) + 1) % 3]; localStorage.setItem('dnMode', dnMode); applyDayNight();
});
applyDayNight();
setInterval(applyDayNight, 60000);

// ---------------- 面板 ----------------
const listEl = document.getElementById('botList');
const items = new Map();
let selected = null;
function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return '刚刚';
  if (s < 3600) return Math.floor(s / 60) + '分钟前';
  if (s < 86400) return Math.floor(s / 3600) + '小时前';
  return Math.floor(s / 86400) + '天前';
}
function buildList() {
  for (const bot of bots.values()) {
    const li = document.createElement('li'); li.className = 'bot-item'; li.tabIndex = 0;
    const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = bot.info.color;
    const name = document.createElement('span'); name.className = 'bname'; name.textContent = bot.info.name; name.title = bot.info.role;
    const chip = document.createElement('span'); chip.className = 'chip';
    const note = document.createElement('span'); note.className = 'bnote';
    const time = document.createElement('span'); time.className = 'btime';
    li.append(dot, name, chip, note, time);
    li.addEventListener('click', () => focusBot(bot.info.id));
    li.addEventListener('keydown', e => { if (e.key === 'Enter') focusBot(bot.info.id); });
    listEl.append(li); items.set(bot.info.id, { li, chip, note, time });
  }
}
function renderList() {
  const counts = {};
  for (const bot of bots.values()) {
    const it = items.get(bot.info.id); const meta = STATE_META[bot.state] || STATE_META.IDLE;
    it.chip.textContent = meta.icon + ' ' + meta.label; it.chip.className = 'chip ' + bot.state; it.chip.style.background = meta.color;
    it.note.textContent = bot.note || bot.info.role;
    it.time.textContent = timeAgo(bot.updatedAt);
    it.li.classList.toggle('sel', selected === bot.info.id);
    counts[bot.state] = (counts[bot.state] || 0) + 1;
  }
  const sum = document.getElementById('summary'); sum.replaceChildren();
  for (const k of STATE_KEYS) if (counts[k]) { const s = document.createElement('span'); s.textContent = STATE_META[k].icon + ' ' + STATE_META[k].label + ' ' + counts[k]; sum.append(s); }
}
setInterval(renderList, 15000);
{
  const lg = document.getElementById('legend');
  for (const k of STATE_KEYS) { const s = document.createElement('span'); s.textContent = STATE_META[k].icon + ' ' + STATE_META[k].label; s.style.borderLeft = '4px solid ' + STATE_META[k].color; lg.append(s); }
}
const panel = document.getElementById('panel');
if (isMobile) panel.classList.add('collapsed');
document.getElementById('btnPanel').addEventListener('click', () => panel.classList.toggle('collapsed'));
document.querySelector('.panel-head').addEventListener('click', () => { if (isMobile) panel.classList.toggle('collapsed'); });

// 相机聚焦
let camTween = null;
function focusBot(id) {
  const bot = bots.get(id); if (!bot) return;
  selected = id; renderList();
  const p = bot.group.position;
  const target = new THREE.Vector3(p.x, 1, p.z);
  const camPos = target.clone().add(new THREE.Vector3(3.5, 6, 8));
  camTween = { t: 0, fromT: controls.target.clone(), toT: target, fromC: camera.position.clone(), toC: camPos, follow: id };
  if (isMobile) panel.classList.add('collapsed');
}
const raycaster = new THREE.Raycaster(); const ndc = new THREE.Vector2();
let downAt = null;
canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  if (hit) focusBot(hit.object.userData.botId);
});
canvas.addEventListener('dblclick', () => { selected = null; camTween = { t: 0, fromT: controls.target.clone(), toT: HOME_TARGET.clone(), fromC: camera.position.clone(), toC: HOME_CAM.clone() }; renderList(); });

// ---------------- 数据 ----------------
const toast = document.getElementById('toast');
let toastTimer;
function showToast(msg) { toast.textContent = msg; toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.hidden = true, 3500); }
let demo = false, initialized = false;
function applyState(list) {
  if (!initialized) {
    FINANCE_INDEX = list.findIndex(b => b.id === 'FINANCE'); if (FINANCE_INDEX < 0) FINANCE_INDEX = Infinity;
    list.forEach((b, i) => createBot(b, i));
    buildList(); initialized = true;
    list.forEach(b => setBotState(bots.get(b.id), STATE_META[b.state] ? b.state : 'IDLE', b.note, b.updatedAt, true));
  } else {
    for (const b of list) { const bot = bots.get(b.id); if (bot && (bot.state !== b.state || bot.note !== b.note || bot.updatedAt !== b.updatedAt)) setBotState(bot, STATE_META[b.state] ? b.state : 'IDLE', b.note, b.updatedAt, false); }
  }
  renderList();
}
const connEl = document.getElementById('conn');
async function pollState() {
  if (demo) return;
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status === 429 ? '请求过多' : 'HTTP ' + r.status);
    const j = await r.json(); if (!demo) applyState(j.bots);
    connEl.textContent = '🟢 已连接';
  } catch (e) { connEl.textContent = '🔴 连接失败'; if (!initialized) showToast('无法读取状态：' + e.message); }
}
async function pollBtc() {
  try {
    const r = await fetch('/api/btc', { cache: 'no-store' });
    if (!r.ok) throw new Error();
    const d = await r.json();
    if (btcHistory[btcHistory.length - 1] !== d.price) { btcHistory.push(d.price); if (btcHistory.length > 60) btcHistory.shift(); }
    drawBtcScreen(d);
    document.getElementById('btcPrice').textContent = '$' + d.price.toLocaleString('en-US', { maximumFractionDigits: 0 });
    const ch = document.getElementById('btcChange'); ch.textContent = (d.change24h >= 0 ? '+' : '') + d.change24h.toFixed(2) + '%';
    ch.className = 'chg ' + (d.change24h >= 0 ? 'up' : 'down');
  } catch { /* 下次再试 */ }
}

// 演示模式（纯前端假数据，不写服务器）
const DEMO_NOTES = {
  WORKING: ['生成日报', '剪辑短视频', '整理报关资料', '编写脚本', '核对单证', '写周报'],
  THINKING: ['构思选题', '分析需求', '归类思考中', '规划任务'],
  BROWSING: ['查看热门话题', '查询政策', '查船期', '搜索资料'],
  HELP: ['需要人工确认', '资料不全', '等待审批'],
  IDLE: ['', '喝咖啡', '休息一下'],
  DONE: ['代码完成', '视频完成', '日报已发', '归类草稿完成'],
};
let demoTimer = null, demoSaved = null;
function demoTick() {
  const arr = [...bots.values()];
  const n = 1 + (Math.random() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const bot = arr[Math.random() * arr.length | 0];
    let st = STATE_KEYS[Math.random() * STATE_KEYS.length | 0];
    if (st === bot.state) st = STATE_KEYS[(STATE_KEYS.indexOf(st) + 1) % STATE_KEYS.length];
    const notes = DEMO_NOTES[st];
    setBotState(bot, st, notes[Math.random() * notes.length | 0], new Date().toISOString(), false);
  }
  renderList();
}
const btnDemo = document.getElementById('btnDemo');
function setDemo(on) {
  demo = on;
  btnDemo.classList.toggle('on', on);
  btnDemo.textContent = on ? '⏹ 退出演示' : '🎬 演示模式';
  document.getElementById('demoBanner').hidden = !on;
  if (on) {
    demoSaved = [...bots.values()].map(b => ({ id: b.info.id, state: b.state, note: b.note, updatedAt: b.updatedAt }));
    demoTick(); demoTimer = setInterval(demoTick, 2500);
  } else {
    clearInterval(demoTimer); demoTimer = null;
    if (demoSaved) for (const s of demoSaved) setBotState(bots.get(s.id), s.state, s.note, s.updatedAt, false);
    renderList(); pollState();
  }
}
btnDemo.addEventListener('click', () => setDemo(!demo));
if (new URLSearchParams(location.search).has('demo')) setTimeout(() => setDemo(true), 1200);


// ---------------- 气泡防重叠（屏幕空间布局） ----------------
// 多个 bot 挤在休息区时，把互相遮挡或超出画面的气泡挪开，并用细线连回角色。
// 气泡改为直接挂在场景上（世界坐标），便于自由偏移。
const labelLines = new THREE.LineSegments(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false })
);
labelLines.frustumCulled = false; labelLines.renderOrder = 9; scene.add(labelLines);
const _v = new THREE.Vector3(), _camDir = new THREE.Vector3();
const BUBBLE_W = 3.0 * 560 / 512, BUBBLE_H = 0.94;
const REF_DIST = HOME_CAM.distanceTo(HOME_TARGET);
function uiRects() {
  const W = innerWidth, H = innerHeight, rects = [];
  const add = el => { if (!el || el.hidden) return; const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) rects.push({ l: r.left - 4, t: r.top - 4, r: r.right + 4, b: r.bottom + 4 }); };
  add(document.querySelector('.topbar')); add(document.getElementById('demoBanner')); add(document.getElementById('legend')); add(document.getElementById('panel'));
  return { W, H, rects };
}
function hitsUi(rc, ui) {
  if (rc.l < 8 || rc.t < 4 || rc.r > ui.W - 8 || rc.b > ui.H - 4) return true;
  return ui.rects.some(u => rc.l < u.r && rc.r > u.l && rc.t < u.b && rc.b > u.t);
}
const overlapArea = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
function layoutBubbles() {
  if (!bots.size) return;
  camera.updateMatrixWorld();
  const ui = uiRects();
  const camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const camUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  camera.getWorldDirection(_camDir);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const PAD = 3;
  const items = [];
  for (const bot of bots.values()) {
    const spr = bot.bubble.sprite;
    if (spr.parent !== scene) scene.add(spr);
    // 镜头拉近（点击定位）时气泡按距离缩小，保持屏幕上的大小接近默认视角，避免巨大气泡互相遮挡
    {
      const dAnchor = camera.position.distanceTo(_v.set(bot.group.position.x, bot.group.position.y + 2.05, bot.group.position.z));
      const k = Math.min(1, dAnchor / REF_DIST);
      spr.scale.set(BUBBLE_W * k, BUBBLE_H * k, 1);
    }
    const bob = Math.sin(clock.elapsedTime * 2 + bot.phase) * 0.04;
    const anchor = new THREE.Vector3(bot.group.position.x, bot.group.position.y + 2.05 + bob, bot.group.position.z);
    const depth = _v.copy(anchor).sub(camera.position).dot(_camDir);
    const wpp = (2 * Math.max(depth, 0.1) * tanHalf) / ui.H; // 每像素对应的世界长度
    const p = anchor.clone().project(camera);
    const ax = (p.x * 0.5 + 0.5) * ui.W, ay = (-p.y * 0.5 + 0.5) * ui.H;
    const w = spr.scale.x / wpp, h = spr.scale.y / wpp * (130 / 160); // 画布底部的尾巴不算主体
    items.push({ bot, spr, anchor, wpp, ax, ay, w, h, x: ax, y: ay });
  }
  const rectOf = (it, x = it.x, y = it.y) => ({ l: x - it.w / 2 - PAD, r: x + it.w / 2 + PAD, t: y - it.h - PAD, b: y + PAD });
  const placed = [];
  // 先放选中的 bot，再按屏幕从左到右、从上到下
  items.sort((a, b) => (b.bot.info.id === selected) - (a.bot.info.id === selected) || a.ax - b.ax || a.ay - b.ay);
  const linePts = [];
  for (const it of items) {
    const cost = (x, y) => {
      const rc = rectOf(it, x, y);
      let c = hitsUi(rc, ui) ? 1e6 : 0;
      for (const q of placed) c += overlapArea(rc, q) > 0 ? 1e4 + overlapArea(rc, q) : 0;
      c += Math.hypot(x - it.ax, y - it.ay) * 0.5;
      return c;
    };
    let best = { x: it.ax, y: it.ay, c: cost(it.ax, it.ay) };
    if (best.c > Math.hypot(0, 0) + 1e3) {
      const stepX = it.w * 0.25, stepY = it.h * 0.35;
      for (let ring = 1; ring <= 40 && best.c > 1e3; ring++) {
        for (let iy = -ring; iy <= ring; iy++) for (let ix = -ring; ix <= ring; ix++) {
          if (Math.max(Math.abs(ix), Math.abs(iy)) !== ring) continue;
          const x = it.ax + ix * stepX, y = it.ay + iy * stepY;
          // 偏向往上/往两侧，少往下（避免盖住角色）
          const c = cost(x, y) + (iy > 0 ? iy * 2 : 0);
          if (c < best.c) best = { x, y, c };
        }
        if (best.c < 1e3 && ring > 2) break;
      }
    }
    it.x = best.x; it.y = best.y;
    placed.push(rectOf(it));
  }
  for (const it of items) {
    const dx = it.x - it.ax, dy = it.y - it.ay;
    const pos = it.anchor.clone().addScaledVector(camRight, dx * it.wpp).addScaledVector(camUp, -dy * it.wpp);
    it.spr.position.copy(pos);
    if (Math.hypot(dx, dy) > 6) {
      // 连线从气泡底部中心到角色头顶
      linePts.push(pos.x, pos.y, pos.z, it.anchor.x, it.anchor.y - 0.35, it.anchor.z);
    }
  }
  labelLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  labelLines.geometry.attributes.position.needsUpdate = true;
  labelLines.visible = linePts.length > 0;
}
// ---------------- 主循环 ----------------
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  for (const bot of bots.values()) animateBot(bot, dt, t);
  updateConfetti(dt);
  if (camTween) {
    camTween.t = Math.min(1, camTween.t + dt / 0.9);
    const k = 1 - Math.pow(1 - camTween.t, 3);
    if (camTween.follow) { const p = bots.get(camTween.follow).group.position; camTween.toT.set(p.x, 1, p.z); camTween.toC.set(p.x + 3.5, 7, p.z + 8); }
    controls.target.lerpVectors(camTween.fromT, camTween.toT, k);
    camera.position.lerpVectors(camTween.fromC, camTween.toC, k);
    if (camTween.t >= 1) camTween = null;
  }
  star.rotation.y += dt;
  if (isNight) xmasLights.forEach((o, i) => o.material.emissiveIntensity = 0.8 + Math.sin(t * 3 + i) * 0.7);
  controls.update();
  layoutBubbles();
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange', () => { if (document.hidden) renderer.setAnimationLoop(null); else { clock.getDelta(); renderer.setAnimationLoop(frame); pollState(); } });

pollState(); pollBtc();
setInterval(pollState, 5000);
setInterval(pollBtc, 30000);

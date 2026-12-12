// 街の画面（Canvas 2D・横スクロール多層パノラマ）
// 計算はしない。app.js から「表示する猫」と「施設の状態」を受け取って描くだけ
import { sprite, lookOf, SPRITE_W, SPRITE_H } from './sprites.js';

const WH = 180;                 // 街の高さ（ドット）
const GROUND = 146;             // 建物の足元
const LANES = [155, 164, 173];  // 猫の足元
export const WORLD_W = 940;
export const ZONES = {
  harbor: { x0: 0, x1: 215, door: 165 },
  salon: { x0: 215, x1: 355, door: 285 },
  cafe: { x0: 355, x1: 500, door: 425 },
  park: { x0: 500, x1: 660, door: 585 },
  dojo: { x0: 660, x1: 800, door: 730 },
  tower: { x0: 800, x1: 940, door: 860 },
};
const WALK_MIN = 84, WALK_MAX = WORLD_W - 30;
const BENCHES = [530, 640, 352];
export const TOPS = {};
const tierOf = f => !f || !f.built ? 0 : f.level >= 75 ? 4 : f.level >= 35 ? 3 : f.level >= 10 ? 2 : 1;
const rr = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// 時間帯
export function periodOf(d = new Date()) {
  const h = d.getHours();
  return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'evening' : 'night';
}
const SKY = {
  morning: ['#8fc6ef', '#b4dcf4', '#e8eecf', '#fbe3b4'],
  day: ['#5aa7e6', '#7dbcef', '#a6d3f5', '#cbe7f8'],
  evening: ['#3d4a8a', '#8b5a8e', '#e07a5f', '#f6b26b'],
  night: ['#0d1330', '#16204a', '#22305e', '#2f3f70'],
};
const HILL = { morning: ['#9cc5a1', '#7fae8b'], day: ['#8cc48f', '#6aa978'], evening: ['#6b5a7a', '#4f4466'], night: ['#1f2b4a', '#18223c'] };

// ---------- 静止した絵（建物・通り）をまとめて描いておく ----------
function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function windows(g, x, y, cols, rows, lit, dx = 8, dy = 9) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    R(g, x + i * dx, y + j * dy, 5, 5, lit ? '#ffd76a' : '#8fb6d6');
    R(g, x + i * dx, y + j * dy + 5, 5, 1, '#00000030');
  }
}
function roofSlope(g, x, y, w, c, steps = 4) {
  for (let k = 0; k < steps; k++) R(g, x + k * 2, y - k * 2, w - k * 4, 2, c);
}
function emptyLot(g, z) {
  const x = z.x0 + 14, w = z.x1 - z.x0 - 28;
  R(g, x, GROUND - 3, w, 3, '#b58b5a');
  for (let i = 0; i <= w; i += 7) R(g, x + i, GROUND - 12, 2, 12, '#d8c09a');
  R(g, x, GROUND - 10, w + 2, 2, '#d8c09a');
  R(g, z.door - 10, GROUND - 26, 22, 12, '#f2e3c2'); R(g, z.door - 1, GROUND - 14, 2, 14, '#8a6a45');
  R(g, z.door - 7, GROUND - 22, 16, 2, '#b58b5a'); R(g, z.door - 7, GROUND - 18, 12, 2, '#b58b5a');
}

function drawHarbor(g, t, lit) {
  TOPS.harbor = GROUND - 30;
  // 海と桟橋
  R(g, 0, GROUND - 4, 74, WH - GROUND + 4, '#3d8fd1');
  R(g, 0, GROUND - 4, 74, 2, '#8cc8f2');
  for (let x = 60; x < 120; x += 6) { R(g, x, GROUND - 2, 5, 3, '#9b7650'); R(g, x + 1, GROUND + 1, 2, 10, '#6e5238'); }
  // 小舟
  R(g, 22, GROUND - 6, 26, 4, '#c0563f'); R(g, 25, GROUND - 3, 20, 2, '#8e3d2c'); R(g, 34, GROUND - 22, 2, 16, '#6e5238'); R(g, 36, GROUND - 20, 10, 10, '#f4f1e8');
  if (t === 0) { emptyLot(g, ZONES.harbor); return; }
  // 魚市場の屋台
  const x = 112, w = 78 + (t >= 3 ? 14 : 0), h = 30 + (t - 1) * 6;
  TOPS.harbor = GROUND - h - 10;
  R(g, x, GROUND - h, w, h, '#e9e3d6'); R(g, x, GROUND - 10, w, 10, '#c9b79a');
  for (let i = 0; i < w; i += 8) R(g, x + i, GROUND - h - 8, 4, 8, '#2f6fb3'), R(g, x + i + 4, GROUND - h - 8, 4, 8, '#f7f7f7');
  R(g, x - 2, GROUND - h - 10, w + 4, 2, '#24578c');
  for (let i = 0; i < Math.min(6, 2 + t); i++) { R(g, x + 6 + i * 12, GROUND - 14, 8, 3, '#9fb8c8'); R(g, x + 13 + i * 12, GROUND - 15, 2, 5, '#9fb8c8'); }
  windows(g, x + 8, GROUND - h + 6, Math.floor((w - 12) / 10), 1, lit, 10);
  if (t >= 2) { R(g, 196, GROUND - 12, 12, 12, '#b07d48'); R(g, 198, GROUND - 22, 10, 10, '#c28d55'); }
  if (t >= 3) { R(g, 6, GROUND - 52, 10, 48, '#f4f1e8'); for (let k = 0; k < 4; k++) R(g, 6, GROUND - 48 + k * 12, 10, 4, '#d1483c'); R(g, 4, GROUND - 58, 14, 6, lit ? '#ffe08a' : '#ccd'); }
  if (t >= 4) { R(g, 52, GROUND - 70, 3, 66, '#e0a526'); R(g, 52, GROUND - 70, 36, 3, '#e0a526'); R(g, 84, GROUND - 67, 1, 20, '#555'); }
}
function drawSalon(g, t, lit) {
  const z = ZONES.salon; TOPS.salon = GROUND - 30; if (t === 0) return emptyLot(g, z);
  const x = 228, w = 112, h = 40 + (t - 1) * 14;
  TOPS.salon = GROUND - h - (t >= 4 ? 18 : 8);
  R(g, x, GROUND - h, w, h, '#f2b8c6'); R(g, x, GROUND - h, w, 3, '#e79ab0');
  roofSlope(g, x - 4, GROUND - h, w + 8, '#7a3b52', 4);
  windows(g, x + 8, GROUND - h + 10, 4, Math.max(1, Math.floor((h - 30) / 14)), lit, 26, 14);
  R(g, z.door - 7, GROUND - 22, 14, 22, '#7a3b52'); R(g, z.door - 5, GROUND - 20, 10, 18, lit ? '#ffd76a' : '#c9e2f2');
  for (let k = 0; k < 7; k++) R(g, z.door + 12, GROUND - 24 + k * 3, 3, 2, k % 2 ? '#d1483c' : '#f7f7f7');
  R(g, x + 20, GROUND - h + 2 - 0, 72, 7, '#fff3f6');
  if (t >= 3) for (let i = 0; i < 4; i++) R(g, x + 8 + i * 26, GROUND - 34, 8, 3, '#e86f9b');
  if (t >= 4) { R(g, x + w / 2 - 6, GROUND - h - 18, 12, 10, '#ff6f9c'); R(g, x + w / 2 - 2, GROUND - h - 8, 4, 4, '#ff6f9c'); }
}
function drawCafe(g, t, lit) {
  const z = ZONES.cafe; TOPS.cafe = GROUND - 30; if (t === 0) return emptyLot(g, z);
  const x = 368, w = 118, h = 38 + (t >= 3 ? 16 : 0) + (t >= 4 ? 12 : 0);
  TOPS.cafe = GROUND - h - 12;
  R(g, x, GROUND - h, w, h, '#f3e2c4'); roofSlope(g, x - 4, GROUND - h, w + 8, '#8a5a3b', 3);
  for (let i = 0; i < w; i += 8) R(g, x + i, GROUND - 30, 4, 7, '#c8423a'), R(g, x + i + 4, GROUND - 30, 4, 7, '#fff7ee');
  R(g, x, GROUND - 23, w, 1, '#a63530');
  windows(g, x + 10, GROUND - 19, 5, 1, lit, 20);
  if (h > 40) windows(g, x + 10, GROUND - h + 8, 5, Math.floor((h - 40) / 12), lit, 20, 12);
  R(g, z.door - 6, GROUND - 20, 12, 20, '#8a5a3b');
  const tables = t >= 2 ? 3 : 1;
  for (let i = 0; i < tables; i++) { const tx = x + 6 + i * 40; R(g, tx, GROUND + 4, 12, 2, '#fff'); R(g, tx + 5, GROUND + 6, 2, 6, '#8a5a3b'); R(g, tx + 3, GROUND - 6, 6, 9, '#2f8f6a'); }
  R(g, x + 30, GROUND - h - 2 - 10, 56, 10, '#fff7ee'); R(g, x + 52, GROUND - h - 10, 12, 6, '#c8423a');
}
function tree(g, x, s, c1 = '#3f8f4e', c2 = '#57a862') {
  R(g, x - 2, GROUND - 14 * s, 4, 14 * s, '#7a5634');
  R(g, x - 10 * s, GROUND - 26 * s, 20 * s, 14 * s, c1); R(g, x - 7 * s, GROUND - 32 * s, 14 * s, 8 * s, c1); R(g, x - 6 * s, GROUND - 28 * s, 8 * s, 6 * s, c2);
}
function drawPark(g, t, lit) {
  const z = ZONES.park; TOPS.park = GROUND - (t >= 2 ? 40 : 34); if (t === 0) { TOPS.park = GROUND - 30; return emptyLot(g, z); }
  R(g, z.x0 + 6, GROUND - 3, z.x1 - z.x0 - 12, 3, '#6aa85a');
  tree(g, 520, 1); tree(g, 640, 1);
  if (t >= 2) { tree(g, 560, 1.2); tree(g, 612, 0.9, '#4a9a58', '#6abb6f'); }
  // 木材置き場
  const piles = 1 + t;
  for (let i = 0; i < piles; i++) { R(g, 588 + (i % 3) * 7, GROUND - 6 - Math.floor(i / 3) * 5, 6, 5, '#b98a52'); R(g, 589 + (i % 3) * 7, GROUND - 5 - Math.floor(i / 3) * 5, 2, 2, '#e3c08a'); }
  if (t >= 3) { R(g, 548, GROUND - 4, 24, 4, '#b8c4cc'); R(g, 556, GROUND - 14, 8, 10, '#b8c4cc'); R(g, 558, GROUND - 20, 4, 6, '#8fc8f2'); }
  if (t >= 4) { R(g, 616, GROUND - 26, 30, 26, '#a0703f'); roofSlope(g, 612, GROUND - 26, 38, '#6e4a2a', 3); }
  // ベンチ
  for (const bx of BENCHES.filter(b => b > z.x0 && b < z.x1)) { R(g, bx - 9, GROUND + 3, 18, 2, '#a0703f'); R(g, bx - 8, GROUND + 5, 2, 4, '#6e4a2a'); R(g, bx + 6, GROUND + 5, 2, 4, '#6e4a2a'); R(g, bx - 9, GROUND - 2, 18, 2, '#a0703f'); }
  if (lit) { R(g, 503, GROUND - 30, 2, 30, '#555'); R(g, 501, GROUND - 34, 6, 4, '#ffe08a'); }
}
function drawDojo(g, t, lit) {
  const z = ZONES.dojo; TOPS.dojo = GROUND - 30; if (t === 0) return emptyLot(g, z);
  const x = 674, w = 112, h = 34 + (t - 1) * 8;
  TOPS.dojo = GROUND - h - (t >= 4 ? 40 : 14);
  R(g, x, GROUND - h, w, h, '#f4efe2'); for (let i = 0; i <= w; i += 16) R(g, x + i, GROUND - h, 3, h, '#5a3f2a');
  R(g, x, GROUND - 6, w, 6, '#5a3f2a');
  const roof = (y, ww, xx) => { R(g, xx - 8, y, ww + 16, 4, '#3d3f4a'); R(g, xx - 4, y - 4, ww + 8, 4, '#4b4e5a'); R(g, xx + 4, y - 8, ww - 8, 4, '#3d3f4a'); R(g, xx - 10, y + 2, 4, 3, '#3d3f4a'); R(g, xx + ww + 6, y + 2, 4, 3, '#3d3f4a'); };
  roof(GROUND - h - 4, w, x);
  if (t >= 4) { R(g, x + 28, GROUND - h - 30, 56, 18, '#f4efe2'); roof(GROUND - h - 32, 56, x + 28); }
  R(g, z.door - 8, GROUND - 24, 16, 24, '#5a3f2a'); R(g, z.door - 6, GROUND - 22, 12, 22, lit ? '#ffcf7a' : '#e8dcc0');
  R(g, x + 30, GROUND - h + 6, 52, 8, '#fff'); R(g, x + 36, GROUND - h + 8, 40, 4, '#222');
  if (t >= 3) { R(g, 664, GROUND - 40, 4, 40, '#c8423a'); R(g, 788, GROUND - 40, 4, 40, '#c8423a'); R(g, 660, GROUND - 44, 136, 4, '#c8423a'); }
}
function drawTower(g, floors, lit) {
  const z = ZONES.tower, x = 830, w = 60;
  const h = Math.min(120, 8 + floors * 0.62);
  TOPS.tower = GROUND - (floors > 0 ? h + 20 : 12);
  R(g, x - 6, GROUND - 6, w + 12, 6, '#8d8f99');
  if (floors <= 0) { R(g, x, GROUND - 10, w, 4, '#b8bac4'); return; }
  R(g, x, GROUND - h, w, h, '#e7e2f2'); R(g, x + w - 8, GROUND - h, 8, h, '#cfc8e3');
  const rows = Math.floor((h - 12) / 7);
  for (let j = 0; j < rows; j++) for (let i = 0; i < 5; i++) R(g, x + 6 + i * 10, GROUND - h + 6 + j * 7, 5, 4, lit && (i * 7 + j * 3) % 4 ? '#ffd76a' : '#9fb6d8');
  R(g, x - 4, GROUND - h - 4, w + 8, 4, '#7b6aa8'); R(g, x + w / 2 - 1, GROUND - h - 16, 2, 12, '#7b6aa8'); R(g, x + w / 2 - 2, GROUND - h - 19, 4, 3, lit ? '#ff6f6f' : '#c9c3dd');
  R(g, z.door - 6, GROUND - 16, 12, 16, '#7b6aa8');
}
function drawStreet(g, lit) {
  R(g, 74, GROUND, WORLD_W - 74, 5, '#cfc3ad'); R(g, 74, GROUND, WORLD_W - 74, 1, '#e8ddc6');
  R(g, 74, GROUND + 5, WORLD_W - 74, WH - GROUND - 5, '#8f8a86');
  for (let x = 74; x < WORLD_W; x += 10) R(g, x, GROUND + 5 + ((x / 10) % 2) * 9, 9, 1, '#7d7874');
  R(g, 74, WH - 3, WORLD_W - 74, 3, '#cfc3ad');
  for (let x = 200; x < WORLD_W; x += 230) { R(g, x, GROUND - 34, 2, 34, '#4b4e5a'); R(g, x - 2, GROUND - 38, 6, 4, lit ? '#ffe08a' : '#9aa'); if (lit) R(g, x - 6, GROUND - 2, 14, 2, '#ffe08a55'); }
}
function drawFar(g, period, w) {
  const [h1, h2] = HILL[period];
  for (let x = 0; x < w; x += 2) {
    const y1 = 100 + Math.round(12 * Math.sin(x / 47) + 6 * Math.sin(x / 13));
    R(g, x, y1, 2, WH - y1, h1);
    const y2 = 118 + Math.round(8 * Math.sin(x / 31 + 1) + 4 * Math.sin(x / 9));
    R(g, x, y2, 2, WH - y2, h2);
  }
  // 遠くの家並み
  for (let x = 20; x < w; x += 37) { const hh = 10 + ((x * 7) % 13); R(g, x, 126 - hh, 14, hh + 30, period === 'night' ? '#141b33' : '#7f97a8'); if (period === 'night') R(g, x + 4, 130 - hh, 2, 2, '#ffd76a'); }
}

// ---------- 猫の行動 ----------
function newWalker(entry, k) {
  const c = entry.cat, home = ZONES[entry.ind] || ZONES.salon;
  return {
    entry, look: lookOf(c), ind: entry.ind,
    x: Math.min(WALK_MAX, Math.max(WALK_MIN, home.door + rr(-50, 50))), y: LANES[k % 3], ty: LANES[k % 3],
    dir: Math.random() < 0.5 ? 1 : -1, act: 'sit', t: rr(0.5, 4), dur: 3, tx: null, goal: null,
    walkAcc: Math.random() * 4, nextBlink: rr(1, 5), blinkT: 0, zT: 0, popT: rr(2, 5), flipBack: false,
  };
}
const DUR = { sit: [3, 8], sleep: [10, 30], groom: [2.5, 5], hop: [0.55, 0.55], pounce: [1.15, 1.15], look: [1.2, 2], work: [12, 35], bench: [10, 25], play: [3, 5] };

// ---------- 本体 ----------
export class TownStage {
  constructor(canvas, cb = {}) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.cb = cb;
    this.walkers = []; this.pops = []; this.facilities = {}; this.shares = {}; this.floors = 0; this.names = {};
    this.camX = 120; this.vx = 0; this.viewMode = false; this.running = false; this.last = 0; this.acc = 0;
    this.period = periodOf(); this.staticKey = '';
    this.near = document.createElement('canvas'); this.near.width = WORLD_W; this.near.height = WH;
    this.far = document.createElement('canvas'); this.far.width = WORLD_W; this.far.height = WH;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.bindInput();
    this.io = new IntersectionObserver(es => { this.visible = es[0].isIntersecting; });
    this.io.observe(canvas); this.visible = true;
    this.loop = this.loop.bind(this);
  }
  setData({ showcase, facilities, shares, floors, names }) {
    const old = new Map(this.walkers.map(w => [w.entry.cat.id, w]));
    this.walkers = showcase.map((e, k) => { const w = old.get(e.cat.id); if (w) { w.entry = e; w.ind = e.ind; return w; } return newWalker(e, k); });
    this.facilities = facilities; this.shares = shares || {}; this.floors = floors || 0; this.names = names || {};
    this.rebuildStatic();
  }
  rebuildStatic(force) {
    this.period = periodOf();
    const lit = this.period === 'night' || this.period === 'evening';
    const key = [this.period, Object.entries(this.facilities).map(([k, f]) => k + tierOf(f)).join(','), Math.floor(this.floors / 3)].join('|');
    if (key === this.staticKey && !force) return; this.staticKey = key;
    const g = this.near.getContext('2d'); g.clearRect(0, 0, WORLD_W, WH);
    drawStreet(g, lit);
    drawHarbor(g, tierOf(this.facilities.harbor), lit); drawSalon(g, tierOf(this.facilities.salon), lit);
    drawCafe(g, tierOf(this.facilities.cafe), lit); drawPark(g, tierOf(this.facilities.park), lit);
    drawDojo(g, tierOf(this.facilities.dojo), lit); drawTower(g, this.floors, lit);
    const f = this.far.getContext('2d'); f.clearRect(0, 0, WORLD_W, WH); drawFar(f, this.period, WORLD_W);
  }
  resize() {
    const dpr = Math.min(this.viewMode ? 1.5 : 2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.cv.clientWidth * dpr)), h = Math.max(1, Math.round(this.cv.clientHeight * dpr));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    // 横に見える幅（ドット）を画面の幅から決める：スマホ約190・PC約320
    const cssW = Math.max(1, this.cv.clientWidth);
    const viewW = Math.min(460, Math.max(190, cssW / 2.6));
    const s = Math.max(w / viewW, h / 230);   // 縦に長い画面でも空ばかりにしない
    this.s = s; this.viewW = w / s; this.viewH = h / s; this.oy = this.viewH - WH; this.dpr = dpr;
    this.clampCam();
  }
  clampCam() { this.camX = Math.max(0, Math.min(Math.max(0, WORLD_W - this.viewW), this.camX)); }
  setViewMode(on) { this.viewMode = on; this.resize(); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); requestAnimationFrame(this.loop); }
  stop() { this.running = false; }

  bindInput() {
    const cv = this.cv; let down = null;
    cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, cam: this.camX, moved: false, t: performance.now() }; cv.setPointerCapture(e.pointerId); this.vx = 0; });
    cv.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 5) down.moved = true;
      if (down.moved) { const nx = down.cam - dx * this.dpr / this.s; this.vx = (nx - this.camX) / Math.max(1, (performance.now() - (down.lt || down.t))) * 16; down.lt = performance.now(); this.camX = nx; this.clampCam(); }
    });
    cv.addEventListener('pointerup', e => {
      if (down && !down.moved) this.tap(e);
      down = null;
    });
    cv.addEventListener('pointercancel', () => { down = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); this.camX += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / this.s * this.dpr; this.clampCam(); }, { passive: false });
  }
  toWorld(e) {
    const r = this.cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * this.dpr / this.s + this.camX, y: (e.clientY - r.top) * this.dpr / this.s - this.oy };
  }
  tap(e) {
    const p = this.toWorld(e);
    const hit = [...this.walkers].sort((a, b) => b.y - a.y).find(w => p.x >= w.x - 2 && p.x <= w.x + SPRITE_W + 2 && p.y >= w.y - SPRITE_H - 4 && p.y <= w.y + 2);
    if (hit) { hit.act = 'hop'; hit.t = hit.dur = 0.55; this.pop(hit, pick(['♡', '💕', '😻'])); this.cb.onTapCat && this.cb.onTapCat(hit.entry); return; }
    if (p.y < GROUND + 2) for (const [ind, z] of Object.entries(ZONES)) if (p.x >= z.x0 && p.x < z.x1) { this.cb.onTapFacility && this.cb.onTapFacility(ind); return; }
  }
  pop(w, txt) { this.pops.push({ x: w.x + SPRITE_W / 2, y: w.y - SPRITE_H - 2, txt, t: 0 }); if (this.pops.length > 40) this.pops.shift(); }

  // ---- 行動を選ぶ ----
  next(w) {
    w.flipBack && (w.dir *= -1, w.flipBack = false);
    const f = this.facilities[w.ind], built = f && f.built, night = this.period === 'night';
    const pWork = !built ? 0 : w.entry.staff ? 0.8 : 0.22 + 0.5 * (this.shares[w.ind] || 0);
    const r = Math.random();
    if (r < pWork) return this.walkTo(w, (ZONES[w.ind] || ZONES.salon).door + rr(-16, 16), 'work');
    const opts = [['wander', 3], ['sit', 1.6], ['sleep', night ? 4 : 0.6], ['groom', 1], ['hop', 0.7], ['pounce', 0.5], ['look', 0.6], ['bench', 0.9], ['play', 0.8], ['wait', built ? 0 : 1.5]];
    let s = Math.random() * opts.reduce((a, o) => a + o[1], 0), act = 'sit';
    for (const [a, wt] of opts) { s -= wt; if (s <= 0) { act = a; break; } }
    if (act === 'wander') return this.walkTo(w, Math.min(WALK_MAX, Math.max(WALK_MIN, w.x + rr(-120, 120))), null);
    if (act === 'bench') return this.walkTo(w, pick(BENCHES) - 12 + rr(-3, 3), 'bench', LANES[0]);
    if (act === 'wait') return this.walkTo(w, (ZONES[w.ind] || ZONES.salon).door + rr(-20, 20), 'sit');
    if (act === 'play') {
      const mate = this.walkers.find(o => o !== w && Math.abs(o.x - w.x) < 60 && o.act !== 'walk' && o.act !== 'sleep');
      if (mate) { this.start_(mate, 'play'); mate.dir = w.x > mate.x ? 1 : -1; w.dir = -mate.dir; }
    }
    this.start_(w, act);
  }
  start_(w, act) { const d = DUR[act] || [2, 4]; w.act = act; w.t = w.dur = rr(d[0], d[1]); if (act === 'look') { w.dir *= -1; w.flipBack = true; } }
  walkTo(w, tx, goal, ty) {
    w.act = 'walk'; w.tx = Math.min(WALK_MAX, Math.max(WALK_MIN, tx)); w.goal = goal; w.ty = ty ?? pick(LANES);
    w.dir = w.tx >= w.x ? 1 : -1; w.t = w.dur = 99;
  }

  update(dt) {
    for (const w of this.walkers) {
      w.t -= dt;
      w.nextBlink -= dt; if (w.nextBlink <= 0) { w.blinkT = 0.14; w.nextBlink = rr(2, 6); }
      if (w.blinkT > 0) w.blinkT -= dt;
      if (w.act === 'walk') {
        const sp = w.goal === 'play' ? 22 : 12;
        w.walkAcc += dt * 7;
        const dx = w.tx - w.x;
        if (Math.abs(dx) <= sp * dt + 0.5) { w.x = w.tx; const g = w.goal; w.goal = null; if (g) this.start_(w, g); else this.next(w); }
        else w.x += Math.sign(dx) * sp * dt;
        w.y += Math.sign(w.ty - w.y) * Math.min(Math.abs(w.ty - w.y), 8 * dt);
      } else if (w.t <= 0) this.next(w);
      if (w.act === 'work') { w.popT -= dt; if (w.popT <= 0) { w.popT = rr(3, 7); const f = this.facilities[w.ind]; if (f && f.built) this.pop(w, ({ harbor: '🐟', salon: '🪙', cafe: '💗', park: '🪵', dojo: '✨' })[w.ind]); } }
      if (w.act === 'sleep') { w.zT -= dt; if (w.zT <= 0) { w.zT = rr(2, 3.5); this.pop(w, '💤'); } }
    }
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter(p => p.t < 1.4);
    if (this.viewMode && !this.drag) { this.camX += (this.autoDir || (this.autoDir = 1)) * 5 * dt; if (this.camX <= 0 || this.camX >= WORLD_W - this.viewW) { this.autoDir *= -1; this.clampCam(); } }
    else if (Math.abs(this.vx) > 0.05) { this.camX += this.vx; this.vx *= 0.9; this.clampCam(); }
  }

  pose(w, time) {
    let legs = 0, tail = 0, blink = w.blinkT > 0, y = 0, sx = 1, sy = 1;
    const k = 1 - w.t / w.dur;
    switch (w.act) {
      case 'walk': legs = Math.floor(w.walkAcc) % 4; y = -Math.abs(Math.sin(w.walkAcc * Math.PI)) * 1.2; tail = Math.floor(w.walkAcc / 4) % 2 ? 0 : 2; break;
      case 'sit': case 'bench': legs = 'loaf'; y = 2; tail = Math.floor(w.t / 0.45) % 2 + 1; break;
      case 'work': legs = 'loaf'; y = 2; tail = Math.floor(w.t / 0.3) % 2 + 1; if (Math.floor(w.t * 1.5) % 5 === 0) { legs = 0; y = -1; } break;
      case 'sleep': legs = 'loaf'; y = 2; blink = true; sy = 1 + 0.04 * Math.sin(time / 600); break;
      case 'groom': legs = 0; blink = true; sx = 1 + 0.15 * Math.sin(Math.PI * k); sy = 1 - 0.12 * Math.sin(Math.PI * k); break;
      case 'hop': legs = 1; y = -Math.sin(Math.PI * Math.min(1, k)) * 9; tail = 1; break;
      case 'pounce': if (k < 0.45) { sy = 0.84; sx = 1.1; y = 1; tail = Math.floor(w.t / 0.08) % 2 + 1; } else { legs = 1; y = -Math.sin(Math.PI * (k - 0.45) / 0.55) * 12; tail = 1; } break;
      case 'play': legs = Math.floor(time / 180) % 4; y = -Math.abs(Math.sin(time / 160)) * 6; tail = 1; break;
      case 'look': tail = Math.floor(w.t / 0.3) % 2 + 1; break;
    }
    return { legs, tail, blink, y, sx, sy };
  }

  draw(time) {
    const g = this.g, s = this.s, W = this.cv.width, H = this.cv.height, oy = this.oy;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    // 空
    const sky = SKY[this.period], skyH = (oy + 128) * s;
    for (let i = 0; i < 4; i++) { g.fillStyle = sky[i]; g.fillRect(0, Math.floor(skyH * i / 4), W, Math.ceil(skyH / 4) + 1); }
    if (this.period === 'night') { g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { const x = ((i * 97) % 600) - this.camX * 0.2, y = (i * 53) % 110 + oy; g.fillRect(((x % this.viewW) + this.viewW) % this.viewW * s, y * s, s, s); } }
    else { g.fillStyle = '#ffffffcc'; for (let i = 0; i < 4; i++) { const x = ((i * 230 + time / 400) % (WORLD_W + 80)) - 60 - this.camX * 0.3, y = 30 + (i * 37) % 50 + oy; g.fillRect(x * s, y * s, 34 * s, 6 * s); g.fillRect((x + 8) * s, (y - 4) * s, 18 * s, 4 * s); } }
    // 遠景（ゆっくり動く）と 街並み
    const fx = this.camX * 0.5;
    g.drawImage(this.far, fx, 0, this.viewW, WH, 0, oy * s, this.viewW * s, WH * s);
    g.drawImage(this.near, this.camX, 0, this.viewW, WH, 0, oy * s, this.viewW * s, WH * s);
    // ここから街の座標で描く
    g.setTransform(s, 0, 0, s, -this.camX * s, oy * s);
    // 波
    g.fillStyle = '#bfe3fb';
    for (let i = 0; i < 6; i++) { const x = (i * 13 + time / 120) % 70; g.fillRect(x, GROUND + 6 + (i % 3) * 9, 5, 1); }
    // 猫（奥の列から）
    const ws = this.walkers.filter(w => w.x + SPRITE_W > this.camX - 4 && w.x < this.camX + this.viewW + 4).sort((a, b) => a.y - b.y);
    for (const w of ws) {
      const p = this.pose(w, time), img = sprite(w.look, p.legs, p.tail, p.blink);
      const bx = Math.round(w.x), by = Math.round(w.y + p.y);
      g.fillStyle = '#0000002a'; g.fillRect(bx + 4, Math.round(w.y) - 1, 16, 2);
      g.save(); g.translate(bx + SPRITE_W / 2, by); g.scale(w.dir * p.sx, p.sy); g.drawImage(img, -SPRITE_W / 2, -SPRITE_H); g.restore();
      if (w.entry.staff) { g.fillStyle = { manager: '#f5b84a', sign: '#ff8fb1', ace: '#6aa8ff' }[w.entry.staff] || '#fff'; g.fillRect(bx + 2, by - SPRITE_H - 2, 4, 3); g.fillStyle = '#2a1f1a'; g.fillRect(bx + 3, by - SPRITE_H + 1, 2, 1); }
      if (w.entry.cat.puchi) { g.fillStyle = '#f6c945'; g.fillRect(bx + 15, by - SPRITE_H - 3, 5, 2); g.fillRect(bx + 15, by - SPRITE_H - 5, 1, 2); g.fillRect(bx + 17, by - SPRITE_H - 5, 1, 2); g.fillRect(bx + 19, by - SPRITE_H - 5, 1, 2); }
    }
    // 画面の座標で：施設の札・吹き出し
    g.setTransform(1, 0, 0, 1, 0, 0);
    const fs = Math.max(11, Math.round(5.2 * s)) ;
    g.font = `600 ${fs}px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [ind, z] of Object.entries(ZONES)) {
      const cx = ((z.x0 + z.x1) / 2 - this.camX) * s; if (cx < -200 || cx > W + 200) continue;
      const f = this.facilities[ind];
      const label = ind === 'tower' ? `タワー ${this.floors}階` : !f || !f.built ? `${this.names[ind] || ind}（空き地）` : `${this.names[ind] || ind} Lv${f.level}${f.over ? ' 満員' : ''}`;
      const tw = g.measureText(label).width + fs, y = Math.max(fs * 1.1, ((TOPS[ind] ?? GROUND - 40) - 8 + oy) * s);
      g.fillStyle = '#1b1d26cc'; roundRect(g, cx - tw / 2, y - fs * 0.8, tw, fs * 1.6, fs * 0.5); g.fill();
      g.fillStyle = f && f.over ? '#f5b84a' : '#f1f2f6'; g.fillText(label, cx, y + 1);
    }
    g.font = `${Math.round(fs * 1.1)}px sans-serif`;
    for (const p of this.pops) {
      g.globalAlpha = Math.max(0, 1 - p.t / 1.4);
      g.fillText(p.txt, (p.x - this.camX) * s, (p.y + oy - p.t * 10) * s);
    }
    g.globalAlpha = 1;
  }

  loop(now) {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    if (document.visibilityState !== 'visible' || !this.visible) { this.last = now; return; }
    const fps = this.viewMode ? 12 : 30, frame = 1000 / fps;
    if (now - this.last < frame - 2) return;
    const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
    if (Math.random() < dt / 60 && periodOf() !== this.period) this.rebuildStatic();
    this.update(dt); this.draw(now);
  }
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

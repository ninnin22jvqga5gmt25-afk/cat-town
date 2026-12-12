// 施設の中の画面（Canvas 2D）。働いている猫を持ち場に並べて、仕事の動きをさせる
// 計算はしない。app.js から「施設」「レベル」「中にいる猫」を受け取って描くだけ
import { sprite, lookOf, SPRITE_W, SPRITE_H } from './sprites.js';
import { periodOf } from './scene.js';

export const RW = 240, RH = 135;
const rr = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }
const tierOf = lv => lv >= 75 ? 4 : lv >= 35 ? 3 : lv >= 10 ? 2 : 1;
// 中に入れる猫の数（レベルが上がるほど持ち場が増える）
export const slotsFor = lv => [0, 5, 7, 9, 11][tierOf(lv)];

// ---------- 小物 ----------
const ITEM = {
  fish: (g, x, y) => { R(g, x, y, 6, 2, '#8fb0c8'); R(g, x + 1, y, 4, 1, '#c3d6e4'); R(g, x + 6, y - 1, 2, 4, '#8fb0c8'); R(g, x + 1, y, 1, 1, '#223'); },
  log: (g, x, y) => { R(g, x, y - 1, 8, 3, '#a8763f'); R(g, x, y - 1, 2, 3, '#e3c08a'); },
  cup: (g, x, y) => { R(g, x - 1, y + 2, 7, 1, '#e8e2d6'); R(g, x, y - 1, 5, 3, '#fff'); R(g, x + 1, y - 1, 3, 1, '#7a4a2a'); },
  coin: (g, x, y) => { R(g, x, y - 1, 4, 4, '#f5c542'); R(g, x + 1, y, 2, 2, '#e0a526'); },
};

// ---------- 部屋の絵 ----------
function sky(g, lit) {
  const c = lit ? ['#2a2f5e', '#4a4a7a', '#7a5a7e'] : ['#7dbcef', '#a6d3f5', '#cbe7f8'];
  for (let i = 0; i < 3; i++) R(g, 0, i * 20, RW, 20, c[i]);
}
function wall(g, c1, c2, h = 96) { R(g, 0, 0, RW, h, c1); for (let x = 0; x < RW; x += 16) R(g, x, 0, 1, h, c2); }
function floorBoards(g, y, c1, c2) { R(g, 0, y, RW, RH - y, c1); for (let yy = y + 6; yy < RH; yy += 8) R(g, 0, yy, RW, 1, c2); }
function win(g, x, y, w, h, lit) {
  R(g, x - 2, y - 2, w + 4, h + 4, '#6b4a33');
  R(g, x, y, w, h, lit ? '#2a3360' : '#a9d6f5'); R(g, x + w / 2 - 1, y, 2, h, '#6b4a33'); R(g, x, y + h / 2 - 1, w, 2, '#6b4a33');
  if (lit) { R(g, x + 3, y + 3, 1, 1, '#fff'); R(g, x + w - 6, y + 5, 1, 1, '#fff'); }
}
function lamp(g, x, lit) { R(g, x, 0, 1, 10, '#555'); R(g, x - 4, 10, 9, 4, lit ? '#ffd76a' : '#e8d8a8'); if (lit) R(g, x - 10, 14, 21, 2, '#ffd76a33'); }

const ROOMS = {
  // 漁港：桟橋で釣り、魚を運ぶ、市場で売る
  harbor(g, t, lit) {
    sky(g, lit);
    R(g, 0, 60, RW, 75, '#3d8fd1'); R(g, 0, 60, RW, 2, '#8cc8f2');
    for (let i = 0; i < 14; i++) R(g, (i * 37) % RW, 70 + (i * 17) % 60, 6, 1, '#7ab8e8');
    // 桟橋
    R(g, 0, 96, 168, 5, '#9b7650'); R(g, 0, 96, 168, 1, '#c09a6a');
    for (let x = 6; x < 168; x += 22) R(g, x, 101, 4, 14, '#6e5238');
    R(g, 0, 114, RW, 21, '#b8aa94'); R(g, 0, 114, RW, 2, '#d6cab2'); for (let x = 0; x < RW; x += 14) R(g, x, 124 + (x / 14 % 2) * 5, 1, 5, '#9c8f78');
    // 市場
    R(g, 168, 40, 72, 95, '#e9e3d6'); R(g, 168, 96, 72, 39, '#c9b79a');
    for (let x = 168; x < RW; x += 8) { R(g, x, 32, 4, 10, '#2f6fb3'); R(g, x + 4, 32, 4, 10, '#f7f7f7'); }
    R(g, 166, 30, 76, 2, '#24578c');
    R(g, 174, 108, 62, 6, '#b08a5a'); R(g, 174, 108, 62, 1, '#d8b88a');
    for (let i = 0; i < 4 + t; i++) ITEM.fish(g, 178 + (i % 6) * 9, 105 - Math.floor(i / 6) * 3);
    // 木箱
    for (let i = 0; i < 1 + t; i++) { const x = 140 + (i % 2) * 12, y = 84 - Math.floor(i / 2) * 9; R(g, x, y, 11, 10, '#b07d48'); R(g, x, y + 4, 11, 1, '#8a5f33'); }
    if (t >= 3) { R(g, 214, 2, 22, 26, '#f4f1e8'); for (let k = 0; k < 3; k++) R(g, 214, 6 + k * 8, 22, 3, '#d1483c'); }
    if (lit) for (const x of [60, 130]) { R(g, x, 70, 2, 26, '#555'); R(g, x - 2, 66, 6, 4, '#ffe08a'); }
  },
  // 毛づくろいサロン：鏡と椅子、お客さんを手入れする
  salon(g, t, lit) {
    wall(g, '#f6d3dc', '#efc1ce'); floorBoards(g, 96, '#d9b4a0', '#c69d88');
    R(g, 0, 92, RW, 4, '#e79ab0');
    for (let i = 0; i < 4; i++) {
      const x = 14 + i * 58;
      R(g, x, 28, 30, 38, '#b88fa0'); R(g, x + 2, 30, 26, 34, lit ? '#9fb3d8' : '#d6ecf7'); R(g, x + 5, 33, 3, 10, '#ffffff99');
      R(g, x + 3, 104, 24, 4, '#7a3b52'); R(g, x + 13, 108, 4, 12, '#555'); R(g, x + 7, 120, 16, 2, '#555');
    }
    R(g, 0, 70, RW, 3, '#fff3f6');
    for (let i = 0; i < 2 + t; i++) R(g, 8 + i * 22, 74, 4, 6, ['#ff8fb1', '#6aa8ff', '#6fd08c', '#f5b84a'][i % 4]);
    if (t >= 3) for (let i = 0; i < 6; i++) R(g, 12 + i * 40, 8, 8, 6, '#ff6f9c');
    lamp(g, 60, lit); lamp(g, 180, lit);
  },
  // 猫カフェ：カウンター、テーブル、運ぶ猫とくつろぐ猫
  cafe(g, t, lit) {
    wall(g, '#f3e2c4', '#ead3ad'); floorBoards(g, 96, '#a8784f', '#8f6340');
    win(g, 20, 22, 36, 28, lit); win(g, 184, 22, 36, 28, lit);
    for (let x = 0; x < RW; x += 10) { R(g, x, 4, 5, 8, '#c8423a'); R(g, x + 5, 4, 5, 8, '#fff7ee'); }
    // カウンター
    R(g, 86, 64, 70, 32, '#8a5a3b'); R(g, 84, 62, 74, 4, '#c0895a');
    R(g, 92, 54, 6, 8, '#fff'); R(g, 100, 50, 10, 12, '#555'); R(g, 112, 56, 5, 6, '#fff');
    for (let i = 0; i < 3; i++) R(g, 130 + i * 8, 58, 5, 4, '#e3a3b0');
    // テーブル
    const tables = 2 + Math.min(2, t);
    for (let i = 0; i < tables; i++) { const x = TABLES[i]; R(g, x - 10, 112, 22, 3, '#fff'); R(g, x, 115, 2, 14, '#8a5a3b'); R(g, x - 4, 129, 10, 2, '#8a5a3b'); }
    for (let i = 0; i < 2 + t; i++) R(g, 6 + i * 9, 86, 5, 10, '#2f8f6a');
    lamp(g, 40, lit); lamp(g, 120, lit); lamp(g, 200, lit);
  },
  // 公園（林業）：木を切る、丸太を運ぶ
  park(g, t, lit) {
    sky(g, lit);
    for (let x = 0; x < RW; x += 2) { const y = 48 + Math.round(6 * Math.sin(x / 23)); R(g, x, y, 2, 60, lit ? '#2f4a52' : '#8cc48f'); }
    R(g, 0, 90, RW, 45, lit ? '#3d5a44' : '#6aa85a'); R(g, 0, 90, RW, 2, lit ? '#4f7058' : '#86c070');
    for (let i = 0; i < 20; i++) R(g, (i * 41) % RW, 96 + (i * 13) % 36, 2, 2, lit ? '#4f7058' : '#5a9a4c');
    const tree = (x, s = 1) => {
      R(g, x - 3, 96 - 34 * s, 6, 34 * s + 2, '#7a5634');
      R(g, x - 16 * s, 96 - 64 * s, 32 * s, 26 * s, '#3f8f4e'); R(g, x - 11 * s, 96 - 74 * s, 22 * s, 12 * s, '#3f8f4e'); R(g, x - 8 * s, 96 - 68 * s, 12 * s, 10 * s, '#57a862');
    };
    [30, 86, 150, 206].forEach((x, i) => tree(x, i % 2 ? 1.1 : 0.95));
    // 丸太置き場
    for (let i = 0; i < 3 + t * 2; i++) ITEM.log(g, 112 + (i % 4) * 9, 122 - Math.floor(i / 4) * 3);
    if (t >= 3) { R(g, 222, 98, 14, 18, '#a0703f'); R(g, 220, 96, 18, 3, '#6e4a2a'); }
    if (lit) { R(g, 118, 60, 2, 36, '#555'); R(g, 116, 56, 6, 4, '#ffe08a'); }
  },
  // 道場：畳、掛け軸、組手と瞑想
  dojo(g, t, lit) {
    wall(g, '#f4efe2', '#e6dcc4');
    for (let x = 0; x < RW; x += 40) R(g, x, 0, 4, 96, '#5a3f2a');
    R(g, 0, 0, RW, 6, '#5a3f2a');
    R(g, 104, 16, 32, 50, '#fff'); R(g, 102, 14, 36, 3, '#5a3f2a'); for (let k = 0; k < 4; k++) R(g, 116, 24 + k * 9, 8, 5, '#222');
    R(g, 0, 96, RW, 39, '#c9c27a');
    for (let x = 0; x < RW; x += 40) { R(g, x, 96, 1, 39, '#8a8450'); }
    R(g, 0, 115, RW, 1, '#8a8450'); R(g, 0, 96, RW, 2, '#6b6538');
    if (t >= 2) { R(g, 20, 70, 14, 26, '#c8423a'); R(g, 22, 66, 10, 4, '#c8423a'); }
    if (t >= 3) { R(g, 206, 70, 14, 26, '#c8423a'); R(g, 208, 66, 10, 4, '#c8423a'); }
    lamp(g, 60, lit); lamp(g, 180, lit);
  },
};

// 持ち場：kind（仕事の種類）・場所・向き。上から順に使う
const STATIONS = {
  harbor: [
    { kind: 'fish', x: 14, y: 96, dir: -1 }, { kind: 'counter', x: 196, y: 108, dir: -1, item: 'fish' }, { kind: 'carry', x: 110, x2: 172, y: 128, item: 'fish' },
    { kind: 'fish', x: 48, y: 96, dir: -1 }, { kind: 'fish', x: 82, y: 96, dir: -1 }, { kind: 'counter', x: 214, y: 108, dir: -1, item: 'coin' },
    { kind: 'carry', x: 60, x2: 170, y: 134, item: 'fish' }, { kind: 'fish', x: 116, y: 96, dir: -1 }, { kind: 'nap', x: 196, y: 134 },
    { kind: 'fish', x: 0, y: 96, dir: -1 }, { kind: 'carry', x: 6, x2: 120, y: 124, item: 'fish' },
  ],
  salon: [
    { kind: 'groom', x: 42, y: 118, dir: -1 }, { kind: 'groom', x: 100, y: 118, dir: -1 }, { kind: 'carry', x: 20, x2: 200, y: 132, item: 'cup' },
    { kind: 'groom', x: 158, y: 118, dir: -1 }, { kind: 'wait', x: 206, y: 132, dir: -1 }, { kind: 'groom', x: 214, y: 118, dir: -1 },
    { kind: 'nap', x: 4, y: 132 }, { kind: 'carry', x: 60, x2: 170, y: 126, item: 'coin' }, { kind: 'wait', x: 182, y: 134, dir: -1 },
    { kind: 'counter', x: 118, y: 90, dir: 1, item: 'coin' }, { kind: 'wait', x: 160, y: 134, dir: -1 },
  ],
  cafe: [
    { kind: 'counter', x: 106, y: 66, dir: 1, item: 'cup' }, { kind: 'guest', x: 16, y: 126, dir: 1, cupX: 44 }, { kind: 'carry', x: 60, x2: 180, y: 134, item: 'cup' },
    { kind: 'guest', x: 206, y: 126, dir: -1, cupX: 194 }, { kind: 'counter', x: 128, y: 66, dir: -1, item: 'cup' }, { kind: 'nap', x: 210, y: 132 },
    { kind: 'guest', x: 74, y: 126, dir: 1, cupX: 102 }, { kind: 'carry', x: 20, x2: 140, y: 106, item: 'cup' }, { kind: 'guest', x: 160, y: 126, dir: -1, cupX: 146 },
    { kind: 'play', x: 118, y: 134 }, { kind: 'play', x: 138, y: 134 },
  ],
  park: [
    { kind: 'chop', x: 4, y: 104, dir: 1 }, { kind: 'carry', x: 40, x2: 100, y: 124, item: 'log' }, { kind: 'chop', x: 120, y: 104, dir: 1 },
    { kind: 'chop', x: 60, y: 104, dir: 1 }, { kind: 'carry', x: 160, x2: 150, y: 130, item: 'log', rev: true }, { kind: 'chop', x: 176, y: 104, dir: 1 },
    { kind: 'nap', x: 210, y: 128 }, { kind: 'carry', x: 10, x2: 104, y: 132, item: 'log' }, { kind: 'chop', x: 212, y: 104, dir: -1 },
    { kind: 'play', x: 150, y: 134 }, { kind: 'play', x: 170, y: 134 },
  ],
  dojo: [
    { kind: 'spar', x: 50, y: 118, dir: 1 }, { kind: 'spar', x: 78, y: 118, dir: -1 }, { kind: 'meditate', x: 108, y: 104, dir: 1 },
    { kind: 'spar', x: 150, y: 118, dir: 1 }, { kind: 'spar', x: 178, y: 118, dir: -1 }, { kind: 'jump', x: 20, y: 132 },
    { kind: 'meditate', x: 84, y: 104, dir: 1 }, { kind: 'jump', x: 210, y: 132 }, { kind: 'meditate', x: 132, y: 104, dir: -1 },
    { kind: 'spar', x: 100, y: 132, dir: 1 }, { kind: 'spar', x: 128, y: 132, dir: -1 },
  ],
};
const TABLES = [46, 194, 104, 148];
const POP = { harbor: '🐟', salon: '✨', cafe: '💗', park: '🪵', dojo: '✨' };

function newActor(entry, st, k) {
  return {
    entry, look: lookOf(entry.cat), st, x: st.x, y: st.y, dir: st.dir || (Math.random() < 0.5 ? 1 : -1),
    t: rr(0, 3), phase: 0, walkAcc: Math.random() * 4, carrying: false, wait: rr(0, 1.5),
    nextBlink: rr(1, 5), blinkT: 0, popT: rr(1.5, 6) + k * 0.4, bite: 0,
  };
}

export class InteriorStage {
  constructor(canvas, cb = {}) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.cb = cb;
    this.actors = []; this.pops = []; this.ind = 'harbor'; this.level = 1;
    this.bg = document.createElement('canvas'); this.bg.width = RW; this.bg.height = RH;
    this.running = false; this.last = 0;
    this.loop = this.loop.bind(this);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    canvas.addEventListener('pointerup', e => this.tap(e));
    this.resize();
  }
  // entries: [{ cat, staff }]（多すぎる分は持ち場の数で切る）
  setData({ ind, level, entries, customers = [] }) {
    this.ind = ind; this.level = level;
    const sts = STATIONS[ind].slice(0, slotsFor(level));
    this.actors = entries.slice(0, sts.length).map((e, k) => newActor(e, sts[k], k));
    // サロンの椅子には、ほかの産業の猫がお客さんとして座る
    this.guests = ind === 'salon' ? customers.slice(0, sts.filter(s => s.kind === 'groom').length).map((c, k) => ({ look: lookOf(c), x: 16 + k * 58 + 2, y: 104, blinkT: 0, nextBlink: rr(1, 4) })) : [];
    this.pops = [];
    const lit = ['night', 'evening'].includes(periodOf());
    const g = this.bg.getContext('2d'); g.clearRect(0, 0, RW, RH); ROOMS[ind](g, tierOf(level), lit);
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.cv.clientWidth * dpr)), h = Math.max(1, Math.round(this.cv.clientHeight * dpr));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.s = Math.min(w / RW, h / RH); this.ox = (w - RW * this.s) / 2; this.oy = (h - RH * this.s) / 2; this.dpr = dpr;
  }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); requestAnimationFrame(this.loop); }
  stop() { this.running = false; }
  destroy() { this.stop(); this.ro.disconnect(); }
  tap(e) {
    const r = this.cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) * this.dpr - this.ox) / this.s, y = ((e.clientY - r.top) * this.dpr - this.oy) / this.s;
    const hit = [...this.actors].sort((a, b) => b.y - a.y).find(a => x >= a.x - 3 && x <= a.x + SPRITE_W + 3 && y >= a.y - SPRITE_H - 5 && y <= a.y + 3);
    if (hit) { hit.hopT = 0.55; this.pop(hit, pick(['♡', '💕', '😻'])); this.cb.onTapCat && this.cb.onTapCat(hit.entry); }
  }
  pop(a, txt) { this.pops.push({ x: a.x + SPRITE_W / 2, y: a.y - SPRITE_H - 3, txt, t: 0 }); if (this.pops.length > 30) this.pops.shift(); }

  update(dt) {
    for (const a of this.actors) {
      a.t += dt;
      a.nextBlink -= dt; if (a.nextBlink <= 0) { a.blinkT = 0.14; a.nextBlink = rr(2, 6); }
      if (a.blinkT > 0) a.blinkT -= dt;
      if (a.hopT > 0) a.hopT -= dt;
      const st = a.st;
      if (st.kind === 'carry') {
        if (a.wait > 0) { a.wait -= dt; continue; }
        const to = a.carrying ? st.x2 : st.x, dx = to - a.x;
        a.dir = dx >= 0 ? 1 : -1; a.walkAcc += dt * 7;
        if (Math.abs(dx) <= 12 * dt + 0.5) {
          a.x = to; a.wait = rr(0.8, 1.6);
          if (a.carrying) this.pop(a, POP[this.ind]);
          a.carrying = !a.carrying;
        } else a.x += Math.sign(dx) * 12 * dt;
        continue;
      }
      a.popT -= dt;
      if (a.popT <= 0) {
        a.popT = rr(4, 9);
        if (st.kind === 'fish') { a.hopT = 0.55; this.pop(a, '🐟'); }
        else if (st.kind === 'groom') this.pop(a, pick(['✨', '🫧', '✂️']));
        else if (st.kind === 'counter') this.pop(a, st.item === 'coin' ? '🪙' : POP[this.ind]);
        else if (st.kind === 'guest') this.pop(a, pick(['💗', '☕', '😺']));
        else if (st.kind === 'chop') this.pop(a, '🪵');
        else if (st.kind === 'meditate' || st.kind === 'spar' || st.kind === 'jump') this.pop(a, pick(['✨', '💪']));
        else if (st.kind === 'nap') this.pop(a, '💤');
        else if (st.kind === 'play') this.pop(a, '♪');
      }
    }
    for (const gst of this.guests || []) { gst.nextBlink -= dt; if (gst.nextBlink <= 0) { gst.blinkT = 0.5; gst.nextBlink = rr(2, 5); } if (gst.blinkT > 0) gst.blinkT -= dt; }
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter(p => p.t < 1.4);
  }

  pose(a, time) {
    let legs = 'loaf', tail = Math.floor(a.t / 0.45) % 2 + 1, blink = a.blinkT > 0, y = 2, sx = 1, sy = 1;
    const st = a.st;
    switch (st.kind) {
      case 'carry': if (a.wait > 0) break; legs = Math.floor(a.walkAcc) % 4; y = -Math.abs(Math.sin(a.walkAcc * Math.PI)) * 1.2; tail = 1; break;
      case 'fish': tail = Math.floor(a.t / 0.6) % 2 + 1; break;
      case 'groom': { legs = 0; y = 0; const k = (a.t % 1.6) / 1.6; sx = 1 + 0.12 * Math.sin(Math.PI * 2 * k); sy = 1 - 0.08 * Math.sin(Math.PI * 2 * k); break; }
      case 'counter': if (Math.floor(a.t * 1.5) % 5 === 0) { legs = 0; y = -1; } break;
      case 'guest': blink = blink || Math.floor(a.t / 3) % 3 === 0; break;
      case 'chop': { const k = (a.t % 1.3) / 1.3; if (k < 0.45) { legs = 0; y = 1; sy = 0.86; sx = 1.1; } else { legs = 1; y = -Math.sin(Math.PI * (k - 0.45) / 0.55) * 8; tail = 1; } break; }
      case 'spar': { legs = Math.floor(time / 200) % 4; y = -Math.abs(Math.sin(time / 220 + (a.dir > 0 ? 0 : 1.6))) * 5; tail = 1; break; }
      case 'jump': { const k = (a.t % 1.1) / 1.1; legs = 1; y = -Math.sin(Math.PI * k) * 12; tail = 1; break; }
      case 'meditate': blink = true; sy = 1 + 0.03 * Math.sin(time / 700); break;
      case 'nap': blink = true; sy = 1 + 0.04 * Math.sin(time / 600); break;
      case 'play': legs = Math.floor(time / 180) % 4; y = -Math.abs(Math.sin(time / 160 + a.x)) * 6; tail = 1; break;
      case 'wait': tail = Math.floor(a.t / 0.5) % 2 + 1; break;
    }
    if (a.hopT > 0) { legs = 1; y = -Math.sin(Math.PI * (1 - a.hopT / 0.55)) * 8; tail = 1; }
    return { legs, tail, blink, y, sx, sy };
  }

  draw(time) {
    const g = this.g, s = this.s;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.fillStyle = '#12141b'; g.fillRect(0, 0, this.cv.width, this.cv.height);
    g.drawImage(this.bg, 0, 0, RW, RH, this.ox, this.oy, RW * s, RH * s);
    g.setTransform(s, 0, 0, s, this.ox, this.oy);
    g.save(); g.beginPath(); g.rect(0, 0, RW, RH); g.clip();
    // 動く水面
    if (this.ind === 'harbor') { g.fillStyle = '#bfe3fb'; for (let i = 0; i < 8; i++) { const x = (i * 31 + time / 90) % RW; g.fillRect(x, 66 + (i % 4) * 8, 5, 1); } }
    // お客さん（サロンの椅子）
    for (const gst of this.guests || []) {
      const img = sprite(gst.look, 'loaf', 1, gst.blinkT > 0);
      g.drawImage(img, gst.x, gst.y - SPRITE_H + 2);
    }
    const list = [...this.actors].sort((a, b) => a.y - b.y);
    for (const a of list) {
      const p = this.pose(a, time), img = sprite(a.look, p.legs, p.tail, p.blink);
      const bx = Math.round(a.x), by = Math.round(a.y + p.y);
      if (a.st.kind !== 'fish') { g.fillStyle = '#0000002a'; g.fillRect(bx + 4, Math.round(a.y) - 1, 16, 2); }
      g.save(); g.translate(bx + SPRITE_W / 2, by); g.scale(a.dir * p.sx, p.sy); g.drawImage(img, -SPRITE_W / 2, -SPRITE_H); g.restore();
      // 釣り竿と糸
      if (a.st.kind === 'fish') {
        const hx = a.dir < 0 ? bx + 3 : bx + 21, tipX = hx + a.dir * 14, tipY = by - 18;
        g.fillStyle = '#6e5238';
        for (let k = 0; k <= 14; k++) g.fillRect(hx + a.dir * k, by - 6 - Math.round(k * 12 / 14), 1, 1);
        const bob = Math.round(Math.sin(time / 400 + a.x) * 1.5), waterY = 108 + bob;
        g.fillStyle = '#ffffffaa'; g.fillRect(tipX, tipY, 1, waterY - tipY);
        g.fillStyle = '#d1483c'; g.fillRect(tipX - 1, waterY - 1, 3, 2); g.fillStyle = '#fff'; g.fillRect(tipX - 1, waterY - 2, 3, 1);
      }
      // 運んでいる物
      if (a.st.kind === 'carry' && (a.carrying !== !!a.st.rev) && a.wait <= 0) ITEM[a.st.item](g, bx + 8, by - SPRITE_H - 3);
      if (a.st.kind === 'counter' && Math.floor(a.t / 2) % 3 === 0) ITEM[a.st.item](g, bx + (a.dir > 0 ? 20 : -2), Math.round(a.y) - 4);
      if (a.st.kind === 'guest') ITEM.cup(g, a.st.cupX, 109);
      if (a.entry.staff) { g.fillStyle = { manager: '#f5b84a', sign: '#ff8fb1', ace: '#6aa8ff' }[a.entry.staff] || '#fff'; g.fillRect(bx + 2, by - SPRITE_H - 2, 4, 3); g.fillStyle = '#2a1f1a'; g.fillRect(bx + 3, by - SPRITE_H + 1, 2, 1); }
    }
    g.restore();
    // 吹き出し（画面の座標で）
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = `${Math.max(12, Math.round(6 * s))}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of this.pops) {
      g.globalAlpha = Math.max(0, 1 - p.t / 1.4);
      g.fillText(p.txt, this.ox + p.x * s, this.oy + (p.y - p.t * 10) * s);
    }
    g.globalAlpha = 1;
  }

  loop(now) {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    if (document.visibilityState !== 'visible') { this.last = now; return; }
    if (now - this.last < 1000 / 30 - 2) return;
    const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
    this.update(dt); this.draw(now);
  }
}

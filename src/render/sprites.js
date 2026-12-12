// ドット猫（24×14ドット）。既存アプリ「猫人生スロット ANKI v3.5」の描き方を写したもの（既存アプリ側は変更しない）
const EYES = ['#e8b62c', '#f5dc4a', '#a8d65a', '#5fb85a', '#4aa3ff', '#e07b2a'];
const SPRITE_TOP = [
  '..............k....k....',
  '.............kok..kok...',
  '.............kpokkkpok..',
  '..kk........koooooooook.',
  '.kok........koeeoooeeok.',
  '.kok........koehoooehok.',
  '.kok........kpooopooopk.',
  '..kok.......kooowwwoook.',
  '...kokkkkkkkkcccbccck...',
  '...koooooooooooowwwwk...',
  '...koooooooooooowwwk....',
  '....kooooooooooooook....'
];
// v2.6 4コマ歩き（後ろ足と前足が交互に動く。1＝足を上げている）
const GAIT = [
  [[4, 0], [8, 0], [13, 0], [17, 0]],
  [[5, 0], [8, 1], [13, 1], [16, 0]],
  [[5, 0], [7, 0], [14, 0], [16, 0]],
  [[5, 1], [8, 0], [14, 0], [17, 1]]
];
const SPRITE_LEGS = GAIT.map(legs => {
  const r1 = Array(24).fill('.'), r2 = Array(24).fill('.');
  legs.forEach(([c, up]) => {
    r1[c] = 'k'; r1[c + 2] = 'k'; if (r1[c + 1] === '.') r1[c + 1] = up ? 'w' : 'o';
    if (!up) { r2[c] = 'w'; r2[c + 1] = 'w'; }
  });
  return [r1.join(''), r2.join('')];
});
// v3.3 毛色・柄（0〜6は今までどおり。7〜15を追加。数字は全猫ログの coat にそのまま入る）
const COATS = [
  { o: '#f4a261' }, { o: '#f7f7f7' }, { o: '#9aa1ab' }, { o: '#3b3b3b', e: '#ffd23f' }, { o: '#ecd2a0' },
  { o: '#f7f7f7', s: '#3b3b3b', pat: 'buchi' }, { o: '#f7f7f7', s: '#f4a261', t: '#3b3b3b', pat: 'mike' },
  { o: '#9a7752', s: '#4f3a28', e: '#8fc85a', pat: 'tabby' },                 // 7 キジトラ
  { o: '#b4b8be', s: '#5b6068', e: '#8fc85a', pat: 'tabby' },                 // 8 サバトラ
  { o: '#f6b26b', s: '#d9792f', e: '#e0a526', pat: 'tabby' },                 // 9 茶トラ（しま）
  { o: '#f7f7f7', s: '#f4a261', e: '#e0a526', pat: 'chashiro' },              // 10 茶白
  { o: '#2f2f35', s: '#f7f7f7', e: '#c9e265', pat: 'hachi' },                 // 11 ハチワレ
  { o: '#2f2a28', s: '#c8742c', t: '#8f4f22', e: '#e0a526', pat: 'sabi' },    // 12 サビ
  { o: '#f1e4cf', s: '#5a4234', e: '#4aa3ff', pat: 'point' },                 // 13 シャム（ポインテッド）
  { o: '#8393a8', e: '#5fb85a' },                                              // 14 ブルー
  { o: '#fbfbfb', e: '#4aa3ff', e2: '#f2c230' }                                // 15 白・オッドアイ
];
const COAT_NAMES = ['茶トラ', '白', 'グレー', '黒', 'クリーム', '白黒ぶち', '三毛', 'キジトラ', 'サバトラ', '茶トラ（しま）', '茶白', 'ハチワレ', 'サビ', 'シャム', 'ブルー', '白・オッドアイ'];
const PUCHI_COAT = { o: '#f8f8f4', s: '#9a8a7c', e: '#5fb85a', pat: 'puchi', collar: '#e9e2cf' };
const inR = (x, y, x1, x2, y1, y2) => x >= x1 && x <= x2 && y >= y1 && y <= y2;
const PATCH = {
  buchi: (x, y) => inR(x, y, 13, 15, 1, 4) || inR(x, y, 6, 10, 9, 10) ? 's' : null,
  mike: (x, y) => inR(x, y, 13, 15, 1, 4) || inR(x, y, 4, 7, 9, 11) ? 's' : inR(x, y, 19, 21, 1, 4) || inR(x, y, 10, 13, 9, 10) ? 't' : null,
  puchi: (x, y) => inR(x, y, 13, 15, 1, 4) || inR(x, y, 19, 21, 1, 4) || inR(x, y, 5, 9, 9, 10) || inR(x, y, 0, 4, 3, 8) ? 's' : null,
  // しま：おでこのM・ほっぺの線・背中のしま・しっぽの輪
  tabby: (x, y) => (y === 3 && (x === 15 || x === 17 || x === 19)) || (y === 4 && x === 17) || (y === 6 && (x === 14 || x === 20))
    || (inR(x, y, 4, 15, 9, 10) && x % 3 === 1) || (x <= 4 && y <= 8 && y % 2 === 0) ? 's' : null,
  // 茶白：頭のてっぺん・背中・しっぽが茶色
  chashiro: (x, y) => inR(x, y, 13, 21, 0, 3) || inR(x, y, 5, 12, 9, 9) || inR(x, y, 6, 10, 10, 10) || (x <= 4 && y <= 8) ? 's' : null,
  // ハチワレ：鼻すじから口元・おなか・足先が白
  hachi: (x, y) => inR(x, y, 16, 18, 3, 4) || inR(x, y, 13, 21, 6, 7) || inR(x, y, 15, 19, 5, 5) || inR(x, y, 8, 17, 11, 11) || y >= 12 ? 's' : null,
  // サビ：黒に茶色がまだらに混ざる
  sabi: (x, y) => (x * 7 + y * 13) % 5 === 0 ? 's' : (x * 3 + y * 5) % 7 === 0 ? 't' : null,
  // ポインテッド：顔・耳・しっぽ・足先が濃い
  point: (x, y) => inR(x, y, 14, 20, 5, 7) || y <= 2 || (x <= 4 && y <= 8) || y >= 12 ? 's' : null
};
// ちょっと濃い色（おなかの影など）
const shade = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');
const TAIL_WAG = [null,
  ['kk....', 'kok...', '.kok..', '.kok..', '..kok.'],
  ['...kk.', '..kok.', '.kok..', '.kok..', '..kok.']];
const LOAF = ['.....kkkkkkkkkkkkkk.....', '........................'];
function catRows(legs, tail, blink) {
  let top = SPRITE_TOP.slice();
  if (tail) top = top.map((r, y) => (y >= 3 && y <= 7) ? TAIL_WAG[tail][y - 3] + r.slice(6) : r);
  if (blink) { top[4] = top[4].replace(/e/g, 'o'); top[5] = top[5].replace(/[eh]/g, 'k'); }
  return [...top, ...(legs === 'loaf' ? LOAF : SPRITE_LEGS[legs])];
}
function withEye(coat, eye) {
  if (eye == null) return coat;
  if (Array.isArray(eye)) return { ...coat, e: EYES[eye[0]] || coat.e, e2: EYES[eye[1]] || coat.e2 };
  return { ...coat, e: EYES[eye] || coat.e, e2: undefined };
}
// v3.3 ドット猫を1ドットずつ塗る（うすいピンクのほっぺ・おなかの影・オッドアイつき）
function paintCatPixels(put, coat, collar, legs = 0, tail = 0, blink = false, clear) {
  const pal = { k: '#2a1f1a', o: coat.o, w: '#fffaf2', e: coat.e || '#1b1b1b', h: '#fff', p: '#ff8fb1', s: coat.s, t: coat.t,
    c: collar ? (coat.collar || '#e63946') : coat.o, b: collar ? '#f6c945' : coat.o, r: '#ffb3c8' };
  const pf = PATCH[coat.pat];
  if (clear) clear();
  const rows = catRows(legs, tail, blink);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    let c = ch === 'o' && pf ? (pf(x, y) || 'o') : ch;
    if (c === 'p' && y === 6 && (x === 13 || x === 21)) c = 'r';                 // ほっぺはうすいピンク
    let col = pal[c];
    if (!col) return;
    if (c === 'e' && x >= 18 && coat.e2) col = coat.e2;                          // オッドアイ
    if ((c === 'o' || c === 's' || c === 't') && y === 11) col = shade(col, 0.86);   // おなかの影
    put(x, y, col);
  }));
}

// ---- ここから CAT TOWN 側 ----
export const SPRITE_W = 24, SPRITE_H = 14;
export { COATS, COAT_NAMES, EYES };

// 猫の見た目（柄・目・首輪）を決める。柄の記録がない昔の猫は既存アプリと同じく 7色から
export function lookOf(cat) {
  if (cat.puchi) return { coat: PUCHI_COAT, collar: true, key: 'puchi' };
  const ci = Number.isInteger(cat.coat) ? cat.coat : ((Number.isInteger(cat.num) ? cat.num - 1 : hashIdx(cat.id)) % 7);
  const coat = withEye(COATS[((ci % COATS.length) + COATS.length) % COATS.length], cat.eye ?? null);
  return { coat, collar: !!cat.home, key: `${ci}|${JSON.stringify(cat.eye ?? null)}|${cat.home ? 1 : 0}` };
}
function hashIdx(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

// 姿勢ごとの絵を、初めて使うときに小さなキャンバスに描いて取っておく
const cache = new Map();
export function sprite(look, legs, tail, blink) {
  const k = `${look.key}|${legs}|${tail}|${blink ? 1 : 0}`;
  let c = cache.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = SPRITE_W; c.height = SPRITE_H;
  const g = c.getContext('2d');
  paintCatPixels((x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); }, look.coat, look.collar, legs, tail, blink);
  if (cache.size > 2000) cache.clear();
  cache.set(k, c);
  return c;
}
export const spriteCacheSize = () => cache.size;

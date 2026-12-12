// 猫データの読み込み（読み取り専用）
// ・既存アプリ「猫人生スロット ANKI」のデータベース（cat_life_anki など）は開かない
// ・このファイルには「読む」関数しか置かない（書き込み・削除の関数を作らない）

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// 既存アプリの1匹 → 街で使う形（元のオブジェクトは変えない）
export function normalizeCat(c) {
  if (!c || typeof c !== 'object') return null;
  const id = c.id || `${c.num}|${c.date}|${c.total}|${c.rank}`;   // 既存アプリの catKey と同じ見分け方
  const stats = Array.isArray(c.stats) && c.stats.length === 5 && c.stats.every(v => num(v) !== null) ? [...c.stats] : null;
  return {
    id: String(id),
    bornAt: num(c.at),
    day: typeof c.day === 'string' ? c.day : null,
    stats,
    num: num(c.num),
    perAge: num(c.perAge),
    rank: num(c.rank),
    total: num(c.total),
    coat: c.coat ?? null,
    eye: c.eye ?? null,
    origin: c.origin ?? null,
    home: !!c.home,
    puchi: !!c.puchi,
    astro: !!c.astro,
    title: typeof c.title === 'string' ? c.title : '',
    letter: c.letter ?? null,
    seeded: !!c.seeded || stats === null,
  };
}

// 読み込んだ JSON から猫の配列を取り出す
// 対応：Drive の cats_log.json ／ 📤書き出しのバックアップ ／ 猫の配列そのもの
export function extractCats(json) {
  let list = null, kind = null;
  if (Array.isArray(json)) { list = json; kind = 'array'; }
  else if (json && json.format === 'cat-anki-cats' && Array.isArray(json.cats)) { list = json.cats; kind = 'cats_log'; }
  else if (json && json.format === 'cat-anki-backup' && Array.isArray(json.catsLog)) { list = json.catsLog; kind = 'backup'; }
  else if (json && Array.isArray(json.catsLog)) { list = json.catsLog; kind = 'backup'; }
  else if (json && Array.isArray(json.cats)) { list = json.cats; kind = 'cats_log'; }
  if (!list) throw new Error('猫のデータが見つかりませんでした（cats_log.json か、既存アプリの📤書き出しファイルを選んでください）');
  // 削除記録：cats_log.json は tomb がそのまま、バックアップは tomb.cats
  const t = json && json.tomb;
  const tomb = (t && (kind === 'backup' ? t.cats : t)) || {};
  const seen = new Set(), cats = [];
  for (const raw of list) {
    const c = normalizeCat(raw);
    if (!c || seen.has(c.id) || tomb[c.id]) continue;
    seen.add(c.id); cats.push(c);
  }
  cats.sort((a, b) => (a.bornAt || 0) - (b.bornAt || 0));
  return { cats, kind };
}

export async function readCatsFile(file) {
  const text = await file.text();
  let json;
  try { json = JSON.parse(text); } catch (_) { throw new Error('JSON として読めませんでした'); }
  return { ...extractCats(json), checksum: await sha1(text) };
}

async function sha1(text) {
  try {
    const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (_) { return String(text.length); }
}

// お試し用の猫（既存アプリのデータがないときに街を動かして見るため）
export function demoCats(n, now, seed = 1) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [];
  for (let k = 0; k < n; k++) {
    const stats = [0, 1, 2, 3, 4].map(i => Math.round(12 * (2.5 + rnd() * 3) * (i === 0 ? 1.03 : i === 4 ? 0.97 : 1)));
    out.push({
      id: 'demo-' + k, bornAt: now - Math.floor(rnd() * 45 * 86400000), day: null, stats, perAge: 1,
      rank: 1 + Math.floor(rnd() * 41000), total: stats.reduce((x, y) => x + y, 0), coat: Math.floor(rnd() * 15), eye: Math.floor(rnd() * 6),
      origin: null, home: false, puchi: false, astro: false, title: 'お試しの猫', letter: null, seeded: false, demo: true,
    });
  }
  return out.sort((x, y) => x.bornAt - y.bornAt);
}

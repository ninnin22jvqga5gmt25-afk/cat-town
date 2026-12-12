// 街に表示する猫（30〜35匹）の選び方。純粋関数：同じ日・同じデータなら同じ顔ぶれ
import { hash32 } from './assign.js';

// mix：お気に入り8・新しい猫8・特別枠最大10・残りは日替わり
export function selectShowcase(cats, state, dayKey, total = 34) {
  const mix = (state.showcase && state.showcase.mix) || { favorite: 8, newest: 8, staff: 10, daily: 8 };
  const byId = new Map(cats.map(c => [c.id, c]));
  const picked = [], seen = new Set();
  const add = (c, why) => { if (c && !seen.has(c.id) && picked.length < total) { seen.add(c.id); picked.push({ cat: c, why }); } };

  // 1. 固定表示（pinned）とお気に入り（日替わりで順番を回す）
  (state.showcase && state.showcase.pinned || []).forEach(id => add(byId.get(id), 'pinned'));
  const favs = (state.favorites || []).map(id => byId.get(id)).filter(Boolean);
  rotate(favs, dayKey, 'fav').slice(0, mix.favorite).forEach(c => add(c, 'favorite'));
  // 2. 特別枠の猫
  const staffIds = [];
  Object.values((state.staff && state.staff.slots) || {}).forEach(s => Object.values(s || {}).forEach(id => id && staffIds.push(id)));
  staffIds.slice(0, mix.staff).forEach(id => add(byId.get(id), 'staff'));
  // 3. 新しい猫
  const newest = [...cats].sort((a, b) => (b.bornAt || 0) - (a.bornAt || 0));
  let n = 0;
  for (const c of newest) { if (n >= mix.newest) break; if (!seen.has(c.id)) { add(c, 'newest'); n++; } }
  // 4. ぷち・宇宙飛行士猫はいれば優先
  cats.filter(c => c.puchi || c.astro).forEach(c => add(c, 'special'));
  // 5. 残りは日替わり
  rotate(cats, dayKey, 'daily').forEach(c => add(c, 'daily'));
  return picked;
}

// 日付を種にした並べ替え（その日は何度開いても同じ順）
function rotate(list, dayKey, salt) {
  return list.map(c => ({ c, h: hash32(`${dayKey}|${salt}|${c.id}`) })).sort((a, b) => a.h - b.h).map(x => x.c);
}

// 既存アプリと同じ「午前4時区切り」の日付（ローカル時刻）
export function dayKeyOf(ts, boundaryHour = 4) {
  const d = new Date(ts - boundaryHour * 3600000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// タワーの階数（猫が1匹以上生まれた日の数）。Step 4 で各階の中身を作る
export function towerFloors(cats, boundaryHour = 4) {
  const days = new Set();
  for (const c of cats) {
    const k = c.day || (Number.isFinite(c.bornAt) ? dayKeyOf(c.bornAt, boundaryHour) : null);
    if (k) days.add(k);
  }
  return days.size;
}

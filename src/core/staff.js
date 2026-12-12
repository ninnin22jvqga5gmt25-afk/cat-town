// 店長・看板猫・エース（特別枠）。純粋関数
// ・1匹の猫は1つの枠にしか入れない
// ・特別枠の猫も、もとの産業の一般市民として数え続ける（ボーナスは生産の倍率だけ）

const finite = v => typeof v === 'number' && Number.isFinite(v);

// その枠で参照する能力値の番号（店長・エースは施設の能力、看板猫は甘え）
export const statIndexFor = (slot, ind, bal) => slot.stat === 'facility' ? bal.statOfIndustry[ind] : slot.stat;

// 能力の強さ 0〜1（既存アプリの期待値で割った比を、sLow〜sHigh で 0〜1 にのばす）
export function strength(cat, i, bal, EXP) {
  const st = cat && cat.stats;
  if (!Array.isArray(st) || !finite(st[i])) return 0;
  const per = finite(cat.perAge) && cat.perAge > 0 ? cat.perAge : 1;
  const r = st[i] / (EXP[i] * per * 12);
  const { sLow, sHigh } = bal.staff;
  return Math.min(1, Math.max(0, (r - sLow) / (sHigh - sLow)));
}

export const slotBonus = (slot, s) => slot.base + slot.span * s;
export const unlocked = (slot, level) => level >= slot.unlock;

// 施設ごとのボーナス合計 { harbor: 0.31, ... }
export function computeBonuses(state, byId, bal, EXP) {
  const out = {};
  for (const ind of bal.industries) {
    out[ind] = 0;
    const f = state.facilities[ind], slots = (state.staff && state.staff.slots && state.staff.slots[ind]) || {};
    if (!f || !f.built) continue;
    for (const slot of bal.staff.slots) {
      const id = slots[slot.key]; if (!id || !unlocked(slot, f.level)) continue;
      const c = byId.get(id); if (!c) continue;   // 猫が見つからない枠は空き扱い
      out[ind] += slotBonus(slot, strength(c, statIndexFor(slot, ind, bal), bal, EXP));
    }
  }
  return out;
}

// 候補を、その枠で効く能力が高い順に並べる（同じなら早く生まれた猫）
export function rankCandidates(cats, slot, ind, bal, EXP, limit = Infinity) {
  const i = statIndexFor(slot, ind, bal);
  const scored = [];
  for (const c of cats) scored.push({ c, s: strength(c, i, bal, EXP) });
  scored.sort((a, b) => b.s - a.s || (a.c.bornAt || 0) - (b.c.bornAt || 0));
  return scored.slice(0, limit);
}

// おまかせ最強編成：ボーナスの大きい枠から、まだ使っていない一番強い猫を入れる
// favFirst：お気に入りの猫が最良候補の favoriteRatio 以上なら、お気に入りを入れる
export function autoAssign(state, cats, bal, EXP, { favFirst = false, production = {} } = {}) {
  const fav = new Set(state.favorites || []);
  const used = new Set(), slotsOut = {};
  bal.industries.forEach(ind => { slotsOut[ind] = { manager: null, sign: null, ace: null }; });
  const order = [...bal.staff.slots].sort((a, b) => (b.base + b.span) - (a.base + a.span));
  const inds = bal.industries.filter(i => state.facilities[i] && state.facilities[i].built)
    .sort((a, b) => (production[b] || 0) - (production[a] || 0));
  // 枠ごとの候補は上位だけ見れば足りる（使用済みを飛ばす分の余裕をとる）
  const need = inds.length * order.length + 5;
  for (const slot of order) {
    for (const ind of inds) {
      if (!unlocked(slot, state.facilities[ind].level)) continue;
      const cand = rankCandidates(cats, slot, ind, bal, EXP, need + used.size).filter(x => !used.has(x.c.id));
      if (!cand.length) continue;
      let pick = cand[0];
      if (favFirst) {
        const i = statIndexFor(slot, ind, bal);
        const bestFav = cats.filter(c => fav.has(c.id) && !used.has(c.id))
          .map(c => ({ c, s: strength(c, i, bal, EXP) })).sort((a, b) => b.s - a.s)[0];
        if (bestFav && slotBonus(slot, bestFav.s) >= bal.staff.favoriteRatio * slotBonus(slot, pick.s)) pick = bestFav;
      }
      used.add(pick.c.id); slotsOut[ind][slot.key] = pick.c.id;
    }
  }
  return slotsOut;
}

// 手動で入れる（同じ猫がほかの枠にいたら、そこは空ける）
export function setSlot(state, ind, key, catId) {
  const slots = {};
  for (const [k, v] of Object.entries((state.staff && state.staff.slots) || {})) {
    slots[k] = { ...v };
    if (catId) for (const s of Object.keys(slots[k])) if (slots[k][s] === catId) slots[k][s] = null;
  }
  slots[ind] = { ...(slots[ind] || {}), [key]: catId || null };
  return { ...state, staff: { ...(state.staff || {}), mode: 'manual', slots } };
}

// いま特別枠にいる猫の id → { ind, key }
export function staffIndex(state) {
  const m = new Map();
  for (const [ind, s] of Object.entries((state.staff && state.staff.slots) || {})) for (const [k, id] of Object.entries(s || {})) if (id) m.set(id, { ind, key: k });
  return m;
}

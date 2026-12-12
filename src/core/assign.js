// 一般市民の自動配属と、猫1匹の重み（純粋関数。画面にも保存にも触れない）

// 既存アプリと同じ式で「1回転あたりの各能力の平均の伸び」を求める（設定3・RUSH中22%）
export function computeEXP(bal) {
  const tiers = bal.expTiers;
  return bal.expSlotMult.map(sm => {
    const mean = rush => {
      const w = tiers.map(t => t.key === 'white' ? t.base / (rush ? 1.8 : 1)
        : t.key === 'blue' ? t.base : t.base * (rush ? 2.2 : 1) * sm);
      return tiers.reduce((a, t, k) => a + w[k] * (t.min + t.max) / 2, 0) / w.reduce((a, b) => a + b, 0);
    };
    return 0.78 * mean(false) + 0.22 * mean(true);
  });
}

// FNV-1a（32bit）。同じ ID なら どの端末でも同じ値
export function hash32(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

const finite = v => typeof v === 'number' && Number.isFinite(v);

// 順位 → 重み。順位がない・範囲外でも壊れない
export function weightOf(cat, bal) {
  const W = bal.weight;
  if (!finite(cat.rank)) return W.default;
  const rank = Math.min(W.rankMax, Math.max(1, Math.round(cat.rank)));
  const p = 1 - (rank - 1) / W.rankMax;
  return W.base + W.span * p;
}

// 配属先の産業を決める。stats が使えない猫は ID のハッシュで5産業に均等に振る
export function industryOf(cat, bal, EXP) {
  const inds = bal.industries;
  const st = cat.stats;
  const ok = Array.isArray(st) && st.length === 5 && st.every(finite);
  if (!ok) return inds[hash32(cat.id) % inds.length];
  const per = finite(cat.perAge) && cat.perAge > 0 ? cat.perAge : 1;
  const r = inds.map(ind => {
    const i = bal.statOfIndustry[ind];
    return st[i] / (EXP[i] * per * 12);
  });
  const top = Math.max(...r);
  const tied = inds.filter((_, k) => top - r[k] < bal.tieEps);
  if (tied.length === 1) return tied[0];
  return tied[hash32(cat.id) % tied.length];
}

// 全猫 → 時刻順の出来事（いつから・どの産業に・どれだけの重みが加わるか）
export function buildTimeline(cats, bal) {
  const EXP = computeEXP(bal);
  const tl = cats.map(c => ({
    t: finite(c.bornAt) ? c.bornAt : 0,
    ind: industryOf(c, bal, EXP),
    w: weightOf(c, bal),
  }));
  tl.sort((a, b) => a.t - b.t);
  return tl;
}

// 産業ごとの人数と重み合計（ある時刻まで。省略時は全部）
export function aggregate(timeline, bal, until = Infinity) {
  const W = {}, N = {};
  bal.industries.forEach(i => { W[i] = 0; N[i] = 0; });
  for (const e of timeline) {
    if (e.t > until) break;
    W[e.ind] += e.w; N[e.ind] += 1;
  }
  return { W, N };
}

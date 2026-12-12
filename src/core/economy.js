// 生産・コスト・強化・建設（純粋関数。state は書き換えず、新しい state を返す）

export const capacity = (L, bal) => bal.capacity.base * Math.pow(L, bal.capacity.exp);
export const levelEff = (L, bal) => 1 + bal.levelEff * (L - 1);

export function effective(W, L, bal) {
  const C = capacity(L, bal);
  return Math.min(W, C) + bal.capacity.overEff * Math.max(0, W - C) + bal.capacity.floor;
}

// 1時間あたりの生産量（資源ごと）
// B：特別枠のボーナス（施設ごと。staff.js の computeBonuses）
export function rates(state, W, bal, B = {}) {
  const out = {};
  bal.resources.forEach(r => { out[r] = 0; });
  for (const ind of bal.industries) {
    const f = state.facilities[ind];
    if (!f || !f.built) continue;
    const E = effective(W[ind] || 0, f.level, bal);
    const mult = levelEff(f.level, bal) * (1 + (B[ind] || 0));
    for (const [r, v] of Object.entries(bal.output[ind])) out[r] += v * E * mult;
  }
  return out;
}

export function dojoReduction(state, bal) {
  const d = state.facilities.dojo;
  if (!d || !d.built) return 0;
  return Math.min(bal.cost.dojoReduceMax, bal.cost.dojoReducePerLv * (d.level - 1));
}

// 次のレベルへのコスト（資源ごと。整数に切り上げ）
export function upgradeCost(state, ind, bal) {
  const L = state.facilities[ind].level;
  const total = bal.cost.base * Math.pow(L, bal.cost.exp) * (1 - dojoReduction(state, bal));
  const out = {};
  for (const [r, s] of Object.entries(bal.costShare[ind])) out[r] = Math.ceil(total * s);
  return out;
}

export function buildCost(ind, bal) { return { ...(bal.build[ind] || {}) }; }

export const canAfford = (res, cost) => Object.entries(cost).every(([r, v]) => (res[r] || 0) >= v);
export const shortage = (res, cost) => Object.fromEntries(Object.entries(cost).filter(([r, v]) => (res[r] || 0) < v).map(([r, v]) => [r, v - (res[r] || 0)]));

function pay(state, cost) {
  const resources = { ...state.resources };
  const spent = { ...state.lifetime.spent };
  for (const [r, v] of Object.entries(cost)) { resources[r] -= v; spent[r] = (spent[r] || 0) + v; }
  return { ...state, resources, lifetime: { ...state.lifetime, spent } };
}

// 強化。資源が足りなければ { ok:false } を返し、state は変えない
export function upgrade(state, ind, bal) {
  const f = state.facilities[ind];
  if (!f || !f.built) return { ok: false, reason: 'not_built', state };
  const cost = upgradeCost(state, ind, bal);
  if (!canAfford(state.resources, cost)) return { ok: false, reason: 'short', state };
  const s = pay(state, cost);
  return { ok: true, state: { ...s, facilities: { ...s.facilities, [ind]: { ...f, level: f.level + 1 } } } };
}

export function build(state, ind, bal, now) {
  const f = state.facilities[ind];
  if (!f || f.built) return { ok: false, reason: 'built', state };
  const cost = buildCost(ind, bal);
  if (!canAfford(state.resources, cost)) return { ok: false, reason: 'short', state };
  const s = pay(state, cost);
  return { ok: true, state: { ...s, facilities: { ...s.facilities, [ind]: { built: true, level: 1, built_at: now } } } };
}

// 交換所：from を rate 個で to を1個
export function exchange(state, from, to, amountTo, bal) {
  const need = amountTo * bal.exchange.rate;
  if (from === to || amountTo <= 0 || (state.resources[from] || 0) < need) return { ok: false, state };
  const resources = { ...state.resources, [from]: state.resources[from] - need, [to]: (state.resources[to] || 0) + amountTo };
  return { ok: true, state: { ...state, resources } };
}

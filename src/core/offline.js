// 生産の精算（オフラインも開いている間も、この1つの関数で計算する）
import { rates } from './economy.js';

const H = 3600000;

export function capHours(state, bal) {
  const o = bal.offline, d = state.facilities.dojo;
  const extra = d && d.built ? Math.min(o.dojoMaxH, o.dojoPerLvH * (d.level - 1)) : 0;
  return o.baseCapH + extra;
}

// last から now までに生産された量を返す（state は変えない）
// ・時計が戻っていてもマイナスにしない
// ・数えるのは直近 capHours 時間だけ
// ・猫の誕生時刻で区切り、生まれる前の時間には数えない
export function settle(state, timeline, now, bal, B = {}) {
  const last = Math.min(state.economy.last_tick_at, now);
  const capMs = capHours(state, bal) * H;
  const from = Math.max(last, now - capMs);
  const gained = {};
  bal.resources.forEach(r => { gained[r] = 0; });

  const W = {};
  bal.industries.forEach(i => { W[i] = 0; });
  let i = 0;
  while (i < timeline.length && timeline[i].t <= from) { W[timeline[i].ind] += timeline[i].w; i++; }

  let t = from;
  while (t < now) {
    const next = i < timeline.length && timeline[i].t < now ? timeline[i].t : now;
    if (next > t) {
      const rt = rates(state, W, bal, B), h = (next - t) / H;
      for (const r of bal.resources) gained[r] += rt[r] * h;
    }
    t = next;
    while (i < timeline.length && timeline[i].t <= t && t < now) { W[timeline[i].ind] += timeline[i].w; i++; }
  }
  return {
    gained,
    elapsedMs: Math.max(0, now - last),
    countedMs: Math.max(0, now - from),
    capped: now - last > capMs,
    newLast: now,
  };
}

// 精算結果を state に反映する。toPending=true なら「受け取り待ち」に入れる
export function applySettle(state, res, toPending) {
  const lifetime = { ...state.lifetime, earned: { ...state.lifetime.earned } };
  for (const [r, v] of Object.entries(res.gained)) lifetime.earned[r] = (lifetime.earned[r] || 0) + v;
  const economy = { ...state.economy, last_tick_at: res.newLast };
  if (toPending) {
    const pending = { ...economy.pending };
    for (const [r, v] of Object.entries(res.gained)) pending[r] = (pending[r] || 0) + v;
    economy.pending = pending;
    economy.pending_hours = (economy.pending_hours || 0) + res.countedMs / H;
    return { ...state, economy, lifetime };
  }
  const resources = { ...state.resources };
  for (const [r, v] of Object.entries(res.gained)) resources[r] = (resources[r] || 0) + v;
  return { ...state, resources, economy, lifetime };
}

export function collectPending(state) {
  const resources = { ...state.resources };
  for (const [r, v] of Object.entries(state.economy.pending || {})) resources[r] = (resources[r] || 0) + v;
  const pending = Object.fromEntries(Object.keys(state.economy.pending || {}).map(r => [r, 0]));
  return { ...state, resources, economy: { ...state.economy, pending, pending_hours: 0 } };
}

export const hasPending = state => Object.values(state.economy.pending || {}).some(v => v >= 1);

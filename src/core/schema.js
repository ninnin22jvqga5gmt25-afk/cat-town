// town_state の作成と、古い形からの変換
export const SCHEMA_VERSION = 1;

export function newState(bal, now, deviceId) {
  const facilities = {};
  for (const ind of bal.industries) {
    facilities[ind] = bal.start.built.includes(ind) ? { built: true, level: 1, built_at: now } : { built: false, level: 0 };
  }
  const zero = () => Object.fromEntries(bal.resources.map(r => [r, 0]));
  return {
    schema_version: SCHEMA_VERSION,
    rev: 0,
    updated_at: now,
    updated_by: deviceId,
    created_at: now,
    resources: { ...zero(), ...bal.start.resources },
    lifetime: { earned: zero(), spent: zero() },
    facilities,
    staff: { mode: 'auto', favFirst: true, slots: {} },
    favorites: [],
    showcase: { pinned: [], mix: { favorite: 8, newest: 8, staff: 10, daily: 8 } },
    tower: { mode: 'study_day', start_date: null, day_boundary_hour: 4, empty_day: 'skip', after_180: 'continue', floor_notes: {} },
    economy: { last_tick_at: now, pending: zero(), pending_hours: 0 },
    cats_source: { kind: null, checksum: null, count: 0, synced_at: null },
    settings: { fps_normal: 30, fps_view: 12, number_style: 'jp', view_mode: 'auto' },
    reserved: { rank: null, districts: [], research: {}, decor: [], expeditions: [] },
  };
}

// 番号ごとの変換関数（今は v1 だけ）。知らないキーは消さない
const MIGRATIONS = {};

export function migrate(raw, bal, now, deviceId) {
  if (!raw || typeof raw !== 'object') return { state: newState(bal, now, deviceId), readOnly: false };
  const v = raw.schema_version || 1;
  if (v > SCHEMA_VERSION) return { state: raw, readOnly: true };   // 新しい版のデータ：上書きしない
  let s = raw;
  for (let k = v; k < SCHEMA_VERSION; k++) s = MIGRATIONS[k](s);
  // 足りないキーを補う（あるものはそのまま）
  const base = newState(bal, now, deviceId);
  const fill = (a, b) => {
    if (Array.isArray(b) || typeof b !== 'object' || b === null) return a === undefined ? b : a;
    const out = { ...(a || {}) };
    for (const k of Object.keys(b)) out[k] = fill(a ? a[k] : undefined, b[k]);
    return out;
  };
  s = fill(s, base);
  s.schema_version = SCHEMA_VERSION;
  return { state: s, readOnly: false };
}

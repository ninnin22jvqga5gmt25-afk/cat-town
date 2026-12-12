// 180階タワー：階は猫の記録から毎回計算する（保存するのは設定とメモだけ）
import { dayKeyOf } from './showcase.js';

export const GOAL = 180;
export const MILESTONES = {
  10: '展望台', 20: '猫じゃらし広場', 30: '空中庭園', 40: 'ひなたぼっこテラス', 50: '空中市場',
  60: 'またたびの間', 70: '雲の回廊', 80: 'ねこ図書館', 90: '風見の塔', 100: '星見台',
  110: '月見の間', 120: '天空の湯', 130: '虹の渡り廊下', 140: '流れ星デッキ', 150: '天空大広間',
  160: 'オーロラの間', 170: '雲上の神殿', 180: '完成記念フロア',
};
export const milestoneName = n => MILESTONES[n] || (n % 10 === 0 ? `${n}階記念フロア` : null);

const dayOf = (c, h) => c.day || (Number.isFinite(c.bornAt) ? dayKeyOf(c.bornAt, h) : null);

// cats：街で使う形の猫 ／ tower：town_state.tower
// 戻り値：floors（1階から順）、basement（開始日より前・日付不明の猫）
export function buildFloors(cats, tower = {}) {
  const h = Number.isFinite(tower.day_boundary_hour) ? tower.day_boundary_hour : 4;
  const byDay = new Map(), basement = [];
  for (const c of cats) {
    const d = dayOf(c, h);
    if (!d) { basement.push(c); continue; }
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(c);
  }
  const days = [...byDay.keys()].sort();
  const start = tower.start_date || days[0] || null;
  const floors = [];
  for (const d of days) {
    const list = byDay.get(d).sort((a, b) => (a.bornAt || 0) - (b.bornAt || 0));
    if (start && d < start) { basement.push(...list); continue; }
    const n = floors.length + 1;   // 学習日方式：猫が生まれた日だけ1階
    floors.push({ floor: n, date: d, kind: n % 10 === 0 ? 'milestone' : 'normal', name: milestoneName(n), cats: list, count: list.length, highlights: highlights(list) });
  }
  return { floors, basement, start };
}

// その日の目立った猫：各能力の1位と、ぷち・宇宙飛行士猫
function highlights(list) {
  const best = [null, null, null, null, null];
  for (const c of list) {
    if (!Array.isArray(c.stats)) continue;
    c.stats.forEach((v, i) => { if (!best[i] || v > best[i].stats[i]) best[i] = c; });
  }
  return { best: best.map(c => c && c.id), special: list.filter(c => c.puchi || c.astro).map(c => c.id) };
}

export function nextMilestone(n) {
  for (let k = n + 1; k <= Math.max(GOAL, n + 10); k++) if (milestoneName(k)) return { floor: k, name: milestoneName(k) };
  return null;
}

// 「2026-12-12」→「12月12日（土）」
export function dateLabel(d, withYear = false) {
  const [y, m, dd] = d.split('-').map(Number);
  const w = '日月火水木金土'[new Date(y, m - 1, dd).getDay()];
  return `${withYear ? y + '年' : ''}${m}月${dd}日（${w}）`;
}

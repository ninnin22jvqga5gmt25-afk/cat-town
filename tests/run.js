// CAT TOWN のテスト（node tests/run.js）
import { readFileSync } from 'node:fs';
import { computeEXP, industryOf, weightOf, buildTimeline, aggregate } from '../src/core/assign.js';
import { rates, upgradeCost, upgrade, build, canAfford } from '../src/core/economy.js';
import { settle, applySettle, collectPending, capHours } from '../src/core/offline.js';
import { newState, migrate } from '../src/core/schema.js';
import { jp } from '../src/core/format.js';
import { extractCats, normalizeCat } from '../src/data/catsSource.js';
import { genStats, APP_EXP } from './fixture.js';
import { selectShowcase, towerFloors, dayKeyOf } from '../src/core/showcase.js';
import { buildFloors, nextMilestone, dateLabel } from '../src/core/tower.js';
import { decide, withLease, leaseHeldByOther, LEASE_MS } from '../src/core/sync.js';
import { computeBonuses, autoAssign, setSlot, strength, staffIndex } from '../src/core/staff.js';

const bal = JSON.parse(readFileSync(new URL('../balance.json', import.meta.url)));
const H = 3600000;
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
const eq = (a, b, m = '') => { if (a !== b) throw new Error(`${m} ${JSON.stringify(a)} !== ${JSON.stringify(b)}`); };
const ok = (c, m) => { if (!c) throw new Error(m || 'false'); };
const near = (a, b, tol, m = '') => { if (Math.abs(a - b) > tol * Math.max(1, Math.abs(b))) throw new Error(`${m} ${a} ≉ ${b}`); };
const finiteAll = o => Object.values(o).every(Number.isFinite);

const T0 = Date.UTC(2026, 11, 12, 0, 0, 0);
const mkCat = (id, bornAt, stats, rank = 20000, perAge = 1) => ({ id, bornAt, stats, rank, perAge });

console.log('既存アプリを守る');
t('猫データ読み込みの部品に、既存アプリのDBを開く処理や書き込みの処理がない', () => {
  const src = readFileSync(new URL('../src/data/catsSource.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  for (const w of ['indexedDB', 'cat_life', 'localStorage', "'PATCH'", "'DELETE'", "'POST'", 'upload']) ok(!src.includes(w), `"${w}" が含まれている`);
});
t('街のデータは cat-town にだけ保存し、cat_life_* を開かない', () => {
  const files = ['../src/data/townStore.js', '../src/ui/app.js', '../src/core/schema.js'];
  for (const f of files) ok(!readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '').includes('cat_life'), f);
  const ts = readFileSync(new URL('../src/data/townStore.js', import.meta.url), 'utf8');
  ok(ts.includes("DB_NAME = 'cat-town'") && ts.includes("'cattown:'"), '名前');
});
t('読み込みは元の猫オブジェクトを書き換えない', () => {
  const raw = { id: 'a', at: T0, stats: [1, 2, 3, 4, 5], rank: 3 };
  const copy = JSON.stringify(raw); normalizeCat(raw); eq(JSON.stringify(raw), copy);
});

t('Drive に書き込むのは town_state.json だけ（cats_log.json は読むだけ）', () => {
  const src = readFileSync(new URL('../src/data/drive.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const writes = src.split('\n').filter(l => /method: '(PATCH|POST|DELETE|PUT)'/.test(l));
  ok(writes.length === 2, '書き込みは2か所（作成と更新）だけ: ' + writes.length);
  ok(!/DELETE/.test(src), '削除しない');
  ok(src.includes("m.name !== TOWN_NAME") && src.includes("name: TOWN_NAME, parents: ['appDataFolder']"), '名前の確認');
  ok(readFileSync(new URL('../src/data/drive.js', import.meta.url), 'utf8').includes("auth/drive.appdata'"), 'スコープ');
});

console.log('猫データの形式');
t('cats_log.json（削除記録つき）', () => {
  const j = { format: 'cat-anki-cats', schema: 1, tomb: { b: 1 }, cats: [{ id: 'a', at: 2 }, { id: 'b', at: 1 }, { id: 'a', at: 2 }] };
  const r = extractCats(j); eq(r.kind, 'cats_log'); eq(r.cats.length, 1); eq(r.cats[0].id, 'a');
});
t('📤書き出しのバックアップ（tomb.cats）', () => {
  const j = { format: 'cat-anki-backup', tomb: { cats: { x: 1 } }, catsLog: [{ id: 'x', at: 1 }, { id: 'y', at: 2, stats: [1, 1, 1, 1, 1] }] };
  const r = extractCats(j); eq(r.kind, 'backup'); eq(r.cats.length, 1); eq(r.cats[0].id, 'y');
});
t('図鑑から引き継いだ猫（stats が null）は seeded 扱い', () => {
  const c = normalizeCat({ num: 3, date: '2026/1/1', total: 10, rank: 5, stats: null, seeded: true });
  eq(c.seeded, true); eq(c.stats, null); eq(c.id, '3|2026/1/1|10|5');
});
t('猫が見つからないファイルはエラーにする', () => { let e = null; try { extractCats({ foo: 1 }); } catch (x) { e = x; } ok(e); });

console.log('配属と重み');
t('期待値の式が既存アプリと一致する', () => { const E = computeEXP(bal); E.forEach((v, i) => near(v, APP_EXP[i], 1e-12)); });
t('同じ猫は何度計算しても同じ産業', () => {
  const E = computeEXP(bal), c = mkCat('abc', T0, [40, 40, 40, 30, 20]);
  const a = industryOf(c, bal, E); for (let k = 0; k < 5; k++) eq(industryOf(c, bal, E), a);
});
t('猫の並び順を入れ替えても集計が一致する', () => {
  const s = genStats(500, 1, 3), cats = s.map((st, k) => mkCat('c' + k, T0 + k, st, 1 + k * 80));
  const A = aggregate(buildTimeline(cats, bal), bal), B = aggregate(buildTimeline([...cats].reverse(), bal), bal);
  for (const i of bal.industries) { eq(A.N[i], B.N[i]); near(A.W[i], B.W[i], 1e-12); }
});
t('能力値 null・順位が範囲外や NaN の猫がいても計算が壊れない', () => {
  const cats = [mkCat('n1', T0, null, null), mkCat('n2', T0, [1, 2, NaN, 4, 5], -50), mkCat('n3', null, [1, 2, 3, 4, 5], 999999), mkCat('n4', T0, [0, 0, 0, 0, 0], NaN, 0)];
  const tl = buildTimeline(cats, bal); ok(tl.every(e => Number.isFinite(e.w) && bal.industries.includes(e.ind)));
  const st = newState(bal, T0, 'd'); ok(finiteAll(rates(st, aggregate(tl, bal).W, bal)));
  near(weightOf({ rank: -50 }, bal), 1.7, 1e-12); near(weightOf({ rank: 999999 }, bal), 0.85, 1e-3); eq(weightOf({ rank: null }, bal), 1.27);
});
t('既存アプリの猫が5産業にほぼ均等に分かれる（毛並み・我慢に偏らない）', () => {
  for (const per of [1, 3]) {
    const s = genStats(20000, per, 11 + per), E = computeEXP(bal), n = {};
    bal.industries.forEach(i => { n[i] = 0; });
    s.forEach((st, k) => { n[industryOf(mkCat('k' + k, 0, st, 1, per), bal, E)]++; });
    for (const i of bal.industries) { const p = n[i] / s.length; ok(p > 0.16 && p < 0.25, `perAge=${per} ${i} ${(p * 100).toFixed(1)}%`); }
  }
});
t('重みの平均が約1.27（順位が一様のとき）', () => {
  let s = 0; for (let r = 1; r <= 41000; r++) s += weightOf({ rank: r }, bal); near(s / 41000, 1.275, 0.01);
});

console.log('オフライン生産');
const base = () => { const s = newState(bal, T0, 'd'); return s; };
const tl1 = buildTimeline([mkCat('a', T0 - H, [50, 40, 40, 40, 40], 100)], bal);
t('経過 0 秒なら生産 0', () => { const r = settle(base(), tl1, T0, bal); ok(Object.values(r.gained).every(v => v === 0)); });
t('時計が戻っても（未来の last）マイナスにならない', () => {
  const s = base(); s.economy.last_tick_at = T0 + 5 * H;
  const r = settle(s, tl1, T0, bal); ok(Object.values(r.gained).every(v => v === 0)); eq(r.newLast, T0);
});
t('1時間の留守で「1時間あたりの生産量」と一致', () => {
  const s = base(), r = settle(s, tl1, T0 + H, bal), rt = rates(s, aggregate(tl1, bal).W, bal);
  for (const k of bal.resources) near(r.gained[k], rt[k], 1e-9, k);
});
t('上限を超えた留守では上限分だけ入る', () => {
  const s = base(), r = settle(s, tl1, T0 + 100 * H, bal), rt = rates(s, aggregate(tl1, bal).W, bal);
  ok(r.capped); near(r.gained.coin, rt.coin * capHours(s, bal), 1e-9);
});
t('留守中に生まれた猫は、生まれた後の時間だけ働く', () => {
  const tl = buildTimeline([mkCat('late', T0 + 3 * H, [90, 1, 1, 1, 1], 1)], bal);   // サロンの猫
  const s = base(), r = settle(s, tl, T0 + 4 * H, bal);
  const r0 = rates(s, aggregate([], bal).W, bal), r1 = rates(s, aggregate(tl, bal).W, bal);
  near(r.gained.coin, r0.coin * 3 + r1.coin * 1, 1e-9);
});
t('留守を2回に分けて計算しても1回と同じ（上限内）', () => {
  const s = genStats(200, 1, 5), cats = s.map((st, k) => mkCat('m' + k, T0 + k * 300000, st, 1 + k * 200));
  const tl = buildTimeline(cats, bal), s0 = base();
  const one = settle(s0, tl, T0 + 20 * H, bal);
  const a = settle(s0, tl, T0 + 7.3 * H, bal), s1 = applySettle(s0, a, false), b = settle(s1, tl, T0 + 20 * H, bal);
  for (const k of bal.resources) near(a.gained[k] + b.gained[k], one.gained[k], 1e-9, k);
});
t('受け取り待ちは受け取るまで消えず、受け取ると資源に入る', () => {
  const s0 = base(), r = settle(s0, tl1, T0 + 10 * H, bal), s1 = applySettle(s0, r, true);
  eq(s1.resources.coin, s0.resources.coin); const s2 = collectPending(s1);
  near(s2.resources.coin, s0.resources.coin + r.gained.coin, 1e-12); eq(s2.economy.pending.coin, 0);
});

console.log('資源と保存');
t('資源が足りないと強化できず、state も変わらない', () => {
  const s = base(); s.resources = { coin: 0, fish: 0, wood: 0, joy: 0 };
  const r = upgrade(s, 'harbor', bal); eq(r.ok, false); eq(r.state, s);
});
t('強化しても資源がマイナスにならない（ちょうどの額でも）', () => {
  const s = base(), c = upgradeCost(s, 'harbor', bal); s.resources = { coin: c.coin, fish: 0, wood: c.wood, joy: 0 };
  const r = upgrade(s, 'harbor', bal); eq(r.ok, true); ok(Object.values(r.state.resources).every(v => v >= 0)); eq(r.state.facilities.harbor.level, 2);
  eq(upgrade(r.state, 'harbor', bal).ok, false, '2回目');
});
t('最初の資源でカフェを建設できる', () => { const r = build(base(), 'cafe', bal, T0); eq(r.ok, true); eq(r.state.facilities.cafe.level, 1); });
t('知らないキーは残り、新しい版のデータは見るだけになる', () => {
  const s = base(); s.future_key = { x: 1 };
  const m = migrate(JSON.parse(JSON.stringify(s)), bal, T0, 'd'); eq(m.state.future_key.x, 1); eq(m.readOnly, false);
  const n = migrate({ ...s, schema_version: 99 }, bal, T0, 'd'); eq(n.readOnly, true);
  const p = migrate({ resources: { coin: 5 } }, bal, T0, 'd'); eq(p.state.resources.coin, 5); eq(p.state.resources.fish, 300);
});
t('数字の表示', () => { eq(jp(1234), '1,234'); eq(jp(12345), '1.2万'); eq(jp(34000000), '3,400万'); eq(jp(150000000), '1.5億'); });

console.log('街に出す猫とタワー');
t('表示する猫は34匹・重複なし・同じ日は同じ顔ぶれ・新しい猫8匹を含む', () => {
  const cats = Array.from({ length: 500 }, (_, k) => ({ id: 'c' + k, bornAt: T0 + k * 60000 }));
  const st = base(), a = selectShowcase(cats, st, '2026-12-12'), b = selectShowcase([...cats].reverse(), st, '2026-12-12');
  eq(a.length, 34); eq(new Set(a.map(e => e.cat.id)).size, 34);
  eq(a.map(e => e.cat.id).sort().join(), b.map(e => e.cat.id).sort().join());
  for (let k = 492; k < 500; k++) ok(a.some(e => e.cat.id === 'c' + k), 'c' + k);
  const c = selectShowcase(cats, st, '2026-12-13'); ok(c.map(e => e.cat.id).sort().join() !== a.map(e => e.cat.id).sort().join(), '日替わり');
});
t('お気に入り・ぷちは優先、猫が少なければ全員', () => {
  const cats = Array.from({ length: 200 }, (_, k) => ({ id: 'c' + k, bornAt: T0 + k, puchi: k === 3 }));
  const st = base(); st.favorites = ['c10', 'c11'];
  const a = selectShowcase(cats, st, '2026-12-12').map(e => e.cat.id);
  ok(a.includes('c10') && a.includes('c11') && a.includes('c3'));
  eq(selectShowcase(cats.slice(0, 5), st, '2026-12-12').length, 5);
});
t('タワーは猫が生まれた日だけ数える（午前4時区切り）', () => {
  const d = (y, m, dd, h) => new Date(y, m - 1, dd, h).getTime();
  const cats = [{ bornAt: d(2026, 12, 12, 3) }, { bornAt: d(2026, 12, 11, 23) }, { bornAt: d(2026, 12, 12, 5) }, { day: '2026-12-20' }, { bornAt: null }];
  eq(dayKeyOf(d(2026, 12, 12, 3)), '2026-12-11'); eq(towerFloors(cats), 3);
});

t('タワーの階：学習日だけ・開始日より前と日付不明は地下・10階ごとに節目', () => {
  const cats = [];
  for (let k = 0; k < 25; k++) if (k !== 3 && k !== 7) for (let j = 0; j <= k % 3; j++) cats.push({ id: `${k}-${j}`, day: `2026-11-${String(k + 1).padStart(2, '0')}`, bornAt: k * 1000 + j });
  cats.push({ id: 'nodate', bornAt: null });
  const a = buildFloors(cats, {});
  eq(a.floors.length, 23); eq(a.basement.length, 1); eq(a.floors[0].date, '2026-11-01'); eq(a.floors[3].date, '2026-11-05', '休んだ日は飛ばす');
  eq(a.floors[9].kind, 'milestone'); eq(a.floors[9].name, '展望台'); eq(a.floors[1].count, 2);
  const b = buildFloors(cats, { start_date: '2026-11-10' });
  eq(b.floors[0].date, '2026-11-10'); eq(b.floors.length, 16); eq(b.basement.length, 1 + cats.filter(c => c.day && c.day < '2026-11-10').length);
  eq(nextMilestone(23).floor, 30); eq(dateLabel('2026-12-12'), '12月12日（土）');
  eq(buildFloors([], {}).floors.length, 0);
});

console.log('特別枠');
{
  const E = computeEXP(bal);
  const st = genStats(600, 1, 77), cats = st.map((x, k) => ({ id: 's' + k, bornAt: T0 + k, stats: x, perAge: 1, rank: 1 + k * 60 }));
  const byId = new Map(cats.map(c => [c.id, c]));
  const lv = (s, L) => { for (const i of bal.industries) s.facilities[i] = { built: true, level: L, built_at: 0 }; return s; };
  t('おまかせ編成：同じ猫は1枠だけ・解放前の枠は空き・解放済みの枠は全部埋まる', () => {
    const s = lv(base(), 12), slots = autoAssign(s, cats, bal, E);
    const ids = Object.values(slots).flatMap(o => Object.values(o)).filter(Boolean);
    eq(new Set(ids).size, ids.length); eq(ids.length, 10, '店長5＋看板猫5');
    ok(Object.values(slots).every(o => o.ace === null), 'エースは Lv25 から');
  });
  t('ボーナスは1施設 最大65%、強い猫ほど大きい、空き・猫が消えた枠・未建設は0', () => {
    const s = lv(base(), 30); s.staff.slots = autoAssign(s, cats, bal, E);
    const B = computeBonuses(s, byId, bal, E);
    ok(Object.values(B).every(v => v > 0.2 && v <= 0.65 + 1e-9), JSON.stringify(B));
    const s2 = lv(base(), 30); s2.staff.slots = { harbor: { manager: 'nope' } }; s2.facilities.salon = { built: false, level: 0 };
    ok(Object.values(computeBonuses(s2, byId, bal, E)).every(v => v === 0));
    eq(strength({ stats: null }, 0, bal, E), 0); eq(strength({ stats: [NaN, 1, 1, 1, 1] }, 0, bal, E), 0);
  });
  t('お気に入り優先：一番強い猫の8割以上ならお気に入りを入れる', () => {
    const s = lv(base(), 5), best = autoAssign(s, cats, bal, E).harbor.manager;
    const s2 = { ...s, favorites: ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'] };
    const got = autoAssign(s2, cats, bal, E, { favFirst: true }).harbor.manager;
    ok(got === best || s2.favorites.includes(got));
  });
  t('手で入れると、同じ猫がいたほかの枠は空く', () => {
    let s = lv(base(), 12); s.staff.slots = { harbor: { manager: 's1' }, cafe: { manager: 's2' } };
    s = setSlot(s, 'cafe', 'sign', 's1');
    eq(s.staff.slots.harbor.manager, null); eq(s.staff.slots.cafe.sign, 's1'); eq(s.staff.mode, 'manual'); eq(staffIndex(s).get('s1').ind, 'cafe');
  });
  t('ボーナスは生産とオフライン精算に反映される', () => {
    const s = lv(base(), 30); s.staff.slots = autoAssign(s, cats, bal, E);
    for (const i of bal.industries) if (i !== 'harbor') s.facilities[i] = { built: false, level: 0 };
    const B = computeBonuses(s, byId, bal, E), tl = buildTimeline(cats, bal);
    const r0 = settle(s, tl, T0 + 2 * H, bal), r1 = settle(s, tl, T0 + 2 * H, bal, B);
    near(r1.gained.fish / r0.gained.fish, 1 + B.harbor, 1e-9);
  });
}

console.log('端末間の同期');
const S = (rev, at, by, extra = {}) => ({ rev, updated_at: at, updated_by: by, sync_linked: true, ...extra });
t('Drive に街がなければ送る', () => eq(decide(S(1, 1, 'A'), null, 'A', 0).action, 'upload'));
t('新しい方を採用（rev → 日時の順）', () => {
  eq(decide(S(5, 10, 'A'), S(9, 5, 'B'), 'A', 100).action, 'adopt');
  eq(decide(S(9, 10, 'A'), S(5, 50, 'B'), 'A', 100).action, 'upload');
  eq(decide(S(5, 60, 'A'), S(5, 50, 'B'), 'A', 100).action, 'upload');
  eq(decide(S(5, 50, 'A'), S(5, 50, 'A'), 'A', 100).action, 'none');
});
t('同じ端末でも、手元が古ければ Drive を使う（手元のデータが消えたとき）', () => eq(decide(S(0, 1, 'A'), S(40, 9, 'A'), 'A', 100).action, 'adopt'));
t('ほかの端末が操作中なら鑑賞モード。期限切れ・手放し済み・自分で操作を選んだときは操作できる', () => {
  const now = 1e6;
  eq(decide(S(5, 1, 'A'), S(6, 2, 'B', { lease: { device: 'B', until: now + 1000 } }), 'A', now).action, 'view');
  eq(decide(S(5, 1, 'A'), S(6, 2, 'B', { lease: { device: 'B', until: now - 1 } }), 'A', now).action, 'adopt');
  eq(decide(S(5, 1, 'A'), S(6, 2, 'B', { lease: { device: 'B', until: now + 1000 } }), 'A', now, { force: true }).action, 'adopt');
  const l = withLease(S(1, 1, 'A'), 'A', now); eq(l.lease.until, now + LEASE_MS); eq(leaseHeldByOther(l, 'A', now), false); eq(leaseHeldByOther(l, 'B', now), true);
});
t('初めてつなぐ端末に、別の端末の街があれば本人に聞く', () => {
  const local = { rev: 30, updated_at: 5, updated_by: 'A' };
  eq(decide(local, S(10, 1, 'B'), 'A', 0).action, 'ask');
  eq(decide(local, null, 'A', 0).action, 'upload');
});

console.log('経済（1日2回ログイン・365日・特別枠なし）');
function simulate(perDay, days, seed) {
  const stats = genStats(perDay * days, 1, seed);
  let st = newState(bal, 0, 'sim'), k = 0;
  const W = {}; bal.industries.forEach(i => { W[i] = 0; });
  const E = computeEXP(bal);
  const weekly = [], stock = [];
  let ups = 0, rnd = seed;
  const rand = () => { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd / 2147483648; };
  for (let d = 0; d < days; d++) {
    for (let h = 0; h < 24; h++) {
      if (h >= 19 && h < 23) for (let j = 0; j < perDay / 4; j++) {
        const c = mkCat('s' + k, 0, stats[k], 1 + Math.floor(rand() * 41000)); k++;
        W[industryOf(c, bal, E)] += weightOf(c, bal);
      }
      const rt = rates(st, W, bal);
      for (const r of bal.resources) st.resources[r] += rt[r];
      if (h === 8 || h === 21 || (d === 0 && h >= 9 && h <= 12)) {
        for (;;) {
          let done = false;
          for (const i of bal.industries) if (!st.facilities[i].built) { const b = build(st, i, bal, 0); if (b.ok) { st = b.state; done = true; } }
          const order = [...bal.industries].filter(i => st.facilities[i].built).sort((a, b) => st.facilities[a].level - st.facilities[b].level);
          for (const i of order) { const u = upgrade(st, i, bal); if (u.ok) { st = u.state; ups++; done = true; break; } }
          if (!done) break;
        }
      }
    }
    if (d % 7 === 6) { weekly.push(ups / 7); ups = 0; }
    const rt = rates(st, W, bal);
    if (d >= 30) stock.push(Math.max(...bal.resources.map(r => st.resources[r] / Math.max(1e-9, rt[r]))));
  }
  const lv = bal.industries.reduce((a, i) => a + st.facilities[i].level, 0) / 5;
  return { weekly, stock, lv };
}
for (const pd of [12, 32, 60]) {
  t(`1日${pd}匹：どの週も強化が1日1回以上、在庫が生産の7日分を超え続けない`, () => {
    const r = simulate(pd, 364, 100 + pd);
    const minW = Math.min(...r.weekly);
    ok(minW >= 1, `最少の週 ${minW.toFixed(2)}回/日`);
    let run = 0, maxRun = 0; r.stock.forEach(h => { run = h > 168 ? run + 1 : 0; maxRun = Math.max(maxRun, run); });
    ok(maxRun < 14, `7日分超えが ${maxRun} 日続いた`);
    console.log(`      週平均 最少 ${minW.toFixed(2)}・最終週 ${r.weekly.at(-1).toFixed(2)} 回/日、1年後の平均 Lv ${r.lv.toFixed(0)}`);
  });
}

console.log(`\n${pass} 件成功、${fail} 件失敗`);
process.exit(fail ? 1 : 0);

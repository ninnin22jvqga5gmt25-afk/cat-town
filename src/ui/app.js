// CAT TOWN Step 1：数字だけで遊べる経営画面
import { buildTimeline, aggregate, computeEXP, industryOf, hash32 } from '../core/assign.js';
import { InteriorStage, slotsFor } from '../render/interior.js';
import { selectShowcase, dayKeyOf } from '../core/showcase.js';
import { TownStage } from '../render/scene.js';
import { COAT_NAMES, sprite, lookOf } from '../render/sprites.js';
import { buildFloors, nextMilestone, dateLabel, GOAL } from '../core/tower.js';
import { rates, upgradeCost, buildCost, canAfford, upgrade, build, exchange, capacity, dojoReduction } from '../core/economy.js';
import { settle, applySettle, collectPending, hasPending, capHours } from '../core/offline.js';
import { newState, migrate } from '../core/schema.js';
import { jp, hours } from '../core/format.js';
import { readCatsFile, demoCats, extractCats } from '../data/catsSource.js';
import * as Drive from '../data/drive.js';
import { decide, withLease, leaseHeldByOther } from '../core/sync.js';
import { computeBonuses, autoAssign, setSlot, rankCandidates, staffIndex, statIndexFor, strength, slotBonus, unlocked } from '../core/staff.js';
import { loadTown, saveTown, loadCats, saveCats, deviceId, exportTown, readTownFile, keepCopy } from '../data/townStore.js';

const COLORS = { harbor: '#5fa8ff', salon: '#f0a8d0', cafe: '#f5b84a', park: '#6fd08c', dojo: '#b49cff' };
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let stage = null, EXPv = null;
let bal, state, cats = [], catsMeta = null, timeline = [], readOnly = false, tab = 'overview', welcome = null;
// viewOnly：ほかの端末が操作中なので見るだけ（鑑賞モード）
let viewOnly = false, driveFiles = { cats: null, town: null }, syncing = false, syncMsg = '';
const locked = () => readOnly || viewOnly;
const DEV = deviceId();

// 確認ダイアログ（ブラウザ標準の確認ダイアログが使えない埋め込み表示でも動くよう、ページ内に出す）
function ask(msg, okLabel = 'はい', cancelLabel = 'やめる') {
  return new Promise(res => {
    const d = document.createElement('div');
    d.className = 'dlg';
    d.innerHTML = `<div class="dlg-box"><p></p><div class="dlg-btns"><button class="btn sub" data-r="0"></button><button class="btn" data-r="1"></button></div></div>`;
    d.querySelector('p').textContent = msg;
    d.querySelector('[data-r="1"]').textContent = okLabel;
    d.querySelector('[data-r="0"]').textContent = cancelLabel;
    d.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; e.stopPropagation(); d.remove(); res(b.dataset.r === '1'); });
    document.body.appendChild(d);
  });
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2400);
}

let byId = new Map();
function setCats(list, meta) {
  cats = list; catsMeta = meta; byId = new Map(cats.map(c => [c.id, c]));
  timeline = buildTimeline(cats, bal);
}

const agg = () => aggregate(timeline, bal);
const curB = () => computeBonuses(state, byId, bal, EXPv);
const curRates = () => rates(state, agg().W, bal, curB());

// ---------- 生産の精算 ----------
function tick(opts = {}) {
  if (locked()) return;
  const now = Date.now();
  const res = settle(state, timeline, now, bal, curB());
  const away = res.elapsedMs >= bal.offline.welcomeMin * 60000;
  if (away) {
    const prevLast = state.economy.last_tick_at;
    const newCats = cats.filter(c => (c.bornAt || 0) > prevLast).length;
    state = applySettle(state, res, true);
    welcome = { gained: { ...state.economy.pending }, hours: state.economy.pending_hours, capped: res.capped || (welcome && welcome.capped), newCats: newCats + ((welcome && welcome.newCats) || 0) };
    renderBanner(); save();
  } else {
    state = applySettle(state, res, false);
  }
  if (!opts.silent) updateLive();
}

let saveTimer = null;
async function save() {
  if (locked()) return;
  state = { ...state, rev: (state.rev || 0) + 1, updated_at: Date.now(), updated_by: DEV };
  try { await saveTown(state); } catch (e) { toast('⚠️ 保存できませんでした：' + e.message); }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }

// ---------- 特別枠 ----------
// おまかせ最強編成のときは、猫や施設が変わるたびに組み直す
function applyAuto() {
  if (locked() || !state.staff || state.staff.mode !== 'auto' || !EXPv) return;
  const { W } = agg();
  const slots = autoAssign(state, cats, bal, EXPv, { favFirst: state.staff.favFirst !== false, production: W });
  if (JSON.stringify(slots) !== JSON.stringify(state.staff.slots)) state = { ...state, staff: { ...state.staff, slots } };
}

function slotsHtml(ind) {
  const f = state.facilities[ind], slots = (state.staff.slots && state.staff.slots[ind]) || {};
  return `<div class="slots">${bal.staff.slots.map(sl => {
    if (!unlocked(sl, f.level)) return `<div class="slot lock">🔒 ${sl.name}<small>Lv${sl.unlock}で解放</small></div>`;
    const c = slots[sl.key] && byId.get(slots[sl.key]);
    if (!c) return `<button class="slot empty" data-act="slot" data-ind="${ind}" data-key="${sl.key}">＋ ${sl.name}<small>空き</small></button>`;
    const b = slotBonus(sl, strength(c, statIndexFor(sl, ind, bal), bal, EXPv));
    return `<button class="slot" data-act="slot" data-ind="${ind}" data-key="${sl.key}"><canvas data-cat="${esc(c.id)}"></canvas><span>${sl.name}<small>+${Math.round(b * 100)}% · ${esc(coatName(c))}</small></span></button>`;
  }).join('')}</div>`;
}
const coatName = c => c.puchi ? 'ぷち' : Number.isInteger(c.coat) ? (COAT_NAMES[c.coat] || '猫') : '猫';
function drawIcons(root) { root.querySelectorAll('canvas[data-cat]').forEach(cv => { const c = byId.get(cv.dataset.cat); if (c) catIcons(cv, [c], 1.5); }); }

function staffCardHtml() {
  const auto = state.staff.mode === 'auto', B = curB();
  const total = bal.industries.reduce((a, i) => a + (B[i] || 0), 0);
  return `<div class="card"><h3>特別枠（店長・看板猫・エース）</h3>
    <div class="muted">特別枠の猫は施設の生産を上げます。店長・エースは施設の能力、看板猫は「甘え」が高いほど効きます。特別枠に入っても、もとの産業でも働き続けます。</div>
    <div class="row"><span class="k">ボーナス合計</span><span>${bal.industries.filter(i => B[i]).map(i => `${bal.names[i]} +${Math.round(B[i] * 100)}%`).join(' · ') || 'なし'}</span></div>
    <label class="sw-row"><input type="checkbox" id="st-auto" ${auto ? 'checked' : ''}> おまかせ最強編成（猫が増えたら自動で組み直す）</label>
    <label class="sw-row"><input type="checkbox" id="st-fav" ${state.staff.favFirst !== false ? 'checked' : ''}> お気に入りの猫を優先（一番強い猫の8割以上なら）</label>
    ${auto ? '' : '<button class="btn sub" data-act="st-fill">いまの猫で、おまかせ編成にする</button>'}
  </div>`;
}

function openPicker(ind, key) {
  const slot = bal.staff.slots.find(s => s.key === key), si = statIndexFor(slot, ind, bal);
  const where = staffIndex(state);
  let onlyFav = false;
  const d = document.createElement('div'); d.className = 'dlg';
  const paint = () => {
    const pool = onlyFav ? cats.filter(c => (state.favorites || []).includes(c.id)) : cats;
    const list = rankCandidates(pool, slot, ind, bal, EXPv, 150);
    const cur = state.staff.slots[ind] && state.staff.slots[ind][key];
    d.innerHTML = `<div class="dlg-box tw-detail">
      <h3 style="margin:0 0 4px">${bal.names[ind]}の${slot.name}を選ぶ</h3>
      <div class="muted">${bal.statNames[si]}が高い順（上位150匹）</div>
      <div class="chips"><button data-f="0" class="${onlyFav ? '' : 'on'}">すべて</button><button data-f="1" class="${onlyFav ? 'on' : ''}">★お気に入り</button></div>
      <div class="pick-list">${list.length ? list.map(x => {
        const w = where.get(x.c.id);
        return `<button class="pick ${x.c.id === cur ? 'on' : ''}" data-pick="${esc(x.c.id)}"><canvas data-cat="${esc(x.c.id)}"></canvas>
          <span class="pk-n">${(state.favorites || []).includes(x.c.id) ? '★' : ''}${esc(coatName(x.c))}<small>${bal.statNames[si]} ${Array.isArray(x.c.stats) ? x.c.stats[si] : '—'}${w && !(w.ind === ind && w.key === key) ? ` · いま${bal.names[w.ind]}の${bal.staff.slots.find(s => s.key === w.key).name}` : ''}</small></span>
          <b>+${Math.round(slotBonus(slot, x.s) * 100)}%</b></button>`;
      }).join('') : '<div class="muted">候補の猫がいません</div>'}</div>
      <div class="dlg-btns"><button class="btn sub" data-pick="">空きにする</button><button class="btn sub" data-r="close">閉じる</button></div></div>`;
    drawIcons(d);
  };
  d.addEventListener('click', e => {
    const fb = e.target.closest('[data-f]'); if (fb) { onlyFav = fb.dataset.f === '1'; paint(); return; }
    const pb = e.target.closest('[data-pick]');
    if (pb) {
      state = setSlot(state, ind, key, pb.dataset.pick || null);
      save(); d.remove(); renderPanel(); refreshScene();
      toast(pb.dataset.pick ? `${bal.names[ind]}の${slot.name}が決まりました` : `${slot.name}を空きにしました`); return;
    }
    if (e.target.closest('[data-r]') || e.target === d) d.remove();
  });
  paint(); document.body.appendChild(d);
}

function toggleFav(id, btn) {
  if (locked()) return;
  const fav = new Set(state.favorites || []);
  if (fav.has(id)) fav.delete(id); else fav.add(id);
  state = { ...state, favorites: [...fav] };
  applyAuto(); save();
  if (btn) btn.textContent = fav.has(id) ? '★ お気に入り' : '☆ お気に入りにする';
  toast(fav.has(id) ? 'お気に入りにしました' : 'お気に入りから外しました');
}

// ---------- タワー ----------
let towerMemo = { cats: null, key: '', data: null };
function tower() {
  const key = `${state.tower.start_date || ''}|${state.tower.day_boundary_hour}`;
  if (towerMemo.cats !== cats || towerMemo.key !== key) towerMemo = { cats, key, data: buildFloors(cats, state.tower) };
  return towerMemo.data;
}
const towerCount = () => tower().floors.length;

// ドット猫を小さなキャンバスに描く
function catIcons(cv, list, scale = 1.5) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = 24 * scale, gap = 4 * scale;
  cv.width = Math.max(1, Math.round((list.length * (w + gap)) * dpr)); cv.height = Math.round(14 * scale * dpr);
  cv.style.width = (list.length * (w + gap)) + 'px'; cv.style.height = (14 * scale) + 'px';
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  list.forEach((c, i) => g.drawImage(sprite(lookOf(c), 0, 0, false), i * (24 + 4), 0));
}

const ROW_H = 72;
function towerHtml() {
  const T = tower(), n = T.floors.length, nm = nextMilestone(n);
  const pct = Math.min(100, n / GOAL * 100);
  return `
  <div class="card"><h3>猫タワー</h3>
    <div class="row"><span class="k">いまの高さ</span><b>${n}階${n >= GOAL ? ' 🎉 完成！' : ` / ${GOAL}階`}</b></div>
    <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>
    ${nm ? `<div class="muted">次の節目：${nm.floor}階「${esc(nm.name)}」まで あと${nm.floor - n}日（猫が生まれた日だけ数えます）</div>` : ''}
    <div class="muted" style="margin-top:6px">休んだ日は階になりません。空き階はできないので、自分のペースで積み上げられます。</div>
  </div>
  <div class="card tw-wrap">
    <div id="tw-list" class="tw-list" style="height:min(60vh, ${(n + (T.basement.length ? 1 : 0)) * ROW_H + 8}px)"><div id="tw-inner" style="height:${(n + (T.basement.length ? 1 : 0)) * ROW_H}px"></div></div>
    ${n ? '' : '<div class="muted">まだ階がありません。猫を読み込むと、生まれた日ごとに1階ずつ建ちます。</div>'}
  </div>
  <div class="card"><h3>タワーの設定</h3>
    <div class="row"><span class="k">1階の日付</span><span><input type="date" id="tw-start" value="${esc(state.tower.start_date || T.start || '')}"></span></div>
    <div class="muted">これより前に生まれた猫は「地下の記念館」に入ります。空にすると、最初の猫が生まれた日から数えます。</div>
    <button class="btn sub" data-act="tw-reset-start">最初の猫の日にもどす</button>
  </div>`;
}

function mountTowerList() {
  const box = $('#tw-list'); if (!box) return;
  const T = tower(), n = T.floors.length, rows = n + (T.basement.length ? 1 : 0);
  const inner = $('#tw-inner');
  const paint = () => {
    const top = box.scrollTop, h = box.clientHeight;
    const i0 = Math.max(0, Math.floor(top / ROW_H) - 3), i1 = Math.min(rows, Math.ceil((top + h) / ROW_H) + 3);
    const want = new Set();
    for (let i = i0; i < i1; i++) want.add(i);
    inner.querySelectorAll('.tw-row').forEach(el => { if (!want.has(+el.dataset.i)) el.remove(); else want.delete(+el.dataset.i); });
    for (const i of want) {
      // 上から：最上階 → … → 1階 → 地下
      const f = i < n ? T.floors[n - 1 - i] : null;
      const el = document.createElement('div');
      el.className = 'tw-row' + (f && f.kind === 'milestone' ? ' ms' : '') + (f ? '' : ' base');
      el.dataset.i = i; el.style.top = (i * ROW_H) + 'px'; el.style.height = (ROW_H - 6) + 'px';
      el.dataset.floor = f ? f.floor : 'B1';
      const note = f && state.tower.floor_notes[f.date];
      const list = f ? f.cats : T.basement;
      el.innerHTML = f
        ? `<div class="tw-no">${f.floor}<small>階</small></div><div class="tw-body"><div class="tw-t">${dateLabel(f.date)}${f.name ? ` <span class="tag over">${esc(f.name)}</span>` : ''}</div><div class="tw-s">${f.count}匹${note ? ' · 📝' + esc(note.slice(0, 18)) : ''}</div><canvas></canvas></div>`
        : `<div class="tw-no">B1</div><div class="tw-body"><div class="tw-t">地下の記念館</div><div class="tw-s">${list.length}匹（1階より前・日付のない猫）</div><canvas></canvas></div>`;
      inner.appendChild(el);
      const show = [...list.filter(c => c.puchi || c.astro), ...list.filter(c => !c.puchi && !c.astro)].slice(0, 6);
      catIcons(el.querySelector('canvas'), show, 1.5);
    }
  };
  box.onscroll = () => requestAnimationFrame(paint);
  paint();
}

function openFloor(key) {
  const T = tower();
  const f = key === 'B1' ? null : T.floors[Number(key) - 1];
  const list = f ? f.cats : T.basement;
  const d = document.createElement('div');
  d.className = 'dlg';
  d.innerHTML = `<div class="dlg-box tw-detail">
    <h3 style="margin:0 0 4px">${f ? `${f.floor}階${f.name ? '「' + esc(f.name) + '」' : ''}` : '地下の記念館'}</h3>
    <div class="muted">${f ? dateLabel(f.date, true) + 'に生まれた猫 ' : ''}${list.length}匹</div>
    <div class="tw-cats"></div>
    <div class="tw-info" hidden></div>
    ${f ? `<label class="muted" for="tw-note">この日のメモ</label>
    <textarea id="tw-note" rows="2" maxlength="200" placeholder="例：民法総則を1周した">${esc(state.tower.floor_notes[f.date] || '')}</textarea>` : ''}
    <div class="dlg-btns">${f ? '<button class="btn" data-r="save">メモを保存</button>' : ''}<button class="btn sub" data-r="close">閉じる</button></div>
  </div>`;
  const grid = d.querySelector('.tw-cats');
  list.slice(0, 400).forEach(c => {
    const b = document.createElement('button'); b.className = 'tw-cat'; b.title = c.title || '';
    const cv = document.createElement('canvas'); catIcons(cv, [c], 2); b.appendChild(cv);
    if (c.puchi || c.astro) { const s = document.createElement('span'); s.textContent = c.puchi ? '👑' : '🚀'; b.appendChild(s); }
    b.onclick = () => { const info = d.querySelector('.tw-info'); info.innerHTML = catInfoHtml({ cat: c, ind: industryOf(c, bal, EXPv) }); info.hidden = false; };
    grid.appendChild(b);
  });
  if (list.length > 400) grid.insertAdjacentHTML('beforeend', `<div class="muted">ほか ${list.length - 400}匹</div>`);
  d.addEventListener('click', async e => {
    const b = e.target.closest('[data-r]'); if (!b && e.target !== d) return;
    if (b && b.dataset.r === 'save' && f) {
      const v = d.querySelector('#tw-note').value.trim();
      const notes = { ...state.tower.floor_notes };
      if (v) notes[f.date] = v; else delete notes[f.date];
      state = { ...state, tower: { ...state.tower, floor_notes: notes } };
      await save(); toast('メモを保存しました'); renderPanel();
    }
    d.remove();
  });
  document.body.appendChild(d);
}


// ---------- 施設の中 ----------
const TIER_LV = [1, 10, 35, 75];
function workersOf(ind) {
  const now = Date.now();
  return cats.filter(c => !(c.bornAt > now) && industryOf(c, bal, EXPv) === ind);
}
function insideEntries(ind, workers) {
  const day = dayKeyOf(Date.now()), out = [], seen = new Set();
  const add = (c, staff = null) => { if (c && !seen.has(c.id)) { seen.add(c.id); out.push({ cat: c, ind, staff }); } };
  const slots = (state.staff.slots && state.staff.slots[ind]) || {};
  for (const sl of bal.staff.slots) if (slots[sl.key]) add(byId.get(slots[sl.key]), sl.key);
  const fav = new Set(state.favorites || []);
  workers.filter(c => fav.has(c.id)).forEach(c => add(c));
  [...workers].sort((a, b) => hash32(a.id + day) - hash32(b.id + day)).slice(0, 20).forEach(c => add(c));
  return out;
}
let inside = null;
function openInside(ind) {
  if (inside) closeInside();
  const f = state.facilities[ind]; if (!f || !f.built) return;
  const workers = workersOf(ind), entries = insideEntries(ind, workers), room = slotsFor(f.level);
  const si = bal.statOfIndustry[ind], { N, W } = agg();
  const top = workers.filter(c => Array.isArray(c.stats)).sort((a, b) => b.stats[si] - a.stats[si]).slice(0, 20);
  const nextLv = TIER_LV.find(l => l > f.level);
  const B = curB();
  const out = Object.keys(bal.output[ind]).map(r => `${bal.resourceIcons[r]} +${jp(rates({ ...state, facilities: { [ind]: f } }, W, bal, B)[r])}/時`).join(' ');
  const slots = (state.staff.slots && state.staff.slots[ind]) || {};
  const staffLine = bal.staff.slots.filter(sl => slots[sl.key] && byId.get(slots[sl.key])).map(sl => `${sl.name}：${esc(coatName(byId.get(slots[sl.key])))}`).join(' · ');
  const d = document.createElement('div'); d.className = 'dlg inside-dlg';
  d.innerHTML = `<div class="dlg-box inside-box">
    <div class="in-head"><h3>${bal.names[ind]} <span class="lv">Lv ${f.level}</span></h3><button class="x" data-r="close" aria-label="閉じる">×</button></div>
    <div class="in-view"><canvas class="in-cv" aria-label="${bal.names[ind]}の中"></canvas><div class="in-card" hidden></div></div>
    <div class="muted in-tip">猫をタップすると、その猫のことがわかります</div>
    <div class="row"><span class="k">働く猫</span><span>${N[ind].toLocaleString('ja-JP')}匹</span></div>
    <div class="row"><span class="k">いま中にいる猫</span><span>${Math.min(room, entries.length)}匹${nextLv ? `<small class="muted">（Lv${nextLv}で${slotsFor(nextLv)}匹に）</small>` : ''}</span></div>
    <div class="row"><span class="k">生産</span><span>${out}</span></div>
    ${staffLine ? `<div class="row"><span class="k">特別枠</span><span>${staffLine}</span></div>` : ''}
    ${top.length ? `<h4 class="in-h">${bal.statNames[si]}が高い猫</h4><div class="in-top">${top.map((c, k) => `<button class="in-cat" data-in="${esc(c.id)}"><b>${k + 1}</b><canvas data-cat="${esc(c.id)}"></canvas><span>${esc(coatName(c))}<small>${bal.statNames[si]} ${c.stats[si]}</small></span></button>`).join('')}</div>` : ''}
    <div class="dlg-btns"><button class="btn sub" data-r="fac">施設の強化へ</button><button class="btn sub" data-r="close">閉じる</button></div>
  </div>`;
  document.body.appendChild(d);
  drawIcons(d);
  const card = d.querySelector('.in-card');
  const showCard = entry => {
    card.innerHTML = `<button class="x" aria-label="閉じる">×</button>` + catInfoHtml(entry);
    card.hidden = false; card.querySelector('.x').onclick = () => { card.hidden = true; };
  };
  const st = new InteriorStage(d.querySelector('.in-cv'), { onTapCat: showCard });
  st.setData({ ind, level: f.level, entries, customers: ind === 'salon' ? [...cats].filter(c => industryOf(c, bal, EXPv) !== ind).sort((a, b) => hash32(a.id + 's') - hash32(b.id + 's')).slice(0, 4) : [] });
  st.start();
  inside = { d, st };
  d.addEventListener('click', e => {
    const c = e.target.closest('[data-in]'); if (c) { showCard({ cat: byId.get(c.dataset.in), ind }); d.querySelector('.in-view').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const r = e.target.closest('[data-r]');
    if (r && r.dataset.r === 'fac') { closeInside(); tab = 'facilities'; renderPanel(); const el = $('#fac-' + ind); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (r || e.target === d) closeInside();
  });
}
function closeInside() { if (!inside) return; inside.st.destroy(); inside.d.remove(); inside = null; }

// ---------- 街の画面 ----------
function refreshScene() {
  if (!stage) return;
  const now = Date.now();
  const where = staffIndex(state);
  const sc = selectShowcase(cats, state, dayKeyOf(now), 34).map(e => { const w = where.get(e.cat.id); return { ...e, ind: w ? w.ind : industryOf(e.cat, bal, EXPv), staff: w ? w.key : null }; });
  const { W } = agg(), sumW = Object.values(W).reduce((a, b) => a + b, 0) || 1;
  const facilities = {}, shares = {};
  for (const i of bal.industries) {
    const f = state.facilities[i];
    facilities[i] = { built: f.built, level: f.level, over: f.built && W[i] > capacity(f.level, bal) };
    shares[i] = W[i] / sumW;
  }
  stage.setData({ showcase: sc, facilities, shares, floors: towerCount(), names: bal.names });
}

function catInfoHtml(entry) {
  const c = entry.cat;
  const st = Array.isArray(c.stats) ? c.stats : null;
  const top = st ? bal.statOfIndustry[entry.ind] : -1;
  const born = Number.isFinite(c.bornAt) ? new Date(c.bornAt).toLocaleDateString('ja-JP') : '記録なし';
  const coat = c.puchi ? 'ぷち' : Number.isInteger(c.coat) ? (COAT_NAMES[c.coat] || '') : '';
  return `<h4>${c.puchi ? '👑 ' : ''}${c.astro ? '🚀 ' : ''}${esc(coat || '猫')}${c.home ? '・家猫' : ''}</h4>
    <div class="muted">${esc(c.title || '')}</div>
    <div>${esc(bal.names[entry.ind])}で働いています</div>
    ${st ? `<div class="st">${bal.statNames.map((n, i) => `<div class="${i === top ? 'top' : ''}"><span>${n}</span><b>${st[i]}</b></div>`).join('')}</div>` : '<div class="muted">能力値の記録がない猫です</div>'}
    <div class="muted">${born}生まれ${Number.isFinite(c.rank) ? ` · 41,000匹中 ${Math.round(c.rank).toLocaleString('ja-JP')}位` : ''}</div>
    ${(() => { const w = staffIndex(state).get(c.id); return w ? `<div class="top">${esc(bal.names[w.ind])}の${bal.staff.slots.find(s => s.key === w.key).name}です</div>` : ''; })()}
    <button class="fav" data-fav="${esc(c.id)}">${(state.favorites || []).includes(c.id) ? '★ お気に入り' : '☆ お気に入りにする'}</button>`;
}

function showCatCard(entry) {
  const el = $('#cat-card');
  el.innerHTML = `<button class="x" aria-label="閉じる">×</button>` + catInfoHtml(entry);
  el.hidden = false;
  el.querySelector('.x').onclick = () => { el.hidden = true; };
  clearTimeout(showCatCard.h); showCatCard.h = setTimeout(() => { el.hidden = true; }, 12000);
}

function setViewing(on) {
  document.body.classList.toggle('viewing', on);
  $('#btn-view').textContent = on ? 'もどる' : '鑑賞モード';
  $('#cat-card').hidden = true;
  if (stage) stage.setViewMode(on);
}

// ---------- 画面 ----------
function renderHud() {
  $('#res-bar').innerHTML = bal.resources.map(r => `
    <div class="res"><div class="v">${bal.resourceIcons[r]} <span id="rv-${r}"></span></div>
    <div class="r"><span id="rr-${r}"></span>/時</div></div>`).join('');
}

function renderBanner() {
  const b = $('#banner');
  if (readOnly) { b.innerHTML = `<div class="ro">⚠️ この街データは新しい版のアプリで保存されています。上書きしないよう、見るだけにしています。</div>`; return; }
  if (viewOnly) { b.innerHTML = `<div class="ro view">👀 別の端末で街を操作中なので、この端末は鑑賞モードです（数字は1分ごとに更新されます）。<button class="btn sub" data-act="drive-take">この端末で操作する</button></div>`; return; }
  if (!hasPending(state)) { b.innerHTML = ''; return; }
  const g = state.economy.pending, w = welcome || {};
  b.innerHTML = `<div class="welcome">
    <h3>🐾 おかえりなさい</h3>
    <div class="muted">留守の間（${hours(state.economy.pending_hours || 0)}）に猫たちが働きました${w.capped ? `。上限の ${capHours(state, bal)} 時間分までたまっています` : ''}。${w.newCats ? `新しい猫が <b>${w.newCats}匹</b> 街に来ました。` : ''}</div>
    <div class="gain">${bal.resources.map(r => `<span>${bal.resourceIcons[r]} +${jp(g[r] || 0)}</span>`).join('')}</div>
    <button class="btn" data-act="collect">まとめて受け取る</button></div>`;
}

function renderPanel() {
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  const p = $('#panel');
  if (tab === 'overview') p.innerHTML = overviewHtml();
  else if (tab === 'facilities') p.innerHTML = facilitiesHtml();
  else if (tab === 'tower') p.innerHTML = towerHtml();
  else p.innerHTML = dataHtml();
  if (tab === 'tower') mountTowerList();
  updateLive();
}

function overviewHtml() {
  const { N, W } = agg(), total = cats.length;
  const comp = bal.industries.map(i => ({ i, n: N[i] }));
  const top = [...comp].sort((a, b) => b.n - a.n)[0];
  const character = total ? { harbor: '大漁の港町', salon: '優雅な猫リゾート', cafe: '観光・娯楽の街', park: '物流の街', dojo: '修行の古都' }[top.i] : 'まだ猫がいません';
  return `
  <div class="card"><h3>街のようす</h3>
    <div class="row"><span class="k">人口</span><b>${total.toLocaleString('ja-JP')}匹</b></div>
    <div class="row"><span class="k">街の個性</span><span>${esc(character)}</span></div>
    ${total ? `<div class="comp">${comp.map(c => `<i style="width:${(c.n / total * 100).toFixed(2)}%;background:${COLORS[c.i]}"></i>`).join('')}</div>
    <div class="legend">${comp.map(c => `<span><span class="sw" style="background:${COLORS[c.i]}"></span>${bal.names[c.i]}（${bal.statNames[bal.statOfIndustry[c.i]]}）${c.n}匹</span>`).join('')}</div>` :
    `<div class="muted" style="margin-top:6px">「データ」タブから猫を読み込むと、猫たちが街で働き始めます。</div>`}
    ${cats.some(c => c.demo) ? `<div class="muted" style="margin-top:8px">※ いまはお試しの猫です。本物の猫は「データ」タブから読み込めます。</div>` : ''}
  </div>
  <div class="card"><h3>次の一手</h3><div id="hint"></div></div>
  <div class="card"><h3>産業ごとの働き</h3>
    ${bal.industries.map(i => `<div class="row"><span class="k">${bal.names[i]}</span><span id="ov-${i}"></span></div>`).join('')}
    <div class="muted" style="margin-top:6px">留守中にたまる上限：<span id="ov-cap"></span></div>
  </div>`;
}

function facilitiesHtml() {
  return staffCardHtml() + bal.industries.map(i => `
  <div class="card" id="fac-${i}">
    <div class="fac-head"><h3 style="margin:0">${bal.names[i]} <span class="muted">${bal.statNames[bal.statOfIndustry[i]]}の猫が働く</span></h3><span class="lv" id="fl-${i}"></span></div>
    <div id="fb-${i}"></div>
  </div>`).join('') + `
  <div class="card"><h3>交換所</h3>
    <div class="muted">足りない資源を、ほかの資源 ${bal.exchange.rate} 個につき 1 個と交換できます。</div>
    <div class="ex">
      <select id="ex-from">${bal.resources.map(r => `<option value="${r}">${bal.resourceNames[r]}</option>`).join('')}</select> →
      <select id="ex-to">${bal.resources.map((r, k) => `<option value="${r}" ${k === 2 ? 'selected' : ''}>${bal.resourceNames[r]}</option>`).join('')}</select>
      <input id="ex-n" type="number" min="1" step="1" value="100" style="width:110px">
    </div>
    <button class="btn sub" data-act="exchange">交換する</button>
  </div>`;
}

function driveHtml() {
  const on = Drive.isConnected(), tok = Drive.hasToken(), ls = Drive.lastSync();
  return `<div class="card" id="drive-card"><h3>Google Drive</h3>
    ${!on ? `<div class="muted">猫人生スロット ANKI と同じ Google アカウントでログインすると、起動するたびに Drive から最新の猫が届き、街のデータもパソコン・iPad・iPhone でそろいます。</div>
      <button class="btn" data-act="drive-login">Googleでログイン</button>`
    : `<div class="row"><span class="k">状態</span><span>${syncing ? '同期中…' : !tok ? '⚠️ ログインが切れています' : viewOnly ? '👀 鑑賞モード（別の端末が操作中）' : '✅ つながっています'}</span></div>
      <div class="row"><span class="k">最後に同期</span><span>${ls ? new Date(ls).toLocaleString('ja-JP') : 'まだ'}</span></div>
      ${syncMsg ? `<div class="muted" style="color:#fca5a5">${esc(syncMsg)}</div>` : ''}
      ${tok ? '<button class="btn" data-act="drive-sync">今すぐ同期</button>' : '<button class="btn" data-act="drive-login">再ログイン</button>'}
      <button class="btn sub" data-act="drive-logout">同期をやめる</button>`}
    <div class="muted" style="margin-top:6px">Drive の cats_log.json（既存アプリが作るファイル）は読むだけです。CAT TOWN が書き込むのは town_state.json だけです。※ GitHub Pages に置いた版で使えます（試遊用の画面ではログインできません）。</div>
  </div>`;
}

function dataHtml() {
  const m = catsMeta;
  return driveHtml() + `
  <div class="card"><h3>猫のデータ</h3>
    <div class="row"><span class="k">読み込み元</span><span>${m ? esc({ cats_log: 'cats_log.json', backup: '📤書き出しファイル', array: 'JSON', demo: 'お試しの猫', drive: 'Google Drive（自動）' }[m.kind] || m.kind) : 'まだありません'}</span></div>
    <div class="row"><span class="k">猫の数</span><span>${cats.length.toLocaleString('ja-JP')}匹</span></div>
    ${m && m.loadedAt ? `<div class="row"><span class="k">読み込んだ日時</span><span>${new Date(m.loadedAt).toLocaleString('ja-JP')}</span></div>` : ''}
    <label class="btn" style="display:block;text-align:center">猫のデータを読み込む<input type="file" id="f-cats" accept=".json,application/json"></label>
    <div class="muted" style="margin-top:6px">Drive につながない場合は、既存アプリの「📤書き出し」で保存したファイルを選びます。既存アプリのデータは読むだけで、書き換えません。</div>
    <button class="btn sub" data-act="demo">お試しの猫 300匹で遊ぶ</button>
  </div>
  <div class="card"><h3>街のデータ</h3>
    <button class="btn sub" data-act="export">街のデータを書き出す</button>
    <label class="btn sub" style="display:block;text-align:center">書き出したファイルから戻す<input type="file" id="f-town" accept=".json,application/json"></label>
    <button class="btn sub" data-act="reset" style="background:#5a2e2e">街を最初からやり直す</button>
    <div class="muted" style="margin-top:6px">街のデータはこの端末の中（cat-town）に保存しています。保存番号 <span id="d-rev"></span></div>
  </div>`;
}

function costHtml(cost) {
  return `<div class="cost">${Object.entries(cost).map(([r, v]) =>
    `<span class="${(state.resources[r] || 0) < v ? 'short' : ''}">${bal.resourceIcons[r]} ${jp(v)}</span>`).join('')}</div>`;
}

// 毎秒：数字だけ書き換える（ボタンを作り直さない）
function updateLive() {
  const rt = curRates();
  for (const r of bal.resources) {
    const v = $('#rv-' + r), rr = $('#rr-' + r);
    if (v) v.textContent = jp(state.resources[r] || 0);
    if (rr) rr.textContent = '+' + jp(rt[r]);
  }
  $('#town-sub').textContent = `${cats.length.toLocaleString('ja-JP')}匹の街`;
  const { N, W } = agg();
  if (tab === 'overview') {
    for (const i of bal.industries) {
      const el = $('#ov-' + i); if (!el) continue;
      const f = state.facilities[i];
      el.innerHTML = f.built ? `${N[i]}匹 · Lv${f.level}` : `<span class="muted">${N[i]}匹が開業を待っています</span>`;
    }
    const cap = $('#ov-cap'); if (cap) cap.textContent = `${capHours(state, bal)}時間分`;
    const hint = $('#hint'); if (hint) hint.innerHTML = hintHtml();
  }
  if (tab === 'facilities') {
    for (const i of bal.industries) {
      const f = state.facilities[i], body = $('#fb-' + i), lv = $('#fl-' + i);
      if (!body) continue;
      lv.textContent = f.built ? `Lv ${f.level}` : '空き地';
      let html;
      if (!f.built) {
        const c = buildCost(i, bal);
        html = `<div class="muted">${N[i]}匹の猫が開業を待っています。</div>${costHtml(c)}
          <button class="btn" data-act="build" data-ind="${i}" ${canAfford(state.resources, c) && !locked() ? '' : 'disabled'}>建設する</button>`;
      } else {
        const C = capacity(f.level, bal), over = W[i] > C;
        const out = Object.keys(bal.output[i]).map(r => `${bal.resourceIcons[r]} +${jp(rates({ ...state, facilities: { [i]: f } }, W, bal, curB())[r])}/時`).join(' ');
        const c = upgradeCost(state, i, bal);
        html = `<button class="btn sub in-btn" data-act="inside" data-ind="${i}">🔍 中で働く猫を見る</button>
          <div class="row"><span class="k">働く猫</span><span>${N[i].toLocaleString('ja-JP')}匹${over ? '<span class="tag over">満員</span>' : ''}</span></div>
          <div class="bar ${over ? 'over' : ''}"><i style="width:${Math.min(100, W[i] / C * 100).toFixed(1)}%"></i></div>
          <div class="muted">定員 約${jp(C / bal.weight.default)}匹（超えた猫は3割の力で働きます）</div>
          <div class="row"><span class="k">生産</span><span>${out}</span></div>
          ${i === 'dojo' ? `<div class="row"><span class="k">街への効果</span><span>強化コスト −${Math.round(dojoReduction(state, bal) * 100)}% · 留守上限 ${capHours(state, bal)}時間</span></div>` : ''}
          ${slotsHtml(i)}
          <div class="muted" style="margin-top:6px">次のレベルへ</div>${costHtml(c)}
          <button class="btn" data-act="up" data-ind="${i}" ${canAfford(state.resources, c) && !locked() ? '' : 'disabled'}>Lv ${f.level + 1} に強化</button>`;
      }
      if (body.dataset.h !== html) { body.innerHTML = html; body.dataset.h = html; drawIcons(body); }
    }
  }
  const rev = $('#d-rev'); if (rev) rev.textContent = state.rev || 0;
  renderTownInfo(rt, N);
}

// PC で街の下に出す情報
function renderTownInfo(rt, N) {
  const el = $('#town-info'); if (!el || getComputedStyle(el).display === 'none') return;
  const total = cats.length || 0;
  const html = `<div class="ti-grid">
    <div class="ti"><span>人口</span><b>${total.toLocaleString('ja-JP')}匹</b></div>
    <div class="ti"><span>タワー</span><b>${towerCount()}階</b></div>
    ${bal.resources.map(r => `<div class="ti"><span>${bal.resourceIcons[r]} ${bal.resourceNames[r]}</span><b>+${jp(rt[r])}/時</b></div>`).join('')}
  </div>
  ${total ? `<div class="comp" style="margin-top:12px">${bal.industries.map(i => `<i style="width:${(N[i] / total * 100).toFixed(2)}%;background:${COLORS[i]}"></i>`).join('')}</div>
  <div class="legend">${bal.industries.map(i => `<span><span class="sw" style="background:${COLORS[i]}"></span>${bal.names[i]} ${N[i]}匹</span>`).join('')}</div>` : ''}
  <div class="muted" style="margin-top:10px">街は横にスクロールできます。猫をタップすると、その猫のことがわかります。建物をタップすると施設の画面を開きます。</div>`;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
}

function hintHtml() {
  const unbuilt = bal.industries.filter(i => !state.facilities[i].built);
  if (unbuilt.length) {
    const i = unbuilt[0], c = buildCost(i, bal);
    return canAfford(state.resources, c) ? `${bal.names[i]}を建設できます。「施設」タブへ。` : `${bal.names[i]}の建設に向けて資源をためています。`;
  }
  const ok = bal.industries.filter(i => canAfford(state.resources, upgradeCost(state, i, bal)));
  if (ok.length) return `${ok.map(i => bal.names[i]).join('・')} を強化できます。`;
  // いちばん早く強化できる施設と、待ち時間
  const rt = curRates();
  let best = null;
  for (const i of bal.industries) {
    const c = upgradeCost(state, i, bal);
    const h = Math.max(...Object.entries(c).map(([r, v]) => Math.max(0, v - state.resources[r]) / Math.max(1e-9, rt[r])));
    if (!best || h < best.h) best = { i, h };
  }
  return best ? `${bal.names[best.i]}の強化まで あと約${hours(best.h)}。` : '';
}

// ---------- 操作 ----------
async function act(name, el) {
  if (name === 'inside') { openInside(el.dataset.ind); return; }
  if (name === 'drive-login') return driveLogin();
  if (name === 'drive-sync') return syncNow('manual');
  if (name === 'drive-take') return syncNow('take', { force: true });
  if (name === 'drive-logout') { if (await ask('Google Drive との同期をやめますか？（この端末と Drive のデータは消えません）', 'やめる')) { Drive.logout(); viewOnly = false; renderBanner(); renderPanel(); } return; }
  if (locked() && !['export'].includes(name)) return;
  if (name === 'slot') { openPicker(el.dataset.ind, el.dataset.key); return; }
  tick({ silent: true });
  if (name === 'collect') { state = collectPending(state); welcome = null; renderBanner(); toast('受け取りました'); }
  else if (name === 'up' || name === 'build') {
    const ind = el.dataset.ind;
    const r = name === 'up' ? upgrade(state, ind, bal) : build(state, ind, bal, Date.now());
    if (!r.ok) { toast('資源が足りません'); return; }
    state = r.state;
    toast(name === 'up' ? `${bal.names[ind]}が Lv ${state.facilities[ind].level} になりました` : `${bal.names[ind]}を建てました！`);
  } else if (name === 'exchange') {
    const from = $('#ex-from').value, to = $('#ex-to').value, n = Math.floor(Number($('#ex-n').value));
    const r = exchange(state, from, to, n, bal);
    if (!r.ok) { toast('交換できません（資源が足りないか、同じ資源です）'); return; }
    state = r.state; toast(`${bal.resourceNames[to]}を ${jp(n)} 手に入れました`);
  } else if (name === 'demo') {
    if (cats.length && !cats.some(c => c.demo) && !(await ask('読み込み済みの猫を、お試しの猫に置き換えますか？（既存アプリのデータは変わりません）', '置き換える'))) return;
    setCats(demoCats(300, Date.now(), 7), { kind: 'demo', loadedAt: Date.now() });
    saveCats({ meta: catsMeta, cats }); toast('お試しの猫 300匹が街に来ました');
  } else if (name === 'st-fill') {
    state = { ...state, staff: { ...state.staff, slots: autoAssign(state, cats, bal, EXPv, { favFirst: state.staff.favFirst !== false, production: agg().W }) } };
    toast('おまかせで編成しました');
  } else if (name === 'tw-reset-start') { state = { ...state, tower: { ...state.tower, start_date: null } }; toast('1階を最初の猫の日にもどしました'); }
  else if (name === 'export') { exportTown(state); return; }
  else if (name === 'reset') {
    if (!(await ask('街を最初からやり直しますか？（猫のデータはそのまま、資源と施設が最初に戻ります）', 'やり直す'))) return;
    state = newState(bal, Date.now(), DEV); welcome = null; renderBanner();
  }
  applyAuto(); save(); renderPanel(); refreshScene();
}

async function onFile(input) {
  const f = input.files && input.files[0]; if (!f) return;
  try {
    if (input.id === 'f-cats') {
      tick({ silent: true });                       // 読み込み前までの生産を確定させる（過去にさかのぼらない）
      const r = await readCatsFile(f);
      setCats(r.cats, { kind: r.kind, checksum: r.checksum, loadedAt: Date.now() });
      await saveCats({ meta: catsMeta, cats });
      state = { ...state, cats_source: { kind: r.kind, checksum: r.checksum, count: r.cats.length, synced_at: Date.now() } };
      toast(`${r.cats.length.toLocaleString('ja-JP')}匹の猫を読み込みました`);
    } else {
      if (!(await ask('いまの街を、ファイルの内容で置き換えますか？', '置き換える'))) { input.value = ''; return; }
      const raw = await readTownFile(f);
      const m = migrate(raw, bal, Date.now(), DEV);
      state = m.state; readOnly = m.readOnly; renderBanner(); toast('街を戻しました');
    }
    applyAuto(); await save(); renderPanel(); refreshScene();
  } catch (e) { toast('⚠️ ' + e.message); }
  input.value = '';
}

// ---------- Google Drive ----------
async function driveLogin() {
  try { await Drive.login(); toast('Google Drive につながりました'); await syncNow('login'); }
  catch (e) { syncMsg = e.message; toast('⚠️ ' + e.message); renderPanel(); }
}

// Drive と同期する：①新しい猫を取り込む ②街のデータを新しい方にそろえる
async function syncNow(reason, opts = {}) {
  if (!Drive.isConnected() || syncing) return;
  if (!Drive.hasToken()) { if (reason === 'manual' || reason === 'take') driveLogin(); else if (tab === 'data') renderPanel(); return; }
  syncing = true; syncMsg = ''; if (tab === 'data') renderPanel();
  try {
    const f = await Drive.findFiles(); driveFiles = f;
    // ① 猫（変わっていたときだけダウンロード）
    if (f.cats) {
      const ck = 'drive:' + (f.cats.md5Checksum || f.cats.version || f.cats.modifiedTime);
      if (!catsMeta || catsMeta.checksum !== ck) {
        const r = extractCats(await Drive.readJson(f.cats));
        if (!locked()) tick({ silent: true });       // 取り込む前までの生産を確定（さかのぼらない）
        const before = cats.length;
        setCats(r.cats, { kind: 'drive', checksum: ck, loadedAt: Date.now() });
        await saveCats({ meta: catsMeta, cats });
        if (!locked()) { state = { ...state, cats_source: { kind: 'drive', checksum: ck, count: cats.length, synced_at: Date.now() } }; applyAuto(); }
        if (reason !== 'boot' || cats.length !== before) toast(`Drive から ${cats.length.toLocaleString('ja-JP')}匹の猫を読み込みました`);
      }
    }
    // ② 街のデータ
    const remote = f.town ? ((await Drive.readJson(f.town)) || {}).state || null : null;
    const now = Date.now();
    let d = decide(state, remote, DEV, now, { force: !!opts.force });
    if (d.action === 'ask') {
      const sum = st => `人口 ${((st.cats_source && st.cats_source.count) || 0).toLocaleString('ja-JP')}匹・施設Lv合計 ${Object.values(st.facilities || {}).reduce((a, f) => a + (f.level || 0), 0)}・${st.updated_at ? new Date(st.updated_at).toLocaleString('ja-JP') : '日時不明'}`;
      const useRemote = await ask(`Drive に、別の端末で育てた街があります。\n\nDrive の街：${sum(remote)}\nこの端末の街：${sum(state)}\n\nどちらの街を使いますか？（どちらの街も、選ぶ前にこの端末の控えに残します）`, 'Drive の街を使う', 'この端末の街を使う');
      await keepCopy(state, 'この端末の街（同期で選ぶ前）'); await keepCopy(remote, 'Drive の街（同期で選ぶ前）');
      d = { action: useRemote ? (leaseHeldByOther(remote, DEV, now) && !opts.force ? 'view' : 'adopt') : 'upload' };
    }
    if (d.action === 'view') {
      const m = migrate(remote, bal, now, DEV);
      state = m.state; viewOnly = true;
    } else {
      if (d.action === 'adopt') {
        const m = migrate(remote, bal, now, DEV);
        state = m.state; readOnly = m.readOnly; viewOnly = false;
        if (!readOnly) tick({ silent: true });
        if (reason !== 'boot') toast('Drive の街データにそろえました');
      }
      viewOnly = false;
      if (!readOnly) {
        state = withLease({ ...state, sync_linked: true, rev: Math.max(state.rev || 0, (remote && remote.rev) || 0) + 1, updated_at: now, updated_by: DEV }, DEV, now);
        await saveTown(state);
        driveFiles.town = await Drive.writeTown(state, f.town);
      }
    }
    Drive.markSynced();
  } catch (e) {
    syncMsg = e.auth ? 'ログインが切れました。「再ログイン」を押してください' : '同期できませんでした：' + e.message;
  }
  syncing = false;
  renderBanner(); renderPanel(); refreshScene();
}

// 画面を離れるとき：操作権を手放して送る（すぐ別の端末で操作できるように）
async function releaseLease() {
  if (!Drive.isConnected() || !Drive.hasToken() || locked()) return;
  const now = Date.now();
  state = { ...state, rev: (state.rev || 0) + 1, updated_at: now, updated_by: DEV, lease: { device: DEV, until: now } };
  try { await saveTown(state); driveFiles.town = await Drive.writeTown(state, driveFiles.town); } catch (_) {}
}

// ---------- 起動 ----------
async function boot() {
  bal = await (await fetch('./balance.json', { cache: 'no-cache' })).json();
  const now = Date.now();
  const m = migrate(await loadTown(), bal, now, DEV);
  state = m.state; readOnly = m.readOnly;
  const rec = await loadCats();
  setCats(rec && Array.isArray(rec.cats) ? rec.cats : [], rec ? rec.meta : null);
  EXPv = computeEXP(bal);
  applyAuto();
  renderHud();
  tick({ silent: true });
  renderBanner(); renderPanel();
  stage = new TownStage($('#town'), {
    onTapCat: showCatCard,
    onTapFacility: ind => { if (document.body.classList.contains('viewing')) return; if (ind === 'tower') { tab = 'tower'; renderPanel(); $('#side').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; } if (state.facilities[ind] && state.facilities[ind].built) { openInside(ind); return; } tab = 'facilities'; renderPanel(); const el = $('#fac-' + ind); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); },
  });
  refreshScene(); stage.start();
  $('#btn-view').onclick = () => setViewing(!document.body.classList.contains('viewing'));
  setInterval(refreshScene, 60000);

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (t && !t.disabled) { act(t.dataset.act, t); return; }
    const fv = e.target.closest('[data-fav]'); if (fv) { toggleFav(fv.dataset.fav, fv); return; }
    const tr = e.target.closest('.tw-row'); if (tr) { openFloor(tr.dataset.floor); return; }
    const tb = e.target.closest('#tabs button'); if (tb) { tab = tb.dataset.tab; renderPanel(); }
  });
  document.addEventListener('change', e => {
    if (e.target.type === 'file') onFile(e.target);
    if ((e.target.id === 'st-auto' || e.target.id === 'st-fav') && !locked()) {
      tick({ silent: true });
      state = { ...state, staff: { ...state.staff, mode: $('#st-auto').checked ? 'auto' : 'manual', favFirst: $('#st-fav').checked } };
      applyAuto(); save(); renderPanel(); refreshScene();
    }
    if (e.target.id === 'tw-start') { state = { ...state, tower: { ...state.tower, start_date: e.target.value || null } }; save(); renderPanel(); refreshScene(); }
  });

  setInterval(() => { if (document.visibilityState === 'visible') tick(); }, 1000);
  setInterval(() => { if (document.visibilityState === 'visible') save(); }, 30000);
  // Drive：操作中は2分ごと、鑑賞モードは1分ごとに同期
  setInterval(() => { if (document.visibilityState === 'visible' && !viewOnly) syncNow('timer'); }, 120000);
  setInterval(() => { if (document.visibilityState === 'visible' && viewOnly) syncNow('timer'); }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { save(); releaseLease(); }
    else { tick(); syncNow('return'); }
  });
  window.addEventListener('pagehide', () => { save(); });
  syncNow('boot');
}

boot().catch(e => { document.body.innerHTML = `<div style="padding:20px;color:#fff">起動できませんでした：${esc(e.message)}</div>`; });

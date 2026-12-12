// 街データの保存（IndexedDB「cat-town」だけを使う。既存アプリの cat_life_* には触れない）
const DB_NAME = 'cat-town';
const STORE = 'kv';
const LS_PREFIX = 'cattown:';
let dbp = null;

function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const rq = indexedDB.open(DB_NAME, 1);
    rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), r = fn(t.objectStore(STORE));
    t.oncomplete = () => res(r && r.result);
    t.onerror = () => rej(t.error);
  });
}
export const kvGet = k => tx('readonly', s => s.get(k));
export const kvSet = (k, v) => tx('readwrite', s => s.put(v, k));

export function deviceId() {
  const k = LS_PREFIX + 'device';
  let id = null;
  try { id = localStorage.getItem(k); } catch (_) {}
  if (!id) { id = 'dev-' + Math.random().toString(36).slice(2, 8); try { localStorage.setItem(k, id); } catch (_) {} }
  return id;
}

export async function loadTown() { return (await kvGet('state')) || null; }

export async function saveTown(state) {
  await kvSet('state', state);
  // 1日1回、控えを残す（直近7日分）
  const day = new Date().toISOString().slice(0, 10);
  const b = (await kvGet('backups')) || [];
  if (!b.length || b[b.length - 1].day !== day) {
    b.push({ day, state });
    while (b.length > 7) b.shift();
    await kvSet('backups', b);
  }
}

// 控えを1つ追加する（同期でどちらかの街を選ぶ前など）
export async function keepCopy(state, note) {
  const b = (await kvGet('backups')) || [];
  b.push({ day: new Date().toISOString().slice(0, 10), note, state });
  while (b.length > 10) b.shift();
  await kvSet('backups', b);
}

export async function loadCats() { return (await kvGet('cats')) || null; }
export async function saveCats(rec) { return kvSet('cats', rec); }

export function exportTown(state) {
  const blob = new Blob([JSON.stringify({ format: 'cat-town-state', exportedAt: new Date().toISOString(), state }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `cat-town-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function readTownFile(file) {
  const j = JSON.parse(await file.text());
  if (!j || j.format !== 'cat-town-state' || !j.state) throw new Error('CAT TOWN の書き出しファイルではありません');
  return j.state;
}

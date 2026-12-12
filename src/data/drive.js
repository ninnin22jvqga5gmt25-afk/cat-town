// Google Drive（アプリ専用フォルダ appDataFolder）
// ・既存アプリ「猫人生スロット ANKI」と同じクライアント ID とスコープを使う（同じ github.io なので追加の設定は不要）
// ・cats_log.json は読むだけ（GET）。書き込むのは town_state.json だけ
// ・既存アプリが読み書きするのは progress.json / book_… / cats_log.json だけなので、town_state.json には触れない
const CLIENT_ID = '1087138523617-qp1qrs1q876ru6tne0a3nmjnb1vv493u.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FF = 'id,name,modifiedTime,version,md5Checksum,appProperties';
export const CATS_NAME = 'cats_log.json';
export const TOWN_NAME = 'town_state.json';
const KEY = 'cattown:drive';

let meta = load(), tokenClient = null, gisPromise = null;
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } }
function put() { try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch (_) {} }

export const isConnected = () => !!meta.connected;
export const hasToken = () => !!(meta.token && meta.exp > Date.now() + 60000);
export const lastSync = () => meta.lastSync || null;
export function markSynced() { meta.lastSync = Date.now(); put(); }

function loadGis() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve(true);
  if (gisPromise) return gisPromise;
  gisPromise = new Promise(res => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(true); s.onerror = () => { gisPromise = null; res(false); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

// ログイン（ボタンを押したときに呼ぶ）。成功すると resolve(true)
export async function login() {
  if (!(await loadGis())) throw new Error('Google のログイン画面を読み込めませんでした（この画面では使えないか、オフラインです）');
  return new Promise((res, rej) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE,
      callback: r => {
        if (r.error) { rej(new Error('ログインできませんでした（' + r.error + '）')); return; }
        meta.token = r.access_token; meta.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000; meta.connected = true; put(); res(true);
      },
      error_callback: e => rej(new Error('ログイン画面を開けませんでした（' + (e && e.type || '不明') + '）')),
    });
    tokenClient.requestAccessToken({ prompt: meta.connected ? '' : 'consent' });
  });
}

export function logout() {
  try { if (meta.token && window.google) google.accounts.oauth2.revoke(meta.token, () => {}); } catch (_) {}
  meta = {}; put();
}

async function api(url, opt = {}) {
  if (!hasToken()) { const e = new Error('AUTH'); e.auth = true; throw e; }
  const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + meta.token } });
  if (r.status === 401) { meta.token = null; put(); const e = new Error('AUTH'); e.auth = true; throw e; }
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return r;
}

// アプリ専用フォルダの中の cats_log.json と town_state.json を探す（それぞれ一番新しいもの）
export async function findFiles() {
  const q = encodeURIComponent(`trashed=false and (name='${CATS_NAME}' or name='${TOWN_NAME}')`);
  const out = []; let pt = '';
  do {
    const j = await (await api(`${DRIVE}?spaces=appDataFolder&q=${q}&pageSize=100&fields=nextPageToken,files(${FF})${pt ? '&pageToken=' + encodeURIComponent(pt) : ''}`)).json();
    out.push(...(j.files || [])); pt = j.nextPageToken;
  } while (pt);
  const newest = name => out.filter(f => f.name === name).sort((a, b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)))[0] || null;
  return { cats: newest(CATS_NAME), town: newest(TOWN_NAME) };
}

// 読む（GET だけ）
export async function readJson(file) { return JSON.parse(await (await api(`${DRIVE}/${file.id}?alt=media`)).text()); }
export async function readText(file) { return (await api(`${DRIVE}/${file.id}?alt=media`)).text(); }

// town_state.json を書く。それ以外の名前のファイルには絶対に書かない
export async function writeTown(state, file) {
  const body = JSON.stringify({ format: 'cat-town-state', schema: 1, savedAt: new Date().toISOString(), state });
  if (file && file.id) {
    const m = await (await api(`${DRIVE}/${file.id}?fields=${FF}`)).json();
    if (!m || m.name !== TOWN_NAME) throw new Error('town_state.json 以外には書き込みません');
    return (await api(`${UPLOAD}/${file.id}?uploadType=media&fields=${FF}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body })).json();
  }
  const bd = 'cattown' + Date.now();
  const mp = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: TOWN_NAME, parents: ['appDataFolder'], appProperties: { kind: 'cat_town' } }) +
    `\r\n--${bd}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${bd}--`;
  return (await api(`${UPLOAD}?uploadType=multipart&fields=${FF}`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + bd }, body: mp })).json();
}

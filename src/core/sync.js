// 端末間の同期のルール（純粋関数）
// ・新しい方を採用する（rev が大きい方。同じなら updated_at が新しい方）
// ・操作できるのは1台だけ。ほかの端末が操作中（lease が有効）なら、こちらは鑑賞モード
export const LEASE_MS = 5 * 60000;

export const newer = (a, b) => (a.rev || 0) !== (b.rev || 0) ? (a.rev || 0) > (b.rev || 0) : (a.updated_at || 0) > (b.updated_at || 0);

export function leaseHeldByOther(remote, dev, now) {
  const l = remote && remote.lease;
  return !!(l && l.device && l.device !== dev && l.until > now);
}

// 戻り値 action：
//  'ask'   … この端末を初めて Drive につなぎ、別の端末の街がすでにある（どちらを使うか本人に聞く）
//  'view'  … ほかの端末が操作中（鑑賞モード）
//  'adopt' … Drive の方が新しい（Drive の街を使う）
//  'upload'… こちらの方が新しい（こちらを送る）
//  'none'  … 同じ
export function decide(local, remote, dev, now, { force = false } = {}) {
  if (!remote) return { action: 'upload' };
  if (!local.sync_linked && remote.updated_by !== dev) return { action: 'ask' };
  if (!force && leaseHeldByOther(remote, dev, now)) return { action: 'view' };
  if (newer(remote, local)) return { action: 'adopt' };          // 同じ端末でも、手元の方が古ければ Drive を使う（手元のデータが消えた場合など）
  if (newer(local, remote)) return { action: 'upload' };
  return { action: 'none' };
}

export const withLease = (state, dev, now) => ({ ...state, lease: { device: dev, until: now + LEASE_MS } });

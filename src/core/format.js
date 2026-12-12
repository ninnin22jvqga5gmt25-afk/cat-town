// 数字を「1.2万」「3,400万」「1.5億」のように表示する
export function jp(n) {
  if (!Number.isFinite(n)) return '—';
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a < 10000) return s + Math.floor(a).toLocaleString('ja-JP');
  const units = [['兆', 1e12], ['億', 1e8], ['万', 1e4]];
  for (const [u, v] of units) {
    if (a >= v) {
      const x = a / v;
      return s + (x < 10 ? x.toFixed(1).replace(/\.0$/, '') : x < 1000 ? Math.floor(x).toString() : Math.floor(x).toLocaleString('ja-JP')) + u;
    }
  }
  return s + Math.floor(a);
}

export function hours(h) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}分`;
  if (h < 48) return `${Math.floor(h)}時間${Math.round((h % 1) * 60) ? Math.round((h % 1) * 60) + '分' : ''}`;
  return `${Math.floor(h / 24)}日`;
}

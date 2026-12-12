// 既存アプリ（猫人生スロット ANKI v3.5）と同じ抽選で、テスト用の猫の能力値を作る
// （既存アプリのコードから写したもの。テスト専用）
const STATS_DEF = [0, 1, 2, 3, 4];
  const TIERS = [
    { key: 'white',   label: '白', min: 1,  max: 3,  base: 55.0 },
    { key: 'blue',    label: '青', min: 4,  max: 6,  base: 38.0 },
    { key: 'red',     label: '赤', min: 7,  max: 9,  base: 5.0  },
    { key: 'gold',    label: '金', min: 10, max: 13, base: 1.7  },
    { key: 'rainbow', label: '虹', min: 15, max: 20, base: 0.3  }
  ];
  const SETTING_WEIGHTS = [25, 30, 25, 13, 5, 2]; // 設定1〜6
  function mulberry32(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const BOSS = {
    3: { name: 'ボス猫・ぷち', m: 0.92, win: 4, icon: '😼' },
    7: { name: 'ボス猫・ぷちⅡ', m: 1.16, win: 8, icon: '👑😾' }
  };
  const EXP = STATS_DEF.map((_, i) => {        // 1回転あたりの各枠の平均の伸び（設定3・RUSH中22%で計算）
    const mean = rush => {
      const sm = i === 0 ? 1.25 : (i === 4 ? 0.8 : 1.0);
      const w = TIERS.map(t => t.key === 'white' ? t.base / (rush ? 1.8 : 1) : t.key === 'blue' ? t.base : t.base * (rush ? 2.2 : 1) * sm);
      return TIERS.reduce((a, t, k) => a + w[k] * (t.min + t.max) / 2, 0) / w.reduce((a, b) => a + b, 0);
    };
    return 0.78 * mean(false) + 0.22 * mean(true);
  });
  // ボスの能力は「同じペースの平均的な猫」±25%。5つの能力を1つずつ比べ、3勝以上で勝ち
  function bossFight(stats, age, per, R) {
    const B = BOSS[age];
    const boss = EXP.map(e => Math.max(1, Math.round(e * per * age * B.m * (0.75 + 0.5 * R()))));
    const rounds = stats.map((v, i) => v > boss[i]);
    const wins = rounds.filter(Boolean).length, win = wins >= 3;
    return { age, name: B.name, icon: B.icon, boss, mine: [...stats], rounds, wins, win, bonus: win ? B.win : 1 };
  }
  function rollTierForSlot(slotIdx, forcedTier = null, ctx = null) {
    const R = ctx ? ctx.rng : Math.random;
    const setting = ctx ? ctx.setting : state.life.setting;
    const rush = ctx ? ctx.rush : state.life.rush;
    if (forcedTier) {
      const t = TIERS.find(x => x.key === forcedTier);
      return { ...t, val: t.min + Math.floor(R() * (t.max - t.min + 1)) };
    }
    const settingMult = [0.72, 0.88, 1.0, 1.22, 1.55, 2.05][setting - 1];
    const rushMult = rush ? 2.2 : 1.0;
    const slotMult = slotIdx === 0 ? 1.25 : (slotIdx === 4 ? 0.8 : 1.0);
    const weights = TIERS.map((t, idx) => {
      if (t.key === 'white') return t.base / (rush ? 1.8 : 1);
      if (t.key === 'blue') return t.base;
      return t.base * settingMult * rushMult * slotMult; // 赤・金・虹は設定/RUSH/得意枠で変動
    });
    let r = R() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < TIERS.length; i++) {
      r -= weights[i];
      if (r <= 0) { const t = TIERS[i]; return { ...t, val: t.min + Math.floor(R() * (t.max - t.min + 1)) }; }
    }
    return { ...TIERS[0], val: 1 };
  }
const state = null;
export function genStats(n, per, seed) {
  const rng = mulberry32(seed), out = [];
  for (let k = 0; k < n; k++) {
    let r = rng() * 100, acc = 0, setting = 1;
    for (let i = 0; i < 6; i++) { acc += SETTING_WEIGHTS[i]; if (r < acc) { setting = i + 1; break; } }
    let rush = false; const st = [0, 0, 0, 0, 0];
    for (let age = 1; age <= 12; age++) {
      for (let sp = 0; sp < per; sp++) {
        const freeze = rng() < 0.004, enter = !rush && !freeze && rng() < 0.08, stay = rush && rng() < 0.72;
        const ctx = { setting, rush, rng }, res = [];
        for (let i = 0; i < 5; i++) res.push(rollTierForSlot(i, freeze ? 'rainbow' : null, ctx));
        if (!freeze && rng() < 0.025) { const g = res.findIndex(x => x.key === 'white'); if (g !== -1) res[g] = rollTierForSlot(g, rng() < 0.1 ? 'rainbow' : 'red', ctx); }
        res.forEach((x, i) => { st[i] += x.val; }); rush = enter || stay;
      }
      if (BOSS[age]) { const bt = bossFight(st, age, per, rng); for (let i = 0; i < 5; i++) st[i] += bt.bonus; if (bt.win) rush = true; }
    }
    out.push(st);
  }
  return out;
}
export { EXP as APP_EXP };

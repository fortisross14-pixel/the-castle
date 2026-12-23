/** Bots play the campaign. `node scripts/balance.ts arc 6 0.55` plays six whole careers; `node scripts/balance.ts level 2-3 20 0.55 none|half|all` one level many times. */
import { TUNE } from '../src/sim/defs.ts';
import { LEVEL, LEVELS } from '../src/sim/levels.ts';
import { crack, freshMeta, frontier, perksOf, settle, upgradeItem, weaponOf, buyStar, setComplete, chestCount } from '../src/sim/meta.ts';
import type { Meta } from '../src/sim/meta.ts';
import { STARS, starCost, starOpen, spent, totalCost } from '../src/sim/stars.ts';
import { ITEM, SLOTS } from '../src/sim/gear.ts';
import type { Chest, Slot } from '../src/sim/gear.ts';
import { rng } from '../src/sim/rng.ts';
import { playRun } from './bot.ts';
for (const a of (process.env.T || '').split(',').filter(Boolean)) { const [k, v] = a.split('='); if (LEVEL[k]) LEVEL[k].hp = +v; else (TUNE as any)[k] = +v; }
/** Spend like a sensible player: cheapest star first, chests at once, best gear on. */
export function spend(m: Meta, r: () => number) {
  for (;;) { const s = STARS.filter(s => starOpen(s, m.stars) && starCost(s, m.stars[s.id] || 0) <= m.embers).sort((a, b) => starCost(a, m.stars[a.id] || 0) - starCost(b, m.stars[b.id] || 0))[0]; if (!s) break; buyStar(m, s.id); }
  for (const c of ['wood', 'silver', 'gold', 'wyrm'] as Chest[]) while (m.chests[c]) crack(m, c, r);
  const w = { common: 1, rare: 2, epic: 3.4, legend: 5 };
  for (const s of Object.keys(SLOTS) as Slot[]) { const own = Object.keys(m.gear).filter(i => ITEM[i].slot === s).sort((a, b) => w[ITEM[b].rar] * (1 + 0.25 * m.gear[b].lvl) - w[ITEM[a].rar] * (1 + 0.25 * m.gear[a].lvl)); if (own[0]) m.equip[s] = own[0]; }
  for (let i = 0; i < 40; i++) if (!Object.values(m.equip).some(id => upgradeItem(m, id!))) break;
}
export function career(seed: number, skill: number, runs: number, log = false) {
  const m = freshMeta(), r = rng(seed * 31 + 7), tries: Record<string, number> = {}; let mins = 0, n = 0, done = 0;
  while (n < runs) {
    const L = frontier(m); tries[L.id] = (tries[L.id] || 0) + 1;
    // stuck players go back for medals: replay an old level every third failure
    const back = tries[L.id] % 4 === 0 && L.idx > 0 ? LEVELS[Math.max(0, L.idx - 1 - Math.floor(r() * 3))] : L;
    const x = playRun(seed * 1000 + n, Math.min(0.95, skill + n * 0.004), { level: back.id, perks: perksOf(m), weapon: weaponOf(m), breed: m.stars.volt ? 'volt' : 'cinder' }); n++; mins += x.time / 60;
    const p = settle(m, x.g); spend(m, r);
    if (log) console.log(String(n).padStart(3), back.id, x.won ? 'WON ' : `day ${x.day}`.padEnd(6), 'embers', p.embers + p.first, 'medals', p.medals.filter(q => q.got).length, 'spent', (spent(m.stars) / totalCost * 100).toFixed(0) + '%', 'rider', m.rider.lvl, 'items', setComplete(m), 'breath', perksOf(m).breath?.toFixed(2), 'combo', x.g.stats.combo, 'min', (x.time / 60).toFixed(1), x.hist.some(h => h.startsWith('TIMEOUT')) ? 'TIMEOUT' : '');
    if (L.idx === LEVELS.length - 1 && back === L && x.won) { done = n; break; }
  }
  return { m, tries, mins, n, done };
}
const [mode, a, b, c, d] = process.argv.slice(2);
if (mode === 'arc') {
  const N = +(a || 4), sk = +(b || 0.55), all: Record<string, number[]> = {};
  for (let i = 0; i < N; i++) { const k = career(i + +(d || 1), sk, +(c || 90), N === 1); for (const l of LEVELS) (all[l.id] ??= []).push(k.tries[l.id] || 0); console.log(`career ${i + 1}: ${k.done ? 'finished' : 'stopped'} after ${k.n} runs, ${(k.mins / 60).toFixed(1)} h of battle, stars ${(spent(k.m.stars) / totalCost * 100).toFixed(0)}%, rider ${k.m.rider.lvl}, items ${setComplete(k.m)}, left at ${frontier(k.m).id}`); void chestCount; }
  console.log(LEVELS.map(l => `${l.id} ${(all[l.id].reduce((s, v) => s + v, 0) / N).toFixed(1)}`).join('  '));
} else if (mode === 'level') {
  const L = LEVEL[a], N = +(b || 16), m = freshMeta(), r = rng(5);
  const share = d === 'all' ? 1 : d === 'half' ? 0.5 : d === 'none' || !d ? 0 : +d; m.embers = Math.round(totalCost * share); m.rider.lvl = 1 + Math.round(30 * share); m.chests = { wood: 60 * share | 0, silver: 25 * share | 0, gold: 6 * share | 0, wyrm: 0 }; spend(m, r);
  const rs = Array.from({ length: N }, (_, i) => playRun(i * 97 + 11, +(c || 0.55), { level: L.id, perks: perksOf(m), weapon: weaponOf(m), log: N === 1 })), days = rs.map(x => x.day).sort((p, q) => p - q);
  console.log(a, 'win', Math.round(rs.filter(x => x.won).length / N * 100) + '%', 'median day', days[N >> 1], 'embers', Math.round(rs.reduce((s, x) => s + x.embers, 0) / N), 'min', (rs.reduce((s, x) => s + x.time, 0) / N / 60).toFixed(1), 'medals', [0, 1].map(i => rs.filter(x => x.won && x.g.medal(L.medals[i]) === 'ok').length).join('/'), 'combo', Math.round(rs.reduce((s, x) => s + x.g.stats.combo, 0) / N), 'timeouts', rs.filter(x => x.hist.some(h => h.startsWith('TIMEOUT'))).length);
}

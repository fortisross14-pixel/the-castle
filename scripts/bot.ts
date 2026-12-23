import { Game, RADIUS } from '../src/sim/game.ts';
import { STARS, starPerks } from '../src/sim/stars.ts';
import type { Perks } from '../src/sim/stars.ts';
import type { Weapon } from '../src/sim/gear.ts';
import type { Tile } from '../src/sim/game.ts';
import { BUILD, FOE } from '../src/sim/defs.ts';
import type { BKind, Breed } from '../src/sim/defs.ts';
import { rng } from '../src/sim/rng.ts';

/** skill 0..1: how well it flies, dodges and spends. */
export interface BotRun { level?: string; perks?: Perks; breed?: Breed; dread?: number; weapon?: Weapon; log?: boolean }
export function playRun(seed: number, skill: number, o: BotRun = {}) {
  const log = o.log, g = new Game({ seed, level: o.level ?? '1-3', perks: o.perks ?? {}, breed: o.breed ?? 'cinder', dread: o.dread ?? 0, weapon: o.weapon ?? 'bow' });
  const r = rng(seed * 7 + 1);
  const hist: string[] = [];
  let guard = 0;
  const react = { t: 0, x: 0, z: 0 };
  while (g.phase !== 'lost' && g.phase !== 'won' && guard++ < 20) {
    // ---- day
    const levels = () => { while (g.pendingLevels > 0) { const o = g.offer(); if (!o.length) { g.pendingLevels = 0; break; } const s = o.slice().sort((a, b) => val(b.id, b.rar) - val(a.id, a.rar)); g.take((r() < skill ? s[0] : o[Math.floor(r() * o.length)]).id); } };
    const val = (id: string, rar: string) => (rar === 'fusion' ? 9 : rar === 'epic' ? 5 : rar === 'rare' ? 3.5 : 2) + ({ heat: 3, reach: 1.5, maw: 1.5, orbit: 1.5, bolt: 1, drums: 0.5, nova: 1, trail: 1, midas: -2 } as any)[id] || 0;
    levels();
    const start = g.gold;
    day(g, skill, r);
    const inc = g.dawnIncome();
    const go = (g.lv.goal === 'siege' && g.day >= g.lastDay) || (g.day >= g.openDay && g.readiness() > (0.55 + 0.25 * skill));
    if (go) g.startAssault(); else g.startNight();
    const kh = g.keep.hp; let t = 0, downs = 0;
    const day0 = g.day, foes = g.preview().map(p => p.kind + p.count).join(' ');
    while (g.fighting() && t < 420) {
      fly(g, skill, r, react, 1 / 30);
      g.update(1 / 30); t += 1 / 30;
      for (const e of g.events) if (e.t === 'ddown') downs++;
      g.events.length = 0;
      levels();
    }
    if (t >= 420) hist.push('TIMEOUT ' + g.enemies.map(e => e.kind + (e.x | 0) + ',' + (e.z | 0)).slice(0, 5).join(' '));
    hist.push(`${go ? 'ASSAULT' : 'n' + day0} gold ${start | 0} inc ${inc} lvl ${g.dragon.lvl} keep ${(kh | 0)}->${(g.keep.hp | 0)}/${g.keep.max | 0} L${g.keep.lvl} t ${t | 0}s downs ${downs} bld ${g.buildings.length} rd ${g.readiness().toFixed(2)} ${go ? '' : foes}`);
    if (t >= 420) break;
  }
  if (log) console.log(hist.join('\n'));
  return { g, day: g.day, won: g.phase === 'won', embers: g.embers().total, hist, time: g.stats.time };
}

export function day(g: Game, skill: number, r: () => number) {
  if (g.mendCost() > 6 && g.keep.hp < g.keep.max * 0.7) g.mend();
  for (let i = 0; i < 60; i++) {
    const own = [...g.tiles.values()].filter(t => t.owned);
    const count = (k: BKind) => g.buildings.filter(b => b.kind === k).length;
    const eco = count('farm') + count('mine') + count('market') + count('mill'), def = g.buildings.filter(b => b.kind !== 'keep' && BUILD[b.kind].role === 'defence').length;
    const road = new Set<number>(); g.rifts.forEach(f => f.path.forEach(t => road.add(t.k)));
    const nearRoad = (t: Tile) => { let s = 0; for (const f of g.rifts) f.path.forEach((p, i) => { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < 7.5) s += 1 + (i / f.path.length) * 0.5; }); return s - (road.has(t.k) ? 6 : 0) + (t.terrain === 'hill' ? 3 : 0); };
    const wantEco = eco < Math.min(9, 1 + g.day * 1.1) && g.day < g.lastDay - 1;
    type Act = { v: number; f: () => void; c: number };
    const acts: Act[] = [];
    const free = own.filter(t => !t.b);
    if (wantEco) {
      for (const t of free) for (const k of ['farm', 'mine', 'market', 'mill'] as BKind[]) if (g.canBuild(t, k)) acts.push({ v: 3 * g.incomeOf(k, 1, t) / g.buildCost(k) * 3 - (road.has(t.k) ? 1.5 : 0), c: g.buildCost(k), f: () => { g.build(t, k); } });
    }
    for (const t of free) for (const k of ['archer', 'bombard', 'frost', 'storm', 'lance', 'barracks', 'beacon', 'roost', 'shrine'] as BKind[]) if (g.canBuild(t, k)) {
      let v = nearRoad(t) * 0.16 * (k === 'beacon' ? 0.5 : 1);
      const lim = { archer: 5, bombard: 4, frost: 3, storm: 3, lance: 2, barracks: 2, beacon: 1, roost: 1, shrine: 1 } as any;
      if (count(k) >= lim[k]) v = 0; if (k === 'roost') v = 2.2; if (def < g.day * 1.0) v += 1.5;
      acts.push({ v: v + r() * (1 - skill), c: g.buildCost(k), f: () => { g.build(t, k); } });
    }
    for (const b of g.buildings) if (g.upCost(b) < Infinity && g.upBlock(b) !== 'keep') acts.push({ v: b.kind === 'keep' ? (g.day >= 2 ? 1.2 + g.day * 0.45 - b.lvl * 1.1 : 0) : b.kind === 'wall' ? 0.2 : 1.7 + (BUILD[b.kind].role === 'gold' && g.day < g.lastDay - 1 ? 0.8 : 0), c: g.upCost(b), f: () => { const sp = b.kind !== 'keep' && BUILD[b.kind].spec; g.upgrade(b, b.lvl === 2 && sp ? sp[Math.floor(r() * 2)].id : ''); } });
    if (free.filter(t => t.terrain !== 'mountain' && t.terrain !== 'water').length < 5) for (const t of g.tiles.values()) if (g.raisable(t)) acts.push({ v: 2.2 + (t.terrain === 'ruin' ? 2 : t.terrain === 'mountain' ? 0.8 : t.terrain === 'water' ? 0.5 : 0.4) + r() * 0.3, c: g.raiseCost(t), f: () => { g.raise(t); } });
    acts.sort((a, b) => b.v - a.v);
    const a = acts[0];
    if (!a || a.v <= 0.3) break;
    if (a.c > g.gold) { const b = acts.find(x => x.c <= g.gold && x.v > a.v * 0.6); if (!b) break; b.f(); } else a.f();
  }
}

export function fly(g: Game, skill: number, r: () => number, m: { t: number; x: number; z: number }, dt: number) {
  const d = g.dragon; m.t -= dt;
  if (m.t > 0) { g.input.x = m.x; g.input.z = m.z; return; }
  m.t = 0.1 + (1 - skill) * 0.25;
  let tx = 0, tz = 0, best = 1e9;
  const wards = g.phase === 'assault' && g.enemies.some(e => FOE[e.kind].fixed);
  for (const e of g.enemies) {
    if (e.buried) continue;
    const k = Math.hypot(e.x, e.z), D = Math.hypot(e.x - d.x, e.z - d.z);
    let s = k * 0.8 + D * 0.7 - (FOE[e.kind].cost >= 5 ? 3 : 0);
    if (wards) { s = e.kind === 'ward' ? D * 0.5 : e.kind === 'heart' ? (g.heartOpen ? 0 : 999) : k < 9 ? 12 + k : 60 + D; if (e.kind === 'spire' && D < 9) s = 2; }
    if (s < best) { best = s; tx = e.x; tz = e.z; }
  }
  if (best > 1e8) { const rf = g.rifts[0]; if (rf) { tx = rf.tile.x * 0.7; tz = rf.tile.z * 0.7; } }
  let dx = tx - d.x, dz = tz - d.z; const D = Math.hypot(dx, dz) || 1, want = 4.6 * g.mods.reach;
  let k = D > want ? 1 : D < want - 1.6 ? -0.8 : 0;
  dx = dx / D * k; dz = dz / D * k;
  if (skill > 0.3) for (const s of g.shots) if (s.kind === 'orb') { const ox = s.x - d.x, oz = s.z - d.z, q = Math.hypot(ox, oz); if (q < 3.2 && ox * s.vx + oz * s.vz < 0) { const side = s.vx * oz - s.vz * ox > 0 ? 1 : -1, v = Math.hypot(s.vx, s.vz); dx += side * s.vz / v * -1.4 * skill; dz += side * s.vx / v * 1.4 * skill; } }
  for (const q of g.rings) if (Math.hypot(q.x - d.x, q.z - d.z) < q.r + 0.5 && r() < skill + 0.3) { dx = d.x - q.x; dz = d.z - q.z; }
  const L = Math.hypot(dx, dz); if (L > 1) { dx /= L; dz /= L; }
  m.x = g.input.x = dx; m.z = g.input.z = dz;
  const near = g.enemies.filter(e => Math.hypot(e.x - d.x, e.z - d.z) < 7).length;
  if (d.fury >= 100 && (near >= 6 || g.heartOpen && D < 7 || near >= 1 && r() < 0.02)) g.inferno();
  if (r() < 0.25 * skill && D < 7 && D > 2 && near > 3) { g.input.x = tx - d.x; g.input.z = tz - d.z; const n = Math.hypot(g.input.x, g.input.z); g.input.x /= n; g.input.z /= n; g.dive(); }
}
export const allRanks = () => Object.fromEntries(STARS.map(s => [s.id, s.max]));
export const allStars = () => starPerks(allRanks());
export { RADIUS };

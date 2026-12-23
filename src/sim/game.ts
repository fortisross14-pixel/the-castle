/**
 * The rules of Wyrmlight. No rendering, no DOM: the view reads this state and drains `events`.
 * The same class runs headless in scripts/balance.ts.
 */
import { BKINDS, BOON, BOONS, BUILD, FOE, KEEP, TERRAIN, TUNE } from './defs.ts';
import type { BKind, Boon, Breed, EKind, Terrain } from './defs.ts';
import { LEVEL, WORLD } from './levels.ts';
import type { Level, Medal } from './levels.ts';
import { migrateStars, starPerks } from './stars.ts';
import type { Perks } from './stars.ts';
import type { Weapon } from './gear.ts';
import { DIRS, HEX, SPACING, dist, hexAt, hx, hz, key, unkey } from './hex.ts';
import { mix, pick, rng, shuffle } from './rng.ts';
import type { Rng } from './rng.ts';

export const RADIUS = 6;
export const SIEGE_LIMIT = 180;
export const CITADEL: [number, number] = [6, -12];

export interface Tile { q: number; r: number; k: number; x: number; z: number; terrain: Terrain; owned: boolean; b: Building | null; v: number }
export interface Building {
  id: number; kind: BKind | 'keep'; lvl: number; spec: string; tile: Tile; hp: number; max: number; cd: number; dead: boolean;
  spent: number; fresh: boolean; aim: number; hit: number; haste: number; magic: number; dmgMul: number; rangeMul: number;
  /** Shut down for this long; heat and target of a beam. */
  off: number; heat: number; tg: Enemy | null;
}
export interface Enemy {
  id: number; kind: EKind; x: number; z: number; y: number; hp: number; max: number; speed: number; dmg: number; heading: number;
  ox: number; oz: number; cur: number; cd: number; slow: number; slowT: number; stun: number; burn: number; burnT: number; chill: number;
  brittle: number; hit: number; shield: boolean; dead: boolean; atk: number; t: number; phase: number; r: number; fly: boolean; vx: number; vz: number;
  /** Out of reach below ground or water; safe in its shell; run-up; a counter; the building it wants. */
  buried: boolean; guard: number; run: number; n: number; tb: Building | null; jump: boolean;
}
export interface Soldier { id: number; home: Building | null; x: number; z: number; hp: number; max: number; dmg: number; ranged: boolean; cd: number; heading: number; dead: boolean; hit: number; atk: number; moving: boolean; spec: string; sx: number; sz: number }
export interface Shot { id: number; kind: 'arrow' | 'bomb' | 'spit' | 'orb' | 'meteor' | 'hammer'; x: number; z: number; y: number; sx: number; sz: number; sy: number; tx: number; tz: number; t: number; dur: number; dmg: number; radius: number; target: Enemy | null; vx: number; vz: number; r: number; spec: string; dead: boolean }
export interface Pickup { id: number; kind: 'soul' | 'gold'; x: number; z: number; v: number; t: number; pull: number; dead: boolean }
export interface Fire { x: number; z: number; r: number; t: number; dps: number; id: number }
export interface Ring { x: number; z: number; r: number; t: number; dur: number; dmg: number; kind: 'slam' | 'frost' | 'beam' | 'tentacle' }
export interface Group { type: EKind; count: number; rift: number; at: number; gap: number; sent: number }
export interface Rift { angle: number; tile: Tile; path: Tile[] }
export interface Mods {
  breath: number; reach: number; maw: number; speed: number; dhp: number; dtake: number; magnet: number; soul: number; ult: number; dives: number; diveCd: number; after: number; dive: number; rider: number;
}
export interface Pet { x: number; z: number; heading: number; cd: number; atk: number }
export interface Dragon {
  x: number; z: number; vx: number; vz: number; heading: number; aim: number; hp: number; max: number; down: number; inv: number; hurtT: number;
  breathing: boolean; bx: number; bz: number; tick: number; dash: number; dashX: number; dashZ: number; dashCd: number; charges: number; fury: number;
  lvl: number; xp: number; need: number; orbit: number; boltCd: number; meteorCd: number; phoenix: boolean; hit: number; trail: number;
  riderCd: number; riderAim: number; riderAtk: number; novaCd: number; ward: boolean; wardT: number;
}
export type Ev = { t: string; x?: number; z?: number; [k: string]: any };
/** Perks are the sum of stars, gear and rider level when the level began. */
export interface RunOpts { seed: number; level: string; perks: Perks; breed: Breed; dread: number; weapon: Weapon }
export interface Stats { kills: number; bosses: number; nights: number; built: number; raised: number; goldEarned: number; time: number; byDragon: number; downs: number; lost: number; ults: number; combo: number; kinds: Record<string, number> }
const noStats = (): Stats => ({ kills: 0, bosses: 0, nights: 0, built: 0, raised: 0, goldEarned: 0, time: 0, byDragon: 0, downs: 0, lost: 0, ults: 0, combo: 0, kinds: {} });

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const angDiff = (a: number, b: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const turn = (a: number, b: number, m: number) => a + clamp(angDiff(a, b), -m, m);

export class Game {
  opts: RunOpts; lv: Level; openDay: number; lastDay: number;
  phase: 'day' | 'night' | 'assault' | 'lost' | 'won' = 'day';
  day = 1;
  gold = 0;
  tiles = new Map<number, Tile>();
  keep!: Building;
  buildings: Building[] = [];
  enemies: Enemy[] = [];
  soldiers: Soldier[] = [];
  shots: Shot[] = [];
  pickups: Pickup[] = [];
  fires: Fire[] = [];
  rings: Ring[] = [];
  rifts: Rift[] = [];
  groups: Group[] = [];
  boons: Record<string, number> = {};
  dragon!: Dragon;
  mods!: Mods;
  events: Ev[] = [];
  stats: Stats = noStats();
  pets: Pet[] = [];
  vortex = { x: 0, z: 0, t: 0, on: false };
  private quakeCd = 0; private golden = false; private rockCd = 3;
  pendingLevels = 0;
  rerolls = 0;
  time = 0;
  nightT = 0;
  raised = 0;
  input = { x: 0, z: 0 };
  hpScale = 1;
  towerRate = 1;
  field = { keep: new Map<number, number>(), gold: new Map<number, number>(), tower: new Map<number, number>(), citadel: new Map<number, number>() };
  fieldDirty = true;
  assaultT = 0;
  assaultSpawn = 0;
  heartOpen = false;
  bossWarned = false;
  combo = 0;
  comboT = 0;
  bestCombo = 0;
  private rAi: Rng;
  private rBoon: Rng;
  private nid = 1;

  constructor(opts: RunOpts) {
    this.opts = opts; this.lv = LEVEL[opts.level] ?? LEVEL['1-3'];
    this.openDay = this.lv.goal === 'siege' ? this.lv.nights : Infinity; this.lastDay = this.lv.last;
    this.rAi = rng(mix(opts.seed, 1));
    this.rBoon = rng(mix(opts.seed, 2));
    this.genWorld();
    this.gold = Math.round(TUNE.startGold + this.pk('gold') + (this.lv.world - 1) * 8 - (opts.dread >= 4 ? 25 : 0) - (this.is('poor') ? 25 : 0));
    this.dragon = {
      x: 0, z: 1, vx: 0, vz: 0, heading: 0, aim: 0, hp: 100, max: 100, down: 0, inv: 0, hurtT: 9, breathing: false, bx: 0, bz: 0, tick: 0,
      dash: 0, dashX: 0, dashZ: 0, dashCd: 0, charges: 1, fury: 0, lvl: 1, xp: 0, need: 9, orbit: 0, boltCd: 1, meteorCd: 3, phoenix: false, hit: 0, trail: 0, riderCd: 1, riderAim: 0, riderAtk: 0, novaCd: 2, ward: false, wardT: 0,
    };
    this.recalc();
    this.dragon.hp = this.dragon.max;
    if (this.pk('watch')) {
      const t = this.neighbours(this.keep.tile).find(t => t.owned && !t.b && (t.terrain === 'meadow' || t.terrain === 'hill'));
      if (t) this.place(t, 'archer', true);
    }
    this.pendingLevels = this.pk('gift');
    this.planNight();
  }

  pk(id: string) { return this.opts.perks[id] || 0; }
  is(t: Level['twist']) { return this.lv.twist === t; }

  // ---------------------------------------------------------------- world

  private genWorld() {
    const r = rng(mix(this.opts.seed, 3));
    const lumps: [number, number, Terrain][] = [];
    const place = (t: Terrain, n: number, lo: number, hi: number) => {
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, d = lo + r() * (hi - lo);
        lumps.push([Math.cos(a) * d, Math.sin(a) * d, t]);
      }
    };
    const w = WORLD[this.lv.world], mx = w.mix;
    place('forest', mx.forest!, 3, 6); place('water', mx.water!, 2.4, 6); place('mountain', mx.mountain!, 2.4, 6); place('hill', mx.hill!, 1.8, 6);
    for (let q = -RADIUS; q <= RADIUS; q++) for (let p = -RADIUS; p <= RADIUS; p++) {
      const d = dist(q, p);
      if (d > RADIUS) continue;
      const x = hx(q, p), z = hz(p), ux = x / SPACING, uz = z / SPACING;
      let terrain: Terrain = 'meadow', best = 0;
      for (const [lx, lz, t] of lumps) {
        const f = 1.05 - Math.hypot(ux - lx, uz - lz) * (0.75 + r() * 0.35);
        if (f > best + 0.12) { best = f; terrain = t; }
      }
      if (d <= 1) terrain = 'meadow';
      this.tiles.set(key(q, p), { q, r: p, k: key(q, p), x, z, terrain, owned: false, b: null, v: Math.floor(r() * 6) });
    }
    // guarantee the features a run needs near home, then scatter specials
    const ring = (d: number) => shuffle(r, [...this.tiles.values()].filter(t => dist(t.q, t.r) === d));
    const r2 = ring(2);
    r2[0].terrain = 'mountain'; r2[1].terrain = 'water'; r2[2].terrain = 'hill'; r2[3].terrain = 'forest';
    for (let i = 4; i < 9; i++) if (r2[i].terrain !== 'hill') r2[i].terrain = 'meadow';
    ring(3).slice(0, 2).forEach(t => { t.terrain = 'ruin'; });
    ring(4).slice(0, 2).forEach((t, i) => { t.terrain = i ? 'ruin' : 'crystal'; });
    ring(5).slice(0, 3).forEach((t, i) => { t.terrain = i ? 'ruin' : 'crystal'; });
    ring(3)[4].terrain = 'crystal';
    for (let i = 0; i < w.extra; i++) { const o = ring(3 + (i % 3)).find(t => t.terrain === 'meadow'); if (o) o.terrain = 'crystal'; }
    if (this.is('poor')) for (let i = 0; i < 6; i++) { const o = ring(2 + (i % 4)).find(t => t.terrain === 'meadow' && !r2.slice(0, 6).includes(t)); if (o) o.terrain = 'ruin'; }
    for (const t of this.tiles.values()) if (dist(t.q, t.r) <= 1) t.owned = true;
    // four of the second ring start raised, including the mountain and the hill
    [r2[0], r2[2], r2[4], r2[5]].forEach(t => { t.owned = true; });
    // never let the start be walled in: open a road outward if needed
    for (let i = 0; i < 6; i++) {
      const [dq, dr] = DIRS[i];
      let blocked = true;
      for (let d = 2; d <= RADIUS; d++) if (!TERRAIN[this.tiles.get(key(dq * d, dr * d))!.terrain].walk) { blocked = true; break; } else blocked = false;
      if (blocked && i % 2 === 0) for (let d = 2; d <= RADIUS; d++) {
        const t = this.tiles.get(key(dq * d, dr * d))!;
        if (!TERRAIN[t.terrain].walk && !t.owned) t.terrain = 'meadow';
      }
    }
    const kt = this.tiles.get(key(0, 0))!;
    this.keep = this.mk(kt, 'keep');
    kt.b = this.keep;
    this.buildings.push(this.keep);
  }

  tile(q: number, r: number) { return this.tiles.get(key(q, r)); }
  neighbours(t: Tile): Tile[] {
    const o: Tile[] = [];
    for (const [dq, dr] of DIRS) { const n = this.tiles.get(key(t.q + dq, t.r + dr)); if (n) o.push(n); }
    return o;
  }
  tileAt(x: number, z: number) { const [q, r] = hexAt(x, z); return this.tiles.get(key(q, r)); }

  private mk(tile: Tile, kind: BKind | 'keep'): Building {
    return { id: this.nid++, kind, lvl: 1, spec: '', tile, hp: 1, max: 1, cd: 0, dead: false, spent: 0, fresh: true, aim: 0, hit: 0, haste: 1, magic: 1, dmgMul: 1, rangeMul: 1, off: 0, heat: 0, tg: null };
  }

  has(id: string) { return this.boons[id] || 0; }
  unlocked(k: BKind) { return !BUILD[k].unlock || this.pk(k) > 0; }

  /** Recompute everything derived from boons, stars, terrain and neighbours. */
  recalc() {
    const h = (id: string) => this.has(id), p = (id: string) => this.pk(id), d = this.dragon;
    const roost = this.buildings.find(b => b.kind === 'roost' && !b.dead);
    const breed = this.opts.breed;
    this.mods = {
      breath: (1 + p('breath')) * (1 + 0.25 * h('heat')) * (h('sunfire') ? 1.8 : 1) * (1 + (roost ? BUILD.roost.dmg![roost.lvl - 1] * roost.magic : 0)) * (1 + 0.05 * (d.lvl - 1)),
      reach: 1 + 0.18 * h('reach') + p('reach'), maw: 1 + 0.3 * h('maw') + (h('sunfire') ? 0.3 : 0) + p('maw'),
      speed: (1 + 0.14 * h('swift') + p('speed')) * (breed === 'volt' ? 1.15 : 1), dhp: 100 + 35 * h('scales') + p('dhp') + 4 * (d.lvl - 1),
      dtake: Math.pow(0.88, h('scales')) * Math.max(0.5, 1 - p('dtake')), magnet: 1 + 0.6 * h('magnet') + p('magnet'), soul: (1 + 0.1 * h('magnet') + p('soul')) * (this.is('souls') ? 1.4 : 1), ult: 1 + 0.35 * h('hunger') + p('fury'),
      dives: 1 + h('twin') + p('dives'), diveCd: 5.5 * Math.max(0.45, 1 - p('dive')) * (this.is('wind') ? 0.7 : 1), after: 1 + p('after'), dive: 1 + p('divedmg'),
      rider: (1 + p('rider')) * (1 + 0.04 * (d.lvl - 1) + 0.1 * h('heat')),
    };
    const ratio = d.max ? d.hp / d.max : 1;
    d.max = this.mods.dhp; d.hp = ratio * d.max;
    this.towerRate = 1 + 0.1 * h('drums') + p('rate');
    const tough = 1 + 0.3 * h('stone');
    for (const b of this.buildings) {
      const base = b.kind === 'keep' ? KEEP.hp[b.lvl - 1] * (1 + p('keephp')) : BUILD[b.kind].hp[b.lvl - 1] * (1 + p('bhp'));
      const fr = b.max > 1 ? b.hp / b.max : 1;
      b.max = base * tough; b.hp = b.dead ? 0 : fr * b.max;
      b.haste = 1; b.dmgMul = 1; b.rangeMul = 1 + p('range'); b.magic = 1;
      if (b.kind === 'keep') { b.dmgMul = 1 + p('archer') + 0.25 * h('arrows'); continue; }
      if (this.is('mist') && b.tile.terrain !== 'hill') b.rangeMul *= 0.8;
      if (b.tile.terrain === 'hill') { b.dmgMul *= 1.1; b.rangeMul *= 1.2; }
      if (b.tile.terrain === 'crystal' && (b.kind === 'frost' || b.kind === 'storm' || b.kind === 'lance' || b.kind === 'shrine' || b.kind === 'beacon' || b.kind === 'roost')) { b.magic = 1.35; b.dmgMul *= 1.35; }
      if (b.kind === 'frost' || b.kind === 'storm' || b.kind === 'lance') b.dmgMul *= 1 + 0.3 * h('arcane') + p('magic');
      if (b.kind === 'archer') b.dmgMul *= 1 + 0.25 * h('arrows') + p('archer');
      if (b.kind === 'bombard') b.dmgMul *= 1 + 0.2 * h('powder') + p('bombard');
      if (b.spec === 'longbow') b.rangeMul *= 1.35;
      if (b.spec === 'blizzard') b.rangeMul *= 1.3;
      let warm = !this.is('cold');
      for (const n of this.neighbours(b.tile)) {
        if (!n.owned) continue;
        if (n.terrain === 'forest') warm = true;
        if (b.kind === 'archer' && n.terrain === 'forest') b.dmgMul *= 1.1;
        if (n.b && n.b.kind === 'beacon' && !n.b.dead) b.haste += BUILD.beacon.rate![n.b.lvl - 1] * (n.b.tile.terrain === 'crystal' ? 1.35 : 1);
      }
      if (!warm && b.tile.terrain !== 'forest') b.haste *= 0.8;
    }
    this.fieldDirty = true;
  }

  // ---------------------------------------------------------------- day

  raisable(t: Tile) { return !t.owned && dist(t.q, t.r) <= RADIUS && this.neighbours(t).some(n => n.owned); }
  raiseCost(t: Tile) { return Math.max(1, Math.round((5 + this.raised * 1.1 + TERRAIN[t.terrain].cost) * (1 - this.pk('land')))); }
  raise(t: Tile): boolean {
    const c = this.raiseCost(t);
    if (this.phase !== 'day' || !this.raisable(t) || this.gold < c) return false;
    this.gold -= c; t.owned = true; this.raised++; this.stats.raised++;
    this.events.push({ t: 'raise', x: t.x, z: t.z, tile: t });
    if (t.terrain === 'ruin') {
      const roll = this.rBoon();
      t.terrain = 'meadow';
      if (roll < 0.55) { const g = Math.round((28 + this.day * 6 + this.rBoon() * 20) * (1 + this.pk('ruin'))); this.gold += g; this.events.push({ t: 'ruin', what: 'gold', g, x: t.x, z: t.z, tile: t }); }
      else if (roll < 0.9) { this.pendingLevels++; this.events.push({ t: 'ruin', what: 'boon', x: t.x, z: t.z, tile: t }); }
      else { const free = pick(this.rBoon, ['archer', 'bombard'] as BKind[]); this.place(t, free, true); this.events.push({ t: 'ruin', what: 'tower', kind: free, x: t.x, z: t.z, tile: t }); }
    }
    this.recalc(); this.placeRifts();
    return true;
  }

  canBuild(t: Tile, k: BKind) {
    if (!t.owned || t.b || !this.unlocked(k)) return false;
    if (t.terrain === 'mountain') return k === 'mine';
    if (t.terrain === 'water') return k === 'mill';
    if (k === 'mine' || k === 'mill' || t.terrain === 'bridge' || t.terrain === 'dark') return false;
    if (k === 'roost' && this.buildings.some(b => b.kind === 'roost')) return false;
    return true;
  }
  options(t: Tile) { return BKINDS.filter(k => this.canBuild(t, k)); }

  buildCost(k: BKind) { return Math.max(1, Math.round(BUILD[k].cost[0] * (1 - this.pk('build')))); }
  private place(t: Tile, k: BKind, free = false): Building {
    const b = this.mk(t, k);
    b.spent = free ? 0 : this.buildCost(k);
    t.b = b; this.buildings.push(b); if (!free) { this.stats.built++; this.stats.kinds[k] = (this.stats.kinds[k] || 0) + 1; }
    this.recalc();
    b.hp = b.max;
    return b;
  }
  build(t: Tile, k: BKind): Building | null {
    const c = this.buildCost(k);
    if (this.phase !== 'day' || !this.canBuild(t, k) || this.gold < c) return null;
    this.gold -= c;
    const b = this.place(t, k);
    this.events.push({ t: 'build', x: t.x, z: t.z, b });
    this.placeRifts();
    return b;
  }
  maxLvl(b: Building) { return b.kind === 'keep' ? KEEP.hp.length : 3; }
  upCost(b: Building): number { return b.lvl >= this.maxLvl(b) ? Infinity : Math.round((b.kind === 'keep' ? KEEP.cost[b.lvl - 1] : BUILD[b.kind].cost[b.lvl]) * (1 - this.pk('up'))); }
  /** Why an upgrade is blocked, or '' when it is allowed. */
  upBlock(b: Building): string {
    if (b.lvl >= this.maxLvl(b)) return 'max';
    if (b.kind !== 'keep' && b.lvl >= this.keep.lvl) return 'keep';
    return this.gold < this.upCost(b) ? 'gold' : '';
  }
  upgrade(b: Building, spec = ''): boolean {
    if (this.phase !== 'day' || this.upBlock(b)) return false;
    if (b.kind !== 'keep' && b.lvl === 2 && BUILD[b.kind].spec && !spec) return false;
    const c = this.upCost(b);
    this.gold -= c; b.spent += c; b.lvl++;
    if (spec) b.spec = spec;
    b.dead = false;
    this.recalc(); b.hp = b.max;
    if (b.kind === 'keep') this.recalc();
    this.events.push({ t: 'upgrade', x: b.tile.x, z: b.tile.z, b });
    return true;
  }
  refund(b: Building) { return Math.floor(b.spent * (b.fresh && b.lvl === 1 ? 1 : 0.6)); }
  sell(b: Building) {
    if (this.phase !== 'day' || b.kind === 'keep') return;
    this.gold += this.refund(b); b.tile.b = null;
    this.buildings.splice(this.buildings.indexOf(b), 1);
    if (b.fresh && b.lvl === 1 && b.spent) { this.stats.built--; this.stats.kinds[b.kind]--; } // undone, so it never happened
    this.events.push({ t: 'sell', x: b.tile.x, z: b.tile.z, b });
    this.recalc(); this.placeRifts();
  }
  mendCost() { return Math.ceil((this.keep.max - this.keep.hp) / 14); }
  mend() {
    const c = this.mendCost();
    if (this.phase !== 'day' || c <= 0 || this.gold < c) return false;
    this.gold -= c; this.keep.hp = this.keep.max;
    this.events.push({ t: 'mend', x: 0, z: 0 });
    return true;
  }

  incomeOf(k: BKind, lvl: number, t: Tile): number {
    const d = BUILD[k];
    if (!d.income) return 0;
    let v = d.income[lvl - 1];
    const ns = this.neighbours(t).filter(n => n.owned);
    if (k === 'farm') for (const n of ns) { if (n.terrain === 'water') v += 2; if (n.b?.kind === 'farm') v += 1; }
    if (k === 'mine') for (const n of ns) if (n.terrain === 'mountain') v += 3;
    if (k === 'mill') for (const n of ns) if (n.terrain === 'water') v += 2;
    if (k === 'market') { const per = d.income[lvl - 1]; v = 2; for (const n of ns) if (n.b && BUILD[n.b.kind as BKind]?.role === 'gold') v += per; }
    return Math.round(v * (1 + 0.2 * this.has('harvest') + (k === 'mine' ? this.pk('mine') : k === 'market' ? 0 : this.pk('farm'))));
  }
  income(b: Building) { return b.kind === 'keep' ? 8 + 6 * b.lvl : this.incomeOf(b.kind, b.lvl, b.tile); }
  dawnIncome() { return this.buildings.reduce((s, b) => s + (b.dead ? 0 : this.income(b)), 0); }

  // ---------------------------------------------------------------- waves

  riftCount(n: number) { if (this.is('one')) return 1; const m = n + this.lv.lead; return Math.min(5, (m < 2 ? 1 : m < 6 ? 2 : m < 9 ? 3 : 4) + (this.opts.dread >= 2 ? 1 : 0)); }
  private angles: number[] = [];

  planNight() {
    const n = this.day, r = rng(mix(this.opts.seed, 100 + n)), nr = this.riftCount(n);
    const base = r() * TAU;
    this.angles = [];
    for (let i = 0; i < nr; i++) this.angles.push(base + (i * TAU) / nr + (r() - 0.5) * 0.7);
    const g: Group[] = [];
    const add = (type: EKind, count: number, rift: number, at: number, gap: number) => { if (count > 0) g.push({ type, count: Math.round(count), rift: rift % nr, at, gap, sent: 0 }); };
    const L = this.lv, m = n + L.lead, big = L.boss[n];
    let budget = (24 + m * 7 + Math.pow(m, 1.9) * 2.6) * TUNE.count * L.count * (this.opts.dread >= 6 ? 1.2 : 1) * (this.is('swarm') ? 1.5 : this.is('souls') ? 1.2 : this.is('giants') ? 0.75 : 1);
    if (L.boss[n - 1]) budget *= 0.84; // a breather after each boss
    if (L.goal === 'hold' && n === L.nights) budget *= 1.2; // the last night is the worst
    if (big) { add(big, n >= 9 || this.opts.dread >= 7 ? 2 : 1, 0, 9, 9); budget *= 0.72; }
    // each night introduces something, then mixes what is known
    const known: EKind[] = ['husk'];
    for (const [k, v] of Object.entries(L.intro)) if (+k <= n) known.push(v);
    let t = 0.5;
    const waves = 3 + Math.min(4, Math.floor(n / 2)), dur = 30 + Math.min(24, n * 2.6);
    for (let w = 0; w < waves; w++) {
      const share = budget * (0.7 + 0.6 * (w + 1) / waves) / waves;
      const lead: EKind = w === 1 && L.intro[n] ? L.intro[n] : pick(r, known);
      const rift = Math.floor(r() * nr);
      // foes pour out together, so a wave reads as a horde and not as a queue
      const c = Math.max(1, share * 0.6 * TUNE.swarm / FOE[lead].cost), rest = share * 0.4 * TUNE.swarm;
      add(lead, c, rift, t, Math.min(0.7, 2.6 / c));
      add('husk', rest, (rift + 1) % nr, t + 1.6, Math.min(0.7, 2.6 / Math.max(1, rest)));
      if (this.is('giants')) add('brute', 1 + n * 0.5, (rift + 1) % nr, t + 3, 0.8);
      t += dur / waves;
    }
    this.groups = g.sort((a, b) => a.at - b.at);
    this.fieldDirty = true;
    this.placeRifts();
  }

  /** Rifts open on the outermost walkable owned tile in their direction, so raising land moves them. */
  placeRifts() {
    if (this.fieldDirty) this.computeFields();
    this.rifts = [];
    const f = this.field.keep, used = new Set<number>();
    for (const a of this.angles) {
      let best: Tile | null = null, bs = -Infinity;
      for (const t of this.tiles.values()) {
        if (!t.owned || t.b || !TERRAIN[t.terrain].walk || !f.has(t.k) || used.has(t.k)) continue;
        if (!this.neighbours(t).some(n => !n.owned) && dist(t.q, t.r) < RADIUS) continue;
        const s = (t.x * Math.cos(a) + t.z * Math.sin(a)) + 0.25 * Math.hypot(t.x, t.z);
        if (s > bs) { bs = s; best = t; }
      }
      if (!best) for (const t of this.tiles.values()) if (t.owned && t.b?.kind !== 'keep' && TERRAIN[t.terrain].walk && f.has(t.k)) {
        const s = t.x * Math.cos(a) + t.z * Math.sin(a) - (t.b ? 4 : 0);
        if (s > bs) { bs = s; best = t; }
      }
      if (!best) continue;
      used.add(best.k);
      this.rifts.push({ angle: a, tile: best, path: this.pathFrom(best) });
    }
  }
  pathFrom(t: Tile): Tile[] {
    const out = [t]; let c = t;
    for (let i = 0; i < 60; i++) {
      const n = this.next(c.k, this.field.keep);
      if (!n) break;
      out.push(n); c = n;
      if (n.b?.kind === 'keep') break;
    }
    return out;
  }

  private dijkstra(out: Map<number, number>, sources: Tile[], forArmy = false) {
    out.clear();
    const open: [number, Tile][] = [];
    for (const s of sources) { out.set(s.k, 0); open.push([0, s]); }
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, t] = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (d > (out.get(t.k) ?? Infinity)) continue;
      // cost of standing on t was charged when it was reached; neighbours walk INTO t
      for (const n of this.neighbours(t)) {
        if (!n.owned || !TERRAIN[n.terrain].walk && !n.b) continue;
        if (!TERRAIN[n.terrain].walk && n.b && !forArmy) continue;
        let c = n.terrain === 'forest' ? 1.4 : 1;
        if (!forArmy && n.b && !n.b.dead) c += n.b.kind === 'wall' ? 5 : 4;
        const nd = d + c;
        if (nd < (out.get(n.k) ?? Infinity)) { out.set(n.k, nd); open.push([nd, n]); }
      }
    }
  }
  private computeFields() {
    this.fieldDirty = false;
    const alive = this.buildings.filter(b => !b.dead && b.kind !== 'keep');
    this.dijkstra(this.field.keep, [this.keep.tile]);
    // Hunters may aim at a mine on impassable rock: they stop beside it.
    this.dijkstra(this.field.gold, alive.filter(b => BUILD[b.kind as BKind].role === 'gold').map(b => b.tile));
    this.dijkstra(this.field.tower, alive.filter(b => BUILD[b.kind as BKind].role === 'defence' && b.kind !== 'wall').map(b => b.tile));
    if (this.phase === 'assault') {
      const s = this.enemies.filter(e => !e.dead && (e.kind === 'ward' || (e.kind === 'heart' && this.heartOpen))).map(e => this.tileAt(e.x, e.z)!).filter(Boolean);
      this.dijkstra(this.field.citadel, s, true);
    }
  }
  next(k: number, f: Map<number, number>): Tile | null {
    const t = this.tiles.get(k)!; let best: Tile | null = null, bd = f.get(k) ?? Infinity;
    for (const n of this.neighbours(t)) { const d = f.get(n.k); if (d !== undefined && d < bd) { bd = d; best = n; } }
    return best;
  }

  preview(): { kind: EKind; count: number }[] {
    const m = new Map<EKind, number>();
    for (const g of this.groups) m.set(g.type, (m.get(g.type) || 0) + g.count);
    return [...m].map(([kind, count]) => ({ kind, count })).sort((a, b) => Number(!!FOE[b.kind].boss) - Number(!!FOE[a.kind].boss));
  }

  // ---------------------------------------------------------------- night

  startNight() {
    if (this.phase !== 'day') return;
    this.phase = 'night'; this.nightT = 0; this.bossWarned = false;
    this.beginBattle();
    this.events.push({ t: 'dusk' });
  }
  private beginBattle() {
    this.combo = this.comboT = 0;
    const d = this.dragon;
    this.enemies = this.enemies.filter(e => FOE[e.kind].fixed);
    this.shots = []; this.fires = []; this.rings = []; this.pickups = []; this.soldiers = [];
    const n = this.day + this.lv.lead, dr = this.opts.dread;
    this.hpScale = this.lv.hp * (this.is('swarm') ? 0.7 : 1) * (1 - TUNE.hpLin + TUNE.hpLin * n + Math.pow(Math.max(0, n - 2), TUNE.hpPow) * TUNE.hpK) * (dr >= 1 ? 1.12 : 1) * (1 + 0.07 * dr);
    this.recalc();
    d.hp = d.max; d.down = 0; d.phoenix = this.has('phoenix') + this.pk('phoenix') > 0; d.ward = this.pk('ward') > 0; d.wardT = 0; this.golden = false;
    this.pets = Array.from({ length: this.has('brood') }, (_, i) => ({ x: d.x + i - 1, z: d.z + 1, heading: 0, cd: 0.5, atk: 0 })); this.vortex = { x: d.x, z: d.z, t: 2, on: false }; d.charges = this.mods.dives; d.dashCd = 0; d.dash = 0;
    if (this.pk('furystart')) d.fury = Math.max(d.fury, Math.min(100, this.pk('furystart')));
    this.rerolls = this.pk('rerolls');
    for (const b of this.buildings) { b.fresh = false; b.off = b.heat = 0; b.tg = null; b.cd = this.rAi(); if (b.kind === 'barracks') this.train(b); }
    this.computeFields();
  }
  knightsOf(b: Building) { return 1 + b.lvl + this.has('oath'); }
  private train(b: Building) {
    const n = this.knightsOf(b);
    const p = this.rifts[0]?.path;
    // stand on the open side facing the nearest road
    let face = Math.atan2(b.tile.z, b.tile.x);
    if (p) { let bd = 1e9; for (const t of p) { const d = Math.hypot(t.x - b.tile.x, t.z - b.tile.z); if (d < bd && d > 0.1) { bd = d; face = Math.atan2(t.z - b.tile.z, t.x - b.tile.x); } } }
    for (let i = 0; i < n; i++) {
      const a = face + (i - (n - 1) / 2) * 0.55;
      this.addSoldier(b, b.tile.x + Math.cos(a) * 2.5, b.tile.z + Math.sin(a) * 2.5, b.lvl, b.spec);
    }
  }
  private addSoldier(home: Building | null, x: number, z: number, lvl: number, spec: string) {
    const m = (1 + 0.35 * this.has('oath')) * (1 + this.pk('army'));
    const hp = [60, 105, 170][lvl - 1] * m * (spec === 'paladin' ? 2 : 1);
    this.soldiers.push({ id: this.nid++, home, x, z, sx: x, sz: z, hp, max: hp, dmg: BUILD.barracks.dmg![lvl - 1] * m, ranged: spec === 'ranger', cd: this.rAi(), heading: 0, dead: false, hit: 0, atk: 0, moving: false, spec });
  }

  armySize() { return 3 + 2 * this.keep.lvl + this.buildings.reduce((s, b) => s + (b.kind === 'barracks' ? this.knightsOf(b) : 0), 0); }
  /** A rough read on the assault, 0..1, shown to the player as words. */
  readiness() {
    const d = this.mods.breath * this.mods.maw ** 0.4 * this.mods.reach ** 0.4;
    let tower = 0;
    for (const b of this.buildings) if (b.kind !== 'keep' && BUILD[b.kind].role === 'defence' && b.kind !== 'wall') tower += b.lvl * b.lvl;
    const extras = this.has('orbit') + this.has('bolt') + this.has('meteor') * 1.5 + 3 * (this.has('starfall') + this.has('thunder') + this.has('corona'));
    const power = d * 14 + extras * 2.4 + this.armySize() * 0.9 + tower * 0.75 + this.keep.lvl * 5;
    return clamp((power * (1 + this.pk('rider') * 0.2) - 20) / ((82 + this.day * 4.5) * Math.pow(this.lv.hp, 0.8) + this.opts.dread * 7), 0, 1);
  }

  startAssault() {
    if (this.phase !== 'day' || this.day < this.openDay) return;
    const [cq, cr] = CITADEL;
    const add = (q: number, r: number, terrain: Terrain) => {
      const k = key(q, r), old = this.tiles.get(k);
      if (old) { if (!old.owned) { old.owned = true; old.terrain = 'bridge'; } else if (!TERRAIN[old.terrain].walk) old.terrain = 'bridge'; return old; }
      const t: Tile = { q, r, k, x: hx(q, r), z: hz(r), terrain, owned: true, b: null, v: Math.floor(this.rAi() * 6) };
      this.tiles.set(k, t); return t;
    };
    const land: Tile[] = [], bridge: Tile[] = [];
    for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (dist(q, r) <= 2) land.push(add(cq + q, cr + r, 'dark'));
    // walk straight south from the gate until we touch land that reaches the keep
    this.computeFields();
    const reach = new Set(this.field.keep.keys());
    let q = cq - 1, r = cr + 3;
    for (let i = 0; i < 20; i++) {
      const existing = this.tiles.get(key(q, r));
      if (existing && existing.owned && reach.has(existing.k)) break;
      if (existing && existing.b && !TERRAIN[existing.terrain].walk) { existing.terrain = 'bridge'; bridge.push(existing); }
      else bridge.push(add(q, r, 'bridge'));
      r++; if (i % 2 === 1) q--;
    }
    this.phase = 'assault'; this.nightT = 0; this.assaultT = 0; this.assaultSpawn = 4; this.heartOpen = false;
    this.beginBattle();
    const sc = Math.max(4.2 * this.lv.hp, this.hpScale); // rushing does not make the citadel smaller
    const put = (kind: EKind, dq: number, dr: number, m = 1) => {
      const e = this.spawn(kind, hx(cq + dq, cr + dr), hz(cr + dr)); e.max = e.hp = FOE[kind].hp * m * (0.8 + sc * 0.5) * TUNE.citadel; return e;
    };
    put('ward', -2, 0); put('ward', 2, -1); put('ward', -1, 2);
    put('spire', -2, 2); put('spire', 0, 2); put('spire', 2, 0); put('spire', 0, -2);
    put('heart', 0, 0, this.opts.dread >= 8 ? 1.5 : 1);
    const n = 3 + 2 * this.keep.lvl, lv = Math.min(3, this.keep.lvl);
    for (let i = 0; i < n; i++) this.addSoldier(null, (i % 4 - 1.5) * 0.9, -2.8 - Math.floor(i / 4) * 0.9, lv, '');
    this.computeFields();
    this.events.push({ t: 'assault', land, bridge });
  }

  spawn(kind: EKind, x: number, z: number): Enemy {
    const f = FOE[kind], dr = this.opts.dread;
    const sc = (f.boss ? (1 + (this.hpScale - 1) * 0.75) * TUNE.bossHp : this.hpScale / Math.pow(this.thin(kind), TUNE.thin)) * (f.boss && dr >= 8 ? 1.5 : 1);
    const a = this.rAi() * TAU, o = f.r > 0.7 ? 0.25 : 1.0, t = this.tileAt(x, z);
    const e: Enemy = {
      id: this.nid++, kind, x: x + (f.fixed ? 0 : Math.cos(a) * 0.5), z: z + (f.fixed ? 0 : Math.sin(a) * 0.5), y: f.fly ? (f.boss ? 3.2 : 2) : 0, hp: f.hp * sc, max: f.hp * sc, speed: f.speed * (0.92 + this.rAi() * 0.16) * (dr >= 3 ? 1.1 : 1) * (this.is('frenzy') ? 1.2 : 1) * (f.fly && this.is('wind') ? 1.25 : 1),
      dmg: f.dmg / this.thin(kind) * (1 + (this.day + this.lv.lead - 1) * TUNE.foeDmg) * Math.pow(this.lv.hp, 0.6) * (dr >= 5 ? 1.25 : 1), heading: Math.atan2(-x, -z), ox: Math.cos(a) * o, oz: Math.sin(a) * o, cur: t ? t.k : this.keep.tile.k, cd: 1 + this.rAi(), slow: 0, slowT: 0, stun: 0, burn: 0, burnT: 0,
      chill: 0, brittle: 0, hit: 0, shield: false, dead: false, atk: 0, t: this.rAi() * 9, phase: 0, r: f.r, fly: !!f.fly, vx: 0, vz: 0,
      buried: kind === 'worm' || kind === 'kraken', guard: 0, run: 0, n: 0, tb: null, jump: false,
    };
    this.enemies.push(e);
    if (!f.fixed) this.events.push({ t: 'spawn', x: e.x, z: e.z, kind });
    if (f.boss && !f.fixed) this.events.push({ t: 'boss', e });
    return e;
  }

  // ---------------------------------------------------------------- damage

  hurt(e: Enemy, dmg: number, src: 'breath' | 'dragon' | 'tower' | 'beam' | 'burn' | 'army', kx = 0, kz = 0) {
    if (e.dead || e.buried) return;
    if (e.kind === 'heart' && !this.heartOpen) { if (src === 'breath' && this.rAi() < 0.1) this.events.push({ t: 'shielded', x: e.x, z: e.z }); return; }
    const f = FOE[e.kind];
    if (this.has('stand') && this.keep.hp < this.keep.max / 2) dmg *= 1.4;
    if (e.brittle > 0) dmg *= 1.35;
    if (src === 'breath' && this.has('exec') && e.hp < e.max / 3) dmg *= 1.6;
    if (src === 'breath' && this.pk('crit') && this.rAi() < this.pk('crit')) dmg *= 3;
    if (e.guard > 0) dmg *= 0.15;
    if (e.kind === 'blinker' && e.run <= 0 && src !== 'burn') e.jump = true;
    if (f.armor && src === 'tower') dmg = Math.max(dmg * 0.25, dmg - f.armor);
    e.hp -= dmg; e.hit = 1;
    if ((kx || kz) && !f.fixed && !f.boss) { const m = f.r > 0.7 ? 0.35 : 1; e.vx += kx * m; e.vz += kz * m; }
    if (e.hp <= 0) this.kill(e, src);
  }
  /** Swarm foes come in larger numbers, each worth proportionally less. */
  thin(k: EKind) { return FOE[k].boss || FOE[k].fixed ? 1 : TUNE.swarm; }
  private kill(e: Enemy, src: string) {
    e.dead = true;
    const f = FOE[e.kind];
    this.stats.kills++;
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 1.7; this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (this.combo % 25 === 0) { this.gold += 3; this.events.push({ t: 'combo', n: this.combo }); }
    const mine = src !== 'tower' && src !== 'army' && src !== 'beam'; this.stats.combo = Math.max(this.stats.combo, this.bestCombo);
    if (mine) { this.stats.byDragon++; if (this.has('vamp') && this.dragon.down <= 0) this.dragon.hp = Math.min(this.dragon.max, this.dragon.hp + 0.4 * this.has('vamp')); }
    this.events.push({ t: 'die', x: e.x, z: e.z, y: e.y, kind: e.kind, burning: e.burnT > 0, heading: e.heading });
    const souls = f.soul >= 5 ? Math.min(12, Math.round(f.soul / 2)) : 1;
    for (let i = 0; i < souls; i++) this.drop('soul', e, f.soul / souls / this.thin(e.kind));
    const g = f.gold * TUNE.gold / this.thin(e.kind) * (1 + 0.25 * this.has('hoard') + this.pk('loot')) * (this.is('frenzy') ? 1.3 : 1) * (this.pk('tenth') && this.stats.kills % 10 === 0 ? 3 : 1) * (this.golden && this.has('midas') ? 3 : 1), whole = Math.floor(g) + (this.rAi() < g % 1 ? 1 : 0);
    if (whole) { const c = Math.min(8, whole); for (let i = 0; i < c; i++) this.drop('gold', e, whole / c); }
    const d = this.dragon; if (d.fury < 100) { d.fury = Math.min(100, d.fury + (1.1 + f.soul * 0.5) / this.thin(e.kind) * this.mods.ult / Math.pow(this.hpScale, 0.25)); if (d.fury >= 100) this.events.push({ t: 'furyfull' }); }
    if (this.has('wild') && e.burnT > 0) for (const o of this.enemies) if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) < 2 + 0.5 * this.has('wild')) { this.ignite(o, Math.max(e.burn, 8) * 1.1, 2.5); this.hurt(o, 6 * this.mods.breath, 'burn'); }
    if (f.boss && !f.fixed) { this.stats.bosses++; this.pendingLevels++; this.events.push({ t: 'bossdead', e }); }
    if (e.kind === 'golem') for (let i = 0; i < 3; i++) this.spawn('shard', e.x + Math.cos(i * 2.1) * 0.5, e.z + Math.sin(i * 2.1) * 0.5);
    if (e.kind === 'puffcap') { for (const o of this.enemies) if (!o.dead && !FOE[o.kind].boss && !FOE[o.kind].fixed && Math.hypot(o.x - e.x, o.z - e.z) < 3) o.hp = Math.min(o.max, o.hp + o.max * 0.3); this.events.push({ t: 'puff', x: e.x, z: e.z }); }
    if (mine && this.pk('burst') && !f.fixed && this.rAi() < this.pk('burst')) { this.fires.push({ x: e.x, z: e.z, r: 1.6, t: 1.6, dps: 14 * this.mods.breath, id: this.nid++ }); this.events.push({ t: 'boom', x: e.x, z: e.z, r: 1.8, kind: 'burst' }); }
    if (this.has('guard') && this.stats.kills % Math.round(40 / this.has('guard')) === 0 && this.soldiers.length < 30 && !e.fly) { const t = this.tileAt(e.x, e.z); if (t?.owned && TERRAIN[t.terrain].walk) { this.addSoldier(null, e.x, e.z, Math.min(3, this.keep.lvl), 'spirit'); this.events.push({ t: 'rise', x: e.x, z: e.z }); } }
    if (e.kind === 'ward') {
      const left = this.enemies.filter(o => o.kind === 'ward' && !o.dead).length;
      this.events.push({ t: 'ward', left, x: e.x, z: e.z }); this.fieldDirty = true;
      if (!left) { this.heartOpen = true; this.events.push({ t: 'heartopen' }); }
    }
    if (e.kind === 'heart') this.win();
  }
  private drop(kind: 'soul' | 'gold', e: Enemy, v: number) {
    const a = this.rAi() * TAU, d = this.rAi() * (0.4 + e.r);
    this.pickups.push({ id: this.nid++, kind, x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, v, t: 0, pull: 0, dead: false });
  }
  ignite(e: Enemy, dps: number, t: number) { if (!e.dead) { dps *= this.mods.after; e.burn = Math.max(e.burnT > 0 ? e.burn : 0, dps); e.burnT = Math.max(e.burnT, t); } }
  slow(e: Enemy, amt: number, t: number) { if (FOE[e.kind].fixed) return; if (FOE[e.kind].boss) amt *= 0.4; e.slow = Math.max(e.slowT > 0 ? e.slow : 0, amt); e.slowT = Math.max(e.slowT, t); }

  private strike(b: Building, dmg: number, by: Enemy | null) {
    if (b.dead) return;
    b.hp -= dmg; b.hit = 1;
    this.events.push({ t: 'bhit', x: b.tile.x, z: b.tile.z, b });
    if (by && this.has('thorns')) this.hurt(by, dmg * 0.5 * this.has('thorns') + 2, 'tower');
    if (b.kind === 'keep' && this.has('quake') && this.quakeCd <= 0 && b.hp > 0) { this.quakeCd = 2.6; this.blast(0, 0, 5.5, (22 + 26 * this.has('quake')) * (1 + 0.15 * this.day), 'beam', 9, true, 0.4); this.events.push({ t: 'nova', x: 0, z: 0, r: 5.5 }); }
    if (b.hp > 0) return;
    b.hp = 0; b.dead = true;
    if (b.kind === 'keep') { this.lose(); return; }
    this.stats.lost++;
    this.events.push({ t: 'bdown', x: b.tile.x, z: b.tile.z, b });
    this.recalc();
  }
  hurtDragon(dmg: number) {
    const d = this.dragon;
    if (d.down > 0 || d.inv > 0 || d.dash > 0 || d.wardT > 0) return;
    d.hp -= dmg * this.mods.dtake; d.hurtT = 0; d.hit = 1;
    this.events.push({ t: 'dhit', x: d.x, z: d.z, dmg });
    if (this.pk('spikes')) this.blast(d.x, d.z, 2.4, 16 * this.mods.breath, 'dragon', 4);
    if (d.ward && d.hp < d.max * 0.3) { d.ward = false; d.hp = Math.max(d.hp, d.max * 0.15); d.wardT = 4; this.events.push({ t: 'shieldup', x: d.x, z: d.z }); return; }
    if (d.hp > 0) return;
    if (d.phoenix) { d.phoenix = false; d.hp = d.max; d.inv = 2; this.events.push({ t: 'phoenix', x: d.x, z: d.z }); this.blast(d.x, d.z, 6, 90 * this.mods.breath, 'dragon', 6); return; }
    d.hp = 0; d.down = 7 - this.pk('rise'); this.stats.downs++; d.breathing = false; d.vx = d.vz = 0;
    this.events.push({ t: 'ddown', x: d.x, z: d.z });
  }
  private blast(x: number, z: number, r: number, dmg: number, src: 'dragon' | 'tower' | 'beam', kb = 0, ground = false, stun = 0) {
    for (const e of this.enemies) {
      if (e.dead || e.buried || (ground && e.fly)) continue;
      const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz);
      if (d > r + e.r) continue;
      const k = kb && d > 0.01 ? kb / d : 0;
      if (stun && !FOE[e.kind].fixed) e.stun = Math.max(e.stun, FOE[e.kind].boss ? stun * 0.25 : stun);
      this.hurt(e, dmg * (1 - 0.35 * d / (r + e.r)), src, dx * k, dz * k);
    }
  }

  // ---------------------------------------------------------------- dragon actions

  dive(): boolean {
    const d = this.dragon;
    if (!this.fighting() || d.down > 0 || d.dash > 0 || d.charges < 1) return false;
    d.charges--;
    if (d.dashCd <= 0) d.dashCd = this.mods.diveCd;
    const m = Math.hypot(this.input.x, this.input.z);
    const a = m > 0.2 ? Math.atan2(this.input.x, this.input.z) : d.heading;
    d.dash = 0.34; d.dashX = Math.sin(a); d.dashZ = Math.cos(a); d.heading = a; d.trail = 0;
    this.events.push({ t: 'dive', x: d.x, z: d.z });
    if (this.pk('divebolt')) { const near = this.enemies.filter(e => !this.hid(e) && Math.hypot(e.x - d.x, e.z - d.z) < 10).slice(0, 5); for (const e of near) { this.events.push({ t: 'bolt', pts: [d.x, 3, d.z, e.x, e.y + 0.6, e.z], src: 'dragon' }); this.hurt(e, 24 * this.mods.breath, 'dragon'); } }
    return true;
  }
  infernoRadius() { return 8 + 0.5 * this.has('hunger') + 2 * this.pk('ultdmg'); }
  /** Foes nothing can hurt or aim at for now. */
  hid(e: Enemy) { return e.dead || e.buried || (e.kind === 'heart' && !this.heartOpen); }
  inferno(): boolean {
    const d = this.dragon;
    if (!this.fighting() || d.down > 0 || d.fury < 100) return false;
    d.fury = 0; d.inv = Math.max(d.inv, 1); this.stats.ults++; this.golden = true;
    const R = this.infernoRadius();
    this.events.push({ t: 'inferno', x: d.x, z: d.z, r: R });
    this.blast(d.x, d.z, R, 115 * this.mods.breath * (1 + this.pk('ultdmg')), 'dragon', 7, false, 1.4); this.golden = false;
    for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - d.x, e.z - d.z) < R + 1) this.afflict(e, 1);
    for (let i = 0; i < 7; i++) { const a = i * TAU / 7; this.fires.push({ x: d.x + Math.cos(a) * R * 0.55, z: d.z + Math.sin(a) * R * 0.55, r: 1.8, t: 3.2, dps: 13 * this.mods.breath, id: this.nid++ }); }
    for (const s of this.shots) if (s.kind === 'orb' || s.kind === 'spit') s.dead = true;
    return true;
  }
  fighting() { return this.phase === 'night' || this.phase === 'assault'; }
  /** What breath leaves behind, by breed. `w` is the share of a full second of breath. */
  private afflict(e: Enemy, w: number) {
    const br = this.opts.breed;
    if (br === 'cinder') this.ignite(e, 7.5 * this.mods.breath, 2.6);
    if (br === 'rime') {
      this.slow(e, 0.5, 1.4 * this.mods.after); e.chill += w * this.mods.after;
      if (e.chill > (FOE[e.kind].boss ? 6 : 0.9) && !FOE[e.kind].fixed) { e.chill = 0; e.stun = Math.max(e.stun, FOE[e.kind].boss ? 0.6 : 1.5); this.events.push({ t: 'freeze', x: e.x, z: e.z }); }
    }
    if (this.has('chill')) this.slow(e, 0.3, 1.2);
  }

  // ---------------------------------------------------------------- step

  /** Advance the battle. Large dt is split so fast things cannot tunnel. */
  update(dt: number) {
    if (!this.fighting()) return;
    const n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n && this.fighting(); i++) this.step(dt / n);
  }
  private step(dt: number) {
    this.time += dt; this.nightT += dt; this.stats.time += dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.quakeCd -= dt;
    if (this.is('meteors')) this.stepRocks(dt);
    if (this.phase === 'night') this.spawnNight(); else this.spawnAssault(dt);
    if (this.fieldDirty) this.computeFields();
    this.stepDragon(dt);
    if (this.dragon.down <= 0) this.stepPowers(dt);
    this.stepEnemies(dt);
    this.stepTowers(dt);
    this.stepSoldiers(dt);
    this.stepShots(dt);
    this.stepLoot(dt);
    const cull = <T extends { dead: boolean }>(a: T[]) => { let w = 0; for (const e of a) if (!e.dead) a[w++] = e; a.length = w; };
    cull(this.enemies); cull(this.soldiers); cull(this.shots); cull(this.pickups);
    if (this.phase === 'night' && !this.enemies.length && this.groups.every(g => g.sent >= g.count)) this.dawn();
  }
  private spawnNight() {
    for (const g of this.groups) while (g.sent < g.count && this.nightT >= g.at + g.sent * g.gap) {
      g.sent++;
      const rf = this.rifts[g.rift % Math.max(1, this.rifts.length)];
      if (rf) { const a = this.rAi() * TAU, d = FOE[g.type].boss ? 0 : Math.sqrt(this.rAi()) * 1.5; this.spawn(g.type, rf.tile.x + Math.cos(a) * d, rf.tile.z + Math.sin(a) * d); }
    }
  }
  private spawnAssault(dt: number) {
    const T0 = this.assaultT; this.assaultT += dt; this.assaultSpawn -= dt;
    // no siege lasts for ever: past three minutes the gloom starts to eat the keep, faster and faster
    if (T0 < SIEGE_LIMIT && this.assaultT >= SIEGE_LIMIT) this.events.push({ t: 'closing' });
    if (this.assaultT > SIEGE_LIMIT) { const k = this.keep; k.hp -= k.max * dt * 0.006 * (1 + (this.assaultT - SIEGE_LIMIT) / 45); if (k.hp <= 0) { k.hp = 0; this.lose(); return; } }
    if (this.assaultSpawn > 0 || this.enemies.length > 90) return;
    const T = this.assaultT;
    this.hpScale *= 1.012; // the longer the siege, the harder the horde
    this.assaultSpawn = Math.max(2.6, 6 - T * 0.018);
    const pool: EKind[] = ['husk', 'husk', ...Object.values(this.lv.intro)];
    const k = pool[Math.floor(this.rAi() * Math.min(pool.length, 5 + T / 20))];
    const budget = (3.2 + (this.day + this.lv.lead) * 0.42 + T * 0.045) * this.lv.count * (this.is('swarm') ? 1.4 : 1) * (this.opts.dread >= 6 ? 1.2 : 1), c = Math.max(1, Math.round(budget * TUNE.swarm / FOE[k].cost));
    const [cq, cr] = CITADEL, home = this.rifts.length && this.rAi() < 0.24 ? pick(this.rAi, this.rifts).tile : null;
    for (let i = 0; i < Math.min(24, c); i++) home ? this.spawn(k, home.x + this.rAi() * 2 - 1, home.z + this.rAi() * 2 - 1) : this.spawn(k, hx(cq - 1, cr + 1) + (this.rAi() - 0.5) * 3.4, hz(cr + 1) + (this.rAi() - 0.5) * 2);
  }

  private stepDragon(dt: number) {
    const d = this.dragon, m = this.mods;
    d.wardT = Math.max(0, d.wardT - dt); d.riderAtk = Math.max(0, d.riderAtk - dt * 3.5); d.hurtT += dt; d.inv = Math.max(0, d.inv - dt); d.hit = Math.max(0, d.hit - dt * 5);
    if (d.charges < m.dives) { d.dashCd -= dt; if (d.dashCd <= 0) { d.charges++; d.dashCd = d.charges < m.dives ? m.diveCd : 0; } }
    if (d.down > 0) {
      d.down -= dt; d.x += (0 - d.x) * dt * 0.8; d.z += (0 - d.z) * dt * 0.8;
      if (d.down <= 0) { d.down = 0; d.hp = d.max; d.inv = 1.5; this.events.push({ t: 'dback', x: d.x, z: d.z }); }
      return;
    }
    if (d.hurtT > 3.5) d.hp = Math.min(d.max, d.hp + d.max * 0.06 * dt);
    const sp = 9.2 * m.speed;
    if (d.dash > 0) {
      d.dash -= dt; d.x += d.dashX * 32 * dt; d.z += d.dashZ * 32 * dt; d.vx = d.dashX * sp; d.vz = d.dashZ * sp;
      const c = this.has('comet'); d.trail -= dt;
      if (d.trail <= 0) {
        d.trail = 0.05;
        this.fires.push({ x: d.x, z: d.z, r: 1.35 + 0.35 * c, t: 2.4 + 0.8 * c, dps: (15 + 6 * c) * m.breath * m.dive, id: this.nid++ });
        this.golden = true; this.blast(d.x, d.z, 1.9 + 0.35 * c, 17 * m.breath * m.dive, 'dragon', 3); this.golden = false;
      }
    } else {
      const k = Math.min(1, dt * 7);
      d.vx += (this.input.x * sp - d.vx) * k; d.vz += (this.input.z * sp - d.vz) * k;
      d.x += d.vx * dt; d.z += d.vz * dt;
    }
    const lim = (RADIUS + 1.4) * SPACING, L = Math.hypot(d.x, d.z);
    if (this.phase === 'assault') { d.x = clamp(d.x, -lim, lim); d.z = clamp(d.z, -50, lim); }
    else if (L > lim) { d.x *= lim / L; d.z *= lim / L; }
    if (Math.hypot(d.vx, d.vz) > 0.8) d.heading = turn(d.heading, Math.atan2(d.vx, d.vz), dt * 7);

    // breath: nearest foe, with a lean toward the one already in front and toward the dangerous
    const range = 6.4 * m.reach;
    let best: Enemy | null = null, bs = 1e9;
    for (const e of this.enemies) {
      if (this.hid(e)) continue;
      const dx = e.x - d.x, dz = e.z - d.z, D = Math.hypot(dx, dz) - e.r;
      if (D > range) continue;
      const s = D + Math.abs(angDiff(d.aim, Math.atan2(dx, dz))) * 1.3 - (FOE[e.kind].cost >= 5 || FOE[e.kind].fixed ? 0.8 : 0);
      if (s < bs) { bs = s; best = e; }
    }
    d.breathing = !!best;
    if (best) {
      const a = Math.atan2(best.x - d.x, best.z - d.z);
      d.aim = turn(d.aim, a, dt * 11); d.bx = best.x; d.bz = best.z;
      d.tick -= dt;
      if (this.opts.breed === 'volt') {
        if (d.tick <= 0) { d.tick = 0.3; this.chain(best, 3 + this.has('maw') * 2 + (this.has('sunfire') ? 2 : 0), TUNE.breath * 0.39 * m.breath, 'breath', d.x, d.z, 3.6); }
      } else if (d.tick <= 0) {
        d.tick = 0.1;
        const half = 0.36 * m.maw, dps = TUNE.breath * (this.opts.breed === 'rime' ? 1.12 : 1) * m.breath;
        for (const e of this.enemies) {
          if (e.dead || e.buried) continue;
          const dx = e.x - d.x, dz = e.z - d.z, D = Math.hypot(dx, dz);
          if (D - e.r > range) continue;
          const pad = Math.atan2(e.r + 0.25, Math.max(0.6, D));
          if (D > 1.5 && Math.abs(angDiff(d.aim, Math.atan2(dx, dz))) > half + pad) continue;
          this.hurt(e, dps * 0.1, 'breath', dx / (D + 0.1) * 0.35, dz / (D + 0.1) * 0.35);
          if (!e.dead) this.afflict(e, 0.1);
        }
      }
    } else d.aim = turn(d.aim, d.heading, dt * 5);

    const nb = this.has('bolt');
    if (nb) {
      d.boltCd -= dt;
      if (d.boltCd <= 0) {
        const t = this.nearest(d.x, d.z, 8.5);
        d.boltCd = t ? 1.7 - 0.3 * nb : 0.2;
        if (t) this.chain(t, this.has('thunder') ? 6 : 1, (15 + 9 * nb) * m.breath, 'dragon', d.x, d.z, 4);
      }
    }
    const no = this.has('orbit');
    if (no) {
      const cor = this.has('corona'); d.orbit += dt * (cor ? 4.2 : 2.9);
      const cnt = this.orbCount(), R = this.orbRadius(), rr = cor ? 1.15 : 0.8;
      for (let i = 0; i < cnt; i++) {
        const a = d.orbit + i * TAU / cnt, ox = d.x + Math.cos(a) * R, oz = d.z + Math.sin(a) * R;
        for (const e of this.enemies) if (!e.dead && Math.abs(e.x - ox) < 2.4 && Math.hypot(e.x - ox, e.z - oz) < rr + e.r) this.hurt(e, (26 + 16 * no) * m.breath * dt * 2.2, 'dragon', (e.x - d.x) * dt * 3, (e.z - d.z) * dt * 3);
      }
    }
    const nm = this.has('meteor');
    if (nm) {
      d.meteorCd -= dt;
      if (d.meteorCd <= 0) {
        d.meteorCd = 5.4 - nm * 0.8;
        const near = this.enemies.filter(e => !this.hid(e) && !e.fly && Math.hypot(e.x - d.x, e.z - d.z) < 13);
        if (!near.length) d.meteorCd = 0.5;
        else for (let i = 0; i < (this.has('starfall') ? 3 : 1); i++) {
          const e = pick(this.rAi, near);
          this.shoot('meteor', e.x - 5, e.z - 7, 17, e.x, e.z, 0.7 + i * 0.16, (46 + 26 * nm) * m.breath, 2.5 + 0.25 * nm);
        }
      }
    }
  }
  orbCount() { return 2 * (this.has('corona') ? 2 : 1); }
  orbRadius() { return 2.9 + (this.has('corona') ? 0.7 : 0); }
  nearest(x: number, z: number, r: number): Enemy | null {
    let b: Enemy | null = null, bd = r;
    for (const e of this.enemies) { if (this.hid(e)) continue; const d = Math.hypot(e.x - x, e.z - z) - e.r; if (d < bd) { bd = d; b = e; } }
    return b;
  }
  private chain(first: Enemy, n: number, dmg: number, src: 'breath' | 'dragon' | 'tower', fx: number, fz: number, leap: number, fy = 3) {
    const seen = new Set<Enemy>(); let e: Enemy | null = first;
    const pts: number[] = [fx, fy, fz];
    for (let i = 0; i < n && e; i++) {
      seen.add(e); pts.push(e.x, e.y + 0.6, e.z);
      const cx = e.x, cz = e.z;
      this.hurt(e, dmg, src); if (src === 'breath' && !e.dead) this.afflict(e, 0.3);
      dmg *= 0.88;
      let b: Enemy | null = null, bd = leap;
      for (const o of this.enemies) if (!this.hid(o) && !seen.has(o)) { const D = Math.hypot(o.x - cx, o.z - cz); if (D < bd) { bd = D; b = o; } }
      e = b;
    }
    this.events.push({ t: 'bolt', pts, src });
  }

  private stepEnemies(dt: number) {
    const d = this.dragon, K = this.keep.tile;
    for (const f of this.fires) {
      f.t -= dt;
      for (const e of this.enemies) if (!e.dead && !e.fly && !FOE[e.kind].fixed && Math.abs(e.x - f.x) < f.r + 1 && Math.hypot(e.x - f.x, e.z - f.z) < f.r + e.r * 0.5) { this.hurt(e, f.dps * dt, 'burn'); this.ignite(e, f.dps * 0.4, 1); }
    }
    this.fires = this.fires.filter(f => f.t > 0);
    for (const r of this.rings) {
      r.t += dt;
      if (r.t >= r.dur) {
        this.events.push({ t: 'slam', x: r.x, z: r.z, r: r.r, kind: r.kind });
        for (const b of this.buildings) if (!b.dead && Math.hypot(b.tile.x - r.x, b.tile.z - r.z) < r.r + 1) { this.strike(b, r.dmg * (b.kind === 'keep' ? 0.8 : 1), null); if (r.kind === 'frost') b.off = Math.max(b.off, 4); }
        for (const s of this.soldiers) if (Math.hypot(s.x - r.x, s.z - r.z) < r.r) this.hurtSoldier(s, r.dmg * 0.7);
        if (Math.hypot(d.x - r.x, d.z - r.z) < r.r) this.hurtDragon(r.dmg * 0.5);
      }
    }
    this.rings = this.rings.filter(r => r.t < r.dur);

    for (const e of this.enemies) {
      if (e.dead) continue;
      const f = FOE[e.kind];
      e.t += dt; e.hit = Math.max(0, e.hit - dt * 7); e.atk = Math.max(0, e.atk - dt * 3); e.brittle -= dt; e.chill = Math.max(0, e.chill - dt * 0.25);
      if (e.burnT > 0) { e.burnT -= dt; this.hurt(e, e.burn * dt, 'burn'); e.hit = Math.max(e.hit, 0); if (e.dead) continue; }
      if (e.slowT > 0) e.slowT -= dt; else e.slow = 0;
      e.x += e.vx * dt; e.z += e.vz * dt; const dr = Math.exp(-6 * dt); e.vx *= dr; e.vz *= dr;
      if (f.fixed) { this.stepFixed(e, dt); continue; }
      if (e.stun > 0) { e.stun -= dt; continue; }
      let sp = e.speed * (1 - e.slow);
      if (e.shield) { sp *= 1.3; e.hp = Math.min(e.max, e.hp + e.max * 0.03 * dt); }
      if (e.kind === 'nightwyrm') { this.stepWyrm(e, dt, sp); continue; }
      if (e.kind === 'queen') { this.stepQueen(e, dt, sp); continue; }
      if (e.kind === 'kraken') { this.stepKraken(e, dt); continue; }
      if (e.kind === 'tripod') { this.stepTripod(e, dt, sp); continue; }
      e.cd -= dt;
      if (e.kind === 'crab') { if (!e.n && e.hp < e.max * 0.55) { e.n = 1; e.guard = 2.6; this.events.push({ t: 'shell', x: e.x, z: e.z }); } if (e.guard > 0) { e.guard -= dt; continue; } }
      if (e.kind === 'ram') { e.run = e.slow > 0.05 ? Math.max(0, e.run - dt * 2) : Math.min(1.7, e.run + dt * 0.32); sp *= 1 + e.run; }
      if (e.kind === 'blinker') {
        e.run -= dt;
        if (e.jump) { e.jump = false; e.run = 3; const f0 = this.field.keep, a = this.next(e.cur, f0), b = a && !a.b ? this.next(a.k, f0) : null, to = b && !b.b ? b : a && !a.b ? a : null; if (to) { this.events.push({ t: 'blink', x: e.x, z: e.z, X: to.x + e.ox, Z: to.z + e.oz }); e.x = to.x + e.ox; e.z = to.z + e.oz; e.cur = to.k; } }
      }
      if (e.kind === 'worm') {
        if (e.buried || (e.tb && !e.tb.dead)) {
          if (!e.tb || e.tb.dead) { let b0: Building = this.keep, bd = 1e9; for (const b of this.buildings) if (!b.dead && b.kind !== 'wall') { const D = Math.hypot(b.tile.x - e.x, b.tile.z - e.z); if (D < bd) { bd = D; b0 = b; } } e.tb = b0; }
          const b = e.tb, dx = b.tile.x - e.x, dz = b.tile.z - e.z, D = Math.hypot(dx, dz) || 1, stop = b.kind === 'keep' ? 2.3 : 1.7;
          e.heading = turn(e.heading, Math.atan2(dx, dz), dt * 6);
          if (D > stop) { e.x += dx / D * sp * dt; e.z += dz / D * sp * dt; }
          else if (e.buried) { e.buried = false; e.stun = 0.35; let c = b.tile, cd = 1e9; for (const n of this.neighbours(b.tile)) { const q = Math.hypot(n.x - e.x, n.z - e.z); if (n.owned && this.field.keep.has(n.k) && q < cd) { cd = q; c = n; } } e.cur = c.k; this.events.push({ t: 'surface', x: e.x, z: e.z }); }
          else if (e.cd <= 0) { e.cd = 1; e.atk = 1; this.strike(b, e.dmg, e); }
          continue;
        }
      }
      if (e.kind === 'herald') {
        e.phase -= dt;
        if (e.phase <= 0) { e.phase = 0.5; for (const o of this.enemies) if (o !== e && o.kind !== 'herald' && !FOE[o.kind].fixed) { const n = Math.hypot(o.x - e.x, o.z - e.z) < 4.5; if (n) { o.shield = true; o.t += 0; (o as any).sh = 0.8; } } }
      }
      if (e.shield) { (e as any).sh -= dt; if ((e as any).sh <= 0) e.shield = false; }
      if (f.ranged) {
        // spit at the dragon if it is close, otherwise at whatever building is in reach
        if (e.cd <= 0) {
          const D = Math.hypot(d.x - e.x, d.z - e.z);
          if (d.down <= 0 && D < f.ranged) { e.cd = 2.6; e.atk = 1; this.orb(e.x, e.z, Math.atan2(d.x + d.vx * 0.25 - e.x, d.z + d.vz * 0.25 - e.z), 7.5, e.dmg, 0.45); }
          else { const b = this.nearBuilding(e.x, e.z, f.ranged); if (b) { e.cd = 2.6; e.atk = 1; this.shoot('spit', e.x, e.z, 1, b.tile.x, b.tile.z, 0.7, e.dmg, 0, b); } else e.cd = 0.3; }
        }
        const b = this.nearBuilding(e.x, e.z, f.ranged * 0.75);
        if (b) { e.heading = turn(e.heading, Math.atan2(b.tile.x - e.x, b.tile.z - e.z), dt * 6); continue; }
      }
      if (e.fly) {
        if (e.kind === 'jelly') {
          if (!e.tb || e.tb.dead) { e.tb = null; let bd = 1e9; for (const b of this.buildings) if (!b.dead && b.kind !== 'keep' && b.kind !== 'wall' && BUILD[b.kind].role === 'defence') { const D = Math.hypot(b.tile.x - e.x, b.tile.z - e.z); if (D < bd) { bd = D; e.tb = b; } } }
          if (e.tb) {
            const b = e.tb, dx = b.tile.x + e.ox * 0.7 - e.x, dz = b.tile.z + e.oz * 0.7 - e.z, D = Math.hypot(dx, dz);
            e.heading = turn(e.heading, Math.atan2(dx, dz), dt * 4); if (D > 0.4) { e.x += dx / D * sp * dt; e.z += dz / D * sp * dt; }
            if (D < 1 && e.cd <= 0) { e.cd = 3.2; e.atk = 1; b.off = Math.max(b.off, 2.2); this.strike(b, e.dmg, e); this.events.push({ t: 'zap', x: b.tile.x, z: b.tile.z, b }); }
            continue;
          }
        }
        const hunt = e.kind === 'moth' && d.down <= 0;
        const dx = (hunt ? d.x : K.x) + e.ox * (hunt ? 0.5 : 1.4) - e.x, dz = (hunt ? d.z : K.z) + e.oz * (hunt ? 0.5 : 1.4) - e.z, D = Math.hypot(dx, dz), dd = Math.hypot(d.x - e.x, d.z - e.z);
        if (dd < 1.4 && d.down <= 0) { if (e.cd <= 0) { e.cd = 0.9; e.atk = 1; this.hurtDragon(e.dmg * 0.8); } }
        if (D > 1.6 || hunt) { const w = Math.sin(e.t * 2.2) * 0.5, a = Math.atan2(dx, dz) + w; e.heading = turn(e.heading, a, dt * 5); e.x += Math.sin(a) * sp * dt; e.z += Math.cos(a) * sp * dt; }
        else if (e.cd <= 0) { e.cd = 1; e.atk = 1; this.strike(this.keep, e.dmg, e); }
        continue;
      }
      // soldiers in the way
      if (!f.boss) {
        let s: Soldier | null = null, sd = e.r + 0.75;
        for (const o of this.soldiers) { if (o.dead) continue; const D = Math.hypot(o.x - e.x, o.z - e.z); if (D < sd) { sd = D; s = o; } }
        if (s) { e.heading = turn(e.heading, Math.atan2(s.x - e.x, s.z - e.z), dt * 10); if (e.cd <= 0) { e.cd = 1; e.atk = 1; this.hurtSoldier(s, e.dmg); } continue; }
      }
      const t = this.tileAt(e.x, e.z);
      if (t && t.owned && this.field.keep.has(t.k)) e.cur = t.k;
      let field = f.target ? this.field[f.target] : this.field.keep;
      if (!field.has(e.cur)) field = this.field.keep;
      const nx = this.next(e.cur, field);
      let goal = nx ?? this.keep.tile;
      if (!nx && field !== this.field.keep) goal = this.tiles.get(e.cur)!;
      const b = goal.b && !goal.b.dead ? goal.b : null;
      const sx = b ? goal.x : goal.x + e.ox, sz = b ? goal.z : goal.z + e.oz;
      const dx = sx - e.x, dz = sz - e.z, D = Math.hypot(dx, dz);
      e.heading = turn(e.heading, Math.atan2(dx, dz), dt * 6);
      if (e.kind === 'colossus' || e.kind === 'giant') {
        e.phase += dt; const ice = e.kind === 'giant', rr = ice ? 5 : 4.4;
        if (e.phase > 5.5 && (this.nearBuilding(e.x, e.z, 5) || Math.hypot(d.x - e.x, d.z - e.z) < 4.5)) { e.phase = 0; e.atk = 1.5; e.stun = 1.5; this.ring(e.x, e.z, rr, 1.2, e.dmg, ice ? 'frost' : 'slam'); continue; }
      }
      const stop = b ? (b.kind === 'keep' ? 2.0 : 1.55) + e.r * 0.6 : 0;
      if (b && D < stop) {
        if (e.cd <= 0) { e.cd = f.boss ? 1.6 : 1; e.atk = 1; this.strike(b, e.dmg * (f.boss ? 0.4 : 1) * (1 + e.run * 1.6), e); if (e.run > 0.8) this.events.push({ t: 'ramhit', x: e.x, z: e.z }); if (e.kind === 'ram') e.run = 0; }
        // shuffle sideways so a crowd wraps round its target
        const w = Math.sin(e.id * 7.3 + e.t * 0.4) * 0.35; e.x += Math.cos(e.heading) * w * dt; e.z -= Math.sin(e.heading) * w * dt;
        continue;
      }
      const cur = this.tiles.get(e.cur)!; if (cur.terrain === 'forest') sp *= 0.65;
      if (D > 0.05) { e.x += dx / D * sp * dt; e.z += dz / D * sp * dt; }
    }
  }
  private nearBuilding(x: number, z: number, r: number): Building | null {
    let b: Building | null = null, bd = r;
    for (const o of this.buildings) { if (o.dead) continue; const D = Math.hypot(o.tile.x - x, o.tile.z - z) - (o.kind === 'keep' ? 1.2 : 0.8); if (D < bd) { bd = D; b = o; } }
    return b;
  }
  private orb(x: number, z: number, a: number, v: number, dmg: number, r: number) {
    this.shots.push({ id: this.nid++, kind: 'orb', x, z, y: 2.2, sx: x, sz: z, sy: 2.2, tx: 0, tz: 0, t: 0, dur: 4.5, dmg, radius: 0, target: null, vx: Math.sin(a) * v, vz: Math.cos(a) * v, r, spec: '', dead: false });
  }
  private stepWyrm(e: Enemy, dt: number, sp: number) {
    const d = this.dragon; e.cd -= dt; e.phase += dt;
    // circle the dragon at breath range; every so often turn on the keep instead
    const onKeep = d.down > 0 || (e.phase % 16) > 11, tx = onKeep ? 0 : d.x, tz = onKeep ? 0 : d.z;
    const dx = tx - e.x, dz = tz - e.z, D = Math.hypot(dx, dz) || 1, want = onKeep ? 4 : 5;
    const a = Math.atan2(dx, dz), side = a + (D < want + 1.5 ? 1.45 : 0.25) * (Math.sin(e.id) > 0 ? 1 : -1);
    e.heading = turn(e.heading, side, dt * 2.6);
    e.x += Math.sin(e.heading) * sp * dt; e.z += Math.cos(e.heading) * sp * dt;
    if (e.cd <= 0 && D < 10) {
      e.cd = 2.5; e.atk = 1;
      if (onKeep) { this.shoot('spit', e.x, e.z, 2.6, 0, 0, 0.6, e.dmg * 2, 0, this.keep); }
      else for (let i = -2; i <= 2; i++) this.orb(e.x, e.z, a + i * 0.24, 7, e.dmg, 0.5);
      this.events.push({ t: 'wyrmspit', x: e.x, z: e.z });
    }
  }
  private ring(x: number, z: number, r: number, dur: number, dmg: number, kind: Ring['kind']) { this.rings.push({ x, z, r, t: 0, dur, dmg, kind }); this.events.push({ t: 'windup', x, z, r, dur, kind }); }
  /** She circles the castle, looses her brood, and scatters dust. */
  private stepQueen(e: Enemy, dt: number, sp: number) {
    const d = this.dragon; e.cd -= dt; e.phase -= dt;
    const L = Math.hypot(e.x, e.z), a = Math.atan2(e.x, e.z) + 0.6, R = 9 + Math.sin(e.t * 0.3) * 4;
    e.heading = turn(e.heading, Math.atan2(Math.sin(a) * R - e.x, Math.cos(a) * R - e.z), dt * 2.2);
    e.x += Math.sin(e.heading) * sp * dt; e.z += Math.cos(e.heading) * sp * dt; void L;
    if (e.phase <= 0) { e.phase = 6.5; if (this.enemies.length < 130) for (let i = 0; i < 5; i++) this.spawn('moth', e.x + this.rAi() * 2 - 1, e.z + this.rAi() * 2 - 1); }
    if (e.cd <= 0) { e.cd = 2.9; e.atk = 1; const o = this.rAi() * TAU, D = Math.hypot(d.x - e.x, d.z - e.z); if (D < 15) for (let i = 0; i < 9; i++) this.orb(e.x, e.z, o + i * TAU / 9, 5.4, e.dmg, 0.5); else this.shoot('spit', e.x, e.z, 2.6, 0, 0, 0.8, e.dmg * 1.6, 0, this.keep); this.events.push({ t: 'wyrmspit', x: e.x, z: e.z }); }
  }
  /** It rises beside the land, strikes with arms and spit, then sinks and moves. */
  private stepKraken(e: Enemy, dt: number) {
    const d = this.dragon; e.phase -= dt;
    if (e.buried) {
      if (e.phase > 0) return;
      const a = this.rAi() * TAU; let best: Tile | null = null, bs = -1e9;
      for (const t of this.tiles.values()) if (t.owned && dist(t.q, t.r) <= RADIUS) { const s = t.x * Math.cos(a) + t.z * Math.sin(a); if (s > bs) { bs = s; best = t; } }
      if (best) { e.x = best.x + Math.cos(a) * SPACING * 1.25; e.z = best.z + Math.sin(a) * SPACING * 1.25; }
      e.buried = false; e.phase = 11; e.cd = 1.2; e.n = 0; this.events.push({ t: 'surface', x: e.x, z: e.z, big: true }); return;
    }
    const D = Math.hypot(d.x - e.x, d.z - e.z); e.heading = turn(e.heading, D < 15 ? Math.atan2(d.x - e.x, d.z - e.z) : Math.atan2(-e.x, -e.z), dt * 3); e.cd -= dt;
    if (e.phase <= 0) { e.buried = true; e.phase = 2.6; this.events.push({ t: 'dive2', x: e.x, z: e.z }); return; }
    if (e.cd > 0) return;
    e.cd = 1.9; e.atk = 1; const k = e.n++ % 3;
    if (k === 1 && D < 15) { const a = Math.atan2(d.x - e.x, d.z - e.z); for (let i = -2; i <= 2; i++) this.orb(e.x, e.z, a + i * 0.22, 6.5, e.dmg * 0.6, 0.5); }
    else { const near = this.buildings.filter(b => !b.dead).sort((p, q) => Math.hypot(p.tile.x - e.x, p.tile.z - e.z) - Math.hypot(q.tile.x - e.x, q.tile.z - e.z)).slice(0, 3); if (k === 0) { if (near[0]) this.ring(near[0].tile.x, near[0].tile.z, 2.6, 1.3, e.dmg * 1.8, 'tentacle'); if (D < 9) this.ring(d.x, d.z, 2.6, 1.1, e.dmg * 1.8, 'tentacle'); } else for (const b of near) this.shoot('spit', e.x, e.z, 2.5, b.tile.x, b.tile.z, 0.9, e.dmg, 0, b); }
    this.events.push({ t: 'wyrmspit', x: e.x, z: e.z });
  }
  /** Walks straight over water, rock and walls, and draws a burning line across the land. */
  private stepTripod(e: Enemy, dt: number, sp: number) {
    const d = this.dragon, D = Math.hypot(e.x, e.z) || 1; e.phase += dt;
    if (e.phase > 1.4) { e.heading = turn(e.heading, Math.atan2(-e.x, -e.z), dt * 2); if (D > 6.5) { e.x -= e.x / D * sp * dt; e.z -= e.z / D * sp * dt; } }
    if (e.phase < 4.6) return;
    e.phase = 0; e.atk = 1.5;
    const dd = Math.hypot(d.x - e.x, d.z - e.z), b = this.nearBuilding(e.x, e.z, 14), onD = d.down <= 0 && dd < 11 && (e.n++ % 2 === 0 || !b);
    const tx = onD ? d.x : b ? b.tile.x : 0, tz = onD ? d.z : b ? b.tile.z : 0, L = Math.hypot(tx - e.x, tz - e.z) || 1, ux = (tx - e.x) / L, uz = (tz - e.z) / L; e.heading = Math.atan2(ux, uz);
    for (let i = 0, s = 2.2; s < L + 4; s += 2.3, i++) this.ring(e.x + ux * s, e.z + uz * s, 1.75, 0.95 + i * 0.1, e.dmg, 'beam');
    this.events.push({ t: 'stare', x: e.x, z: e.z, X: tx, Z: tz });
  }
  /** The falling-stars twist: rock from the sky, for friend and foe. */
  private stepRocks(dt: number) {
    this.rockCd -= dt; if (this.rockCd > 0) return; this.rockCd = 2.4 + this.rAi() * 2.4;
    const own = [...this.tiles.values()].filter(t => t.owned && t.b?.kind !== 'keep' && dist(t.q, t.r) <= RADIUS), t = own[Math.floor(this.rAi() * own.length)];
    if (t) this.shoot('meteor', t.x - 5, t.z - 7, 17, t.x, t.z, 1.5, 30 * this.hpScale, 2.6, t.b, 'rock');
  }
  /** Everything that fights beside your breath: the rider, the hatchlings, and the powers of Fate. */
  private stepPowers(dt: number) {
    const d = this.dragon, m = this.mods, w = this.opts.weapon;
    d.riderCd -= dt;
    if (d.riderCd <= 0) {
      const R = w === 'star' ? 10 : 9, t = this.nearest(d.x, d.z, R), P = TUNE.rider * m.rider;
      if (!t) d.riderCd = 0.2;
      else {
        d.riderAim = Math.atan2(t.x - d.x, t.z - d.z); d.riderAtk = 1; const n = w === 'triple' ? 3 : w === 'star' ? 6 : 1;
        if (w === 'spear') {
          d.riderCd = 1.15; const sx = Math.sin(d.riderAim), sz = Math.cos(d.riderAim), L = 10;
          for (const e of this.enemies) { if (this.hid(e)) continue; const dx = e.x - d.x, dz = e.z - d.z, f = dx * sx + dz * sz; if (f > -0.5 && f < L && Math.abs(dx * sz - dz * sx) < 0.6 + e.r) this.hurt(e, P, 'dragon', sx * 1.5, sz * 1.5); }
          this.events.push({ t: 'spear', x: d.x, z: d.z, X: d.x + sx * L, Z: d.z + sz * L });
        } else if (w === 'storm') { d.riderCd = 1.3; this.chain(t, 5, P * 1.05, 'dragon', d.x, d.z, 4); }
        else if (w === 'hammer') { d.riderCd = 1.55; this.shoot('hammer', d.x, d.z, 3.4, t.x, t.z, 0.42, P * 1.7, 2.7); }
        else {
          d.riderCd = w === 'bow' ? 0.72 : w === 'triple' ? 0.95 : 0.85;
          const all = n === 1 ? [t] : this.enemies.filter(e => !this.hid(e) && Math.hypot(e.x - d.x, e.z - d.z) < R + e.r).sort((a, b) => Math.hypot(a.x - d.x, a.z - d.z) - Math.hypot(b.x - d.x, b.z - d.z)).slice(0, n);
          for (const e of all) this.shoot('arrow', d.x, d.z, 3.6, e.x, e.z, 0.08 + Math.hypot(e.x - d.x, e.z - d.z) / 30, P * (n === 1 ? 1 : 0.78), 0, e, 'rider');
        }
        this.events.push({ t: 'rider', w });
      }
    }
    const nt = this.has('trail');
    if (nt && d.dash <= 0 && Math.hypot(d.vx, d.vz) > 3) { d.trail -= dt; if (d.trail <= 0) { d.trail = 0.2; this.fires.push({ x: d.x, z: d.z, r: 0.95 + 0.2 * nt, t: 1.3 + 0.4 * nt, dps: (5 + 5 * nt) * m.breath, id: this.nid++ }); } }
    const nn = this.has('nova');
    if (nn) { d.novaCd -= dt; const R = 4.2 + 0.6 * nn; if (d.novaCd <= 0) { if (this.nearest(d.x, d.z, R)) { d.novaCd = 5.4 - nn * 0.8; this.blast(d.x, d.z, R, (12 + 14 * nn) * m.breath, 'dragon', 9, false, this.has('winter') ? 1.1 : 0); this.events.push({ t: 'nova', x: d.x, z: d.z, r: R }); } else d.novaCd = 0.2; } }
    const nv = this.has('vortex');
    if (nv) {
      const v = this.vortex, eye = this.has('horizon'), R = (3 + 0.3 * nv) * (eye ? 1.7 : 1); v.t -= dt;
      if (v.t <= 0) { v.on = !v.on || !!eye; v.t = v.on ? 7 : 5; if (v.on && !eye) { v.x = d.x; v.z = d.z; } }
      if (v.on) {
        const t = this.nearest(v.x, v.z, 16); if (t) { const dx = t.x - v.x, dz = t.z - v.z, D = Math.hypot(dx, dz) || 1, q = Math.min(D, 3.6 * dt); v.x += dx / D * q; v.z += dz / D * q; }
        for (const e of this.enemies) { if (this.hid(e) || FOE[e.kind].fixed) continue; const dx = v.x - e.x, dz = v.z - e.z, D = Math.hypot(dx, dz); if (D > R + e.r) continue; this.hurt(e, (13 + 9 * nv) * m.breath * dt, 'dragon', D > 0.6 ? dx / D * dt * 26 : 0, D > 0.6 ? dz / D * dt * 26 : 0); if (!e.dead) this.ignite(e, 5 * m.breath, 1); }
      }
    }
    const up = this.has('flight');
    this.pets.forEach((p, i) => {
      const t = this.nearest(p.x, p.z, 8), a = d.heading + 2.2 + i * 1.9, hx = d.x + Math.sin(a) * 2.6, hz = d.z + Math.cos(a) * 2.6;
      const gx = t && Math.hypot(t.x - d.x, t.z - d.z) < 10 ? t.x - Math.sin(p.heading) * 2 : hx, gz = t && Math.hypot(t.x - d.x, t.z - d.z) < 10 ? t.z - Math.cos(p.heading) * 2 : hz, dx = gx - p.x, dz = gz - p.z, D = Math.hypot(dx, dz);
      const v = Math.min(D * 3, 11 * m.speed) * dt; if (D > 0.05) { p.x += dx / D * v; p.z += dz / D * v; }
      p.heading = turn(p.heading, t ? Math.atan2(t.x - p.x, t.z - p.z) : d.heading, dt * 7); p.cd -= dt; p.atk = Math.max(0, p.atk - dt * 3);
      if (t && p.cd <= 0 && Math.hypot(t.x - p.x, t.z - p.z) < 4.5 + t.r) { p.cd = 0.55; p.atk = 1; this.events.push({ t: 'spitfire', x: p.x, z: p.z, X: t.x, Z: t.z, Y: t.y }); this.blast(t.x, t.z, 1.1, 10 * m.breath * (up ? 2 : 1), 'dragon', 1); if (!t.dead) this.ignite(t, 4 * m.breath, 1.5); }
    });
  }
  private stepFixed(e: Enemy, dt: number) {
    const d = this.dragon; e.cd -= dt;
    const D = Math.hypot(d.x - e.x, d.z - e.z);
    if (e.kind === 'spire' && e.cd <= 0) {
      if (d.down <= 0 && D < 10) { e.cd = 2.4; e.atk = 1; this.orb(e.x, e.z, Math.atan2(d.x - e.x, d.z - e.z), 7, e.dmg, 0.45); }
      else { let s: Soldier | null = null, sd = 7; for (const o of this.soldiers) { const q = Math.hypot(o.x - e.x, o.z - e.z); if (q < sd) { sd = q; s = o; } } if (s) { e.cd = 1.8; e.atk = 1; this.orb(e.x, e.z, Math.atan2(s.x - e.x, s.z - e.z), 9, e.dmg, 0.5); } }
    }
    if (e.kind === 'heart' && this.heartOpen) {
      e.phase += dt;
      const rage = e.hp < e.max * 0.5;
      if (e.cd <= 0 && D < 16) {
        const p = Math.floor(e.phase / 7) % 3; e.atk = 1;
        if (p === 0) { e.cd = rage ? 1.35 : 1.7; const n = rage ? 16 : 12, o = this.rAi(); for (let i = 0; i < n; i++) this.orb(e.x, e.z, o + i * TAU / n, 5.2, e.dmg, 0.5); }
        else if (p === 1) { e.cd = rage ? 0.14 : 0.19; this.orb(e.x, e.z, e.phase * 2.3, 6, e.dmg, 0.5); this.orb(e.x, e.z, e.phase * 2.3 + Math.PI, 6, e.dmg, 0.5); }
        else { e.cd = 1.5; const a = Math.atan2(d.x - e.x, d.z - e.z); for (let i = -3; i <= 3; i++) this.orb(e.x, e.z, a + i * 0.17, 7.5, e.dmg, 0.5); }
        this.events.push({ t: 'heartfire', x: e.x, z: e.z });
      }
    }
  }

  private shoot(kind: Shot['kind'], x: number, z: number, y: number, tx: number, tz: number, dur: number, dmg: number, radius: number, target: any = null, spec = '') {
    this.shots.push({ id: this.nid++, kind, x, z, y, sx: x, sz: z, sy: y, tx, tz, t: 0, dur, dmg, radius, target, vx: 0, vz: 0, r: 0, spec, dead: false });
  }
  /** "First": the foe closest to the keep by road, so towers stop leaks. */
  private aimFor(x: number, z: number, range: number, air: boolean, skip?: Set<Enemy>): Enemy | null {
    let b: Enemy | null = null, bs = 1e9;
    for (const e of this.enemies) {
      if (this.hid(e) || (e.fly && !air) || skip?.has(e)) continue;
      if (Math.hypot(e.x - x, e.z - z) - e.r * 0.5 > range) continue;
      const s = e.fly ? Math.hypot(e.x, e.z) / SPACING : (this.field.keep.get(e.cur) ?? 50) + Math.hypot(e.x, e.z) * 0.02;
      if (s < bs) { bs = s; b = e; }
    }
    return b;
  }
  private stepTowers(dt: number) {
    const mend = this.has('stone'), d = this.dragon, ban = this.has('banner');
    for (const b of this.buildings) {
      b.hit = Math.max(0, b.hit - dt * 5);
      if (b.dead) continue;
      if (b.off > 0) { b.off -= dt; b.tg = null; b.heat = 0; continue; }
      if (mend) b.hp = Math.min(b.max, b.hp + b.max * 0.004 * mend * dt * (b.kind === 'keep' ? 0.4 : 1));
      const near = ban && d.down <= 0 && Math.hypot(d.x - b.tile.x, d.z - b.tile.z) < 8 ? 1 + 0.35 * ban : 1;
      b.cd -= dt * b.haste * this.towerRate * near;
      if (b.cd > 0) continue;
      const x = b.tile.x, z = b.tile.z;
      if (b.kind === 'keep') {
        const seen = new Set<Enemy>(); b.cd = 0.8;
        for (let i = 0; i < (b.lvl >= 3 ? 2 : 1); i++) { const e = this.aimFor(x, z, (KEEP.range + b.lvl * 0.4) * b.rangeMul, true, seen); if (!e) { if (!i) b.cd = 0.15; break; } seen.add(e); this.shoot('arrow', x, z, 3.6 + b.lvl * 0.5, e.x, e.z, 0.1 + Math.hypot(e.x - x, e.z - z) / 26, KEEP.dmg[b.lvl - 1] * TUNE.tower * b.dmgMul, 0, e); }
        if (seen.size) this.events.push({ t: 'arrow', x, z });
        continue;
      }
      const def = BUILD[b.kind], L = b.lvl - 1;
      if (b.kind === 'shrine') {
        b.cd = 0.5; const k = [0.006, 0.01, 0.016][L] * b.magic;
        for (const n of this.neighbours(b.tile)) if (n.b && !n.b.dead) n.b.hp = Math.min(n.b.max, n.b.hp + n.b.max * k * (n.b.kind === 'keep' ? 0.35 : 1));
        if (d.down <= 0 && Math.hypot(d.x - x, d.z - z) < 6) d.hp = Math.min(d.max, d.hp + d.max * k * 2.4);
        continue;
      }
      if (!def.rate || !def.range) { b.cd = 1; continue; }
      const range = def.range[L] * b.rangeMul, dmg = def.dmg![L] * b.dmgMul * TUNE.tower;
      if (b.kind === 'lance') {
        b.cd = 0.1;
        if (!b.tg || this.hid(b.tg) || Math.hypot(b.tg.x - x, b.tg.z - z) - b.tg.r > range) { b.tg = this.aimFor(x, z, range, true); b.heat = 0; }
        if (!b.tg) { b.cd = 0.15; continue; }
        b.heat = Math.min(1, b.heat + 0.1 / 3); b.aim = Math.atan2(b.tg.x - x, b.tg.z - z);
        const hot = dmg * 0.1 * (1 + b.heat * (b.spec === 'zenith' ? 9 : 4)), seen = new Set([b.tg]), pts = [b.tg.x, b.tg.y, b.tg.z]; this.hurt(b.tg, hot, 'beam');
        if (b.spec === 'prism') for (let i = 0; i < 2; i++) { const o = this.aimFor(x, z, range, true, seen); if (!o) break; seen.add(o); pts.push(o.x, o.y, o.z); this.hurt(o, hot * 0.7, 'beam'); }
        this.events.push({ t: 'lance', x, z, b, pts });
        continue;
      }
      if (b.kind === 'archer') {
        const seen = new Set<Enemy>(), n = b.spec === 'volley' ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const e = this.aimFor(x, z, range, true, seen); if (!e) break;
          seen.add(e); if (!i) b.aim = Math.atan2(e.x - x, e.z - z);
          const crit = b.spec === 'longbow' && this.rAi() < 0.25;
          this.shoot('arrow', x, z, 2.6 + b.lvl * 0.3, e.x, e.z, 0.08 + Math.hypot(e.x - x, e.z - z) / 28, dmg * (crit ? 3 : 1), 0, e, crit ? 'crit' : '');
        }
        b.cd = seen.size ? 1 / def.rate[L] : 0.12;
        if (seen.size) this.events.push({ t: 'arrow', x, z });
      } else if (b.kind === 'bombard') {
        const e = this.aimFor(x, z, range, false);
        if (!e) { b.cd = 0.15; continue; }
        b.cd = 1 / def.rate[L];
        const T = 0.75, sp = e.stun > 0 ? 0 : e.speed * (1 - e.slow) * 0.8;
        const nx = this.next(e.cur, this.field.keep), hx2 = nx ? Math.atan2(nx.x - e.x, nx.z - e.z) : e.heading;
        const tx = e.x + Math.sin(hx2) * sp * T, tz = e.z + Math.cos(hx2) * sp * T;
        b.aim = Math.atan2(tx - x, tz - z);
        this.shoot('bomb', x, z, 1.8, tx, tz, T, dmg, def.radius![L] * (1 + 0.2 * this.has('powder')) * (b.spec === 'mortar' ? 1.5 : 1), null, b.spec);
        this.events.push({ t: 'bombard', x, z, b });
      } else if (b.kind === 'frost') {
        let any = false;
        for (const e of this.enemies) if (!this.hid(e) && Math.hypot(e.x - x, e.z - z) < range + e.r) { any = true; break; }
        if (!any) { b.cd = 0.15; continue; }
        b.cd = 1 / def.rate[L];
        const sl = [0.32, 0.4, 0.48][L] + (b.spec === 'blizzard' ? 0.15 : 0);
        for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - x, e.z - z) < range + e.r) { this.slow(e, sl, 1.7); if (b.spec === 'shatter') e.brittle = 1.7; this.hurt(e, dmg, 'tower'); }
        this.events.push({ t: 'pulse', x, z, r: range });
      } else if (b.kind === 'storm') {
        const e = this.aimFor(x, z, range, true);
        if (!e) { b.cd = 0.15; continue; }
        b.cd = 1 / def.rate[L];
        this.chain(e, b.spec === 'smite' ? 1 : 2 + b.lvl + (b.spec === 'tempest' ? 4 : 0), dmg * (b.spec === 'smite' ? 4 : 1), 'tower', x, z, 4, 4.4);
      }
    }
  }
  private hurtSoldier(s: Soldier, dmg: number) {
    if (s.dead) return;
    s.hp -= dmg; s.hit = 1;
    if (s.hp <= 0) { s.dead = true; this.events.push({ t: 'sdie', x: s.x, z: s.z }); }
  }
  private stepSoldiers(dt: number) {
    const march = this.phase === 'assault';
    for (const s of this.soldiers) {
      if (s.dead) continue;
      s.cd -= dt; s.hit = Math.max(0, s.hit - dt * 6); s.atk = Math.max(0, s.atk - dt * 3); s.moving = false;
      if (s.spec === 'paladin') s.hp = Math.min(s.max, s.hp + s.max * 0.02 * dt);
      const see = s.ranged ? 6.5 : march ? 3.4 : 4.6;
      let e: Enemy | null = null, bd = 1e9;
      for (const o of this.enemies) {
        if (this.hid(o) || (o.fly && !s.ranged) || o.kind === 'kraken') continue;
        if (!march && Math.hypot(o.x - s.sx, o.z - s.sz) > 5.5) continue;
        const D = Math.hypot(o.x - s.x, o.z - s.z) - o.r; if (D < see && D < bd) { bd = D; e = o; }
      }
      let tx = s.sx, tz = s.sz, go = true;
      if (e) {
        const reach = s.ranged ? 6 : 0.55; tx = e.x; tz = e.z;
        s.heading = turn(s.heading, Math.atan2(e.x - s.x, e.z - s.z), dt * 10);
        if (bd < reach) {
          go = false;
          if (s.cd <= 0) { s.cd = 0.9; s.atk = 1; if (s.ranged) this.shoot('arrow', s.x, s.z, 1, e.x, e.z, 0.1 + bd / 24, s.dmg, 0, e); else { this.hurt(e, s.dmg, 'army'); this.events.push({ t: 'clash', x: s.x, z: s.z }); } }
        }
      } else if (march) {
        const t = this.tileAt(s.x, s.z), n = t && this.next(t.k, this.field.citadel);
        if (n) { const o = (s.id * 1.7) % TAU; tx = n.x + Math.cos(o) * 0.8; tz = n.z + Math.sin(o) * 0.8; } else go = false;
      }
      if (go) {
        const dx = tx - s.x, dz = tz - s.z, D = Math.hypot(dx, dz);
        if (D > 0.15) { const v = (march ? 2.5 : 2.8) * dt; s.x += dx / D * Math.min(v, D); s.z += dz / D * Math.min(v, D); s.heading = turn(s.heading, Math.atan2(dx, dz), dt * 8); s.moving = true; }
      }
      // keep the ranks from stacking
      for (const o of this.soldiers) if (o !== s) { const dx = s.x - o.x, dz = s.z - o.z, q = dx * dx + dz * dz; if (q < 0.4 && q > 1e-6) { const k = dt * 1.6 / Math.sqrt(q); s.x += dx * k; s.z += dz * k; } }
    }
  }
  private stepShots(dt: number) {
    const d = this.dragon;
    for (const s of this.shots) {
      if (s.dead) continue;
      s.t += dt;
      if (s.kind === 'orb') {
        s.x += s.vx * dt; s.z += s.vz * dt;
        if (s.t > s.dur) { s.dead = true; continue; }
        if (d.down <= 0 && Math.hypot(s.x - d.x, s.z - d.z) < s.r + 0.6) { if (d.dash > 0 || d.inv > 0) { continue; } s.dead = true; if (this.pk('bounce') && this.rAi() < this.pk('bounce')) { const e = this.nearest(d.x, d.z, 14); if (e) { this.events.push({ t: 'bolt', pts: [d.x, 3, d.z, e.x, e.y + 0.6, e.z], src: 'dragon' }); this.hurt(e, s.dmg * 4, 'dragon'); } continue; } this.hurtDragon(s.dmg); this.events.push({ t: 'orbhit', x: s.x, z: s.z }); continue; }
        if (s.t > 0.3) for (const o of this.soldiers) if (!o.dead && Math.hypot(s.x - o.x, s.z - o.z) < s.r + 0.3) { s.dead = true; this.hurtSoldier(o, s.dmg); this.events.push({ t: 'orbhit', x: s.x, z: s.z }); break; }
        continue;
      }
      const tg = s.target as any;
      if (s.kind === 'arrow' && tg && !tg.dead) { s.tx = tg.x; s.tz = tg.z; }
      const p = Math.min(1, s.t / s.dur);
      s.x = s.sx + (s.tx - s.sx) * p; s.z = s.sz + (s.tz - s.sz) * p;
      const ty = s.kind === 'arrow' && tg ? tg.y + 0.6 : 0.2;
      s.y = s.sy + (ty - s.sy) * p + (s.kind === 'bomb' ? 3.4 : s.kind === 'hammer' ? 2 : s.kind === 'spit' ? 1.6 : s.kind === 'arrow' ? 0.5 : 0) * 4 * p * (1 - p) * 0.5;
      if (p < 1) continue;
      s.dead = true;
      if (s.kind === 'arrow') { if (tg && !tg.dead) { this.hurt(tg, s.dmg, s.spec === 'rider' ? 'dragon' : 'tower', 0, 0); this.events.push({ t: 'ahit', x: s.x, z: s.z, y: s.y, crit: s.spec === 'crit' }); } }
      else if (s.kind === 'spit') { if (tg) this.strike(tg, s.dmg, null); this.events.push({ t: 'orbhit', x: s.x, z: s.z }); }
      else {
        this.events.push({ t: 'boom', x: s.x, z: s.z, r: s.radius, kind: s.kind });
        this.blast(s.x, s.z, s.radius, s.dmg, s.kind === 'bomb' || s.spec === 'rock' ? 'tower' : 'dragon', 2.2, s.kind === 'bomb', s.spec === 'mortar' ? 0.7 : s.kind === 'hammer' ? 0.6 : 0);
        if (s.spec === 'rock') { if (tg && !tg.dead) this.strike(tg, tg.max * 0.22, null); if (Math.hypot(d.x - s.x, d.z - s.z) < 2.2) this.hurtDragon(16); }
        if (s.spec === 'napalm') this.fires.push({ x: s.x, z: s.z, r: s.radius * 0.8, t: 3, dps: s.dmg * 0.22, id: this.nid++ });
        if (s.kind === 'meteor' && s.spec !== 'rock') this.fires.push({ x: s.x, z: s.z, r: s.radius * 0.7, t: 2, dps: 9 * this.mods.breath, id: this.nid++ });
      }
    }
  }
  private stepLoot(dt: number) {
    const d = this.dragon, R = 3.3 * this.mods.magnet, clear = this.phase === 'night' && !this.enemies.length;
    for (const p of this.pickups) {
      p.t += dt;
      const dx = d.x - p.x, dz = d.z - p.z, D = Math.hypot(dx, dz);
      // everything drifts home in the end; nothing good is ever lost
      if (p.t > 0.35 && (D < R || clear || p.t > 9) && d.down <= 0) p.pull = Math.min(26, p.pull + dt * 45);
      if (p.pull > 0) { const v = p.pull * dt; if (D <= v + 0.5) { p.dead = true; this.collect(p); } else { p.x += dx / D * v; p.z += dz / D * v; } }
    }
  }
  private collect(p: Pickup) {
    if (p.kind === 'gold') { this.gold += p.v; this.stats.goldEarned += p.v; this.events.push({ t: 'coin' }); }
    else { this.addXp(p.v * this.mods.soul); this.events.push({ t: 'soul' }); }
  }
  private addXp(v: number) {
    const d = this.dragon; d.xp += v;
    while (d.xp >= d.need) { d.xp -= d.need; d.lvl++; d.need = Math.round(8 + d.lvl * 5.5 + Math.pow(d.lvl, 1.9) * 0.75); this.pendingLevels++; this.recalc(); d.hp = Math.min(d.max, d.hp + d.max * 0.3); this.events.push({ t: 'level', lvl: d.lvl }); }
  }

  // ---------------------------------------------------------------- boons

  offer(): Boon[] {
    const n = 3 + this.pk('four'), out: Boon[] = [], r = this.rBoon;
    const open = BOONS.filter(b => this.has(b.id) < b.max && b.not !== this.opts.breed && (!b.star || this.pk('b:' + b.id)) && (b.rar !== 'fusion' || b.needs!.every(([i, c]) => this.has(i) >= c)));
    const kinds = new Set(this.buildings.map(b => b.kind));
    const weight = (b: Boon) => {
      let w = b.rar === 'fusion' ? 60 : b.rar === 'epic' ? 3 + this.day * 0.5 : b.rar === 'rare' ? 7 + this.day * 0.3 : 13;
      if (b.rar === 'rare' || b.rar === 'epic') w *= 1 + this.pk('rare');
      if (b.star) w *= 1.35;
      if (this.has(b.id)) w *= 1.5;
      if (b.id === 'arcane' && !kinds.has('frost') && !kinds.has('storm') && !kinds.has('lance')) w = 0;
      if (b.id === 'powder' && !kinds.has('bombard')) w *= 0.25;
      if (b.id === 'oath' && !kinds.has('barracks')) w *= 0.2;
      return w;
    };
    const pool = open.slice();
    while (out.length < n && pool.length) {
      // the first two cards are always dragon powers, so every level-up changes how you fly
      const cand = out.length < 2 ? pool.filter(b => b.kind === 'dragon') : pool, use = cand.length ? cand : pool;
      let tot = use.reduce((s, b) => s + weight(b), 0), x = r() * tot, c = use[use.length - 1];
      for (const b of use) { x -= weight(b); if (x <= 0) { c = b; break; } }
      out.push(c); pool.splice(pool.indexOf(c), 1);
    }
    return shuffle(r, out);
  }
  take(id: string) {
    this.pendingLevels = Math.max(0, this.pendingLevels - 1);
    if (!BOON[id]) return;
    this.boons[id] = this.has(id) + 1;
    const old = this.dragon.max;
    this.recalc();
    if (id === 'scales') this.dragon.hp = Math.min(this.dragon.max, this.dragon.hp + this.dragon.max - old);
    if (id === 'twin') this.dragon.charges++;
    if (id === 'brood' && this.fighting()) this.pets.push({ x: this.dragon.x, z: this.dragon.z, heading: this.dragon.heading, cd: 0.5, atk: 0 });
    this.events.push({ t: 'boon', id });
  }

  // ---------------------------------------------------------------- endings

  private dawn() {
    for (const p of this.pickups) if (!p.dead) this.collect(p);
    this.pickups = []; this.shots = []; this.fires = []; this.rings = []; this.soldiers = [];
    if (this.lv.goal === 'hold' && this.day >= this.lv.nights) { this.stats.nights++; this.win(); return; }
    this.phase = 'day'; this.stats.nights++;
    const pay = this.buildings.filter(b => !b.dead).map(b => ({ b, g: this.income(b) })).filter(p => p.g > 0);
    const lost = this.buildings.filter(b => b.dead);
    const bonus = Math.round(8 + this.day * 4 + this.pk('dawn') + Math.min(25, this.gold * this.pk('interest')));
    for (const p of pay) this.gold += p.g;
    this.gold = Math.round(this.gold + bonus);
    this.stats.goldEarned += bonus + pay.reduce((s, p) => s + p.g, 0);
    for (const b of this.buildings) { if (b.kind === 'keep') { if (this.opts.dread < 7) b.hp = Math.min(b.max, b.hp + b.max * (0.25 + this.pk('mend'))); } else { b.dead = false; b.hp = b.max; } }
    const d = this.dragon; d.breathing = false; d.down = 0; d.hp = d.max; this.input.x = this.input.z = 0;
    const night = this.day; this.day++;
    this.recalc(); this.planNight();
    this.events.push({ t: 'dawn', night, pay, bonus, lost });
  }
  private lose() { if (this.phase === 'lost') return; this.phase = 'lost'; this.dragon.breathing = false; this.events.push({ t: 'lost' }); }
  private win() {
    this.phase = 'won'; if (this.lv.goal === 'siege') this.stats.bosses++; this.dragon.breathing = false;
    for (const e of this.enemies) if (!e.dead && e.kind !== 'heart') { e.dead = true; this.events.push({ t: 'die', x: e.x, z: e.z, y: e.y, kind: e.kind, burning: true, heading: 0 }); }
    this.shots = [];
    this.events.push({ t: 'won' });
  }
  embers() {
    const s = this.stats, win = this.phase === 'won', L = this.lv;
    const parts = {
      nights: s.nights * 6, kills: Math.floor(s.kills / 28), bosses: s.bosses * 15,
      win: win ? (L.goal === 'siege' ? 80 + Math.max(0, L.last - this.day) * 8 : 25) + L.idx * 3 : 0,
    };
    const m = (1 + this.pk('ember')) * (1 + 0.2 * this.opts.dread);
    return { ...parts, mult: m, total: Math.max(8, Math.round((parts.nights + parts.kills + parts.bosses + parts.win) * m)) };
  }
  /** What the rider learns from a run. */
  riderXp() { return Math.round((this.stats.nights * 9 + this.stats.kills / 40 + this.stats.bosses * 12 + (this.phase === 'won' ? 25 + this.lv.idx * 2 : 0)) * (1 + this.pk('rxp')) * (1 + 0.1 * this.opts.dread)); }

  /** 'ok' holds right now, 'no' can no longer be earned, 'open' is still to do. */
  medal(m: Medal): 'ok' | 'no' | 'open' {
    const s = this.stats, n = m.n ?? 0, y = (v: boolean) => (v ? 'ok' : 'open') as 'ok' | 'open';
    switch (m.kind) {
      case 'keep': return y(this.keep.hp >= this.keep.max * n);
      case 'nodown': return s.downs ? 'no' : 'ok';
      case 'nolost': return s.lost ? 'no' : 'ok';
      case 'few': return s.built > n ? 'no' : 'ok';
      case 'early': return this.day > n ? 'no' : 'ok';
      case 'noult': return s.ults ? 'no' : 'ok';
      case 'combo': return y(Math.max(s.combo, this.bestCombo) >= n);
      case 'rich': return y(this.gold >= n);
      case 'raise': return y(s.raised >= n);
      case 'without': return s.kinds[m.b!] ? 'no' : 'ok';
    }
  }

  // ---------------------------------------------------------------- saving (at dawn only)

  save() {
    return {
      v: 2, opts: this.opts, day: this.day, gold: this.gold, boons: this.boons, stats: this.stats, raised: this.raised, pend: this.pendingLevels,
      d: { lvl: this.dragon.lvl, xp: this.dragon.xp, need: this.dragon.need, fury: this.dragon.fury }, keep: this.keep.hp / this.keep.max,
      tiles: [...this.tiles.values()].filter(t => t.owned).map(t => [t.k, t.terrain]),
      b: this.buildings.map(b => [b.tile.k, b.kind, b.lvl, b.spec, b.spent, b.fresh ? 1 : 0]),
    };
  }
  static load(s: any): Game {
    // castles from the first version had bare stars and no level: they become 1-3
    const o = s.opts, opts: RunOpts = s.v >= 2 ? o : { seed: o.seed, level: '1-3', perks: starPerks(migrateStars(o.stars || {})), breed: o.breed, dread: o.dread, weapon: 'bow' };
    const g = new Game(opts);
    for (const t of g.tiles.values()) { t.owned = false; t.b = null; }
    for (const [k, terrain] of s.tiles) { const t = g.tiles.get(k); if (t) { t.owned = true; t.terrain = terrain; } }
    g.buildings = [];
    for (const [k, kind, lvl, spec, spent, fresh] of s.b) {
      const t = g.tiles.get(k); if (!t) continue;
      const b = g.mk(t, kind); b.lvl = lvl; b.spec = spec; b.spent = spent; b.fresh = !!fresh; t.b = b; g.buildings.push(b);
      if (kind === 'keep') g.keep = b;
    }
    Object.assign(g, { day: s.day, gold: s.gold, boons: s.boons, stats: { ...noStats(), ...s.stats }, raised: s.raised, pendingLevels: s.pend, events: [] });
    Object.assign(g.dragon, s.d);
    g.recalc();
    for (const b of g.buildings) b.hp = b.max;
    g.keep.hp = s.keep * g.keep.max; g.dragon.hp = g.dragon.max;
    // ruins already opened stay opened: their terrain was saved as meadow
    g.planNight();
    return g;
  }
}
export { unkey, HEX };

export const medalLine = (m: Medal) => {
  const n = m.n ?? 0;
  switch (m.kind) {
    case 'keep': return `Win with the keep above ${Math.round(n * 100)}% health`;
    case 'nodown': return 'Win without your dragon falling';
    case 'nolost': return 'Win without losing a building';
    case 'few': return `Win with ${n} buildings or fewer`;
    case 'early': return `Win by day ${n}`;
    case 'noult': return 'Win without using Inferno';
    case 'combo': return `Slay ${n} foes in a row, then win`;
    case 'rich': return `Win with ${n} gold in hand`;
    case 'raise': return `Raise ${n} pieces of land, then win`;
    case 'without': return `Win without ${m.b === 'archer' ? 'an ' : 'a '}${BUILD[m.b as BKind].name}`;
  }
};

/**
 * The rules of Wyrmlight. No rendering, no DOM: the view reads this state and drains `events`.
 * The same class runs headless in scripts/balance.ts.
 */
import { BKINDS, BOON, BOONS, BUILD, FOE, KEEP, TERRAIN, TUNE } from './defs.ts';
import type { BKind, Boon, Breed, EKind, Terrain } from './defs.ts';
import { DIRS, HEX, SPACING, dist, hexAt, hx, hz, key, unkey } from './hex.ts';
import { mix, pick, rng, shuffle } from './rng.ts';
import type { Rng } from './rng.ts';

export const RADIUS = 6;
export const ASSAULT_DAY = 6;
export const SIEGE_LIMIT = 180;
export const LAST_DAY = 12;
export const CITADEL: [number, number] = [6, -12];

export interface Tile { q: number; r: number; k: number; x: number; z: number; terrain: Terrain; owned: boolean; b: Building | null; v: number }
export interface Building {
  id: number; kind: BKind | 'keep'; lvl: number; spec: string; tile: Tile; hp: number; max: number; cd: number; dead: boolean;
  spent: number; fresh: boolean; aim: number; hit: number; haste: number; magic: number; dmgMul: number; rangeMul: number;
}
export interface Enemy {
  id: number; kind: EKind; x: number; z: number; y: number; hp: number; max: number; speed: number; dmg: number; heading: number;
  ox: number; oz: number; cur: number; cd: number; slow: number; slowT: number; stun: number; burn: number; burnT: number; chill: number;
  brittle: number; hit: number; shield: boolean; dead: boolean; atk: number; t: number; phase: number; r: number; fly: boolean; vx: number; vz: number;
}
export interface Soldier { id: number; home: Building | null; x: number; z: number; hp: number; max: number; dmg: number; ranged: boolean; cd: number; heading: number; dead: boolean; hit: number; atk: number; moving: boolean; spec: string; sx: number; sz: number }
export interface Shot { id: number; kind: 'arrow' | 'bomb' | 'spit' | 'orb' | 'meteor'; x: number; z: number; y: number; sx: number; sz: number; sy: number; tx: number; tz: number; t: number; dur: number; dmg: number; radius: number; target: Enemy | null; vx: number; vz: number; r: number; spec: string; dead: boolean }
export interface Pickup { id: number; kind: 'soul' | 'gold'; x: number; z: number; v: number; t: number; pull: number; dead: boolean }
export interface Fire { x: number; z: number; r: number; t: number; dps: number; id: number }
export interface Ring { x: number; z: number; r: number; t: number; dur: number; dmg: number; kind: 'slam' }
export interface Group { type: EKind; count: number; rift: number; at: number; gap: number; sent: number }
export interface Rift { angle: number; tile: Tile; path: Tile[] }
export interface Mods {
  breath: number; reach: number; maw: number; speed: number; dhp: number; dtake: number; magnet: number; soul: number; ult: number; dives: number; diveCd: number;
}
export interface Dragon {
  x: number; z: number; vx: number; vz: number; heading: number; aim: number; hp: number; max: number; down: number; inv: number; hurtT: number;
  breathing: boolean; bx: number; bz: number; tick: number; dash: number; dashX: number; dashZ: number; dashCd: number; charges: number; fury: number;
  lvl: number; xp: number; need: number; orbit: number; boltCd: number; meteorCd: number; phoenix: boolean; hit: number; trail: number;
}
export type Ev = { t: string; x?: number; z?: number; [k: string]: any };
export interface RunOpts { seed: number; stars: Record<string, boolean>; breed: Breed; dread: number }
export interface Stats { kills: number; bosses: number; nights: number; built: number; raised: number; goldEarned: number; time: number; byDragon: number }

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const angDiff = (a: number, b: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const turn = (a: number, b: number, m: number) => a + clamp(angDiff(a, b), -m, m);

export class Game {
  opts: RunOpts;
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
  stats: Stats = { kills: 0, bosses: 0, nights: 0, built: 0, raised: 0, goldEarned: 0, time: 0, byDragon: 0 };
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
    this.opts = opts;
    this.rAi = rng(mix(opts.seed, 1));
    this.rBoon = rng(mix(opts.seed, 2));
    this.genWorld();
    const s = opts.stars;
    this.gold = TUNE.startGold + (s.gold1 ? 20 : 0) + (s.gold2 ? 30 : 0) - (opts.dread >= 4 ? 25 : 0);
    this.dragon = {
      x: 0, z: 1, vx: 0, vz: 0, heading: 0, aim: 0, hp: 100, max: 100, down: 0, inv: 0, hurtT: 9, breathing: false, bx: 0, bz: 0, tick: 0,
      dash: 0, dashX: 0, dashZ: 0, dashCd: 0, charges: 1, fury: 0, lvl: 1, xp: 0, need: 9, orbit: 0, boltCd: 1, meteorCd: 3, phoenix: false, hit: 0, trail: 0,
    };
    this.recalc();
    this.dragon.hp = this.dragon.max;
    if (s.start) {
      const t = this.neighbours(this.keep.tile).find(t => t.owned && !t.b && (t.terrain === 'meadow' || t.terrain === 'hill'));
      if (t) this.place(t, 'archer', true);
    }
    if (s.gift) this.pendingLevels = 1;
    this.planNight();
  }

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
    place('forest', 8, 3, 6); place('water', 5, 2.4, 6); place('mountain', 6, 2.4, 6); place('hill', 5, 1.8, 6);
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
    return { id: this.nid++, kind, lvl: 1, spec: '', tile, hp: 1, max: 1, cd: 0, dead: false, spent: 0, fresh: true, aim: 0, hit: 0, haste: 1, magic: 1, dmgMul: 1, rangeMul: 1 };
  }

  has(id: string) { return this.boons[id] || 0; }
  unlocked(k: BKind) { return !BUILD[k].unlock || !!this.opts.stars[k]; }

  /** Recompute everything derived from boons, stars, terrain and neighbours. */
  recalc() {
    const h = (id: string) => this.has(id), s = this.opts.stars, d = this.dragon;
    const roost = this.buildings.find(b => b.kind === 'roost' && !b.dead);
    const breed = this.opts.breed;
    const star = 1 + (s.heart ? 0.1 : 0) + (s.might1 ? 0.12 : 0) + (s.might2 ? 0.15 : 0);
    this.mods = {
      breath: star * (1 + 0.25 * h('heat')) * (h('sunfire') ? 1.8 : 1) * (1 + (roost ? BUILD.roost.dmg![roost.lvl - 1] * roost.magic : 0)) * (1 + 0.05 * (d.lvl - 1)),
      reach: 1 + 0.18 * h('reach'), maw: 1 + 0.3 * h('maw') + (h('sunfire') ? 0.3 : 0),
      speed: (1 + 0.14 * h('swift')) * (breed === 'volt' ? 1.15 : 1), dhp: 100 + 35 * h('scales') + (s.vigor ? 40 : 0) + 4 * (d.lvl - 1),
      dtake: Math.pow(0.88, h('scales')), magnet: 1 + 0.6 * h('magnet'), soul: 1 + 0.1 * h('magnet'), ult: 1 + 0.35 * h('hunger'),
      dives: 1 + h('twin'), diveCd: 5.5 * (s.dive ? 0.75 : 1),
    };
    const ratio = d.max ? d.hp / d.max : 1;
    d.max = this.mods.dhp; d.hp = ratio * d.max;
    this.towerRate = 1 + 0.1 * h('drums');
    const tough = 1 + 0.3 * h('stone');
    for (const b of this.buildings) {
      const base = b.kind === 'keep' ? KEEP.hp[b.lvl - 1] * (1 + (s.keep1 ? 0.2 : 0) + (s.keep2 ? 0.3 : 0)) : BUILD[b.kind].hp[b.lvl - 1];
      const fr = b.max > 1 ? b.hp / b.max : 1;
      b.max = base * tough; b.hp = b.dead ? 0 : fr * b.max;
      b.haste = 1; b.dmgMul = 1; b.rangeMul = 1; b.magic = 1;
      if (b.kind === 'keep') continue;
      if (b.tile.terrain === 'hill') { b.dmgMul *= 1.1; b.rangeMul *= 1.2; }
      if (b.tile.terrain === 'crystal' && (b.kind === 'frost' || b.kind === 'storm' || b.kind === 'beacon' || b.kind === 'roost')) { b.magic = 1.35; b.dmgMul *= 1.35; }
      if (b.kind === 'frost' || b.kind === 'storm') b.dmgMul *= 1 + 0.3 * h('arcane');
      if (b.kind === 'archer') b.dmgMul *= 1 + 0.25 * h('arrows');
      if (b.kind === 'bombard') b.dmgMul *= 1 + 0.2 * h('powder');
      if (b.spec === 'longbow') b.rangeMul *= 1.35;
      if (b.spec === 'blizzard') b.rangeMul *= 1.3;
      for (const n of this.neighbours(b.tile)) {
        if (!n.owned) continue;
        if (b.kind === 'archer' && n.terrain === 'forest') b.dmgMul *= 1.1;
        if (n.b && n.b.kind === 'beacon' && !n.b.dead) b.haste += BUILD.beacon.rate![n.b.lvl - 1] * (n.b.tile.terrain === 'crystal' ? 1.35 : 1);
      }
    }
    this.fieldDirty = true;
  }

  // ---------------------------------------------------------------- day

  raisable(t: Tile) { return !t.owned && dist(t.q, t.r) <= RADIUS && this.neighbours(t).some(n => n.owned); }
  raiseCost(t: Tile) { return Math.max(1, Math.round((5 + this.raised * 1.1 + TERRAIN[t.terrain].cost) * (this.opts.stars.land ? 0.8 : 1))); }
  raise(t: Tile): boolean {
    const c = this.raiseCost(t);
    if (this.phase !== 'day' || !this.raisable(t) || this.gold < c) return false;
    this.gold -= c; t.owned = true; this.raised++; this.stats.raised++;
    this.events.push({ t: 'raise', x: t.x, z: t.z, tile: t });
    if (t.terrain === 'ruin') {
      const roll = this.rBoon();
      t.terrain = 'meadow';
      if (roll < 0.55) { const g = Math.round(28 + this.day * 6 + this.rBoon() * 20); this.gold += g; this.events.push({ t: 'ruin', what: 'gold', g, x: t.x, z: t.z, tile: t }); }
      else if (roll < 0.9) { this.pendingLevels++; this.events.push({ t: 'ruin', what: 'boon', x: t.x, z: t.z, tile: t }); }
      else { const free = pick(this.rBoon, ['archer', 'bombard'] as BKind[]); this.place(t, free, true); this.events.push({ t: 'ruin', what: 'tower', kind: free, x: t.x, z: t.z, tile: t }); }
    }
    this.recalc(); this.placeRifts();
    return true;
  }

  canBuild(t: Tile, k: BKind) {
    if (!t.owned || t.b || !this.unlocked(k)) return false;
    if (t.terrain === 'mountain') return k === 'mine';
    if (k === 'mine' || t.terrain === 'water' || t.terrain === 'bridge' || t.terrain === 'dark') return false;
    if (k === 'roost' && this.buildings.some(b => b.kind === 'roost')) return false;
    return true;
  }
  options(t: Tile) { return BKINDS.filter(k => this.canBuild(t, k)); }

  private place(t: Tile, k: BKind, free = false): Building {
    const b = this.mk(t, k);
    b.spent = free ? 0 : BUILD[k].cost[0];
    t.b = b; this.buildings.push(b); this.stats.built++;
    this.recalc();
    b.hp = b.max;
    return b;
  }
  build(t: Tile, k: BKind): Building | null {
    const c = BUILD[k].cost[0];
    if (this.phase !== 'day' || !this.canBuild(t, k) || this.gold < c) return null;
    this.gold -= c;
    const b = this.place(t, k);
    this.events.push({ t: 'build', x: t.x, z: t.z, b });
    this.placeRifts();
    return b;
  }
  maxLvl(b: Building) { return b.kind === 'keep' ? KEEP.hp.length : 3; }
  upCost(b: Building): number { return b.lvl >= this.maxLvl(b) ? Infinity : b.kind === 'keep' ? KEEP.cost[b.lvl - 1] : BUILD[b.kind].cost[b.lvl]; }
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
    if (k === 'market') { const per = d.income[lvl - 1]; v = 2; for (const n of ns) if (n.b && BUILD[n.b.kind as BKind]?.role === 'gold') v += per; }
    return Math.round(v * (1 + 0.2 * this.has('harvest')));
  }
  income(b: Building) { return b.kind === 'keep' ? 8 + 6 * b.lvl : this.incomeOf(b.kind, b.lvl, b.tile); }
  dawnIncome() { return this.buildings.reduce((s, b) => s + (b.dead ? 0 : this.income(b)), 0); }

  // ---------------------------------------------------------------- waves

  riftCount(n: number) { return Math.min(5, (n < 2 ? 1 : n < 6 ? 2 : n < 9 ? 3 : 4) + (this.opts.dread >= 2 ? 1 : 0)); }
  private angles: number[] = [];

  planNight() {
    const n = this.day, r = rng(mix(this.opts.seed, 100 + n)), nr = this.riftCount(n);
    const base = r() * TAU;
    this.angles = [];
    for (let i = 0; i < nr; i++) this.angles.push(base + (i * TAU) / nr + (r() - 0.5) * 0.7);
    const g: Group[] = [];
    const add = (type: EKind, count: number, rift: number, at: number, gap: number) => { if (count > 0) g.push({ type, count: Math.round(count), rift: rift % nr, at, gap, sent: 0 }); };
    let budget = (24 + n * 7 + Math.pow(n, 1.9) * 2.6) * TUNE.count * (this.opts.dread >= 6 ? 1.2 : 1);
    const boss = n % 4 === 0;
    if (n % 4 === 1 && n > 1) budget *= 0.84; // a breather after each boss
    if (boss) { add(n % 8 === 4 ? 'colossus' : 'nightwyrm', n > 8 ? 2 : 1, 0, 9, 9); budget *= 0.72; }
    // each night introduces something, then mixes what is known
    const intro: Record<number, EKind> = { 2: 'skitter', 3: 'wing', 5: 'gnawer', 6: 'brute', 7: 'spitter', 9: 'herald' };
    const known: EKind[] = ['husk'];
    for (const [k, v] of Object.entries(intro)) if (+k <= n) known.push(v);
    let t = 0.5;
    const waves = 3 + Math.min(4, Math.floor(n / 2)), dur = 30 + Math.min(24, n * 2.6);
    for (let w = 0; w < waves; w++) {
      const share = budget * (0.7 + 0.6 * (w + 1) / waves) / waves;
      const lead: EKind = w === 1 && intro[n] ? intro[n] : pick(r, known);
      const rift = Math.floor(r() * nr);
      // foes pour out together, so a wave reads as a horde and not as a queue
      const c = Math.max(1, share * 0.6 * TUNE.swarm / FOE[lead].cost), rest = share * 0.4 * TUNE.swarm;
      add(lead, c, rift, t, Math.min(0.7, 2.6 / c));
      add('husk', rest, (rift + 1) % nr, t + 1.6, Math.min(0.7, 2.6 / Math.max(1, rest)));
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
    const n = this.day, dr = this.opts.dread;
    this.hpScale = (1 - TUNE.hpLin + TUNE.hpLin * n + Math.pow(Math.max(0, n - 2), TUNE.hpPow) * TUNE.hpK) * (dr >= 1 ? 1.12 : 1) * (1 + 0.07 * dr);
    this.recalc();
    d.hp = d.max; d.down = 0; d.phoenix = this.has('phoenix') > 0; d.charges = this.mods.dives; d.dashCd = 0; d.dash = 0;
    if (this.opts.stars.fury) d.fury = Math.max(d.fury, 50);
    this.rerolls = this.opts.stars.reroll ? 1 : 0;
    for (const b of this.buildings) { b.fresh = false; b.cd = this.rAi(); if (b.kind === 'barracks') this.train(b); }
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
    const m = (1 + 0.35 * this.has('oath')) * (this.opts.stars.army ? 1.3 : 1);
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
    return clamp((power - 20) / (82 + this.day * 4.5 + this.opts.dread * 7), 0, 1);
  }

  startAssault() {
    if (this.phase !== 'day' || this.day < ASSAULT_DAY) return;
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
    const sc = Math.max(4.2, this.hpScale); // rushing does not make the citadel smaller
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
      id: this.nid++, kind, x: x + (f.fixed ? 0 : Math.cos(a) * 0.5), z: z + (f.fixed ? 0 : Math.sin(a) * 0.5), y: f.fly ? (f.boss ? 3.2 : 2) : 0, hp: f.hp * sc, max: f.hp * sc, speed: f.speed * (0.92 + this.rAi() * 0.16) * (dr >= 3 ? 1.1 : 1),
      dmg: f.dmg / this.thin(kind) * (1 + (this.day - 1) * TUNE.foeDmg) * (dr >= 5 ? 1.25 : 1), heading: Math.atan2(-x, -z), ox: Math.cos(a) * o, oz: Math.sin(a) * o, cur: t ? t.k : this.keep.tile.k, cd: 1 + this.rAi(), slow: 0, slowT: 0, stun: 0, burn: 0, burnT: 0,
      chill: 0, brittle: 0, hit: 0, shield: false, dead: false, atk: 0, t: this.rAi() * 9, phase: 0, r: f.r, fly: !!f.fly, vx: 0, vz: 0,
    };
    this.enemies.push(e);
    if (!f.fixed) this.events.push({ t: 'spawn', x: e.x, z: e.z, kind });
    if (f.boss && !f.fixed) this.events.push({ t: 'boss', e });
    return e;
  }

  // ---------------------------------------------------------------- damage

  hurt(e: Enemy, dmg: number, src: 'breath' | 'dragon' | 'tower' | 'burn' | 'army', kx = 0, kz = 0) {
    if (e.dead) return;
    if (e.kind === 'heart' && !this.heartOpen) { if (src === 'breath' && this.rAi() < 0.1) this.events.push({ t: 'shielded', x: e.x, z: e.z }); return; }
    const f = FOE[e.kind];
    if (this.has('stand') && this.keep.hp < this.keep.max / 2) dmg *= 1.4;
    if (e.brittle > 0) dmg *= 1.35;
    if (src === 'breath' && this.has('exec') && e.hp < e.max / 3) dmg *= 1.6;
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
    if (src !== 'tower' && src !== 'army') this.stats.byDragon++;
    this.events.push({ t: 'die', x: e.x, z: e.z, y: e.y, kind: e.kind, burning: e.burnT > 0, heading: e.heading });
    const souls = f.soul >= 5 ? Math.min(12, Math.round(f.soul / 2)) : 1;
    for (let i = 0; i < souls; i++) this.drop('soul', e, f.soul / souls / this.thin(e.kind));
    const g = f.gold * TUNE.gold / this.thin(e.kind) * (1 + 0.25 * this.has('hoard')), whole = Math.floor(g) + (this.rAi() < g % 1 ? 1 : 0);
    if (whole) { const c = Math.min(8, whole); for (let i = 0; i < c; i++) this.drop('gold', e, whole / c); }
    const d = this.dragon; if (d.fury < 100) { d.fury = Math.min(100, d.fury + (1.1 + f.soul * 0.5) / this.thin(e.kind) * this.mods.ult / Math.pow(this.hpScale, 0.25)); if (d.fury >= 100) this.events.push({ t: 'furyfull' }); }
    if (this.has('wild') && e.burnT > 0) for (const o of this.enemies) if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) < 2 + 0.5 * this.has('wild')) { this.ignite(o, Math.max(e.burn, 8) * 1.1, 2.5); this.hurt(o, 6 * this.mods.breath, 'burn'); }
    if (f.boss && !f.fixed) { this.stats.bosses++; this.pendingLevels++; this.events.push({ t: 'bossdead', e }); }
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
  ignite(e: Enemy, dps: number, t: number) { if (!e.dead) { e.burn = Math.max(e.burnT > 0 ? e.burn : 0, dps); e.burnT = Math.max(e.burnT, t); } }
  slow(e: Enemy, amt: number, t: number) { if (FOE[e.kind].fixed) return; if (FOE[e.kind].boss) amt *= 0.4; e.slow = Math.max(e.slowT > 0 ? e.slow : 0, amt); e.slowT = Math.max(e.slowT, t); }

  private strike(b: Building, dmg: number, by: Enemy | null) {
    if (b.dead) return;
    b.hp -= dmg; b.hit = 1;
    this.events.push({ t: 'bhit', x: b.tile.x, z: b.tile.z, b });
    if (by && this.has('thorns')) this.hurt(by, dmg * 0.5 * this.has('thorns') + 2, 'tower');
    if (b.hp > 0) return;
    b.hp = 0; b.dead = true;
    if (b.kind === 'keep') { this.lose(); return; }
    this.events.push({ t: 'bdown', x: b.tile.x, z: b.tile.z, b });
    this.recalc();
  }
  hurtDragon(dmg: number) {
    const d = this.dragon;
    if (d.down > 0 || d.inv > 0 || d.dash > 0) return;
    d.hp -= dmg * this.mods.dtake; d.hurtT = 0; d.hit = 1;
    this.events.push({ t: 'dhit', x: d.x, z: d.z, dmg });
    if (d.hp > 0) return;
    if (d.phoenix) { d.phoenix = false; d.hp = d.max; d.inv = 2; this.events.push({ t: 'phoenix', x: d.x, z: d.z }); this.blast(d.x, d.z, 6, 90 * this.mods.breath, 'dragon', 6); return; }
    d.hp = 0; d.down = 7; d.breathing = false; d.vx = d.vz = 0;
    this.events.push({ t: 'ddown', x: d.x, z: d.z });
  }
  private blast(x: number, z: number, r: number, dmg: number, src: 'dragon' | 'tower', kb = 0, ground = false, stun = 0) {
    for (const e of this.enemies) {
      if (e.dead || (ground && e.fly)) continue;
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
    return true;
  }
  infernoRadius() { return 8 + 0.5 * this.has('hunger'); }
  inferno(): boolean {
    const d = this.dragon;
    if (!this.fighting() || d.down > 0 || d.fury < 100) return false;
    d.fury = 0; d.inv = Math.max(d.inv, 1);
    const R = this.infernoRadius();
    this.events.push({ t: 'inferno', x: d.x, z: d.z, r: R });
    this.blast(d.x, d.z, R, 115 * this.mods.breath, 'dragon', 7, false, 1.4);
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
      this.slow(e, 0.5, 1.4); e.chill += w;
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
    if (this.phase === 'night') this.spawnNight(); else this.spawnAssault(dt);
    if (this.fieldDirty) this.computeFields();
    this.stepDragon(dt);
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
    const pool: EKind[] = ['husk', 'husk', 'skitter', 'wing', 'spitter', 'gnawer', 'brute', 'herald'];
    const k = pool[Math.floor(this.rAi() * Math.min(pool.length, 4 + T / 20))];
    const budget = (3.2 + this.day * 0.42 + T * 0.045) * (this.opts.dread >= 6 ? 1.2 : 1), c = Math.max(1, Math.round(budget * TUNE.swarm / FOE[k].cost));
    const [cq, cr] = CITADEL, home = this.rifts.length && this.rAi() < 0.24 ? pick(this.rAi, this.rifts).tile : null;
    for (let i = 0; i < Math.min(24, c); i++) home ? this.spawn(k, home.x + this.rAi() * 2 - 1, home.z + this.rAi() * 2 - 1) : this.spawn(k, hx(cq - 1, cr + 1) + (this.rAi() - 0.5) * 3.4, hz(cr + 1) + (this.rAi() - 0.5) * 2);
  }

  private stepDragon(dt: number) {
    const d = this.dragon, m = this.mods;
    d.hurtT += dt; d.inv = Math.max(0, d.inv - dt); d.hit = Math.max(0, d.hit - dt * 5);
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
        this.fires.push({ x: d.x, z: d.z, r: 1.35 + 0.35 * c, t: 2.4 + 0.8 * c, dps: (15 + 6 * c) * m.breath, id: this.nid++ });
        this.blast(d.x, d.z, 1.9 + 0.35 * c, 17 * m.breath, 'dragon', 3);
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
      if (e.dead || (e.kind === 'heart' && !this.heartOpen)) continue;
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
          if (e.dead) continue;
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
        const near = this.enemies.filter(e => !e.dead && !e.fly && Math.hypot(e.x - d.x, e.z - d.z) < 13 && !(e.kind === 'heart' && !this.heartOpen));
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
    for (const e of this.enemies) { if (e.dead || (e.kind === 'heart' && !this.heartOpen)) continue; const d = Math.hypot(e.x - x, e.z - z) - e.r; if (d < bd) { bd = d; b = e; } }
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
      for (const o of this.enemies) if (!o.dead && !seen.has(o) && !(o.kind === 'heart' && !this.heartOpen)) { const D = Math.hypot(o.x - cx, o.z - cz); if (D < bd) { bd = D; b = o; } }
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
        this.events.push({ t: 'slam', x: r.x, z: r.z, r: r.r });
        for (const b of this.buildings) if (!b.dead && Math.hypot(b.tile.x - r.x, b.tile.z - r.z) < r.r + 1) this.strike(b, r.dmg * (b.kind === 'keep' ? 0.8 : 1), null);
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
      e.cd -= dt;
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
        const dx = K.x + e.ox * 1.4 - e.x, dz = K.z + e.oz * 1.4 - e.z, D = Math.hypot(dx, dz), dd = Math.hypot(d.x - e.x, d.z - e.z);
        if (dd < 1.4 && d.down <= 0) { if (e.cd <= 0) { e.cd = 0.9; e.atk = 1; this.hurtDragon(e.dmg * 0.8); } }
        if (D > 1.6) { const w = Math.sin(e.t * 2.2) * 0.5, a = Math.atan2(dx, dz) + w; e.heading = turn(e.heading, a, dt * 5); e.x += Math.sin(a) * sp * dt; e.z += Math.cos(a) * sp * dt; }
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
      if (e.kind === 'colossus') {
        e.phase += dt;
        if (e.phase > 5.5 && (this.nearBuilding(e.x, e.z, 5) || Math.hypot(d.x - e.x, d.z - e.z) < 4.5)) { e.phase = 0; e.atk = 1.5; e.stun = 1.5; this.rings.push({ x: e.x, z: e.z, r: 4.4, t: 0, dur: 1.2, dmg: e.dmg, kind: 'slam' }); this.events.push({ t: 'windup', x: e.x, z: e.z }); continue; }
      }
      const stop = b ? (b.kind === 'keep' ? 2.0 : 1.55) + e.r * 0.6 : 0;
      if (b && D < stop) {
        if (e.cd <= 0) { e.cd = f.boss ? 1.6 : 1; e.atk = 1; this.strike(b, e.dmg * (f.boss ? 0.4 : 1), e); }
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
      if (e.dead || (e.fly && !air) || (e.kind === 'heart' && !this.heartOpen) || skip?.has(e)) continue;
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
      if (mend) b.hp = Math.min(b.max, b.hp + b.max * 0.004 * mend * dt * (b.kind === 'keep' ? 0.4 : 1));
      const near = ban && d.down <= 0 && Math.hypot(d.x - b.tile.x, d.z - b.tile.z) < 8 ? 1 + 0.35 * ban : 1;
      b.cd -= dt * b.haste * this.towerRate * near;
      if (b.cd > 0) continue;
      const x = b.tile.x, z = b.tile.z;
      if (b.kind === 'keep') {
        const seen = new Set<Enemy>(); b.cd = 0.8;
        for (let i = 0; i < (b.lvl >= 3 ? 2 : 1); i++) { const e = this.aimFor(x, z, KEEP.range + b.lvl * 0.4, true, seen); if (!e) { if (!i) b.cd = 0.15; break; } seen.add(e); this.shoot('arrow', x, z, 3.6 + b.lvl * 0.5, e.x, e.z, 0.1 + Math.hypot(e.x - x, e.z - z) / 26, KEEP.dmg[b.lvl - 1] * TUNE.tower * (1 + 0.25 * this.has('arrows')), 0, e); }
        if (seen.size) this.events.push({ t: 'arrow', x, z });
        continue;
      }
      const def = BUILD[b.kind], L = b.lvl - 1;
      if (!def.rate || !def.range) { b.cd = 1; continue; }
      const range = def.range[L] * b.rangeMul, dmg = def.dmg![L] * b.dmgMul * TUNE.tower;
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
        for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - x, e.z - z) < range + e.r) { any = true; break; }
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
        if (o.dead || (o.fly && !s.ranged) || (o.kind === 'heart' && !this.heartOpen)) continue;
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
        if (d.down <= 0 && Math.hypot(s.x - d.x, s.z - d.z) < s.r + 0.6) { if (d.dash > 0 || d.inv > 0) { continue; } s.dead = true; this.hurtDragon(s.dmg); this.events.push({ t: 'orbhit', x: s.x, z: s.z }); continue; }
        if (s.t > 0.3) for (const o of this.soldiers) if (!o.dead && Math.hypot(s.x - o.x, s.z - o.z) < s.r + 0.3) { s.dead = true; this.hurtSoldier(o, s.dmg); this.events.push({ t: 'orbhit', x: s.x, z: s.z }); break; }
        continue;
      }
      const tg = s.target as any;
      if (s.kind === 'arrow' && tg && !tg.dead) { s.tx = tg.x; s.tz = tg.z; }
      const p = Math.min(1, s.t / s.dur);
      s.x = s.sx + (s.tx - s.sx) * p; s.z = s.sz + (s.tz - s.sz) * p;
      const ty = s.kind === 'arrow' && tg ? tg.y + 0.6 : 0.2;
      s.y = s.sy + (ty - s.sy) * p + (s.kind === 'bomb' ? 3.4 : s.kind === 'spit' ? 1.6 : s.kind === 'arrow' ? 0.5 : 0) * 4 * p * (1 - p) * 0.5;
      if (p < 1) continue;
      s.dead = true;
      if (s.kind === 'arrow') { if (tg && !tg.dead) { this.hurt(tg, s.dmg, 'tower', 0, 0); this.events.push({ t: 'ahit', x: s.x, z: s.z, y: s.y, crit: s.spec === 'crit' }); } }
      else if (s.kind === 'spit') { if (tg) this.strike(tg, s.dmg, null); this.events.push({ t: 'orbhit', x: s.x, z: s.z }); }
      else {
        this.events.push({ t: 'boom', x: s.x, z: s.z, r: s.radius, kind: s.kind });
        this.blast(s.x, s.z, s.radius, s.dmg, s.kind === 'meteor' ? 'dragon' : 'tower', 2.2, s.kind === 'bomb', s.spec === 'mortar' ? 0.7 : 0);
        if (s.spec === 'napalm') this.fires.push({ x: s.x, z: s.z, r: s.radius * 0.8, t: 3, dps: s.dmg * 0.22, id: this.nid++ });
        if (s.kind === 'meteor') this.fires.push({ x: s.x, z: s.z, r: s.radius * 0.7, t: 2, dps: 9 * this.mods.breath, id: this.nid++ });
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
    const n = this.opts.stars.four ? 4 : 3, out: Boon[] = [], r = this.rBoon;
    const open = BOONS.filter(b => this.has(b.id) < b.max && b.not !== this.opts.breed && (b.rar !== 'fusion' || b.needs!.every(([i, c]) => this.has(i) >= c)));
    const kinds = new Set(this.buildings.map(b => b.kind));
    const weight = (b: Boon) => {
      let w = b.rar === 'fusion' ? 60 : b.rar === 'epic' ? 3 + this.day * 0.5 : b.rar === 'rare' ? 7 + this.day * 0.3 : 13;
      if (this.has(b.id)) w *= 1.5;
      if (b.id === 'arcane' && !kinds.has('frost') && !kinds.has('storm')) w = 0;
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
    this.events.push({ t: 'boon', id });
  }

  // ---------------------------------------------------------------- endings

  private dawn() {
    for (const p of this.pickups) if (!p.dead) this.collect(p);
    this.pickups = []; this.shots = []; this.fires = []; this.rings = []; this.soldiers = [];
    this.phase = 'day'; this.stats.nights++;
    const pay = this.buildings.filter(b => !b.dead).map(b => ({ b, g: this.income(b) })).filter(p => p.g > 0);
    const lost = this.buildings.filter(b => b.dead);
    const bonus = 8 + this.day * 4;
    for (const p of pay) this.gold += p.g;
    this.gold = Math.round(this.gold + bonus);
    this.stats.goldEarned += bonus + pay.reduce((s, p) => s + p.g, 0);
    for (const b of this.buildings) { if (b.kind === 'keep') { if (this.opts.dread < 7) b.hp = Math.min(b.max, b.hp + b.max * 0.25); } else { b.dead = false; b.hp = b.max; } }
    const d = this.dragon; d.breathing = false; d.down = 0; d.hp = d.max; this.input.x = this.input.z = 0;
    const night = this.day; this.day++;
    this.recalc(); this.planNight();
    this.events.push({ t: 'dawn', night, pay, bonus, lost });
  }
  private lose() { if (this.phase === 'lost') return; this.phase = 'lost'; this.dragon.breathing = false; this.events.push({ t: 'lost' }); }
  private win() {
    this.phase = 'won'; this.stats.bosses++; this.dragon.breathing = false;
    for (const e of this.enemies) if (!e.dead && e.kind !== 'heart') { e.dead = true; this.events.push({ t: 'die', x: e.x, z: e.z, y: e.y, kind: e.kind, burning: true, heading: 0 }); }
    this.shots = [];
    this.events.push({ t: 'won' });
  }
  embers() {
    const s = this.stats, win = this.phase === 'won';
    const parts = {
      nights: s.nights * 6, kills: Math.floor(s.kills / 28), bosses: s.bosses * 15,
      win: win ? 120 + Math.max(0, LAST_DAY - this.day) * 10 : 0,
    };
    const m = (this.opts.stars.ember ? 1.25 : 1) * (1 + 0.2 * this.opts.dread);
    return { ...parts, mult: m, total: Math.max(12, Math.round((parts.nights + parts.kills + parts.bosses + parts.win) * m)) };
  }

  // ---------------------------------------------------------------- saving (at dawn only)

  save() {
    return {
      v: 1, opts: this.opts, day: this.day, gold: this.gold, boons: this.boons, stats: this.stats, raised: this.raised, pend: this.pendingLevels,
      d: { lvl: this.dragon.lvl, xp: this.dragon.xp, need: this.dragon.need, fury: this.dragon.fury }, keep: this.keep.hp / this.keep.max,
      tiles: [...this.tiles.values()].filter(t => t.owned).map(t => [t.k, t.terrain]),
      b: this.buildings.map(b => [b.tile.k, b.kind, b.lvl, b.spec, b.spent, b.fresh ? 1 : 0]),
    };
  }
  static load(s: any): Game {
    const g = new Game(s.opts);
    for (const t of g.tiles.values()) { t.owned = false; t.b = null; }
    for (const [k, terrain] of s.tiles) { const t = g.tiles.get(k); if (t) { t.owned = true; t.terrain = terrain; } }
    g.buildings = [];
    for (const [k, kind, lvl, spec, spent, fresh] of s.b) {
      const t = g.tiles.get(k); if (!t) continue;
      const b = g.mk(t, kind); b.lvl = lvl; b.spec = spec; b.spent = spent; b.fresh = !!fresh; t.b = b; g.buildings.push(b);
      if (kind === 'keep') g.keep = b;
    }
    Object.assign(g, { day: s.day, gold: s.gold, boons: s.boons, stats: s.stats, raised: s.raised, pendingLevels: s.pend, events: [] });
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

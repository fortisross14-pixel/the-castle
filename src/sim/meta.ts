/** Everything that lasts between levels: what is open, what a run pays, and what the player owns. Pure rules, shared by the game and the bots. */
import type { Game } from './game.ts';
import { DREAD } from './defs.ts';
import { LEVEL, LEVELS, levelsOf } from './levels.ts';
import type { Level, WorldId } from './levels.ts';
import { addPerks, STAR, STARS, starCost, starOpen, starPerks } from './stars.ts';
import type { Perks, Ranks } from './stars.ts';
import { ITEM, ITEMS, itemPerks, MAXLVL, needCopies, needScales, openChest, RIDER_MAX, riderNeed, riderPerks, SLOTS } from './gear.ts';
import type { Chest, Loot, Owned, Slot, Weapon } from './gear.ts';
import type { Rng } from './rng.ts';

/** medals: [won, second, third]. dread: hardest dread beaten, -1 for none. */
export interface Progress { medals: [boolean, boolean, boolean]; dread: number; best: number }
export interface Meta {
  embers: number; stars: Ranks; levels: Record<string, Progress>; scales: number; gear: Record<string, Owned>; equip: Partial<Record<Slot, string>>; rider: { lvl: number; xp: number }; chests: Record<Chest, number>; opened: number;
}
export const freshMeta = (): Meta => ({ embers: 0, stars: {}, levels: {}, scales: 0, gear: { ashbow: { lvl: 1, n: 0 } }, equip: { weapon: 'ashbow' }, rider: { lvl: 1, xp: 0 }, chests: { wood: 0, silver: 0, gold: 0, wyrm: 0 }, opened: 0 });

export const cleared = (m: Meta, id: string) => !!m.levels[id]?.medals[0];
export const isOpen = (m: Meta, l: Level) => l.idx === 0 || cleared(m, LEVELS[l.idx - 1].id);
export const worldOpen = (m: Meta, w: WorldId) => isOpen(m, levelsOf(w)[0]);
/** The first level not yet won, or the last one of all. */
export const frontier = (m: Meta) => LEVELS.find(l => !cleared(m, l.id)) ?? LEVELS[LEVELS.length - 1];
export const medalsIn = (m: Meta, w: WorldId) => levelsOf(w).reduce((n, l) => n + (m.levels[l.id]?.medals.filter(Boolean).length ?? 0), 0);
/** Dread n opens once dread n − 1 has been beaten on that level. */
export const dreadCap = (m: Meta, id: string) => (cleared(m, id) ? Math.min(DREAD.length - 1, (m.levels[id].dread ?? 0) + 1) : 0);

export function perksOf(m: Meta): Perks {
  const p = starPerks(m.stars); addPerks(p, riderPerks(m.rider.lvl));
  for (const s of Object.keys(SLOTS) as Slot[]) { const id = m.equip[s]; if (id && m.gear[id]) addPerks(p, itemPerks(ITEM[id], m.gear[id].lvl)); }
  return p;
}
export const weaponOf = (m: Meta): Weapon => ITEM[m.equip.weapon ?? '']?.w ?? 'bow';

export interface Payout {
  won: boolean; level: string; embers: number; first: number; medals: { i: number; fresh: boolean; got: boolean }[]; chests: Chest[]; rider: { from: number; to: number; xp: number }; opens: Level | null; best: boolean; newDread: boolean;
}
/** Pays out a finished run. Winning something for the first time is worth most. */
export function settle(m: Meta, g: Game): Payout {
  const L = g.lv, won = g.phase === 'won', dr = g.opts.dread, old = m.levels[L.id], p: Progress = old ?? { medals: [false, false, false], dread: -1, best: 0 };
  const chests: Chest[] = [], got = [won, won && g.medal(L.medals[0]) === 'ok', won && g.medal(L.medals[1]) === 'ok']; let first = 0;
  const wasClear = p.medals[0], before = medalsIn(m, L.world), end = L.n === levelsOf(L.world).length;
  const medals = got.map((v, i) => ({ i, got: v || p.medals[i], fresh: v && !p.medals[i] }));
  if (medals[0].fresh) { chests.push(end ? 'gold' : 'silver'); first += 35 + L.idx * 4; }
  for (const i of [1, 2]) if (medals[i].fresh) { chests.push('wood'); first += 12 + L.idx; }
  const newDread = won && dr > Math.max(0, p.dread);
  if (won && wasClear) chests.push(dr >= 6 ? 'gold' : dr >= 3 ? 'silver' : 'wood');
  if (newDread) { chests.push(dr >= 5 ? 'gold' : 'silver'); first += 20 * dr; }
  if (!won && g.stats.nights >= 3) chests.push('wood');
  const best = g.stats.nights > p.best;
  m.levels[L.id] = { medals: medals.map(x => x.got) as Progress['medals'], dread: won ? Math.max(p.dread, dr) : p.dread, best: Math.max(p.best, g.stats.nights) };
  if (medalsIn(m, L.world) === levelsOf(L.world).length * 3 && before < levelsOf(L.world).length * 3) chests.push('wyrm');
  const base = g.embers().total; m.embers += base + first;
  for (const c of chests) m.chests[c]++;
  const from = m.rider.lvl, xp = g.riderXp(); addRiderXp(m, xp);
  return { won, level: L.id, embers: base, first, medals, chests, rider: { from, to: m.rider.lvl, xp }, opens: won && !wasClear ? LEVELS[L.idx + 1] ?? null : null, best, newDread };
}
export function addRiderXp(m: Meta, xp: number) { const r = m.rider; if (r.lvl >= RIDER_MAX) return; r.xp += xp; while (r.lvl < RIDER_MAX && r.xp >= riderNeed(r.lvl)) { r.xp -= riderNeed(r.lvl); r.lvl++; } if (r.lvl >= RIDER_MAX) r.xp = 0; }

export function buyStar(m: Meta, id: string): boolean {
  const s = STAR[id]; if (!s) return false; const r = m.stars[id] || 0, c = starCost(s, r);
  if (!starOpen(s, m.stars) || m.embers < c) return false; m.embers -= c; m.stars[id] = r + 1; return true;
}
export const canBuyAny = (m: Meta) => STARS.filter(s => starOpen(s, m.stars) && starCost(s, m.stars[s.id] || 0) <= m.embers).length;
export function canUpgrade(m: Meta, id: string) { const o = m.gear[id], i = ITEM[id]; return !!o && o.lvl < MAXLVL && o.n >= needCopies(i, o.lvl) && m.scales >= needScales(i, o.lvl); }
export function upgradeItem(m: Meta, id: string): boolean { if (!canUpgrade(m, id)) return false; const o = m.gear[id], i = ITEM[id]; o.n -= needCopies(i, o.lvl); m.scales -= needScales(i, o.lvl); o.lvl++; return true; }
export function crack(m: Meta, c: Chest, r: Rng): { loot: Loot[]; scales: number } | null {
  if (!m.chests[c]) return null; m.chests[c]--; m.opened++;
  const out = openChest(c, r, m.gear, starPerks(m.stars)); m.scales += out.scales; return out;
}
export const chestCount = (m: Meta) => m.chests.wood + m.chests.silver + m.chests.gold + m.chests.wyrm;
export const setComplete = (m: Meta) => ITEMS.filter(i => m.gear[i.id]).length;
export const levelById = (id: string) => LEVEL[id];

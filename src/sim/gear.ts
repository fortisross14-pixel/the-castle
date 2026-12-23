/** The rider, six gear slots, and the chests that fill them. Everything is earned by playing. */
import { addPerks } from './stars.ts';
import type { Perks } from './stars.ts';
import type { Rng } from './rng.ts';

export type Slot = 'weapon' | 'helm' | 'mantle' | 'crest' | 'saddle' | 'plate';
export type Rar = 'common' | 'rare' | 'epic' | 'legend';
export const SLOTS: Record<Slot, { name: string; who: 'rider' | 'dragon' }> = {
  weapon: { name: 'Weapon', who: 'rider' }, helm: { name: 'Helm', who: 'rider' }, mantle: { name: 'Mantle', who: 'rider' },
  crest: { name: 'Crest', who: 'dragon' }, saddle: { name: 'Saddle', who: 'dragon' }, plate: { name: 'Plate', who: 'dragon' },
};
export const RAR: Record<Rar, { name: string; color: string; w: number; copies: number[]; scale: number; melt: number }> = {
  common: { name: 'Common', color: '#cfc4da', w: 60, copies: [2, 3, 4, 6, 8, 10, 12], scale: 8, melt: 4 },
  rare: { name: 'Rare', color: '#6fc8ff', w: 28, copies: [1, 2, 3, 4, 5, 6, 8], scale: 16, melt: 10 },
  epic: { name: 'Epic', color: '#e08cff', w: 10, copies: [1, 1, 2, 2, 3, 3, 4], scale: 32, melt: 28 },
  legend: { name: 'Legendary', color: '#ffc23d', w: 2, copies: [1, 1, 1, 1, 2, 2, 2], scale: 60, melt: 80 },
};
export const MAXLVL = 8;
export type Weapon = 'bow' | 'spear' | 'triple' | 'storm' | 'hammer' | 'star';
/** `pk` grows by `up` of itself with each level; `fx` is the special, which does not grow. */
export interface Item { id: string; slot: Slot; name: string; rar: Rar; pk: Perks; line?: string; fx?: Perks; w?: Weapon }
const G = (slot: Slot, id: string, name: string, rar: Rar, pk: Perks, line = '', fx?: Perks, w?: Weapon): Item => ({ id, slot, name, rar, pk, line, fx, w });
export const ITEMS: Item[] = [
  G('weapon', 'ashbow', 'Ash bow', 'common', { rider: 0.1 }, 'Shoots the nearest foe.', undefined, 'bow'),
  G('weapon', 'javelin', 'Iron javelins', 'common', { rider: 0.08 }, 'Each throw goes through a whole line of foes.', undefined, 'spear'),
  G('weapon', 'crossbow', 'Triple crossbow', 'rare', { rider: 0.14 }, 'Hits three foes at once.', undefined, 'triple'),
  G('weapon', 'stormstaff', 'Storm staff', 'epic', { rider: 0.2 }, 'Lightning leaps through five foes.', undefined, 'storm'),
  G('weapon', 'sunhammer', 'Sunhammer', 'legend', { rider: 0.28 }, 'A thrown sun that bursts and stuns.', undefined, 'hammer'),
  G('weapon', 'starbow', 'Bow of falling stars', 'legend', { rider: 0.24 }, 'Six arrows, six foes.', undefined, 'star'),

  G('helm', 'cap', 'Leather cap', 'common', { soul: 0.05 }),
  G('helm', 'pot', 'Iron helm', 'common', { dhp: 12 }),
  G('helm', 'horned', 'Horned helm', 'rare', { fury: 0.1, rider: 0.05 }),
  G('helm', 'owl', 'Owl mask', 'epic', { soul: 0.08, magnet: 0.2 }, 'One more reroll each night.', { rerolls: 1 }),
  G('helm', 'dawn', 'Crown of dawn', 'legend', { fury: 0.12, breath: 0.06 }, 'Begin every night with Inferno ready.', { furystart: 100 }),

  G('mantle', 'wool', 'Wool cloak', 'common', { loot: 0.06 }),
  G('mantle', 'ranger', "Hunter's cloak", 'common', { magnet: 0.15, soul: 0.02 }),
  G('mantle', 'gilded', 'Gilded mantle', 'rare', { gold: 14, dawn: 2 }),
  G('mantle', 'raven', 'Raven mantle', 'epic', { rare: 0.15, loot: 0.08 }, 'Every tenth kill is worth triple gold.', { tenth: 1 }),
  G('mantle', 'phoenix', 'Phoenix mantle', 'legend', { dhp: 20, breath: 0.05 }, 'Once a night, burst back to life.', { phoenix: 1 }),

  G('crest', 'bone', 'Bone crest', 'common', { breath: 0.05 }),
  G('crest', 'ram', 'Ram horns', 'common', { divedmg: 0.2, breath: 0.02 }),
  G('crest', 'emberc', 'Ember crest', 'rare', { breath: 0.06, after: 0.12 }),
  G('crest', 'stormc', 'Storm crest', 'epic', { breath: 0.08 }, 'Breath has a 12% chance to strike triple.', { crit: 0.12 }),
  G('crest', 'suns', 'Crown of suns', 'legend', { breath: 0.12, maw: 0.06 }, 'Slain foes may burst into flame.', { burst: 0.14 }),

  G('saddle', 'worn', 'Worn saddle', 'common', { speed: 0.03 }),
  G('saddle', 'trail', 'Trail saddle', 'common', { dive: 0.05 }),
  G('saddle', 'racing', 'Racing saddle', 'rare', { speed: 0.04, dive: 0.06 }),
  G('saddle', 'windsworn', 'Windsworn saddle', 'epic', { speed: 0.05, dive: 0.08 }, 'Each Dive calls lightning on five foes.', { divebolt: 1 }),
  G('saddle', 'comets', "Comet's saddle", 'legend', { speed: 0.06, divedmg: 0.3 }, 'You hold one more Dive.', { dives: 1 }),

  G('plate', 'hide', 'Boiled hide', 'common', { dhp: 14 }),
  G('plate', 'iron', 'Iron barding', 'common', { dtake: 0.03, dhp: 5 }),
  G('plate', 'spiked', 'Spiked barding', 'rare', { dhp: 18, dtake: 0.02 }, 'What strikes you is hurt.', { spikes: 1 }),
  G('plate', 'mirror', 'Mirror plate', 'epic', { dhp: 20, dtake: 0.03 }, 'A quarter of shots bounce off.', { bounce: 0.25 }),
  G('plate', 'king', "Wyrmking's plate", 'legend', { dhp: 30, dtake: 0.04 }, 'Near death, nothing can hurt you for 4 seconds. Once a night.', { ward: 1 }),
];
export const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i])) as Record<string, Item>;
export interface Owned { lvl: number; n: number }
export const growth = (lvl: number) => 1 + 0.35 * (lvl - 1);
export function itemPerks(i: Item, lvl: number): Perks { const o = addPerks({}, i.pk, growth(lvl)); return i.fx ? addPerks(o, i.fx) : o; }
export const needCopies = (i: Item, lvl: number) => (lvl >= MAXLVL ? Infinity : RAR[i.rar].copies[lvl - 1]);
export const needScales = (i: Item, lvl: number) => (lvl >= MAXLVL ? Infinity : RAR[i.rar].scale * lvl);

// ------------------------------------------------------------------ the rider

export const RIDER_MAX = 40;
export const riderNeed = (lvl: number) => 40 + lvl * 22;
export const riderPerks = (lvl: number): Perks => ({ rider: 0.05 * (lvl - 1), dhp: 1.5 * (lvl - 1) });

/** How a perk reads on a card. */
export const PERK: Record<string, { name: string; pct?: boolean; less?: boolean }> = {
  rider: { name: 'rider damage', pct: true }, soul: { name: 'souls', pct: true }, dhp: { name: 'dragon health' }, fury: { name: 'Inferno charge', pct: true }, magnet: { name: 'soul reach', pct: true }, loot: { name: 'gold from foes', pct: true },
  gold: { name: 'starting gold' }, dawn: { name: 'gold each dawn' }, rare: { name: 'rare powers', pct: true }, breath: { name: 'breath damage', pct: true }, divedmg: { name: 'Dive damage', pct: true }, after: { name: 'lasting flame', pct: true },
  maw: { name: 'breath width', pct: true }, speed: { name: 'flying speed', pct: true }, dive: { name: 'faster Dive', pct: true }, dtake: { name: 'damage taken', pct: true, less: true },
};

// ------------------------------------------------------------------ chests

export type Chest = 'wood' | 'silver' | 'gold' | 'wyrm';
export const CHESTS: Record<Chest, { name: string; line: string; cards: number; sure: Rar; scales: [number, number]; w: number[] }> = {
  wood: { name: 'Oak chest', line: 'One item and some scales.', cards: 1, sure: 'common', scales: [8, 14], w: [70, 25, 4.6, 0.4] },
  silver: { name: 'Silver chest', line: 'Two items. One is rare or better.', cards: 2, sure: 'rare', scales: [18, 28], w: [56, 34, 9, 1] },
  gold: { name: 'Golden chest', line: 'Three items. One is epic or better.', cards: 3, sure: 'epic', scales: [40, 60], w: [44, 38, 15, 3] },
  wyrm: { name: 'Wyrm chest', line: 'Four items. One is legendary.', cards: 4, sure: 'legend', scales: [90, 120], w: [30, 42, 22, 6] },
};
const ORDER: Rar[] = ['common', 'rare', 'epic', 'legend'];
export interface Loot { item: string; n: number; fresh: boolean; melt: number }
/** Opens a chest into the collection it is given, and says what fell out. */
export function openChest(c: Chest, r: Rng, gear: Record<string, Owned>, pk: Perks = {}): { loot: Loot[]; scales: number } {
  const d = CHESTS[c], luck = 1 + (pk.luck || 0), loot: Loot[] = [], got = new Set<string>();
  for (let i = 0; i < d.cards; i++) {
    let rar: Rar;
    const floor = i === d.cards - 1 && !loot.some(l => ORDER.indexOf(ITEM[l.item].rar) >= ORDER.indexOf(d.sure)) ? ORDER.indexOf(d.sure) : 0;
    const w = d.w.map((v, j) => (j < floor ? 0 : v * (j ? luck : 1))); let x = r() * w.reduce((a, b) => a + b, 0), j = 0; while (j < 3 && (x -= w[j]) > 0) j++; if (j < floor) j = floor; rar = ORDER[j];
    // things you have never seen are a little likelier, so the collection keeps growing
    const pool = ITEMS.filter(q => q.rar === rar && !got.has(q.id)), pw = pool.map(q => (gear[q.id] ? (gear[q.id].lvl >= MAXLVL ? 0.3 : 1) : 1.4)); let y = r() * pw.reduce((a, b) => a + b, 0), k = 0; while (k < pool.length - 1 && (y -= pw[k]) > 0) k++;
    const it = pool[k]; got.add(it.id);
    const n = rar === 'common' ? 1 + Math.floor(r() * 3) : rar === 'rare' ? 1 + Math.floor(r() * 2) : 1, own = gear[it.id];
    if (!own) { gear[it.id] = { lvl: 1, n: n - 1 }; loot.push({ item: it.id, n, fresh: true, melt: 0 }); }
    else if (own.lvl >= MAXLVL) loot.push({ item: it.id, n, fresh: false, melt: n * RAR[rar].melt });
    else { own.n += n; loot.push({ item: it.id, n, fresh: false, melt: 0 }); }
  }
  loot.sort((a, b) => ORDER.indexOf(ITEM[a.item].rar) - ORDER.indexOf(ITEM[b.item].rar));
  const scales = Math.round((d.scales[0] + r() * (d.scales[1] - d.scales[0])) * (1 + (pk.scales || 0))) + loot.reduce((s, l) => s + l.melt, 0);
  return { loot, scales };
}

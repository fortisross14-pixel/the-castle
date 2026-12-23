/** The campaign: five worlds, their levels, twists and medals. */
import type { EKind, Terrain } from './defs.ts';

export type WorldId = 1 | 2 | 3 | 4 | 5;
export type Twist = 'wind' | 'swarm' | 'mist' | 'cold' | 'meteors' | 'giants' | 'poor' | 'one' | 'frenzy' | 'souls';
export const TWIST: Record<Twist, { name: string; line: string }> = {
  wind: { name: 'High winds', line: 'Flyers are 25% faster. Your Dive recharges 30% faster.' },
  swarm: { name: 'Endless swarm', line: 'Half again as many foes, each one weaker.' },
  mist: { name: 'Thick fog', line: 'Towers see 20% less far, except on hills.' },
  cold: { name: 'Bitter cold', line: 'Towers fire 20% slower, unless trees stand beside them.' },
  meteors: { name: 'Falling stars', line: 'Rocks rain on the land by night. They hit friend and foe.' },
  giants: { name: 'Land of giants', line: 'Fewer foes, but Brutes walk with every wave.' },
  poor: { name: 'Lost treasure', line: 'Little gold to begin with, but ruins lie everywhere.' },
  one: { name: 'One road', line: 'Every foe comes through a single rift.' },
  frenzy: { name: 'Blood moon', line: 'Foes are 20% faster and drop 30% more gold.' },
  souls: { name: 'Restless souls', line: 'Souls are worth 40% more. The dead come in greater numbers.' },
};

export type MedalKind = 'keep' | 'nodown' | 'nolost' | 'few' | 'early' | 'noult' | 'combo' | 'rich' | 'raise' | 'without';
export interface Medal { kind: MedalKind; n?: number; b?: string }

export interface World {
  id: WorldId; name: string; line: string; heart: string; citadel: string;
  /** How many patches of each terrain, and how many extra crystals and ruins. */
  mix: Partial<Record<Terrain, number>>; extra: number;
  names: Partial<Record<Terrain | 'mill', string>>; lines?: Partial<Record<Terrain, string>>;
}
export const WORLDS: World[] = [
  { id: 1, name: 'The Drifting Isles', line: 'Green islands in a sea of mist.', citadel: 'The Hollow Citadel', heart: 'The Hollow Heart', mix: { forest: 8, water: 5, mountain: 6, hill: 5 }, extra: 0, names: {} },
  { id: 2, name: 'The Drowned Coast', line: 'Warm reefs, and something hungry below.', citadel: 'The Drowned Throne', heart: 'The Drowned Heart', mix: { forest: 6, water: 11, mountain: 3, hill: 4 }, extra: 0, names: { meadow: 'Beach', forest: 'Palm grove', water: 'Lagoon', mountain: 'Sea stack', hill: 'Dune', ruin: 'Shipwreck', crystal: 'Coral' } },
  { id: 3, name: 'The Hoarfrost Peaks', line: 'Thin air, rich rock, no mercy.', citadel: 'The Frozen Hall', heart: 'The Frozen Heart', mix: { forest: 7, water: 2, mountain: 12, hill: 8 }, extra: 1, names: { meadow: 'Snowfield', forest: 'Snowy pines', water: 'Frozen lake', hill: 'Ridge', crystal: 'Ice crystal', mill: 'Ice mill' } },
  { id: 4, name: 'The Glimmer Wilds', line: 'Islands of glowing fungus that never see noon.', citadel: 'The Rotting Crown', heart: 'The Blooming Heart', mix: { forest: 11, water: 5, mountain: 4, hill: 5 }, extra: 2, names: { meadow: 'Moss', forest: 'Mushroom wood', water: 'Glow pool', mountain: 'Old bone', hill: 'Mound', ruin: 'Lost shrine' } },
  { id: 5, name: 'The Red Star', line: 'Another world. The gloom began here.', citadel: 'The First Citadel', heart: 'The First Heart', mix: { forest: 5, water: 5, mountain: 8, hill: 8 }, extra: 3, names: { meadow: 'Red sand', forest: 'Spine field', water: 'Lava pool', mountain: 'Mesa', hill: 'Crater rim', ruin: 'Old machine', mill: 'Fire mill' } },
];
export const WORLD = Object.fromEntries(WORLDS.map(w => [w.id, w])) as Record<WorldId, World>;

export interface Level {
  id: string; world: WorldId; n: number; idx: number; name: string; goal: 'hold' | 'siege';
  /** Hold: nights to survive. Siege: the day the march opens, and the last day it can wait. */
  nights: number; last: number;
  hp: number; count: number; lead: number; twist?: Twist;
  /** What walks in on which night, and which giants. */
  intro: Record<number, EKind>; boss: Record<number, EKind>;
  medals: [Medal, Medal];
}
type Raw = Omit<Level, 'id' | 'world' | 'n' | 'idx' | 'last'> & { last?: number };
const RAW: Record<WorldId, Raw[]> = {
  1: [
    { name: 'First light', goal: 'hold', nights: 4, hp: 1.0, count: 0.9, lead: 0, intro: { 2: 'skitter', 3: 'wing' }, boss: {}, medals: [{ kind: 'keep', n: 0.9 }, { kind: 'raise', n: 14 }] },
    { name: 'The long bridge', goal: 'hold', nights: 5, hp: 1.25, count: 1, lead: 0, intro: { 1: 'skitter', 2: 'gnawer', 3: 'wing', 4: 'brute' }, boss: { 5: 'colossus' }, medals: [{ kind: 'keep', n: 0.9 }, { kind: 'nodown' }] },
    { name: 'The Hollow Citadel', goal: 'siege', nights: 6, last: 10, hp: 1.0, count: 1, lead: 0, intro: { 2: 'skitter', 3: 'wing', 5: 'gnawer', 6: 'brute', 7: 'spitter', 9: 'herald' }, boss: { 4: 'colossus', 8: 'nightwyrm' }, medals: [{ kind: 'early', n: 7 }, { kind: 'combo', n: 200 }] },
  ],
  2: [
    { name: 'Low tide', goal: 'hold', nights: 5, hp: 1.45, count: 1, lead: 0, intro: { 1: 'skitter', 2: 'crab', 4: 'wing' }, boss: { 5: 'colossus' }, medals: [{ kind: 'keep', n: 0.95 }, { kind: 'nodown' }] },
    { name: 'The crab flats', goal: 'hold', nights: 5, hp: 1.45, count: 1, lead: 0, twist: 'swarm', intro: { 1: 'crab', 3: 'jelly', 4: 'gnawer' }, boss: { 5: 'kraken' }, medals: [{ kind: 'without', b: 'bombard' }, { kind: 'combo', n: 200 }] },
    { name: 'The sunken bell', goal: 'siege', nights: 5, last: 9, hp: 1.2, count: 1, lead: 0, twist: 'poor', intro: { 1: 'skitter', 2: 'jelly', 3: 'crab', 5: 'spitter', 6: 'brute' }, boss: { 4: 'colossus', 8: 'kraken' }, medals: [{ kind: 'keep', n: 0.75 }, { kind: 'early', n: 6 }] },
    { name: 'Fog banks', goal: 'hold', nights: 6, hp: 1.6, count: 1, lead: 1, twist: 'mist', intro: { 1: 'skitter', 2: 'wing', 3: 'jelly', 4: 'crab', 5: 'herald' }, boss: { 6: 'nightwyrm' }, medals: [{ kind: 'nodown' }, { kind: 'few', n: 8 }] },
    { name: 'The Drowned Throne', goal: 'siege', nights: 6, last: 10, hp: 1.2, count: 1.05, lead: 1, intro: { 1: 'crab', 2: 'jelly', 3: 'skitter', 4: 'wing', 5: 'spitter', 6: 'brute', 7: 'herald' }, boss: { 5: 'kraken', 9: 'kraken' }, medals: [{ kind: 'early', n: 7 }, { kind: 'noult' }] },
  ],
  3: [
    { name: 'The goat road', goal: 'hold', nights: 5, hp: 1.95, count: 1, lead: 1, intro: { 1: 'skitter', 2: 'ram', 4: 'golem' }, boss: { 5: 'colossus' }, medals: [{ kind: 'keep', n: 0.95 }, { kind: 'nodown' }] },
    { name: 'White silence', goal: 'hold', nights: 6, hp: 1.9, count: 1, lead: 1, twist: 'cold', intro: { 1: 'ram', 2: 'wing', 3: 'golem', 5: 'spitter' }, boss: { 6: 'giant' }, medals: [{ kind: 'without', b: 'archer' }, { kind: 'raise', n: 24 }] },
    { name: 'The narrow pass', goal: 'hold', nights: 6, hp: 1.95, count: 1.05, lead: 1, twist: 'one', intro: { 1: 'skitter', 2: 'golem', 3: 'ram', 4: 'brute', 5: 'herald' }, boss: { 4: 'colossus', 6: 'giant' }, medals: [{ kind: 'nolost' }, { kind: 'combo', n: 250 }] },
    { name: 'Halls of the giants', goal: 'hold', nights: 6, hp: 1.95, count: 0.9, lead: 1, twist: 'giants', intro: { 1: 'skitter', 2: 'ram', 4: 'golem', 5: 'wing' }, boss: { 3: 'colossus', 6: 'giant' }, medals: [{ kind: 'nodown' }, { kind: 'few', n: 8 }] },
    { name: 'The Frozen Hall', goal: 'siege', nights: 6, last: 10, hp: 1.55, count: 1.05, lead: 1, twist: 'cold', intro: { 1: 'ram', 2: 'skitter', 3: 'golem', 4: 'wing', 5: 'gnawer', 6: 'herald', 7: 'spitter' }, boss: { 5: 'giant', 9: 'giant' }, medals: [{ kind: 'early', n: 7 }, { kind: 'noult' }] },
  ],
  4: [
    { name: 'Spore drift', goal: 'hold', nights: 5, hp: 2.55, count: 1, lead: 1, intro: { 1: 'puffcap', 2: 'skitter', 3: 'moth' }, boss: { 5: 'colossus' }, medals: [{ kind: 'keep', n: 0.95 }, { kind: 'nodown' }] },
    { name: 'Lantern night', goal: 'hold', nights: 6, hp: 2.75, count: 1, lead: 1, twist: 'wind', intro: { 1: 'moth', 2: 'puffcap', 3: 'wing', 5: 'golem' }, boss: { 6: 'queen' }, medals: [{ kind: 'without', b: 'storm' }, { kind: 'rich', n: 300 }] },
    { name: 'The restless grove', goal: 'siege', nights: 5, last: 9, hp: 2.15, count: 1.1, lead: 1, twist: 'souls', intro: { 1: 'skitter', 2: 'puffcap', 3: 'moth', 4: 'gnawer', 5: 'herald', 6: 'brute' }, boss: { 4: 'nightwyrm', 8: 'queen' }, medals: [{ kind: 'keep', n: 0.75 }, { kind: 'early', n: 6 }] },
    { name: 'Blood moon', goal: 'hold', nights: 7, hp: 2.9, count: 1, lead: 1, twist: 'frenzy', intro: { 1: 'puffcap', 2: 'ram', 3: 'moth', 4: 'spitter', 5: 'jelly' }, boss: { 4: 'colossus', 7: 'queen' }, medals: [{ kind: 'nodown' }, { kind: 'nolost' }] },
    { name: 'The Rotting Crown', goal: 'siege', nights: 6, last: 10, hp: 2.15, count: 1.05, lead: 1, intro: { 1: 'puffcap', 2: 'moth', 3: 'skitter', 4: 'golem', 5: 'herald', 6: 'brute', 7: 'jelly' }, boss: { 5: 'queen', 9: 'queen' }, medals: [{ kind: 'early', n: 7 }, { kind: 'noult' }] },
  ],
  5: [
    { name: 'Red dust', goal: 'hold', nights: 5, hp: 3.4, count: 1, lead: 1, intro: { 1: 'skitter', 2: 'worm', 3: 'blinker' }, boss: { 5: 'tripod' }, medals: [{ kind: 'keep', n: 0.95 }, { kind: 'nodown' }] },
    { name: 'Falling stars', goal: 'hold', nights: 6, hp: 3.6, count: 1, lead: 1, twist: 'meteors', intro: { 1: 'blinker', 2: 'worm', 3: 'wing', 4: 'brute', 5: 'golem' }, boss: { 6: 'tripod' }, medals: [{ kind: 'raise', n: 26 }, { kind: 'combo', n: 300 }] },
    { name: 'The dead machine', goal: 'siege', nights: 5, last: 9, hp: 2.6, count: 1.05, lead: 1, twist: 'poor', intro: { 1: 'worm', 2: 'blinker', 3: 'spitter', 4: 'ram', 5: 'herald' }, boss: { 4: 'giant', 8: 'tripod' }, medals: [{ kind: 'keep', n: 0.75 }, { kind: 'early', n: 6 }] },
    { name: 'Swarm of the star', goal: 'hold', nights: 7, hp: 3.9, count: 1.1, lead: 2, twist: 'swarm', intro: { 1: 'blinker', 2: 'moth', 3: 'worm', 4: 'jelly', 5: 'puffcap', 6: 'brute' }, boss: { 4: 'queen', 7: 'tripod' }, medals: [{ kind: 'nodown' }, { kind: 'few', n: 10 }] },
    { name: 'The First Citadel', goal: 'siege', nights: 7, last: 11, hp: 2.8, count: 1.1, lead: 2, twist: 'meteors', intro: { 1: 'blinker', 2: 'worm', 3: 'crab', 4: 'golem', 5: 'moth', 6: 'herald', 7: 'brute' }, boss: { 4: 'nightwyrm', 6: 'tripod', 10: 'tripod' }, medals: [{ kind: 'early', n: 8 }, { kind: 'noult' }] },
  ],
};
export const LEVELS: Level[] = [];
for (const w of WORLDS) RAW[w.id].forEach((r, i) => LEVELS.push({ ...r, id: `${w.id}-${i + 1}`, world: w.id, n: i + 1, idx: LEVELS.length, last: r.last ?? r.nights }));
export const LEVEL = Object.fromEntries(LEVELS.map(l => [l.id, l])) as Record<string, Level>;
export const levelsOf = (w: WorldId) => LEVELS.filter(l => l.world === w);
export const goalLine = (l: Level) => (l.goal === 'hold' ? `Hold ${l.nights} nights` : `Storm ${l.name.startsWith('The ') && l.n === levelsOf(l.world).length ? l.name.replace('The ', 'the ') : 'the citadel'}`);

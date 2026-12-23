/** Four star trees. Every star, and every piece of gear, adds to one flat list of perks the rules read. */
export type TreeId = 'flame' | 'stone' | 'gold' | 'fate';
/** Numbers add up; an unlock is any value above zero. */
export type Perks = Record<string, number>;
export const TREES: Record<TreeId, { name: string; line: string; icon: string; color: string }> = {
  flame: { name: 'Flame', line: 'Your dragon', icon: 'flame', color: '#ff8a3d' },
  stone: { name: 'Stone', line: 'Your castle', icon: 'keep', color: '#8fc7ff' },
  gold: { name: 'Gold', line: 'Your riches', icon: 'coin', color: '#ffcb52' },
  fate: { name: 'Fate', line: 'Your powers', icon: 'soul', color: '#d79bff' },
};
/** `line` shows the total at a rank: {} is replaced by v × rank. x/y are 0..100 on the map. */
export interface Star { id: string; tree: TreeId; name: string; line: string; max: number; cost: number; x: number; y: number; from: string[]; pk: Perks; v?: number; big?: boolean; icon: string }
const S = (tree: TreeId, id: string, name: string, line: string, max: number, cost: number, x: number, y: number, from: string[], pk: Perks, icon: string, v = 0, big = false): Star => ({ id, tree, name, line, max, cost, x, y, from, pk, icon, v, big });
export const STARS: Star[] = [
  // a dragon, head at the top right
  S('flame', 'f_heart', 'Dragonheart', 'Breath deals {}% more damage.', 5, 12, 50, 88, [], { breath: 0.05 }, 'flame', 5, true),
  S('flame', 'f_hide', 'Iron hide', 'Your dragon has {} more health.', 5, 14, 28, 80, ['f_heart'], { dhp: 14 }, 'heart', 14),
  S('flame', 'f_dive', 'Sky hunter', 'Dive recharges {}% faster.', 3, 34, 72, 80, ['f_heart'], { dive: 0.09 }, 'dive', 9),
  S('flame', 'f_reach', 'Long throat', 'Breath reaches {}% further.', 3, 32, 50, 70, ['f_heart'], { reach: 0.04 }, 'reach', 4),
  S('flame', 'f_rise', 'Quick to rise', 'Fallen, you return {} seconds sooner.', 3, 30, 12, 68, ['f_hide'], { rise: 1 }, 'wing', 1),
  S('flame', 'rime', 'Rime', 'Hatches the frost dragon.', 1, 140, 30, 60, ['f_hide', 'f_reach'], { rime: 1 }, 'frost', 0, true),
  S('flame', 'f_maw', 'Wide jaws', 'Breath spreads {}% wider.', 3, 34, 70, 60, ['f_reach', 'f_dive'], { maw: 0.07 }, 'maw', 7),
  S('flame', 'f_fury', 'Rising temper', 'Inferno charges {}% faster.', 3, 46, 90, 66, ['f_dive'], { fury: 0.08 }, 'inferno', 8),
  S('flame', 'f_burn', 'Lasting flame', 'What your breath leaves behind is {}% stronger.', 3, 50, 50, 50, ['f_reach', 'f_maw'], { after: 0.15 }, 'wild', 15),
  S('flame', 'f_scale', 'Wyrm scales', 'You take {}% less damage.', 3, 65, 12, 46, ['f_rise', 'rime'], { dtake: 0.05 }, 'shield', 5),
  S('flame', 'f_start', 'Born furious', 'Begin each night with Inferno {}% charged.', 3, 70, 90, 46, ['f_fury'], { furystart: 18 }, 'sun', 18),
  S('flame', 'f_white', 'White flame', 'Breath deals another {}% more damage.', 5, 62, 50, 32, ['f_burn'], { breath: 0.06 }, 'sun', 6, true),
  S('flame', 'volt', 'Volt', 'Hatches the storm dragon.', 1, 230, 28, 26, ['f_white', 'f_scale'], { volt: 1 }, 'bolt', 0, true),
  S('flame', 'f_ult', 'Cataclysm', 'Inferno deals {}% more damage and reaches further.', 3, 95, 74, 28, ['f_white', 'f_start'], { ultdmg: 0.2 }, 'corona', 20),
  S('flame', 'f_twin', 'Second wind', 'You hold one more Dive.', 1, 280, 56, 12, ['f_white', 'f_ult'], { dives: 1 }, 'dive2', 0, true),
  // a tower
  S('stone', 'keep1', 'Deep roots', 'The keep has {}% more health.', 5, 14, 50, 88, [], { keephp: 0.09 }, 'keep', 9, true),
  S('stone', 'frost', 'Frost spire', 'Unlocks the Frost spire. It slows everything near.', 1, 38, 26, 82, ['keep1'], { frost: 1 }, 'frost', 0, true),
  S('stone', 's_arrow', 'Fletchers', 'Archers and the keep deal {}% more.', 4, 26, 74, 82, ['keep1'], { archer: 0.08 }, 'arrow', 8),
  S('stone', 's_walls', 'Masons', 'Buildings are {}% tougher.', 4, 24, 50, 70, ['keep1'], { bhp: 0.1 }, 'wall', 10),
  S('stone', 'beacon', 'Beacon', 'Unlocks the Beacon. Towers beside it fire faster.', 1, 65, 16, 66, ['frost'], { beacon: 1 }, 'sun', 0, true),
  S('stone', 's_bomb', 'Powder mill', 'Bombards deal {}% more.', 4, 30, 84, 66, ['s_arrow'], { bombard: 0.08 }, 'bomb', 8),
  S('stone', 's_army', 'Sworn swords', 'Knights are {}% stronger.', 4, 38, 36, 56, ['s_walls', 'frost'], { army: 0.1 }, 'sword', 10),
  S('stone', 'roost', 'Dragon roost', 'Unlocks the Dragon roost. Your breath burns hotter.', 1, 80, 64, 56, ['s_walls', 's_arrow'], { roost: 1 }, 'flame', 0, true),
  S('stone', 'start', 'Standing watch', 'Start with an archer tower.', 1, 85, 90, 48, ['s_bomb'], { watch: 1 }, 'banner'),
  S('stone', 'storm', 'Storm obelisk', 'Unlocks the Storm obelisk. Lightning leaps between foes.', 1, 110, 14, 46, ['beacon'], { storm: 1 }, 'bolt', 0, true),
  S('stone', 's_magic', 'Runes', 'Frost, Storm and Sun towers deal {}% more.', 4, 55, 34, 38, ['storm', 's_army'], { magic: 0.08 }, 'crystal', 8),
  S('stone', 'shrine', 'Moon well', 'Unlocks the Moon well. It mends what stands beside it.', 1, 120, 66, 40, ['roost', 'start'], { shrine: 1 }, 'moon', 0, true),
  S('stone', 's_mend', 'Night shift', 'The keep mends {}% more each dawn.', 3, 45, 86, 30, ['shrine', 'start'], { mend: 0.08 }, 'heart', 8),
  S('stone', 's_range', 'High towers', 'Towers see {}% further.', 3, 85, 50, 26, ['s_magic', 'shrine'], { range: 0.04 }, 'reach', 4),
  S('stone', 'lance', 'Sun lance', 'Unlocks the Sun lance. Its beam burns hotter the longer it holds.', 1, 200, 26, 18, ['s_magic', 's_range'], { lance: 1 }, 'corona', 0, true),
  S('stone', 's_rate', 'Drill masters', 'All towers fire {}% faster.', 4, 95, 64, 12, ['s_range'], { rate: 0.04 }, 'drum', 4, true),
  // a crown
  S('gold', 'gold1', 'Old coin', 'Start each level with {} more gold.', 5, 12, 50, 88, [], { gold: 10 }, 'coin', 10, true),
  S('gold', 'land', 'Wide shores', 'Raising land costs {}% less.', 4, 24, 24, 80, ['gold1'], { land: 0.05 }, 'up', 5),
  S('gold', 'market', 'Market', 'Unlocks the Market. It earns for its neighbours.', 1, 42, 76, 80, ['gold1'], { market: 1 }, 'coin', 0, true),
  S('gold', 'g_farm', 'Fat harvest', 'Farms and mills pay {}% more.', 4, 26, 50, 70, ['gold1'], { farm: 0.08 }, 'wheat', 8),
  S('gold', 'g_ruin', 'Grave goods', 'Ruins hold {}% more gold.', 3, 28, 10, 64, ['land'], { ruin: 0.3 }, 'skull', 30),
  S('gold', 'g_loot', 'Looters', 'Foes drop {}% more gold.', 4, 38, 90, 64, ['market'], { loot: 0.08 }, 'soul', 8),
  S('gold', 'g_mine', 'Deep veins', 'Mines pay {}% more.', 4, 30, 32, 58, ['land', 'g_farm'], { mine: 0.08 }, 'crystal', 8),
  S('gold', 'g_dawn', 'Morning tithe', '{} more gold every dawn.', 3, 34, 68, 58, ['market', 'g_farm'], { dawn: 4 }, 'sun', 4),
  S('gold', 'g_build', 'Master builders', 'New buildings cost {}% less.', 4, 48, 18, 44, ['g_ruin', 'g_mine'], { build: 0.03 }, 'wall', 3),
  S('gold', 'ember', 'Ember sense', 'Earn {}% more embers.', 5, 60, 50, 44, ['g_mine', 'g_dawn'], { ember: 0.06 }, 'ember', 6, true),
  S('gold', 'g_luck', "Dragon's nose", 'Chests hold rare things {}% more often.', 3, 105, 82, 44, ['g_loot', 'g_dawn'], { luck: 0.12 }, 'dice', 12),
  S('gold', 'g_up', 'Guild prices', 'Upgrades cost {}% less.', 4, 58, 32, 28, ['g_build', 'ember'], { up: 0.03 }, 'up', 3),
  S('gold', 'g_scale', 'Shed scales', 'Chests hold {}% more scales.', 3, 55, 68, 28, ['g_luck', 'ember'], { scales: 0.2 }, 'shield', 20),
  S('gold', 'g_int', 'Hoard sense', 'Gold you keep grows {}% each dawn, up to 25 gold.', 3, 90, 50, 13, ['g_up', 'g_scale'], { interest: 0.05 }, 'coin', 5, true),
  // an eye
  S('fate', 'soul', 'Soul sense', 'Souls give {}% more.', 5, 14, 50, 88, [], { soul: 0.04 }, 'soul', 4, true),
  S('fate', 'reroll', 'Second glance', 'Reroll your choices {}× a night.', 3, 42, 26, 80, ['soul'], { rerolls: 1 }, 'dice', 1),
  S('fate', 'r_dmg', 'Sworn rider', 'Your rider deals {}% more damage.', 5, 28, 74, 80, ['soul'], { rider: 0.08 }, 'sword', 8),
  S('fate', 'b_trail', 'Ember trail', 'New power: you leave fire behind you as you fly.', 1, 45, 50, 70, ['soul'], { 'b:trail': 1 }, 'dive', 0, true),
  S('fate', 'magnet', 'Long reach', 'Draw souls from {}% further.', 3, 20, 8, 68, ['reroll'], { magnet: 0.15 }, 'orbit', 15),
  S('fate', 'r_xp', 'Quick study', 'Your rider learns {}% faster.', 3, 38, 92, 68, ['r_dmg'], { rxp: 0.12 }, 'star', 12),
  S('fate', 'b_nova', 'Heartbeat', 'New power: a ring of force bursts from you.', 1, 60, 32, 58, ['reroll', 'b_trail'], { 'b:nova': 1 }, 'orbit', 0, true),
  S('fate', 'b_vamp', 'Drink flame', 'New power: slaying heals you.', 1, 55, 68, 58, ['r_dmg', 'b_trail'], { 'b:vamp': 1 }, 'heart', 0, true),
  S('fate', 'rare', 'Bright omens', 'Rare and epic powers come {}% more often.', 3, 60, 14, 46, ['magnet', 'b_nova'], { rare: 0.15 }, 'star', 15),
  S('fate', 'b_quake', "Keep's wrath", 'New power: struck, the keep strikes back.', 1, 80, 50, 46, ['b_nova', 'b_vamp'], { 'b:quake': 1 }, 'keep', 0, true),
  S('fate', 'b_midas', 'Midas flame', 'New power: Inferno and Dive turn foes to gold.', 1, 75, 86, 46, ['r_xp', 'b_vamp'], { 'b:midas': 1 }, 'coin', 0, true),
  S('fate', 'b_vortex', 'Firestorm', 'New power: a whirl of flame roams and drags foes in.', 1, 115, 30, 32, ['rare', 'b_quake'], { 'b:vortex': 1 }, 'wild', 0, true),
  S('fate', 'b_guard', 'Spirit guard', 'New power: the fallen rise as your knights.', 1, 115, 70, 32, ['b_midas', 'b_quake'], { 'b:guard': 1 }, 'shield', 0, true),
  S('fate', 'gift', 'First gift', 'Begin every level with {} free power.', 2, 140, 14, 20, ['b_vortex'], { gift: 1 }, 'skull', 1),
  S('fate', 'b_brood', 'Brood', 'New power: hatchlings hunt at your side.', 1, 190, 50, 18, ['b_vortex', 'b_guard'], { 'b:brood': 1 }, 'wing', 0, true),
  S('fate', 'four', 'Fourth fate', 'Choose from four powers, not three.', 1, 260, 86, 20, ['b_guard'], { four: 1 }, 'dice', 0, true),
];
export const STAR = Object.fromEntries(STARS.map(s => [s.id, s])) as Record<string, Star>;
export type Ranks = Record<string, number>;
const GROW = [1, 1.6, 2.4, 3.4, 4.6];
/** Price of the next rank. */
export const starCost = (s: Star, rank: number) => (rank >= s.max ? Infinity : Math.round(s.cost * GROW[rank]));
export const starOpen = (s: Star, r: Ranks) => !s.from.length || s.from.some(f => (r[f] || 0) > 0);
export const starLine = (s: Star, rank: number) => s.line.replace('{}', String(Math.round((s.v || 0) * Math.max(1, rank)))).replace('1 free power', 'a free power').replace('2 free power', '2 free powers').replace('1 seconds', '1 second').replace('1× a night', 'once a night').replace('2× a night', 'twice a night').replace('3× a night', 'three times a night');
export const totalCost = STARS.reduce((n, s) => { for (let i = 0; i < s.max; i++) n += starCost(s, i); return n; }, 0);
export const spent = (r: Ranks) => STARS.reduce((n, s) => { for (let i = 0; i < Math.min(s.max, r[s.id] || 0); i++) n += starCost(s, i); return n; }, 0);

/** The first version had one tree of 24 on/off stars. Each becomes ranks worth at least as much. */
const OLD: Record<string, Ranks> = {
  heart: { f_heart: 2 }, might1: { f_heart: 5 }, might2: { f_white: 3 }, gold1: { gold1: 2 }, gold2: { gold1: 5 }, keep1: { keep1: 3 }, keep2: { keep1: 5, s_walls: 1 }, army: { s_army: 3 }, start: { start: 1 },
  reroll: { reroll: 1 }, fury: { f_fury: 1, f_start: 3 }, four: { four: 1, r_dmg: 1 }, land: { land: 4 }, ember: { ember: 4 }, vigor: { f_hide: 3 }, dive: { f_dive: 3 }, gift: { gift: 1, b_trail: 1 },
  frost: { frost: 1 }, beacon: { beacon: 1 }, storm: { storm: 1 }, market: { market: 1 }, roost: { roost: 1 }, rime: { rime: 1 }, volt: { volt: 1 },
};
export function migrateStars(old: Record<string, unknown>): Ranks {
  const r: Ranks = {};
  for (const [k, v] of Object.entries(old)) if (v && OLD[k]) for (const [id, n] of Object.entries(OLD[k])) r[id] = Math.max(r[id] || 0, n);
  return r;
}
export function addPerks(out: Perks, pk: Perks, k = 1) { for (const [id, v] of Object.entries(pk)) out[id] = (out[id] || 0) + v * k; return out; }
export function starPerks(r: Ranks): Perks { const o: Perks = {}; for (const s of STARS) if (r[s.id]) addPerks(o, s.pk, Math.min(s.max, r[s.id])); return o; }

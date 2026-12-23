/** All game data: terrain, buildings, foes, boons, the star tree. Numbers live here, rules live in game.ts. */
/** The handful of numbers that set overall difficulty. Tuned with `npm run balance`. */
export const TUNE = { swarm: 3.2, thin: 0.4, count: 1, hpLin: 0.15, hpPow: 1.9, hpK: 0.19, breath: 15, gold: 0.75, foeDmg: 0.09, citadel: 1.35, tower: 2, startGold: 70, bossHp: 1 };
export type Terrain = 'meadow' | 'forest' | 'hill' | 'mountain' | 'water' | 'crystal' | 'ruin' | 'bridge' | 'dark';
export type BKind = 'farm' | 'mine' | 'market' | 'archer' | 'bombard' | 'frost' | 'storm' | 'beacon' | 'barracks' | 'roost' | 'wall';
export type EKind = 'husk' | 'skitter' | 'brute' | 'wing' | 'spitter' | 'gnawer' | 'herald' | 'colossus' | 'nightwyrm' | 'ward' | 'spire' | 'heart';
export type Breed = 'cinder' | 'rime' | 'volt';

export const TERRAIN: Record<Terrain, { name: string; line: string; walk: boolean; cost: number }> = {
  meadow: { name: 'Meadow', line: 'Open ground. Build anything here.', walk: true, cost: 0 },
  forest: { name: 'Forest', line: 'Slows the horde. Archers beside it hit 10% harder.', walk: true, cost: 1 },
  hill: { name: 'Hill', line: 'Towers here see 20% further and hit 10% harder.', walk: true, cost: 4 },
  mountain: { name: 'Mountain', line: 'Nothing walks through. Only mines fit here.', walk: false, cost: 4 },
  water: { name: 'Lake', line: 'Nothing walks through. Farms beside it earn 2 more.', walk: false, cost: 2 },
  crystal: { name: 'Crystal', line: 'Frost, Storm, Beacon and Roost are 35% stronger here.', walk: true, cost: 6 },
  ruin: { name: 'Old ruin', line: 'Something is buried here. Raise it to find out.', walk: true, cost: 8 },
  bridge: { name: 'Bridge of light', line: '', walk: true, cost: 0 },
  dark: { name: 'Blighted ground', line: '', walk: true, cost: 0 },
};

export interface BDef {
  name: string; line: string; cost: number[]; hp: number[]; role: 'gold' | 'defence';
  dmg?: number[]; rate?: number[]; range?: number[]; radius?: number[]; income?: number[]; unlock?: boolean;
  spec?: [{ id: string; name: string; line: string }, { id: string; name: string; line: string }];
}
export const BUILD: Record<BKind, BDef> = {
  farm: { name: 'Farm', line: 'Gold every dawn. More beside lakes and farms.', role: 'gold', cost: [18, 28, 45], hp: [80, 140, 220], income: [6, 11, 18] },
  mine: { name: 'Mine', line: 'Rich, but only fits on a mountain.', role: 'gold', cost: [32, 42, 64], hp: [140, 220, 320], income: [12, 20, 31] },
  market: { name: 'Market', line: 'Earns for each farm, mine or market beside it.', role: 'gold', cost: [40, 50, 80], hp: [90, 150, 230], income: [4, 6, 9], unlock: true },
  archer: {
    name: 'Archer tower', line: 'Fast and cheap. Hits flyers.', role: 'defence', cost: [25, 35, 60], hp: [130, 220, 340],
    dmg: [7, 13, 21], rate: [1.15, 1.3, 1.5], range: [7.5, 8, 8.5],
    spec: [{ id: 'longbow', name: 'Longbow', line: 'Reaches 35% further. One shot in four hits triple.' }, { id: 'volley', name: 'Volley', line: 'Looses three arrows at three foes.' }],
  },
  bombard: {
    name: 'Bombard', line: 'Slow, heavy blasts. Ground only.', role: 'defence', cost: [42, 55, 90], hp: [150, 250, 380],
    dmg: [28, 50, 82], rate: [0.42, 0.45, 0.5], range: [8, 8.5, 9], radius: [2, 2.25, 2.6],
    spec: [{ id: 'mortar', name: 'Great mortar', line: 'Blasts are 50% wider and stun.' }, { id: 'napalm', name: 'Dragonfire shot', line: 'Every blast leaves the ground burning.' }],
  },
  frost: {
    name: 'Frost spire', line: 'Pulses cold. Slows everything near.', role: 'defence', cost: [38, 48, 76], hp: [130, 220, 330],
    dmg: [6, 11, 18], rate: [0.8, 0.85, 0.95], range: [5.2, 5.7, 6.3], unlock: true,
    spec: [{ id: 'blizzard', name: 'Blizzard', line: 'Reaches 30% further and slows harder.' }, { id: 'shatter', name: 'Shatter', line: 'Chilled foes take 35% more damage from everything.' }],
  },
  storm: {
    name: 'Storm obelisk', line: 'Lightning leaps from foe to foe.', role: 'defence', cost: [58, 70, 110], hp: [130, 220, 330],
    dmg: [22, 38, 62], rate: [0.55, 0.6, 0.68], range: [7.5, 8, 8.5], unlock: true,
    spec: [{ id: 'tempest', name: 'Tempest', line: 'Leaps to four more foes.' }, { id: 'smite', name: 'Smite', line: 'One bolt, four times the damage.' }],
  },
  beacon: { name: 'Beacon', line: 'Towers beside it fire faster.', role: 'defence', cost: [34, 44, 70], hp: [120, 190, 280], rate: [0.2, 0.32, 0.45], unlock: true },
  barracks: {
    name: 'Barracks', line: 'Knights hold the line, then march on the citadel.', role: 'defence', cost: [38, 48, 78], hp: [170, 270, 400], dmg: [7, 12, 19],
    spec: [{ id: 'paladin', name: 'Paladins', line: 'Twice as tough and they heal.' }, { id: 'ranger', name: 'Rangers', line: 'Fight from afar with bows.' }],
  },
  roost: { name: 'Dragon roost', line: 'Your dragon burns hotter. One per castle.', role: 'defence', cost: [50, 70, 110], hp: [160, 260, 380], dmg: [0.14, 0.26, 0.42], unlock: true },
  wall: { name: 'Wall', line: 'Bars the road. The horde goes round or breaks it.', role: 'defence', cost: [7, 11, 18], hp: [180, 380, 740] },
};
export const BKINDS = Object.keys(BUILD) as BKind[];
export const KEEP = { hp: [420, 720, 1150, 1800], cost: [55, 120, 230], dmg: [8, 15, 26, 42], range: 8, names: ['Old Keep', 'Keep', 'Castle', 'Citadel of Light'] };

export interface EDef {
  name: string; line: string; hp: number; speed: number; dmg: number; gold: number; soul: number; r: number; cost: number;
  fly?: boolean; armor?: number; target?: 'gold' | 'tower'; ranged?: number; boss?: boolean; fixed?: boolean;
}
export const FOE: Record<EKind, EDef> = {
  husk: { name: 'Husk', line: 'Walks. Hits. Many of them.', hp: 22, speed: 1.55, dmg: 6, gold: 1, soul: 1, r: 0.45, cost: 1 },
  skitter: { name: 'Skitter', line: 'Fast and frail. Comes in packs.', hp: 11, speed: 3.1, dmg: 3, gold: 0.4, soul: 0.6, r: 0.35, cost: 0.6 },
  brute: { name: 'Brute', line: 'Armoured. Arrows barely scratch it.', hp: 150, speed: 0.95, dmg: 24, gold: 4, soul: 5, r: 0.8, cost: 5, armor: 5, target: 'tower' },
  wing: { name: 'Gloomwing', line: 'Flies straight over your walls.', hp: 20, speed: 2.3, dmg: 6, gold: 1, soul: 1.4, r: 0.5, cost: 1.5, fly: true },
  spitter: { name: 'Spitter', line: 'Spits at you and your towers from afar.', hp: 34, speed: 1.35, dmg: 12, gold: 2, soul: 2, r: 0.5, cost: 2.4, ranged: 6.5 },
  gnawer: { name: 'Gnawer', line: 'Hunts farms, mines and markets.', hp: 30, speed: 2.1, dmg: 9, gold: 1, soul: 1.3, r: 0.45, cost: 1.6, target: 'gold' },
  herald: { name: 'Herald', line: 'Heals and hurries the horde. Burn it first.', hp: 95, speed: 1.25, dmg: 6, gold: 5, soul: 5, r: 0.6, cost: 5 },
  colossus: { name: 'Gorm, the Colossus', line: 'Its slam breaks walls. Fly clear of the ring.', hp: 1150, speed: 0.72, dmg: 70, gold: 45, soul: 26, r: 1.6, cost: 0, armor: 4, boss: true, target: 'tower' },
  nightwyrm: { name: 'Vesh, the Nightwyrm', line: 'A dragon like you, gone dark. It hunts you.', hp: 1500, speed: 4.6, dmg: 14, gold: 70, soul: 40, r: 1.3, cost: 0, fly: true, boss: true },
  ward: { name: 'Ward', line: 'Break all three to open the Heart.', hp: 620, speed: 0, dmg: 0, gold: 0, soul: 10, r: 1.0, cost: 0, fixed: true },
  spire: { name: 'Bone spire', line: 'Shoots at your dragon.', hp: 260, speed: 0, dmg: 13, gold: 0, soul: 6, r: 0.8, cost: 0, fixed: true, ranged: 11 },
  heart: { name: 'The Hollow Heart', line: '', hp: 3600, speed: 0, dmg: 15, gold: 0, soul: 0, r: 1.9, cost: 0, fixed: true, boss: true },
};

export type Rarity = 'common' | 'rare' | 'epic' | 'fusion';
export interface Boon { id: string; name: string; line: string; max: number; rar: Rarity; kind: 'dragon' | 'castle'; icon: string; needs?: [string, number][]; not?: Breed }
export const BOONS: Boon[] = [
  { id: 'heat', name: 'Hotter blood', line: 'Breath deals 25% more damage.', max: 5, rar: 'common', kind: 'dragon', icon: 'flame' },
  { id: 'reach', name: 'Long breath', line: 'Breath reaches 18% further.', max: 3, rar: 'common', kind: 'dragon', icon: 'reach' },
  { id: 'maw', name: 'Wide maw', line: 'Breath spreads 30% wider.', max: 3, rar: 'common', kind: 'dragon', icon: 'maw' },
  { id: 'swift', name: 'Swift wings', line: 'Fly 14% faster.', max: 3, rar: 'common', kind: 'dragon', icon: 'wing' },
  { id: 'scales', name: 'Thick scales', line: '35 more health, 12% less damage taken.', max: 3, rar: 'common', kind: 'dragon', icon: 'shield' },
  { id: 'magnet', name: 'Soul hunger', line: 'Draw souls from 60% further. Souls give 10% more.', max: 2, rar: 'common', kind: 'dragon', icon: 'soul' },
  { id: 'hunger', name: 'Rising fury', line: 'Inferno charges 35% faster.', max: 3, rar: 'common', kind: 'dragon', icon: 'inferno' },
  { id: 'comet', name: 'Comet tail', line: 'Dives burn wider, longer and hotter.', max: 3, rar: 'common', kind: 'dragon', icon: 'dive' },
  { id: 'twin', name: 'Twin dive', line: 'Hold one more dive.', max: 2, rar: 'rare', kind: 'dragon', icon: 'dive2' },
  { id: 'chill', name: 'Frost fang', line: 'Breath slows foes by 30%.', max: 1, rar: 'rare', kind: 'dragon', icon: 'frost', not: 'rime' },
  { id: 'wild', name: 'Wildfire', line: 'Foes that die burning set their neighbours alight.', max: 2, rar: 'rare', kind: 'dragon', icon: 'wild' },
  { id: 'orbit', name: 'Ember ring', line: 'Two blazing orbs circle you.', max: 3, rar: 'rare', kind: 'dragon', icon: 'orbit' },
  { id: 'bolt', name: 'Stormscale', line: 'Lightning leaps from you to a nearby foe.', max: 3, rar: 'rare', kind: 'dragon', icon: 'bolt' },
  { id: 'exec', name: 'Final flame', line: 'Foes below a third health take 60% more from breath.', max: 1, rar: 'rare', kind: 'dragon', icon: 'skull' },
  { id: 'meteor', name: 'Meteor heart', line: 'A meteor falls on the horde every few seconds.', max: 3, rar: 'epic', kind: 'dragon', icon: 'meteor' },
  { id: 'phoenix', name: 'Phoenix', line: 'Once a night, burst back to life when you fall.', max: 1, rar: 'epic', kind: 'dragon', icon: 'phoenix' },
  { id: 'arrows', name: 'Keen arrows', line: 'Archers and the keep deal 25% more.', max: 3, rar: 'common', kind: 'castle', icon: 'arrow' },
  { id: 'powder', name: 'Black powder', line: 'Bombards blast 20% wider and harder.', max: 3, rar: 'common', kind: 'castle', icon: 'bomb' },
  { id: 'drums', name: 'War drums', line: 'All towers fire 10% faster.', max: 4, rar: 'common', kind: 'castle', icon: 'drum' },
  { id: 'stone', name: 'Living stone', line: 'Buildings are 30% tougher and mend themselves.', max: 3, rar: 'common', kind: 'castle', icon: 'wall' },
  { id: 'hoard', name: 'Golden hoard', line: 'Foes drop 25% more gold.', max: 3, rar: 'common', kind: 'castle', icon: 'coin' },
  { id: 'harvest', name: 'Harvest moon', line: '20% more gold every dawn.', max: 3, rar: 'common', kind: 'castle', icon: 'wheat' },
  { id: 'oath', name: "Knights' oath", line: 'Knights are 35% stronger. Each barracks trains one more.', max: 3, rar: 'common', kind: 'castle', icon: 'sword' },
  { id: 'banner', name: 'Dragon banner', line: 'Towers near you fire 35% faster.', max: 2, rar: 'rare', kind: 'castle', icon: 'banner' },
  { id: 'thorns', name: 'Thorned walls', line: 'Buildings hurt whatever strikes them.', max: 2, rar: 'rare', kind: 'castle', icon: 'thorn' },
  { id: 'arcane', name: 'Deep magic', line: 'Frost and Storm towers are 30% stronger.', max: 3, rar: 'rare', kind: 'castle', icon: 'crystal' },
  { id: 'stand', name: 'Last stand', line: 'While the keep is below half, all damage is up 40%.', max: 1, rar: 'epic', kind: 'castle', icon: 'keep' },
  { id: 'sunfire', name: 'Sunfire', line: 'Your breath turns white and deals 80% more.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'sun', needs: [['heat', 3], ['maw', 1]] },
  { id: 'starfall', name: 'Starfall', line: 'Meteors fall three at a time.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'starfall', needs: [['meteor', 2], ['hunger', 1]] },
  { id: 'thunder', name: 'Thunderhead', line: 'Your lightning leaps through six foes.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'thunder', needs: [['bolt', 2], ['swift', 1]] },
  { id: 'corona', name: 'Corona', line: 'Orbs double, grow and spin faster.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'corona', needs: [['orbit', 2], ['comet', 1]] },
];
export const BOON = Object.fromEntries(BOONS.map(b => [b.id, b])) as Record<string, Boon>;

export const BREEDS: Record<Breed, { name: string; title: string; line: string }> = {
  cinder: { name: 'Cinder', title: 'Fire dragon', line: 'Sets the horde alight. Burning foes keep burning.' },
  rime: { name: 'Rime', title: 'Frost dragon', line: 'Slows and freezes whatever it breathes on.' },
  volt: { name: 'Volt', title: 'Storm dragon', line: 'Faster. Its breath leaps between foes.' },
};

/** The constellation. x/y are 0..100 on the star map and trace a dragon. */
export interface Star { id: string; name: string; line: string; cost: number; x: number; y: number; from: string[]; big?: boolean }
export const STARS: Star[] = [
  { id: 'heart', name: 'Dragonheart', line: 'Breath deals 10% more damage.', cost: 10, x: 47, y: 47, from: [], big: true },
  { id: 'gold1', name: 'Old coin', line: 'Start with 20 more gold.', cost: 12, x: 37, y: 53, from: ['heart'] },
  { id: 'frost', name: 'Frost spire', line: 'Unlocks the Frost spire.', cost: 35, x: 28, y: 61, from: ['gold1'], big: true },
  { id: 'keep1', name: 'Deep roots', line: 'The keep has 20% more health.', cost: 30, x: 22, y: 71, from: ['frost'] },
  { id: 'beacon', name: 'Beacon', line: 'Unlocks the Beacon.', cost: 55, x: 27, y: 81, from: ['keep1'], big: true },
  { id: 'start', name: 'Standing watch', line: 'Start with an archer tower.', cost: 75, x: 38, y: 87, from: ['beacon'] },
  { id: 'keep2', name: 'Bedrock', line: 'The keep has 30% more health.', cost: 110, x: 50, y: 88, from: ['start'] },
  { id: 'army', name: 'Sworn swords', line: 'Knights are 30% stronger.', cost: 100, x: 60, y: 82, from: ['keep2'] },
  { id: 'might1', name: 'White flame', line: 'Breath deals 12% more damage.', cost: 35, x: 55, y: 38, from: ['heart'] },
  { id: 'reroll', name: 'Second glance', line: 'Reroll your choices once a night.', cost: 40, x: 62, y: 29, from: ['might1'] },
  { id: 'storm', name: 'Storm obelisk', line: 'Unlocks the Storm obelisk.', cost: 85, x: 70, y: 21, from: ['reroll'], big: true },
  { id: 'might2', name: 'Star flame', line: 'Breath deals 15% more damage.', cost: 125, x: 81, y: 17, from: ['storm'] },
  { id: 'fury', name: 'Born furious', line: 'Begin each night with Inferno half charged.', cost: 100, x: 90, y: 24, from: ['might2'] },
  { id: 'four', name: 'Fourth fate', line: 'Choose from four boons, not three.', cost: 195, x: 83, y: 32, from: ['might2'], big: true },
  { id: 'market', name: 'Market', line: 'Unlocks the Market.', cost: 40, x: 40, y: 35, from: ['heart'], big: true },
  { id: 'land', name: 'Wide shores', line: 'Raising land costs 20% less.', cost: 50, x: 31, y: 25, from: ['market'] },
  { id: 'gold2', name: 'Buried chest', line: 'Start with 30 more gold.', cost: 65, x: 20, y: 18, from: ['land'] },
  { id: 'rime', name: 'Rime', line: 'Hatches the frost dragon.', cost: 125, x: 9, y: 24, from: ['gold2'], big: true },
  { id: 'ember', name: 'Ember sense', line: 'Earn 25% more embers.', cost: 85, x: 14, y: 36, from: ['rime', 'gold2'] },
  { id: 'vigor', name: 'Iron hide', line: 'Your dragon has 40 more health.', cost: 35, x: 60, y: 54, from: ['heart'] },
  { id: 'roost', name: 'Dragon roost', line: 'Unlocks the Dragon roost.', cost: 65, x: 70, y: 48, from: ['vigor'], big: true },
  { id: 'dive', name: 'Sky hunter', line: 'Dive recharges 25% faster.', cost: 70, x: 81, y: 50, from: ['roost'] },
  { id: 'volt', name: 'Volt', line: 'Hatches the storm dragon.', cost: 180, x: 91, y: 58, from: ['dive'], big: true },
  { id: 'gift', name: 'First gift', line: 'Begin every run with a free boon.', cost: 155, x: 82, y: 66, from: ['volt', 'dive'] },
];
export const STAR = Object.fromEntries(STARS.map(s => [s.id, s])) as Record<string, Star>;

export const DREAD = [
  'The gloom as it is.',
  'Foes grow tougher with every step.',
  'And one more rift opens.',
  'And foes move 10% faster.',
  'And you start with 25 less gold.',
  'And foes hit 25% harder.',
  'And the horde is a fifth larger.',
  'And the keep never mends.',
  'And bosses have half again the health.',
];

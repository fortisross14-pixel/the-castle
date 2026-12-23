/** Terrain, buildings, foes, powers. Numbers live here, rules live in game.ts. Levels, stars and gear have their own files. */
/** The handful of numbers that set overall difficulty. Tuned with `npm run balance`. */
export const TUNE = { swarm: 3.2, thin: 0.4, count: 1, hpLin: 0.15, hpPow: 1.9, hpK: 0.19, breath: 15, gold: 0.75, foeDmg: 0.09, citadel: 1.35, tower: 2, startGold: 70, bossHp: 1, rider: 11 };
export type Terrain = 'meadow' | 'forest' | 'hill' | 'mountain' | 'water' | 'crystal' | 'ruin' | 'bridge' | 'dark';
export type BKind = 'farm' | 'mine' | 'market' | 'archer' | 'bombard' | 'frost' | 'storm' | 'beacon' | 'barracks' | 'roost' | 'wall' | 'mill' | 'lance' | 'shrine';
export type EKind = 'husk' | 'skitter' | 'brute' | 'wing' | 'spitter' | 'gnawer' | 'herald' | 'colossus' | 'nightwyrm' | 'crab' | 'jelly' | 'ram' | 'golem' | 'shard' | 'puffcap' | 'moth' | 'worm' | 'blinker' | 'kraken' | 'giant' | 'queen' | 'tripod' | 'ward' | 'spire' | 'heart';
export type Breed = 'cinder' | 'rime' | 'volt';

export const TERRAIN: Record<Terrain, { name: string; line: string; walk: boolean; cost: number }> = {
  meadow: { name: 'Meadow', line: 'Open ground. Build anything here.', walk: true, cost: 0 },
  forest: { name: 'Forest', line: 'Slows the horde. Archers beside it hit 10% harder.', walk: true, cost: 1 },
  hill: { name: 'Hill', line: 'Towers here see 20% further and hit 10% harder.', walk: true, cost: 4 },
  mountain: { name: 'Mountain', line: 'Nothing walks through. Only mines fit here.', walk: false, cost: 4 },
  water: { name: 'Lake', line: 'Nothing walks through. A mill fits here. Farms beside it earn 2 more.', walk: false, cost: 2 },
  crystal: { name: 'Crystal', line: 'Magic towers, Beacons and Roosts are 35% stronger here.', walk: true, cost: 6 },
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
  mill: { name: 'Water mill', line: 'Fits on water. Earns 2 more for each pool beside it.', role: 'gold', cost: [24, 32, 50], hp: [90, 150, 230], income: [7, 12, 20] },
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
  lance: {
    name: 'Sun lance', line: 'A beam that burns hotter the longer it holds. Best against giants.', role: 'defence', cost: [66, 80, 125], hp: [140, 230, 350],
    dmg: [6, 10.5, 17], rate: [1, 1, 1], range: [8, 8.5, 9], unlock: true,
    spec: [{ id: 'prism', name: 'Prism', line: 'Splits into three beams.' }, { id: 'zenith', name: 'Zenith', line: 'Grows twice as hot.' }],
  },
  shrine: { name: 'Moon well', line: 'Mends the buildings beside it, and your dragon when it is near.', role: 'defence', cost: [36, 46, 72], hp: [140, 230, 350], unlock: true },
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
  crab: { name: 'Shellback', line: 'Hides in its shell when hurt. Come back to it.', hp: 48, speed: 1.4, dmg: 10, gold: 2, soul: 2.2, r: 0.55, cost: 2.4, armor: 2 },
  jelly: { name: 'Drifter', line: 'Floats in. Its sting shuts a tower down.', hp: 26, speed: 1.5, dmg: 4, gold: 1.4, soul: 1.8, r: 0.5, cost: 2, fly: true, target: 'tower' },
  ram: { name: 'Hornhead', line: 'The longer it runs, the harder it hits. Slow it.', hp: 46, speed: 1.3, dmg: 14, gold: 1.8, soul: 2, r: 0.55, cost: 2.2 },
  golem: { name: 'Ice golem', line: 'Breaks into three when it falls.', hp: 120, speed: 1.0, dmg: 20, gold: 3, soul: 3, r: 0.8, cost: 5, armor: 3, target: 'tower' },
  shard: { name: 'Shard', line: 'A piece of golem, still angry.', hp: 16, speed: 2.4, dmg: 5, gold: 0.4, soul: 0.6, r: 0.35, cost: 0.8 },
  puffcap: { name: 'Puffcap', line: 'Bursts into spores that heal the horde.', hp: 28, speed: 1.6, dmg: 7, gold: 1.2, soul: 1.4, r: 0.48, cost: 1.6 },
  moth: { name: 'Lampmoth', line: 'Drawn to your fire. It hunts you, not the keep.', hp: 16, speed: 3.4, dmg: 7, gold: 0.8, soul: 1.2, r: 0.45, cost: 1.4, fly: true },
  worm: { name: 'Burrower', line: 'Tunnels under your walls. Nothing can touch it below.', hp: 60, speed: 1.9, dmg: 13, gold: 2, soul: 2.2, r: 0.55, cost: 2.6 },
  blinker: { name: 'Blinker', line: 'Struck, it leaps ahead through space.', hp: 34, speed: 1.6, dmg: 9, gold: 1.6, soul: 1.8, r: 0.45, cost: 2 },
  kraken: { name: 'Maw of the Deep', line: 'It rises where it likes. Fly to it.', hp: 1250, speed: 0, dmg: 22, gold: 60, soul: 34, r: 1.7, cost: 0, boss: true },
  giant: { name: 'Hroth, the Avalanche', line: 'Its slam freezes your towers.', hp: 1500, speed: 0.78, dmg: 60, gold: 60, soul: 34, r: 1.7, cost: 0, armor: 4, boss: true, target: 'tower' },
  queen: { name: 'Ysme, the Moth Queen', line: 'Her brood never ends. End her.', hp: 1450, speed: 3.6, dmg: 13, gold: 70, soul: 38, r: 1.4, cost: 0, fly: true, boss: true },
  tripod: { name: 'Xul, the Strider', line: 'It steps over everything. Watch where it looks.', hp: 1700, speed: 0.95, dmg: 46, gold: 80, soul: 42, r: 1.5, cost: 0, armor: 5, boss: true },
  ward: { name: 'Ward', line: 'Break all three to open the Heart.', hp: 620, speed: 0, dmg: 0, gold: 0, soul: 10, r: 1.0, cost: 0, fixed: true },
  spire: { name: 'Bone spire', line: 'Shoots at your dragon.', hp: 260, speed: 0, dmg: 13, gold: 0, soul: 6, r: 0.8, cost: 0, fixed: true, ranged: 11 },
  heart: { name: 'The Hollow Heart', line: '', hp: 3600, speed: 0, dmg: 15, gold: 0, soul: 0, r: 1.9, cost: 0, fixed: true, boss: true },
};

export type Rarity = 'common' | 'rare' | 'epic' | 'fusion';
export interface Boon { id: string; name: string; line: string; max: number; rar: Rarity; kind: 'dragon' | 'castle'; icon: string; needs?: [string, number][]; not?: Breed; star?: boolean }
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
  // these wait among the stars of Fate
  { id: 'trail', name: 'Ember trail', line: 'You leave burning ground behind you as you fly.', max: 2, rar: 'rare', kind: 'dragon', icon: 'wild', star: true },
  { id: 'nova', name: 'Heartbeat', line: 'Every few seconds a ring of force bursts from you.', max: 3, rar: 'rare', kind: 'dragon', icon: 'orbit', star: true },
  { id: 'vamp', name: 'Drink flame', line: 'Every foe you slay heals you.', max: 2, rar: 'rare', kind: 'dragon', icon: 'heart', star: true },
  { id: 'midas', name: 'Midas flame', line: 'Inferno and Dive turn what they slay to gold.', max: 1, rar: 'rare', kind: 'dragon', icon: 'coin', star: true },
  { id: 'vortex', name: 'Firestorm', line: 'A whirl of flame roams the land and drags foes in.', max: 3, rar: 'epic', kind: 'dragon', icon: 'inferno', star: true },
  { id: 'brood', name: 'Brood', line: 'A hatchling flies beside you and hunts.', max: 3, rar: 'epic', kind: 'dragon', icon: 'phoenix', star: true },
  { id: 'quake', name: "Keep's wrath", line: 'When the keep is struck, it blasts everything near.', max: 2, rar: 'rare', kind: 'castle', icon: 'keep', star: true },
  { id: 'guard', name: 'Spirit guard', line: 'Every 40 foes slain, a spirit knight rises to fight for you.', max: 2, rar: 'epic', kind: 'castle', icon: 'sword', star: true },
  { id: 'sunfire', name: 'Sunfire', line: 'Your breath turns white and deals 80% more.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'sun', needs: [['heat', 3], ['maw', 1]] },
  { id: 'starfall', name: 'Starfall', line: 'Meteors fall three at a time.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'starfall', needs: [['meteor', 2], ['hunger', 1]] },
  { id: 'thunder', name: 'Thunderhead', line: 'Your lightning leaps through six foes.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'thunder', needs: [['bolt', 2], ['swift', 1]] },
  { id: 'corona', name: 'Corona', line: 'Orbs double, grow and spin faster.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'corona', needs: [['orbit', 2], ['comet', 1]] },
  { id: 'horizon', name: 'Eye of the storm', line: 'Your Firestorm doubles in size and never rests.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'thunder', needs: [['vortex', 2], ['magnet', 1]] },
  { id: 'flight', name: 'Dragonflight', line: 'Your hatchlings grow up. They hit twice as hard.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'wing', needs: [['brood', 2], ['swift', 1]] },
  { id: 'winter', name: 'Heart of thunder', line: 'Your Heartbeat stuns whatever it throws.', max: 1, rar: 'fusion', kind: 'dragon', icon: 'sun', needs: [['nova', 2], ['scales', 1]] },
];
export const BOON = Object.fromEntries(BOONS.map(b => [b.id, b])) as Record<string, Boon>;

export const BREEDS: Record<Breed, { name: string; title: string; line: string }> = {
  cinder: { name: 'Cinder', title: 'Fire dragon', line: 'Sets the horde alight. Burning foes keep burning.' },
  rime: { name: 'Rime', title: 'Frost dragon', line: 'Slows and freezes whatever it breathes on.' },
  volt: { name: 'Volt', title: 'Storm dragon', line: 'Faster. Its breath leaps between foes.' },
};

export const DREAD = [
  'The level as it is.',
  'Foes grow tougher with every step.',
  'And one more rift opens.',
  'And foes move 10% faster.',
  'And you start with 25 less gold.',
  'And foes hit 25% harder.',
  'And the horde is a fifth larger.',
  'And the keep never mends.',
  'And bosses have half again the health.',
];

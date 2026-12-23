/** How each world looks: light through the day, the sea below, the colour of the ground and what grows on it. */
import * as THREE from 'three';
import type { WorldId } from '../sim/levels.ts';

const C = (h: number) => new THREE.Color(h);
export interface Mood { top: THREE.Color; mid: THREE.Color; hor: THREE.Color; sun: THREE.Color; sunI: number; dir: THREE.Vector3; hs: THREE.Color; hg: THREE.Color; hI: number; ga: THREE.Color; gb: THREE.Color; gg: THREE.Color; night: number; exp: number }
/** sky top, middle, horizon · sun colour, strength, direction · sky and ground light, strength · sea dark, light, glow · night, exposure */
export const mood = (top: number, mid: number, hor: number, sun: number, sunI: number, dir: [number, number, number], hs: number, hg: number, hI: number, ga: number, gb: number, gg: number, night: number, exp: number): Mood =>
  ({ top: C(top), mid: C(mid), hor: C(hor), sun: C(sun), sunI, dir: new THREE.Vector3(...dir).normalize(), hs: C(hs), hg: C(hg), hI, ga: C(ga), gb: C(gb), gg: C(gg), night, exp });
const NOON: [number, number, number] = [-0.55, 1, 0.5], SET: [number, number, number] = [-0.95, 0.42, 0.2], MOON: [number, number, number] = [0.5, 1, -0.25], RISE: [number, number, number] = [0.9, 0.5, 0.35], WAR: [number, number, number] = [0.35, 1, 0.4];

export interface Biome {
  id: WorldId; day: Mood; dusk: Mood; night: Mood; dawn: Mood; siege: Mood;
  /** 0 mist, 1 water, 2 spore mist, 3 sand and lava */
  sea: 0 | 1 | 2 | 3; planet: [number, number, number, number]; planetC: number; ring: number;
  grass: number; wood: number; hill: number; rockTop: number; magic: number; ruin: number; soil: number; soilD: number; rock: number; rockL: number; cap: number; tuft: number; flowers: [number, number, number];
  tree: 'pine' | 'palm' | 'snow' | 'shroom' | 'spine'; water: number; waterL: number; waterGlow: number; crystals: [number, number, number]; foeRim: number; amb: 'fly' | 'spray' | 'snow' | 'spore' | 'dust';
}
export const BIOMES: Record<WorldId, Biome> = {
  1: {
    id: 1, sea: 0, planet: [0, 0, 0, 0], planetC: 0xffffff, ring: 0,
    day: mood(0x4f8fd0, 0xa9cfe6, 0xffe3bd, 0xfff0cf, 2.9, NOON, 0xcfe6ff, 0xc9a27a, 1.35, 0x5a52a0, 0xc2a2cc, 0xffffff, 0, 1.0),
    dusk: mood(0x2c2560, 0xb0467a, 0xff9a4d, 0xff8a45, 3.0, SET, 0xc98ad0, 0x7a3f58, 0.95, 0x4a2a78, 0xff8f6a, 0xffc08a, 0.55, 1.05),
    night: mood(0x070b22, 0x16234e, 0x35366e, 0xa9c4ff, 1.9, MOON, 0x6d8fd8, 0x2f2a58, 1.15, 0x0a0c24, 0x232c60, 0x4a5cc8, 1, 1.12),
    dawn: mood(0x5a6fc0, 0xffa98a, 0xffe08a, 0xffc37a, 3.2, RISE, 0xffd0c0, 0xa8707a, 1.05, 0x7a5ab0, 0xffc0a0, 0xffe9b0, 0.2, 1.08),
    siege: mood(0x12061e, 0x4a1040, 0xc22a5a, 0xffa9c4, 1.8, WAR, 0xb06ac0, 0x4a1c44, 1.12, 0x14051e, 0x521645, 0xd83a86, 1, 1.1),
    grass: 0x97b45c, wood: 0x7a9a50, hill: 0xa7bd66, rockTop: 0xa09a7a, magic: 0x8fb56a, ruin: 0xb0b05c, soil: 0x9a6a45, soilD: 0x6b4634, rock: 0x8b8178, rockL: 0xb0a598, cap: 0xfff6ea, tuft: 0x67ad4f, flowers: [0xfff0c0, 0xff9a6a, 0xffffff],
    tree: 'pine', water: 0x3fb6c6, waterL: 0xc8f4f4, waterGlow: 0.12, crystals: [0x6ff2e0, 0x8fd6ff, 0xc9a2ff], foeRim: 0xc45cff, amb: 'fly',
  },
  2: {
    id: 2, sea: 1, planet: [0, 0, 0, 0], planetC: 0xffffff, ring: 0,
    day: mood(0x2f86d8, 0x8fd4ee, 0xfff0cc, 0xfff2d8, 2.7, NOON, 0xd8f4ff, 0xc8b080, 1.25, 0x0f6c9c, 0x3cc8c4, 0xf4fffb, 0, 0.98),
    dusk: mood(0x263070, 0xc2587a, 0xffa254, 0xff9550, 2.9, SET, 0xd09ac8, 0x8a5548, 0.95, 0x24427e, 0xd97a72, 0xffd8a8, 0.55, 1.05),
    night: mood(0x04101e, 0x0c3450, 0x1f6a80, 0xb0dcff, 1.9, MOON, 0x5fa4c8, 0x2c3450, 1.15, 0x04182e, 0x0d5068, 0x62e2dc, 1, 1.12),
    dawn: mood(0x4a86cc, 0xffb494, 0xffe696, 0xffcb84, 3.0, RISE, 0xffdcc8, 0xa8806a, 1.05, 0x2c74a8, 0xf4b49c, 0xfff0d0, 0.2, 1.06),
    siege: mood(0x03121a, 0x0c4448, 0x1fae90, 0xb4ffee, 1.8, WAR, 0x5fc0b0, 0x1c4444, 1.12, 0x031a20, 0x0c524c, 0x3cf0bc, 1, 1.1),
    grass: 0xe0c98c, wood: 0xcdbb78, hill: 0xe8d39a, rockTop: 0xc2b088, magic: 0xd9c592, ruin: 0xd4bf86, soil: 0xc6a26a, soilD: 0x93724f, rock: 0x8d8374, rockL: 0xb8ab94, cap: 0x86b45e, tuft: 0x9ab35a, flowers: [0xfff4e4, 0xff8f7a, 0xffd0a8],
    tree: 'palm', water: 0x35c9c6, waterL: 0xd6fffa, waterGlow: 0.14, crystals: [0xff7f9a, 0xffa860, 0xff6fc0], foeRim: 0x3fd8d0, amb: 'spray',
  },
  3: {
    id: 3, sea: 0, planet: [0, 0, 0, 0], planetC: 0xffffff, ring: 0,
    day: mood(0x3f74b8, 0x9cc0e4, 0xd6e6f8, 0xffe8cc, 2.4, NOON, 0xc4d6fa, 0x8480a4, 1.05, 0x3f62a4, 0xa4bede, 0xe4eeff, 0, 0.95),
    dusk: mood(0x262660, 0x8c5498, 0xffae88, 0xff9a62, 2.8, SET, 0xb898d8, 0x5c4c74, 0.95, 0x44407e, 0xe39cac, 0xffd2bc, 0.55, 1.04),
    night: mood(0x050a1e, 0x18304e, 0x40608c, 0xbcd6ff, 1.75, MOON, 0x7098d0, 0x2c3458, 1.05, 0x0e1832, 0x34507c, 0x9cc4ff, 1, 1.1),
    dawn: mood(0x5474c0, 0xf4a89c, 0xffe4b0, 0xffc894, 2.7, RISE, 0xf4d2d4, 0x88789a, 1.0, 0x6a72b4, 0xf4c8bc, 0xfff0dc, 0.2, 1.04),
    siege: mood(0x050e20, 0x163e68, 0x56b8ec, 0xccecff, 1.7, WAR, 0x78b0dc, 0x223a5c, 1.05, 0x08162c, 0x245680, 0x8adcff, 1, 1.1),
    grass: 0xbccde4, wood: 0xa4bad4, hill: 0xc8d6ea, rockTop: 0x9aa6ba, magic: 0xb8cbe0, ruin: 0xb4c2d2, soil: 0x7e869e, soilD: 0x545b78, rock: 0x6f788e, rockL: 0x9ca8bc, cap: 0xf4f8ff, tuft: 0x8aa4b8, flowers: [0xffffff, 0xd8ecff, 0xf4f8ff],
    tree: 'snow', water: 0xa4dcf0, waterL: 0xf4fdff, waterGlow: 0.05, crystals: [0x9fe8ff, 0xd8f6ff, 0x7fb8ff], foeRim: 0x6fb8ff, amb: 'snow',
  },
  4: {
    id: 4, sea: 2, planet: [-0.42, 0.3, -1, 0.17], planetC: 0xc8fff0, ring: 0,
    day: mood(0x2c2270, 0x7c4cb0, 0xffaccc, 0xffe2f0, 2.5, NOON, 0xd6c0ff, 0x4a8c84, 1.25, 0x2c2a7c, 0x7c5ec4, 0x9affe0, 0.12, 1.04),
    dusk: mood(0x1c1650, 0x8a3a94, 0xff8a9c, 0xff9ab0, 2.6, SET, 0xb88ae0, 0x3c5470, 1.0, 0x261c64, 0xb0569e, 0xffb0e0, 0.6, 1.06),
    night: mood(0x050720, 0x10344c, 0x247070, 0x9cffec, 1.65, MOON, 0x58b0c4, 0x3a2a6a, 1.15, 0x080e2c, 0x18445f, 0x46f8c4, 1, 1.14),
    dawn: mood(0x4a4ab8, 0xf08ac0, 0xffd6a4, 0xffc4b4, 2.8, RISE, 0xf4c4e4, 0x6a8094, 1.08, 0x4c42a4, 0xe89cc8, 0xc8ffec, 0.2, 1.08),
    siege: mood(0x0a0a18, 0x2c2450, 0x7cc83c, 0xe0ffb0, 1.7, WAR, 0x90b86c, 0x3c2858, 1.12, 0x0c0c20, 0x33305c, 0xa8f04c, 1, 1.12),
    grass: 0x4f8078, wood: 0x426c74, hill: 0x5c9086, rockTop: 0x6c6c8c, magic: 0x4c7a88, ruin: 0x5c8474, soil: 0x5c4a7c, soilD: 0x3a2d5c, rock: 0xc4b8c4, rockL: 0xe4dadc, cap: 0xf4ecec, tuft: 0x74d8b4, flowers: [0x8affe0, 0xff8ce0, 0xffe08a],
    tree: 'shroom', water: 0x3cf0cc, waterL: 0xdcfff4, waterGlow: 0.55, crystals: [0xff8cf0, 0x8affea, 0xffe07a], foeRim: 0x7cffb0, amb: 'spore',
  },
  5: {
    id: 5, sea: 3, planet: [0.4, 0.34, -1, 0.2], planetC: 0xe8b090, ring: 1,
    day: mood(0x6c2a34, 0xd0745a, 0xffcc98, 0xffe2c4, 2.7, NOON, 0xffd2b4, 0x98503c, 1.2, 0x8e3c28, 0xcc6c42, 0xffa04c, 0, 0.98),
    dusk: mood(0x2c1034, 0xa4344c, 0xff7c3c, 0xff8848, 2.9, SET, 0xc87c8c, 0x6c2c30, 0.95, 0x54202c, 0xc8543c, 0xff9048, 0.55, 1.05),
    night: mood(0x080410, 0x301024, 0x7c2c30, 0xcabcff, 1.8, MOON, 0x9c80b8, 0x50242c, 1.15, 0x240c16, 0x4e1c20, 0xff5c1c, 1, 1.12),
    dawn: mood(0x643c68, 0xf0905c, 0xffe098, 0xffc480, 3.0, RISE, 0xffd4b8, 0x945048, 1.05, 0x783440, 0xdc8858, 0xffb868, 0.2, 1.06),
    siege: mood(0x140306, 0x5c0e10, 0xf0501c, 0xffd0a0, 1.8, WAR, 0xd07850, 0x5c1c1c, 1.1, 0x1c0608, 0x581410, 0xff6c1c, 1, 1.1),
    grass: 0xcc6e48, wood: 0xb45c42, hill: 0xd87e54, rockTop: 0xac5a42, magic: 0xb86450, ruin: 0xbc6a4c, soil: 0x92402e, soilD: 0x5c2622, rock: 0x8c4636, rockL: 0xc46e50, cap: 0xe08c60, tuft: 0x8c3c5c, flowers: [0xffb080, 0x8c4a40, 0xe8906c],
    tree: 'spine', water: 0xff6a14, waterL: 0xffd860, waterGlow: 1.3, crystals: [0x62f0ff, 0xb48cff, 0xffffff], foeRim: 0xff6a3c, amb: 'dust',
  },
};

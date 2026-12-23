import { Kit } from './geo.ts';
import type { BufferGeometry } from 'three';
import type { BKind, EKind, Terrain } from '../sim/defs.ts';
import { HEX } from '../sim/hex.ts';
import { BIOMES } from './biome.ts';
import type { Biome } from './biome.ts';
import { coral, machine, moreBuilding, moreFoe, ribs, stack, tree, wreck } from './more.ts';

const P = {
  stone: 0xe0d2b8, stone2: 0xc4b393, stoneD: 0x978770, roof: 0xd9512c, roofD: 0xa93a22, teal: 0x2a8f96, tealD: 0x1d6672, wood: 0x9a6236, woodD: 0x6d4226,
  gold: 0xffc94d, win: 0xffc163, ember: 0xff7a2b, grass: 0x97b45c, grassD: 0x7a9a50, soil: 0x9a6a45, soilD: 0x6b4634, rock: 0x8b8178, rockL: 0xb0a598, snow: 0xfff6ea,
  pine: 0x3f8a4c, pineL: 0x67ad4f, pineD: 0x2b6b48, wheat: 0xf0c04a, ice: 0x9be8ff, iceD: 0x4fb2dc, volt: 0xb58cff, iron: 0x4b4658, water: 0x2ea7b8,
  void: 0x2a1c40, voidL: 0x46306a, bone: 0xe6d8c8, hot: 0xff3f8e, hot2: 0xff6bb0, dark: 0x1c1329,
};
const T = Math.PI * 2;
export const HILL = 0.62;
/** The world whose ground is being modelled. */
let B: Biome = BIOMES[1];
export const useBiome = (b: Biome) => { B = b; };

// ------------------------------------------------------------------ terrain

export function tileBase(t: Terrain): BufferGeometry {
  const k = new Kit(), R = HEX * 0.985;
  const top = t === 'mountain' ? B.rockTop : t === 'crystal' ? B.magic : t === 'dark' ? 0x3a2850 : t === 'forest' ? B.wood : t === 'ruin' ? B.ruin : t === 'hill' ? B.hill : B.grass;
  if (t === 'bridge') {
    k.cyl(R * 0.97, R * 0.9, 0.22, 6, 0xc9822f, { p: [0, -0.24, 0], glow: 0.18, jitter: 0.1 });
    k.cyl(R * 0.72, R * 0.72, 0.06, 6, 0xffd07a, { p: [0, -0.04, 0], glow: 0.3 });
    k.gem(0.9, 0xffb860, { p: [0, -1.1, 0], s: [1, 1.6, 1], glow: 0.7 });
    return k.build();
  }
  const soil = t === 'dark' ? 0x2a1c3c : B.soil, soilD = t === 'dark' ? 0x170f24 : B.soilD, rk = t === 'dark' ? 0x201630 : B.rock;
  if (t === 'water') {
    k.add(new (ringGeo())(R * 0.8, R, 6), B.grass, { r: [-Math.PI / 2, 0, Math.PI / 6] });
    k.cyl(R, R * 0.99, 0.32, 6, soil, { p: [0, -0.325, 0], jitter: 0.04 });
  } else k.cyl(R * 0.985, R, 0.3, 6, top, { p: [0, -0.3, 0], jitter: 0.035 });
  k.cyl(R * 0.99, R * 0.86, 0.8, 6, soil, { p: [0, -1.1, 0], top: soil, jitter: 0.1 });
  k.cyl(R * 0.86, R * 0.42, 1.5, 6, soilD, { p: [0, -2.6, 0], jitter: 0.12 });
  k.cone(R * 0.42, 1.5, 6, rk, { p: [0, -4.1, 0], r: [Math.PI, 0, 0] });
  if (t === 'hill') { k.cyl(1.22, 1.86, HILL, 6, B.hill, { jitter: 0.05 }); }
  return k.build();
}
import { RingGeometry } from 'three';
const ringGeo = () => RingGeometry;

const pine = (k: Kit, x: number, z: number, s: number, c: number) => {
  if (B.tree !== 'pine') { const v = Math.sin(x * 12.9 + z * 78.2) * 43758.5; tree(k, B.tree, x, z, s, c === P.pineD, v - Math.floor(v)); return; }
  k.cyl(0.05 * s, 0.09 * s, 0.35 * s, 5, P.woodD, { p: [x, 0, z] });
  k.cone(0.46 * s, 0.75 * s, 6, c, { p: [x, 0.25 * s, z], jitter: 0.1 });
  k.cone(0.36 * s, 0.68 * s, 6, c, { p: [x, 0.62 * s, z], jitter: 0.12, r: [0, 0.5, 0] });
  k.cone(0.24 * s, 0.55 * s, 6, P.pineL, { p: [x, 1.02 * s, z], jitter: 0.12 });
};
const rock = (k: Kit, x: number, z: number, s: number, c = B.rock) => k.ball(0.3 * s, c, { p: [x, 0.1 * s, z], s: [1, 0.75, 0.9], r: [s * 3, x * 5, z * 4], jitter: 0.12 });

/** Things standing on a tile. `built` keeps the middle clear for a building. */
export function tileDecor(t: Terrain, v: number, built: boolean): BufferGeometry | null {
  const k = new Kit(); let n = 0;
  const rnd = () => { n++; const s = Math.sin((v + 1) * 127.1 + n * 311.7) * 43758.5; return s - Math.floor(s); };
  if (t === 'forest') {
    const c = built ? 6 : 8;
    for (let i = 0; i < c; i++) { const a = i / c * T + rnd() * 0.5, d = built ? 1.55 : i < 3 ? 0.55 : 1.35; pine(k, Math.cos(a) * d, Math.sin(a) * d, (built ? 0.7 : 0.95) + rnd() * 0.5, rnd() > 0.5 ? P.pine : P.pineD); }
  } else if (t === 'mountain') {
    const s = built ? 0.72 : 1;
    if (B.id === 2 || B.id === 5) { if (built) { stack(k, -0.75, -0.85, 0.7, 1.7, B, 1); stack(k, 0.75, -0.95, 0.62, 1.2, B, 2); stack(k, 0, -1.15, 0.6, 2.2, B, 3); } else { stack(k, -0.45, -0.35, 1, 2 + rnd() * 0.9, B, v); stack(k, 0.7, 0, 0.75, 1.2 + rnd() * 0.7, B, v + 2); stack(k, -0.05, 0.85, 0.6, 0.7 + rnd() * 0.5, B, v + 4); } rock(k, 1.2, 0.95, 1); return k.build(); }
    if (B.id === 4 && !built && v % 3 !== 1) { ribs(k, B); return k.build(); }
    const peak = (x: number, z: number, r: number, h: number) => {
      k.cone(r, h, 5, B.rock, { p: [x, -0.05, z], r: [0, rnd() * 3, 0], jitter: 0.13, top: B.rockL });
      const q = B.id === 3 ? 0.55 : 0.36; k.cone(r * q, h * q, 5, B.cap, { p: [x, h * (1.005 - q), z], r: [0, rnd() * 3, 0], jitter: 0.03 });
    };
    if (built) { peak(-0.75, -0.85, 0.95 * s, 2.1); peak(0.8, -0.95, 0.85 * s, 1.6); peak(0, -1.15, 0.9 * s, 2.6); }
    else { peak(-0.55, -0.35, 1.05, 2.5 + rnd()); peak(0.65, -0.1, 0.95, 1.9 + rnd() * 0.6); peak(-0.05, 0.75, 0.8, 1.3 + rnd() * 0.5); }
    rock(k, 1.2, 0.95, 1); rock(k, -1.25, 0.8, 0.8);
  } else if (t === 'crystal') {
    const cs = B.crystals; if (B.id === 2) { coral(k, cs, built, rnd); return k.build(); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * T + rnd() * 0.6, d = built ? 1.5 : 0.25 + rnd() * 1.05, h = (built ? 0.45 : 0.7) + rnd() * 0.8; k.add(gem(h), cs[i % 3], { p: [Math.cos(a) * d, h * 0.45, Math.sin(a) * d], r: [rnd() * 0.5 - 0.25, rnd() * 3, rnd() * 0.5 - 0.25], glow: 0.85, jitter: 0.12 }); }
    rock(k, 1.2, -0.6, 0.8, B.rockL); rock(k, -1.1, 0.9, 0.7, B.rockL);
  } else if (t === 'ruin') {
    if (B.id === 2) { wreck(k); return k.build(); } if (B.id === 5) { machine(k); return k.build(); }
    k.cyl(0.24, 0.28, 1.5, 7, P.stone2, { p: [-0.7, 0, -0.5] }).cyl(0.24, 0.28, 0.8, 7, P.stone2, { p: [0.7, 0, -0.6] }).cyl(0.24, 0.28, 1.15, 7, P.stone2, { p: [-0.75, 0, 0.7] });
    k.box(1.7, 0.22, 0.4, P.stone, { p: [-0.02, 1.48, -0.55], r: [0, 0, -0.42] }).cyl(0.22, 0.22, 1, 7, P.stone2, { p: [0.6, 0.15, 0.8], r: [Math.PI / 2, 0, 0.6] });
    k.box(0.5, 0.35, 0.35, P.gold, { p: [0.15, 0, 0.15], glow: 0.5, r: [0, 0.4, 0] });
  } else if (t === 'meadow' || t === 'hill') {
    if (t === 'hill' && built) return null;
    const y = t === 'hill' ? HILL : 0;
    if (v % 3 === 0 && !built) { for (let i = 0; i < 6; i++) { const a = rnd() * T, d = (t === 'hill' ? 0.3 : 0.6) + rnd() * 0.8; k.ball(0.07, B.flowers[i % 3], { glow: B.id === 4 ? 0.7 : 0, p: [Math.cos(a) * d, y + 0.08, Math.sin(a) * d] }); } }
    for (let i = 0; i < 5; i++) { const a = rnd() * T, d = built ? 1.5 : 0.9 + rnd() * 0.65; k.cone(0.07, 0.2 + rnd() * 0.12, 3, B.tuft, { glow: B.id === 4 ? 0.25 : 0, p: [Math.cos(a) * d, t === 'hill' ? 0.1 : 0, Math.sin(a) * d] }); }
    if (v % 3 === 1) rock(k, 1.25, 0.8, 0.55, B.rockL);
    if (v % 5 === 2 && t === 'meadow') k.ball(0.26, B.tuft, { p: [-1.2, 0.14, -0.9], s: [1, 0.8, 1] }).ball(0.18, B.id === 1 ? P.pine : B.wood, { p: [-0.95, 0.1, -1.15] });
  } else if (t === 'dark') {
    for (let i = 0; i < 4; i++) { const a = i / 4 * T + rnd() * 1.2, d = 0.9 + rnd() * 0.6; k.cone(0.13, 0.7 + rnd() * 0.9, 4, P.void, { p: [Math.cos(a) * d, 0, Math.sin(a) * d], r: [rnd() * 0.6 - 0.3, 0, rnd() * 0.6 - 0.3] }); }
    if (v % 2) k.gem(0.16, P.hot, { p: [0.7, 0.16, 0.9], glow: 1 });
  } else return null;
  return k.build();
}
import { OctahedronGeometry } from 'three';
const gem = (h: number) => { const g = new OctahedronGeometry(0.24); g.scale(1, h / 0.42, 1); return g; };

// ------------------------------------------------------------------ buildings

const window_ = (k: Kit, x: number, y: number, z: number, a: number, w = 0.12, h = 0.24) => k.box(w, h, 0.05, P.win, { p: [x, y, z], r: [0, a, 0], glow: 1, jitter: 0 });
const flag = (k: Kit, x: number, y: number, z: number, c = P.ember, s = 1) => { k.cyl(0.02, 0.025, 0.75 * s, 4, P.woodD, { p: [x, y, z] }); k.tri([0, 0, 0], [0, 0.3 * s, 0], [0.5 * s, 0.13 * s, 0], c, { p: [x, y + 0.42 * s, z], jitter: 0 }); };
/** Round tower with corbelled battlements and an optional cone roof. */
const tower = (k: Kit, x: number, z: number, r: number, h: number, roof: number | null, n = 8, y = 0) => {
  k.cyl(r, r * 1.14, h, n, P.stone, { p: [x, y, z], jitter: 0.05 });
  k.cyl(r * 1.1, r * 1.1, 0.1, n, P.stone2, { p: [x, y + h * 0.5, z] });
  k.cyl(r * 1.24, r * 1.02, 0.2, n, P.stone2, { p: [x, y + h, z] });
  if (roof === null) k.merlons(r * 1.1, y + h + 0.2, n, r * 0.42, 0.2, P.stone, x, z);
  else { k.cone(r * 1.42, r * 2.3, n, roof, { p: [x, y + h + 0.2, z], jitter: 0.07 }); k.ball(0.06, P.gold, { p: [x, y + h + 0.24 + r * 2.3, z] }); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * T + 0.4; window_(k, x + Math.sin(a) * r * 1.05, y + h * 0.66, z + Math.cos(a) * r * 1.05, a, r * 0.24, r * 0.5); }
};
const house = (k: Kit, x: number, z: number, w: number, d: number, h: number, a: number, roof = P.roof) => {
  const c = Math.cos(a), s = Math.sin(a), at = (lx: number, ly: number, lz: number): [number, number, number] => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
  k.box(w, h, d, 0xf0e2c6, { p: at(0, 0, 0), r: [0, a, 0] }); k.box(w * 1.02, 0.09, d * 1.02, P.wood, { p: at(0, h * 0.5, 0), r: [0, a, 0] });
  const g = new CylinderGeometry(w * 0.72, w * 0.72, d * 1.16, 3, 1); g.rotateX(Math.PI / 2); g.rotateZ(0); g.scale(1, 0.72, 1);
  k.add(g, roof, { p: at(0, h + w * 0.24, 0), r: [0, a, 0], jitter: 0.08 });
  window_(k, ...at(0, h * 0.35, d / 2 + 0.01), a, 0.14, 0.2);
  window_(k, ...at(w / 2 + 0.01, h * 0.4, 0), a + Math.PI / 2, 0.12, 0.18);
};
import { CylinderGeometry } from 'three';

function keep(l: number): Kit {
  const k = new Kit();
  k.cyl(1.72, 1.8, 0.16, 6, P.stone2, { jitter: 0.04 });
  const wall = (r: number, h: number, n = 6) => {
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * T, L = 2 * r * Math.sin(Math.PI / n) * 0.98, x = Math.sin(a) * r * 0.87, z = Math.cos(a) * r * 0.87;
      k.box(L, h, 0.2, P.stone, { p: [x, 0.1, z], r: [0, a, 0] });
      for (let j = -1; j <= 1; j++) k.box(L * 0.18, 0.16, 0.22, P.stone, { p: [x + Math.cos(a) * j * L * 0.32, h + 0.1, z - Math.sin(a) * j * L * 0.32], r: [0, a, 0] });
    }
  };
  const corners = (r: number, tr: number, h: number, roof: number | null) => { for (let i = 0; i < 6; i++) { const a = i / 6 * T; tower(k, Math.sin(a) * r, Math.cos(a) * r, tr, h, roof, 7); } };
  const gate = (z: number, h: number) => { k.box(0.66, h, 0.34, P.stone2, { p: [0, 0, z] }); k.box(0.36, h * 0.66, 0.36, P.woodD, { p: [0, 0, z + 0.02] }); k.box(0.2, 0.14, 0.38, P.win, { p: [0, h * 0.74, z + 0.01], glow: 1 }); };
  if (l === 1) {
    wall(1.6, 0.45); tower(k, 0, -0.1, 0.62, 1.9, P.roof, 8); house(k, 0.85, 0.35, 0.5, 0.6, 0.42, 0.7); house(k, -0.85, 0.3, 0.46, 0.55, 0.38, -0.6, P.roofD); gate(1.42, 0.8); flag(k, 0, 3.45, -0.1);
  } else if (l === 2) {
    wall(1.66, 0.62); corners(1.6, 0.24, 0.95, null); tower(k, 0, -0.15, 0.72, 2.4, P.roof, 8); tower(k, 0.72, 0.25, 0.32, 1.7, P.teal, 7); house(k, -0.82, 0.35, 0.55, 0.65, 0.5, -0.6); gate(1.46, 1); flag(k, 0, 4.2, -0.15); flag(k, 0.72, 2.7, 0.25, P.gold, 0.8);
  } else if (l === 3) {
    wall(1.7, 0.8); corners(1.64, 0.27, 1.25, P.roof); k.cyl(0.98, 1.08, 1.15, 8, P.stone2, { p: [0, 0.1, -0.1] }); k.merlons(0.92, 1.25, 10, 0.2, 0.18, P.stone, 0, -0.1);
    tower(k, 0, -0.2, 0.66, 2.5, P.teal, 8, 0.9); tower(k, 0.72, 0.35, 0.33, 2.3, P.roof, 7); tower(k, -0.74, 0.3, 0.33, 1.9, P.roof, 7); gate(1.5, 1.25); flag(k, 0, 5.15, -0.2, P.gold, 1.2); flag(k, 0.72, 3.4, 0.35); flag(k, -0.74, 3, 0.3);
  } else {
    wall(1.74, 0.95); corners(1.68, 0.3, 1.6, P.teal); k.cyl(1.08, 1.2, 1.5, 8, P.stone2, { p: [0, 0.1, -0.1] }); k.merlons(1.0, 1.6, 12, 0.2, 0.2, P.stone, 0, -0.1);
    tower(k, 0, -0.2, 0.74, 3.5, P.teal, 8, 1.2); tower(k, 0.8, 0.4, 0.36, 3.1, P.roof, 7); tower(k, -0.8, 0.35, 0.36, 2.7, P.roof, 7); tower(k, 0.1, -1.05, 0.32, 3.3, P.roof, 7); gate(1.55, 1.5);
    k.gem(0.34, P.gold, { p: [0, 7.1, -0.2], s: [1, 1.5, 1], glow: 1.4 }); k.ring(0.6, 0.035, 14, P.gold, { p: [0, 7.1, -0.2], glow: 1 }); flag(k, 0.8, 4.3, 0.4); flag(k, -0.8, 3.9, 0.35);
  }
  return k;
}

/** Parts that turn to face their target are built separately as `kind:head`. */
export function buildingModel(kind: BKind | 'keep', l: number, spec: string): { body: BufferGeometry; head?: BufferGeometry; top: number } {
  if (kind === 'keep') return { body: keep(l).build(), top: [3.6, 4.2, 5.2, 7][l - 1] };
  const k = new Kit(); let h: Kit | null = null, top = 2;
  const plinth = (r = 0.95, c = P.stone2) => k.cyl(r, r * 1.08, 0.14, 8, c);
  if (kind === 'farm') {
    k.box(2.1, 0.06, 1.15, P.soil, { p: [0, 0, 0.62], r: [0, 0, 0] });
    for (let i = 0; i < 4 + l; i++) for (let j = 0; j < 3; j++) k.cone(0.13, 0.3 + l * 0.08, 4, P.wheat, { p: [-0.9 + i * (1.8 / (3 + l)), 0.05, 0.25 + j * 0.36], jitter: 0.14 });
    house(k, -0.42, -0.6, 0.75, 0.85, 0.6 + l * 0.08, 0.15);
    if (l >= 2) { k.cyl(0.34, 0.36, 0.95, 8, P.roofD, { p: [0.68, 0, -0.65] }); k.cone(0.4, 0.42, 8, P.stone2, { p: [0.68, 0.95, -0.65] }); }
    if (l >= 3) { house(k, 0.05, -1.15, 0.5, 0.6, 0.5, 1.4, P.roofD); k.ball(0.2, P.wheat, { p: [1.1, 0.18, -0.1], s: [1.2, 0.9, 1] }).ball(0.2, P.wheat, { p: [1.2, 0.18, 0.12] }); }
    top = 1.6;
  } else if (kind === 'mine') {
    k.box(1.15, 0.95, 0.7, P.wood, { p: [0, 0, 0.1] }); k.box(0.7, 0.72, 0.75, 0x1a1420, { p: [0, 0, 0.12] }); k.box(1.3, 0.16, 0.86, P.woodD, { p: [0, 0.92, 0.1] });
    k.box(0.12, 0.03, 1.2, P.iron, { p: [-0.18, 0.02, 0.95] }).box(0.12, 0.03, 1.2, P.iron, { p: [0.18, 0.02, 0.95] });
    k.box(0.5, 0.3, 0.6, P.iron, { p: [0, 0.1, 1.05] }); for (let i = 0; i < 2 + l; i++) k.gem(0.13, P.gold, { p: [(i % 3 - 1) * 0.15, 0.46, 0.9 + (i % 2) * 0.24], glow: 0.7 });
    window_(k, 0, 0.55, 0.52, 0, 0.12, 0.12);
    if (l >= 2) { k.cyl(0.06, 0.06, 1.5, 5, P.wood, { p: [-0.95, 0, 0.3] }); k.ring(0.32, 0.05, 8, P.iron, { p: [-0.95, 1.5, 0.3], r: [0, 0.4, 0] }); }
    if (l >= 3) { for (let i = 0; i < 5; i++) k.gem(0.17, P.gold, { p: [0.95 + Math.cos(i) * 0.2, 0.12 + (i % 2) * 0.12, 0.7 + Math.sin(i) * 0.25], glow: 0.6 }); }
    top = 1.7;
  } else if (kind === 'market') {
    plinth(1.2, 0xd9c08c);
    const st = (x: number, z: number, c: number, a: number) => { k.box(0.72, 0.4, 0.42, P.wood, { p: [x, 0.12, z], r: [0, a, 0] }); k.box(0.92, 0.08, 0.72, c, { p: [x, 0.98, z], r: [0.22, a, 0] }); k.box(0.94, 0.09, 0.24, 0xfff1d8, { p: [x, 0.985, z], r: [0.22, a, 0] }); for (const s of [-0.4, 0.4]) k.cyl(0.03, 0.03, 0.9, 4, P.woodD, { p: [x + Math.cos(a) * s, 0.12, z - Math.sin(a) * s] }); k.ball(0.09, P.win, { p: [x, 0.86, z], glow: 1.2 }); };
    st(-0.55, 0.35, P.roof, 0.25); st(0.55, 0.3, P.teal, -0.25); if (l >= 2) st(0, -0.65, P.gold, Math.PI); if (l >= 3) { tower(k, 0.85, -0.75, 0.28, 1.5, P.roof, 7); }
    k.gem(0.12, P.gold, { p: [0, 0.35, 0.8], glow: 0.6 }); top = 1.5;
  } else if (kind === 'archer') {
    const H = 1.35 + l * 0.35; plinth();
    k.cyl(0.52, 0.72, H, 6, P.stone, { p: [0, 0.1, 0] }); k.cyl(0.56, 0.6, 0.1, 6, P.stone2, { p: [0, H * 0.55, 0] });
    k.cyl(0.82, 0.55, 0.24, 6, P.wood, { p: [0, H, 0] }); k.merlons(0.72, H + 0.24, 6, 0.3, 0.26, P.wood);
    for (let i = 0; i < 3; i++) { const a = i * T / 3 + 0.5; window_(k, Math.sin(a) * 0.6, H * 0.6, Math.cos(a) * 0.6, a); }
    for (let i = 0; i < 3; i++) k.cyl(0.03, 0.03, 0.95, 4, P.woodD, { p: [Math.sin(i * T / 3) * 0.6, H + 0.2, Math.cos(i * T / 3) * 0.6] });
    k.cone(0.98, 0.72 + l * 0.12, 6, spec === 'longbow' ? P.teal : spec === 'volley' ? P.gold : P.roof, { p: [0, H + 1.05, 0], jitter: 0.08 });
    if (l >= 2) flag(k, 0, H + 1.75 + l * 0.1, 0, P.ember, 0.8);
    if (l >= 3) { k.box(0.3, 1.0, 0.04, P.ember, { p: [0, H * 0.35, 0.66], r: [-0.08, 0, 0] }); }
    h = new Kit(); h.box(0.08, 0.08, 0.85, P.woodD, { p: [0, 0, 0.2] }).box(0.95, 0.06, 0.08, P.wood, { p: [0, 0.02, 0.5] }).box(0.05, 0.05, 0.4, P.gold, { p: [0, 0.07, 0.62] });
    top = H + 0.42;
  } else if (kind === 'bombard') {
    const H = 0.7 + l * 0.22; plinth(1.08); k.cyl(0.92, 1.02, H, 8, P.stoneD, { p: [0, 0.1, 0] }); k.cyl(1.0, 1.0, 0.14, 8, P.iron, { p: [0, H, 0] }); k.merlons(0.86, H + 0.14, 8, 0.28, 0.18, P.stone2);
    for (let i = 0; i < 4; i++) { const a = i * T / 4 + 0.7; window_(k, Math.sin(a) * 0.98, H * 0.45, Math.cos(a) * 0.98, a, 0.16, 0.16); }
    k.ball(0.14, 0x241d2c, { p: [0.6, H + 0.22, -0.45] }).ball(0.14, 0x241d2c, { p: [0.45, H + 0.22, -0.62] });
    h = new Kit(); const br = spec === 'mortar' ? 0.36 : 0.24 + l * 0.02;
    h.cyl(br * 0.92, br * 1.15, 1.05, 8, P.iron, { p: [0, 0.18, -0.12], r: [0.95, 0, 0] }).ring(br * 1.02, 0.06, 8, P.gold, { p: [0, 0.98, 0.72], r: [0.95 - Math.PI / 2, 0, 0] });
    h.box(0.16, 0.5, 0.6, P.wood, { p: [-0.34, 0, 0] }).box(0.16, 0.5, 0.6, P.wood, { p: [0.34, 0, 0] });
    if (spec === 'napalm') h.ball(0.16, P.ember, { p: [0, 0.98, 0.75], glow: 1.5 });
    top = H + 0.14;
  } else if (kind === 'frost') {
    plinth(); const H = 1.7 + l * 0.42;
    k.cyl(0.36, 0.72, 0.9, 6, P.tealD, { p: [0, 0.1, 0] }); k.add(gem(H * 0.62), P.ice, { p: [0, 0.8 + H * 0.45, 0], s: [1.7, 1, 1.7], glow: 0.75, jitter: 0.1 });
    for (let i = 0; i < 3 + l; i++) { const a = i / (3 + l) * T; k.add(gem(0.6 + l * 0.12), P.iceD, { p: [Math.sin(a) * 0.62, 0.62, Math.cos(a) * 0.62], r: [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45], glow: 0.5 }); }
    if (spec) k.ring(0.75, 0.05, 12, spec === 'blizzard' ? 0xffffff : P.volt, { p: [0, 0.9 + H * 0.5, 0], glow: 1 });
    top = 1 + H * 0.6;
  } else if (kind === 'storm') {
    plinth(); const H = 2.3 + l * 0.45;
    k.cyl(0.26, 0.56, H, 4, 0x5a4a86, { p: [0, 0.1, 0], top: 0x8d78c8 }); for (let i = 1; i <= l + 1; i++) k.ring(0.62 - i * 0.07, 0.055, 8, P.gold, { p: [0, 0.35 + i * H / (l + 2.4), 0], glow: 0.35 });
    k.gem(0.32 + l * 0.03, P.volt, { p: [0, H + 0.5, 0], s: [1, 1.4, 1], glow: 1.4 }); if (spec) k.ring(0.6, 0.045, 10, spec === 'smite' ? P.gold : P.volt, { p: [0, H + 0.5, 0], glow: 1.2, r: [1.1, 0, 0] });
    for (const a of [0.8, 2.4, 3.9, 5.5]) k.cone(0.09, 0.7, 4, P.gold, { p: [Math.sin(a) * 0.55, 0.15, Math.cos(a) * 0.55], r: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] });
    top = H + 0.5;
  } else if (kind === 'beacon') {
    plinth(); const H = 1 + l * 0.35; k.cyl(0.32, 0.55, H, 6, P.stone, { p: [0, 0.1, 0] }); k.cyl(0.72, 0.34, 0.34, 8, P.iron, { p: [0, H, 0] });
    k.ball(0.42, P.ember, { p: [0, H + 0.45, 0], s: [1, 1.2, 1], glow: 1.6 }).cone(0.34, 0.85, 6, P.gold, { p: [0, H + 0.5, 0], glow: 1.6 });
    for (let i = 0; i < 1 + l; i++) { const a = i / (1 + l) * T; flag(k, Math.sin(a) * 0.8, 0.1, Math.cos(a) * 0.8, P.ember, 1.1); }
    top = H + 0.9;
  } else if (kind === 'barracks') {
    const roof = spec === 'paladin' ? P.gold : P.teal;
    k.box(2.1, 0.1, 1.9, P.soil, { p: [0, 0, 0] }); house(k, -0.25, -0.35, 1.0, 1.35, 0.78 + l * 0.08, Math.PI / 2, roof);
    if (l >= 2) tower(k, 0.85, -0.6, 0.3, 1.5, roof, 7);
    for (let i = 0; i < 3; i++) { k.cyl(0.03, 0.03, 0.8, 4, P.woodD, { p: [-0.7 + i * 0.35, 0.1, 0.75], r: [0.14, 0, 0] }); k.cone(0.05, 0.16, 4, P.stone, { p: [-0.7 + i * 0.35, 0.86, 0.86], r: [0.14, 0, 0] }); }
    k.cyl(0.26, 0.26, 0.05, 8, P.ember, { p: [0.55, 0.5, 0.62], r: [1.2, 0, 0] }); flag(k, 0.85, l >= 2 ? 2.35 : 0.1, l >= 2 ? -0.6 : 0.5, P.ember, 1.2);
    top = 1.7;
  } else if (kind === 'roost') {
    plinth(1.15, P.stoneD); const H = 0.9 + l * 0.3; k.cone(1.05, H + 0.8, 6, P.rock, { p: [0, 0, 0], jitter: 0.12 }); k.cyl(0.9, 0.55, 0.4, 9, P.woodD, { p: [0, H, 0], jitter: 0.25 });
    for (let i = 0; i < l; i++) k.ball(0.24, [P.ember, P.teal, P.gold][i], { p: [Math.sin(i * 2.1) * 0.3, H + 0.45, Math.cos(i * 2.1) * 0.3], s: [1, 1.35, 1], glow: 0.7 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * T; k.cone(0.09, 0.7, 4, P.bone, { p: [Math.sin(a) * 0.95, H + 0.1, Math.cos(a) * 0.95], r: [-Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35] }); }
    top = H + 0.8;
  } else if (kind === 'mill' || kind === 'lance' || kind === 'shrine') { const m = moreBuilding(kind, l, spec, k); h = m.head; top = m.top;
  } else if (kind === 'wall') {
    const H = 0.75 + l * 0.25, c = l === 1 ? P.wood : l === 2 ? P.stone2 : P.stone;
    k.cyl(0.56, 0.66, H + 0.25, 6, c, { jitter: 0.08 }); k.cyl(0.68, 0.58, 0.16, 6, l === 1 ? P.woodD : P.stone2, { p: [0, H + 0.2, 0] }); k.merlons(0.54, H + 0.36, 6, 0.26, 0.2, c);
    if (l >= 2) k.ball(0.1, P.win, { p: [0, H + 0.6, 0], glow: 1.4 }); top = H + 0.4;
  }
  return { body: k.build(), head: h?.build(), top };
}
/** Curtain wall between two neighbours; spans one hex spacing along +x from its centre. */
export function wallLink(l: number): BufferGeometry {
  const k = new Kit(), H = 0.6 + l * 0.25, c = l === 1 ? P.wood : l === 2 ? P.stone2 : P.stone, L = HEX * Math.sqrt(3);
  k.box(L, H, 0.34, c, { p: [0, -0.02, 0] }); k.box(L, 0.1, 0.46, l === 1 ? P.woodD : P.stone2, { p: [0, H - 0.04, 0] });
  for (let i = 0; i < 5; i++) k.box(0.32, 0.22, 0.14, c, { p: [-L / 2 + (i + 0.5) * L / 5, H + 0.05, 0.14] }).box(0.32, 0.22, 0.14, c, { p: [-L / 2 + (i + 0.5) * L / 5, H + 0.05, -0.14] });
  return k.build();
}
export function rubble(): BufferGeometry {
  const k = new Kit(); for (let i = 0; i < 11; i++) { const a = i * 2.4, d = 0.25 + (i % 5) * 0.2; k.box(0.34, 0.22, 0.26, i % 3 ? P.stoneD : 0x5a4a44, { p: [Math.cos(a) * d, (i % 2) * 0.1, Math.sin(a) * d], r: [i * 0.7, i, i * 0.4], jitter: 0.15 }); }
  k.box(0.1, 0.9, 0.1, 0x3a2a24, { p: [0.2, 0, 0], r: [0.4, 0, 0.5] }).ball(0.12, P.ember, { p: [-0.2, 0.2, 0.2], glow: 1 }); return k.build();
}

// ------------------------------------------------------------------ foes (all face +z)

export function foeModel(kind: EKind): BufferGeometry {
  const k = new Kit(), leg = (x: number, z: number, w: number, h: number, s: number, c = P.dark) => k.box(w, h, w, c, { p: [x, 0, z], swing: s, hip: h });
  const eye = (x: number, y: number, z: number, r: number, c = P.hot2) => k.gem(r, c, { p: [x, y, z], glow: 2, jitter: 0 });
  if (kind === 'husk') {
    leg(-0.13, 0, 0.13, 0.36, 0.7); leg(0.13, 0, 0.13, 0.36, -0.7);
    k.cyl(0.2, 0.3, 0.52, 6, P.void, { p: [0, 0.32, 0], r: [0.18, 0, 0], jitter: 0.12 }); k.box(0.12, 0.5, 0.12, P.voidL, { p: [-0.3, 0.32, 0.1], swing: -0.8, hip: 0.8 }).box(0.12, 0.5, 0.12, P.voidL, { p: [0.3, 0.32, 0.1], swing: 0.8, hip: 0.8 });
    k.ball(0.23, P.bone, { p: [0, 1.0, 0.14], s: [1, 1.05, 0.95] }); k.cone(0.08, 0.32, 4, P.voidL, { p: [-0.16, 1.12, 0.1], r: [0, 0, 0.5] }).cone(0.08, 0.32, 4, P.voidL, { p: [0.16, 1.12, 0.1], r: [0, 0, -0.5] });
    eye(-0.09, 1.0, 0.33, 0.065); eye(0.09, 1.0, 0.33, 0.065);
  } else if (kind === 'skitter') {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box(0.42, 0.05, 0.06, P.voidL, { p: [s * 0.3, 0.16, -0.18 + i * 0.18], r: [0, 0, s * -0.5], swing: (i % 2 ? 1 : -1) * s * 0.9, hip: 0.2 });
    k.ball(0.24, P.void, { p: [0, 0.3, -0.15], s: [0.9, 0.8, 1.25] }).ball(0.16, P.voidL, { p: [0, 0.32, 0.18] }); eye(-0.07, 0.38, 0.32, 0.055, 0xffb347); eye(0.07, 0.38, 0.32, 0.055, 0xffb347); k.cone(0.06, 0.4, 4, P.hot, { p: [0, 0.4, -0.35], r: [-0.8, 0, 0], glow: 0.8 });
  } else if (kind === 'brute') {
    leg(-0.32, 0, 0.32, 0.5, 0.5); leg(0.32, 0, 0.32, 0.5, -0.5);
    k.ball(0.72, P.void, { p: [0, 1.05, 0], s: [1.05, 0.95, 0.85], jitter: 0.12 }); k.ball(0.45, P.iron, { p: [-0.68, 1.45, 0], s: [1, 0.8, 1] }).ball(0.45, P.iron, { p: [0.68, 1.45, 0], s: [1, 0.8, 1] });
    for (const s of [-1, 1]) { k.box(0.32, 0.95, 0.34, P.voidL, { p: [s * 0.85, 0.35, 0.15], swing: s * 0.5, hip: 1.3 }); k.cone(0.12, 0.4, 5, P.bone, { p: [s * 0.72, 1.7, 0] }); }
    k.ball(0.27, P.bone, { p: [0, 1.4, 0.55], s: [1.1, 0.9, 0.9] }); eye(-0.12, 1.43, 0.8, 0.08); eye(0.12, 1.43, 0.8, 0.08); k.gem(0.2, P.hot, { p: [0, 0.95, 0.6], glow: 1.6 });
  } else if (kind === 'wing') {
    k.ball(0.24, P.void, { p: [0, 0, 0], s: [0.8, 0.8, 1.3] }).ball(0.17, P.voidL, { p: [0, 0.08, 0.3] }); eye(-0.08, 0.12, 0.44, 0.06, 0x7df9ff); eye(0.08, 0.12, 0.44, 0.06, 0x7df9ff);
    // wings use a negative hip as the marker for a flap about the body axis
    for (const s of [-1, 1]) k.add(tri3([0, 0, 0.2], [s * 1.05, 0.12, 0.05], [s * 0.5, 0, -0.42]), P.voidL, { swing: s, hip: -1 }).add(tri3([0, 0, 0.2], [s * 0.5, 0, -0.42], [0, 0, -0.3]), P.void, { swing: s, hip: -1 });
    k.cone(0.07, 0.5, 4, P.hot, { p: [0, 0, -0.35], r: [-1.6, 0, 0], glow: 0.7 });
  } else if (kind === 'spitter') {
    leg(-0.18, 0.1, 0.13, 0.32, 0.7); leg(0.18, 0.1, 0.13, 0.32, -0.7); leg(-0.16, -0.25, 0.13, 0.32, -0.7); leg(0.16, -0.25, 0.13, 0.32, 0.7);
    k.ball(0.38, 0x3c2a58, { p: [0, 0.6, -0.12], s: [0.95, 0.9, 1.1] }); k.ball(0.27, 0xb6ff4a, { p: [0, 0.98, -0.2], glow: 1.1 }); k.cyl(0.12, 0.2, 0.5, 6, P.voidL, { p: [0, 0.62, 0.22], r: [1.0, 0, 0] }); k.ring(0.13, 0.04, 6, 0xb6ff4a, { p: [0, 0.9, 0.62], r: [-0.5, 0, 0], glow: 1 }); eye(-0.16, 0.85, 0.28, 0.06); eye(0.16, 0.85, 0.28, 0.06);
  } else if (kind === 'gnawer') {
    for (const s of [-1, 1]) { leg(s * 0.17, 0.25, 0.11, 0.26, s * 0.9); leg(s * 0.17, -0.28, 0.11, 0.26, -s * 0.9); }
    k.ball(0.32, 0x4a2c3c, { p: [0, 0.42, -0.08], s: [0.85, 0.8, 1.45] }); k.box(0.36, 0.14, 0.42, 0x5d3548, { p: [0, 0.44, 0.45], r: [-0.25, 0, 0] }).box(0.32, 0.08, 0.36, 0x5d3548, { p: [0, 0.3, 0.45], r: [0.15, 0, 0] });
    for (let i = 0; i < 4; i++) k.cone(0.035, 0.12, 3, P.bone, { p: [-0.12 + i * 0.08, 0.36, 0.62] }); eye(-0.12, 0.62, 0.45, 0.06, P.gold); eye(0.12, 0.62, 0.45, 0.06, P.gold); for (let i = 0; i < 3; i++) k.cone(0.07, 0.26, 4, P.hot, { p: [0, 0.62, 0.12 - i * 0.24], r: [-0.5, 0, 0], glow: 0.5 });
  } else if (kind === 'herald') {
    k.cone(0.46, 1.2, 7, P.void, { p: [0, 0, 0], jitter: 0.12 }); k.cyl(0.16, 0.34, 0.4, 7, 0x6a2b62, { p: [0, 0.95, 0] }); k.ball(0.22, P.bone, { p: [0, 1.48, 0.05] }); eye(-0.08, 1.5, 0.24, 0.06); eye(0.08, 1.5, 0.24, 0.06);
    k.cyl(0.04, 0.04, 2.1, 5, P.bone, { p: [0.48, 0, 0.18] }); k.gem(0.22, P.hot, { p: [0.48, 2.3, 0.18], s: [1, 1.4, 1], glow: 2 }); k.ring(0.36, 0.035, 10, P.hot2, { p: [0.48, 2.3, 0.18], r: [0, 0, 0], glow: 1.4 }); for (const s of [-1, 0, 1]) k.cone(0.06, 0.4, 4, P.gold, { p: [s * 0.14, 1.62, 0], r: [0, 0, -s * 0.4] });
  } else if (kind === 'colossus') {
    leg(-0.7, 0, 0.7, 1.1, 0.32, P.void); leg(0.7, 0, 0.7, 1.1, -0.32, P.void);
    k.ball(1.4, P.void, { p: [0, 2.3, 0], s: [1.05, 1, 0.85], jitter: 0.16 }); k.gem(0.55, P.hot, { p: [0, 2.2, 1.0], s: [1, 1.3, 0.8], glow: 2.2 });
    for (const s of [-1, 1]) { k.ball(0.85, P.iron, { p: [s * 1.45, 3.1, 0], s: [1, 0.85, 1], jitter: 0.14 }); k.box(0.6, 1.5, 0.6, P.voidL, { p: [s * 1.7, 1.45, 0.25], swing: s * 0.32, hip: 3 }); k.ball(0.55, P.iron, { p: [s * 1.72, 1.15, 0.35], swing: s * 0.32, hip: 3 }); for (let i = 0; i < 3; i++) k.cone(0.2, 0.9 - i * 0.18, 5, P.bone, { p: [s * (1.1 + i * 0.35), 3.65 - i * 0.15, -0.1], r: [0, 0, -s * (0.2 + i * 0.25)] }); }
    k.ball(0.5, P.bone, { p: [0, 3.45, 0.55], s: [1.1, 0.9, 0.9] }); eye(-0.2, 3.5, 1.0, 0.13); eye(0.2, 3.5, 1.0, 0.13); for (let i = 0; i < 5; i++) k.box(0.05, 0.6 + (i % 2) * 0.4, 0.05, P.hot, { p: [Math.sin(i * 1.3) * 1.2, 1.7 + i * 0.22, Math.cos(i * 1.3) * 0.95], r: [0.3, i, 0.4], glow: 1.4 });
  } else if (kind === 'ward') {
    k.cyl(0.5, 0.95, 0.6, 5, P.void, { jitter: 0.14 }); k.gem(0.62, P.hot, { p: [0, 2.1, 0], s: [0.85, 1.9, 0.85], glow: 2 }); for (let i = 0; i < 3; i++) { const a = i / 3 * T; k.cone(0.2, 2.4, 4, P.voidL, { p: [Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8], r: [-Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22], jitter: 0.12 }); } k.ring(0.95, 0.06, 14, P.hot2, { p: [0, 2.1, 0], glow: 1.5 });
  } else if (kind === 'spire') {
    for (let i = 0; i < 4; i++) k.cyl(0.36 - i * 0.07, 0.46 - i * 0.07, 0.75, 5, i % 2 ? P.bone : 0xc9b9ae, { p: [Math.sin(i) * 0.08, i * 0.72, Math.cos(i * 2) * 0.08], r: [0, i, 0] }); k.gem(0.3, P.hot, { p: [0, 3.35, 0], s: [1, 1.3, 1], glow: 2 }); for (let i = 0; i < 4; i++) { const a = i / 4 * T; k.cone(0.1, 0.8, 4, P.bone, { p: [Math.sin(a) * 0.3, 2.7, Math.cos(a) * 0.3], r: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35] }); }
  } else if (kind === 'heart') {
    k.cyl(1.35, 1.9, 0.7, 7, P.dark, { jitter: 0.14 }); for (let i = 0; i < 7; i++) { const a = i / 7 * T, h = i % 2 ? 6.4 : 4.6; k.cone(0.55, h, 4, i % 2 ? P.void : P.voidL, { p: [Math.sin(a) * 1.75, 0, Math.cos(a) * 1.75], r: [-Math.cos(a) * 0.16, i, Math.sin(a) * 0.16], jitter: 0.14 }); k.gem(0.14, P.hot, { p: [Math.sin(a) * 1.5, h * 0.45, Math.cos(a) * 1.5], glow: 1.5 }); }
    k.ball(1.05, P.hot, { p: [0, 3, 0], s: [1, 1.2, 1], glow: 1.7, jitter: 0.3 }, 1); k.ring(1.6, 0.09, 18, P.hot2, { p: [0, 3, 0], glow: 1.4, r: [1.2, 0.3, 0] }).ring(1.9, 0.06, 18, P.hot2, { p: [0, 3, 0], glow: 1.4, r: [1.9, -0.4, 0] });
  } else moreFoe(kind, k);
  return k.build();
}
import { BufferGeometry as BG, Float32BufferAttribute } from 'three';
const tri3 = (a: number[], b: number[], c: number[]) => { const g = new BG(); g.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3)); return g; };

export function knightModel(ranger: boolean): BufferGeometry {
  const k = new Kit();
  k.box(0.13, 0.32, 0.13, P.iron, { p: [-0.1, 0, 0], swing: 0.8, hip: 0.32 }).box(0.13, 0.32, 0.13, P.iron, { p: [0.1, 0, 0], swing: -0.8, hip: 0.32 });
  k.cyl(0.19, 0.24, 0.42, 6, ranger ? P.teal : P.ember, { p: [0, 0.3, 0] }); k.ball(0.17, 0xd8dde6, { p: [0, 0.88, 0] }); k.box(0.2, 0.05, 0.05, P.dark, { p: [0, 0.86, 0.15] }); k.cone(0.05, 0.26, 4, P.gold, { p: [0, 0.98, -0.03] });
  if (ranger) k.ring(0.28, 0.025, 6, P.wood, { p: [0.24, 0.55, 0.15], r: [0, 0, 0] }); else { k.box(0.06, 0.62, 0.06, 0xeef4ff, { p: [0.3, 0.5, 0.12], r: [0.6, 0, 0], glow: 0.35 }); k.cyl(0.2, 0.2, 0.05, 6, P.gold, { p: [-0.26, 0.5, 0.12], r: [Math.PI / 2, 0, 0] }); }
  return k.build();
}
export const arrowModel = () => new Kit().box(0.05, 0.05, 0.75, 0xffe6b0, { glow: 1 }).cone(0.07, 0.2, 4, P.gold, { p: [0, 0.02, 0.36], r: [Math.PI / 2, 0, 0], glow: 1 }).build();
export const bombModel = () => new Kit().ball(0.24, 0x3a2d3c).ball(0.1, P.ember, { p: [0, 0.22, 0], glow: 2 }).build();
export const orbModel = () => new Kit().ball(0.34, P.hot, { glow: 2.4, jitter: 0.25 }).build();
export const soulModel = () => new Kit().gem(0.17, 0x6ff2ff, { s: [1, 1.5, 1], glow: 2 }).build();
export const coinModel = () => new Kit().cyl(0.19, 0.19, 0.06, 8, P.gold, { r: [Math.PI / 2, 0, 0], glow: 0.7 }).build();
export const isle = () => { const k = new Kit(); k.cyl(2.2, 2.4, 0.5, 7, B.wood, { jitter: 0.08 }).cyl(2.4, 1.2, 1.6, 7, B.soil, { p: [0, -1.6, 0], jitter: 0.12 }).cone(1.2, 2.4, 6, B.soilD, { p: [0, -4, 0], r: [Math.PI, 0, 0] }); for (let i = 0; i < 6; i++) pine(k, Math.cos(i * 1.1) * 1.3, Math.sin(i * 1.7) * 1.3, 1 + (i % 3) * 0.3, i % 2 ? P.pine : P.pineD); return k.build(); };
export const waterGeo = () => { const L = B.waterL, g = Math.max(0.3, B.waterGlow), k = new Kit().cyl(HEX * 0.83, HEX * 0.83, 0.04, 6, B.water, { glow: B.waterGlow }).box(0.5, 0.045, 0.06, L, { p: [0.3, 0.005, 0.4], glow: g }).box(0.7, 0.045, 0.06, L, { p: [-0.4, 0.005, -0.3], glow: g }).box(0.35, 0.045, 0.05, L, { p: [0.5, 0.005, -0.7], glow: g }); if (B.id < 5) k.cyl(0.22, 0.22, 0.05, 6, B.id === 3 ? 0xf4fdff : B.id === 4 ? 0xff8ce0 : 0x6cc26a, { p: [-0.7, 0, 0.7] }); else k.ball(0.2, 0x3a1c18, { p: [-0.7, 0.03, 0.7], s: [1, 0.3, 1] }).ball(0.26, 0x3a1c18, { p: [0.75, 0.03, 0.1], s: [1, 0.25, 1] }); return k.build(); };
export { P as PAL };

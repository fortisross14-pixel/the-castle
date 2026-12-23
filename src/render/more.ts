/** Models added with the worlds: trees of each biome, new foes and buildings, everything the rider and dragon wear, and chests. */
import { BufferGeometry as BG, Float32BufferAttribute, OctahedronGeometry } from 'three';
import * as THREE from 'three';
import { Kit } from './geo.ts';
import type { Biome } from './biome.ts';
import type { EKind } from '../sim/defs.ts';
import { ITEM, RAR } from '../sim/gear.ts';
import type { Chest } from '../sim/gear.ts';
import { PAL as P } from './models.ts';

const T = Math.PI * 2;
const gem = (h: number) => { const g = new OctahedronGeometry(0.24); g.scale(1, h / 0.42, 1); return g; };
const tri3 = (a: number[], b: number[], c: number[]) => { const g = new BG(); g.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3)); return g; };

// ------------------------------------------------------------------ what grows in each world

export function tree(k: Kit, kind: Biome['tree'], x: number, z: number, s: number, alt: boolean, seed: number) {
  const a = seed * 6.28;
  if (kind === 'palm') {
    const lx = Math.cos(a) * 0.12 * s, lz = Math.sin(a) * 0.12 * s; let px = x, pz = z;
    for (let i = 0; i < 4; i++) { k.cyl((0.075 - i * 0.008) * s, (0.095 - i * 0.008) * s, 0.42 * s, 5, i % 2 ? 0xa87c4c : 0x8f6a42, { p: [px, i * 0.4 * s, pz], r: [lz * 1.2, 0, -lx * 1.2] }); px += lx; pz += lz; }
    const y = 1.62 * s; for (let i = 0; i < 6; i++) { const b = a + i / 6 * T, c = Math.cos(b), d = Math.sin(b), g = alt ? 0x3f9a58 : 0x58b45c; k.add(tri3([0, 0, 0], [c * 0.5 - d * 0.16, 0.16, d * 0.5 + c * 0.16], [c * 0.95, -0.22, d * 0.95]), g, { p: [px, y, pz], s, jitter: 0.12 }).add(tri3([0, 0, 0], [c * 0.95, -0.22, d * 0.95], [c * 0.5 + d * 0.16, 0.16, d * 0.5 - c * 0.16]), 0x84cc62, { p: [px, y, pz], s, jitter: 0.12 }); }
    k.ball(0.08 * s, 0x7a4a2a, { p: [px + 0.06, y - 0.08, pz] });
  } else if (kind === 'snow') {
    k.cyl(0.05 * s, 0.09 * s, 0.35 * s, 5, 0x5a4a4c, { p: [x, 0, z] });
    [[0.46, 0.75, 0.25], [0.36, 0.68, 0.62], [0.24, 0.55, 1.02]].forEach(([r, h, y], i) => { k.cone(r * s, h * s, 6, alt ? 0x2f6a70 : 0x3a7a74, { p: [x, y * s, z], r: [0, i * 0.5 + a, 0], jitter: 0.1 }); k.cone(r * 0.7 * s, h * 0.55 * s, 6, 0xf2f7ff, { p: [x, (y + h * 0.47) * s, z], r: [0, i * 0.5 + a, 0], jitter: 0.03 }); });
  } else if (kind === 'shroom') {
    const h = (0.7 + seed * 0.9) * s, c = alt ? 0xd4508e : 0x7a4ed0, r = (0.42 + seed * 0.22) * s;
    k.cyl(0.08 * s, 0.13 * s, h, 6, 0xe8dcd4, { p: [x, 0, z], r: [Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08] }); k.cone(r, r * 0.78, 8, c, { p: [x, h - 0.05 * s, z], jitter: 0.1 }); k.cyl(r * 0.98, r * 0.6, 0.06 * s, 8, alt ? 0xffb0dc : 0x9affe4, { p: [x, h - 0.1 * s, z], glow: 0.9 });
    for (let i = 0; i < 3; i++) { const b = a + i * 2.1; k.gem(0.05 * s, 0xfff4d0, { p: [x + Math.cos(b) * r * 0.55, h + r * 0.3, z + Math.sin(b) * r * 0.55], glow: 0.7 }); }
  } else if (kind === 'spine') {
    const n = 2 + Math.round(seed * 2); for (let i = 0; i < n; i++) { const b = a + i * 2.2, h = (0.7 + ((seed * 7 + i * 0.37) % 1) * 0.9) * s; k.cone(0.13 * s, h, 5, alt ? 0x6a3058 : 0x84405c, { p: [x + Math.cos(b) * 0.14 * s, 0, z + Math.sin(b) * 0.14 * s], r: [Math.sin(b) * 0.38, 0, -Math.cos(b) * 0.38], top: 0xd8607c, jitter: 0.12 }); k.gem(0.06 * s, 0x62f0ff, { p: [x + Math.cos(b) * (0.14 * s + h * 0.36), h * 0.93, z + Math.sin(b) * (0.14 * s + h * 0.36)], glow: 1.2 }); }
  }
}
/** Flat-topped rock: sea stacks and mesas. */
export function stack(k: Kit, x: number, z: number, r: number, h: number, B: Biome, seed: number) {
  const n = 3; for (let i = 0; i < n; i++) k.cyl(r * (0.86 - i * 0.12), r * (1 - i * 0.12), h / n + 0.02, 7, i % 2 ? B.rockL : B.rock, { p: [x + Math.sin(seed + i) * 0.05, i * h / n - 0.05, z], r: [0, seed + i, 0], jitter: 0.1 });
  k.cyl(r * 0.6, r * 0.66, 0.1, 7, B.cap, { p: [x, h - 0.04, z], r: [0, seed, 0], jitter: 0.06 });
}
export function ribs(k: Kit, B: Biome) {
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = -1 + i * 0.62, h = 1.5 + Math.sin(i * 1.1 + 0.6) * 0.8; k.cone(0.15, h, 5, B.rockL, { p: [s * 0.72, 0, z], r: [0, 0, s * 0.34], jitter: 0.06 }).cone(0.1, h * 0.6, 5, B.cap, { p: [s * 0.4, h * 0.74, z], r: [0, 0, s * 0.95], jitter: 0.05 }); }
  k.ball(0.55, B.cap, { p: [0, 0.4, 1.2], s: [0.9, 0.85, 1.1], jitter: 0.06 }).ball(0.14, 0x2a1c40, { p: [-0.25, 0.5, 1.62] }).ball(0.14, 0x2a1c40, { p: [0.25, 0.5, 1.62] }); for (let i = 0; i < 6; i++) k.ball(0.2, B.rock, { p: [0, 0.12, -1.2 + i * 0.4] });
}
export function wreck(k: Kit) {
  k.box(0.18, 0.18, 2.5, 0x5c3c2c, { p: [0, 0.02, 0], r: [0.06, 0.5, 0] }); for (let i = 0; i < 6; i++) { const z = -1 + i * 0.4, c = Math.cos(0.5), s = Math.sin(0.5); for (const q of [-1, 1]) k.cone(0.07, 1.0 - Math.abs(i - 2.5) * 0.12, 4, i % 2 ? 0x7a5238 : 0x6a4630, { p: [q * 0.42 * c + z * s, 0, -q * 0.42 * s + z * c], r: [0, 0.5, -q * 0.3] }); }
  k.cyl(0.05, 0.07, 1.7, 5, 0x7a5238, { p: [-0.1, 0, 0.1], r: [0.3, 0, 0.45] }).tri([0, 0, 0], [0.9, 0.1, 0], [0.1, 0.8, 0.1], 0xe8dcc0, { p: [-0.75, 0.75, 0.4] }).box(0.45, 0.32, 0.32, P.gold, { p: [0.55, 0, 0.55], glow: 0.5, r: [0, 0.8, 0] });
}
export function machine(k: Kit) {
  k.cyl(0.9, 1.1, 0.35, 8, 0x4a4552, { jitter: 0.1 }).ball(0.72, 0x6a6474, { p: [0, 0.4, 0], s: [1, 0.72, 1], jitter: 0.12 }, 1).ball(0.24, 0x62f0ff, { p: [0.3, 0.62, 0.5], glow: 1.4 }); for (let i = 0; i < 4; i++) { const a = i / 4 * T + 0.5; k.box(0.14, 0.12, 1.0, 0x3c3844, { p: [Math.sin(a) * 1.0, 0.1, Math.cos(a) * 1.0], r: [0.35, a, 0] }); } k.ring(0.95, 0.05, 12, 0xb0884c, { p: [0, 0.42, 0] }).box(0.4, 0.3, 0.3, P.gold, { p: [-0.9, 0, 0.8], glow: 0.5 });
}
export function coral(k: Kit, cs: number[], built: boolean, rnd: () => number) {
  for (let i = 0; i < 6; i++) { const a = i / 6 * T + rnd() * 0.5, d = built ? 1.5 : 0.35 + rnd() * 0.9, x = Math.cos(a) * d, z = Math.sin(a) * d, h = (built ? 0.4 : 0.7) + rnd() * 0.6, c = cs[i % 3]; k.cyl(0.06, 0.1, h, 5, c, { p: [x, 0, z], glow: 0.6 }); for (let j = 0; j < 4; j++) { const b = j * 1.7 + i, l = h * 0.55; k.cyl(0.035, 0.06, l, 4, c, { p: [x + Math.cos(b) * l * 0.25, h * (0.45 + j * 0.13), z + Math.sin(b) * l * 0.25], r: [Math.sin(b) * 0.7, 0, -Math.cos(b) * 0.7], glow: 0.8 }); } }
}

// ------------------------------------------------------------------ buildings

export function moreBuilding(kind: 'mill' | 'lance' | 'shrine', l: number, spec: string, k: Kit): { head: Kit | null; top: number } {
  if (kind === 'mill') {
    for (const [x, z] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.5], [0.55, 0.5]]) k.cyl(0.07, 0.08, 0.6, 5, P.woodD, { p: [x, -0.3, z] });
    k.box(1.5, 0.1, 1.35, P.wood, { p: [0, 0.24, 0] }); k.box(1.0, 0.7 + l * 0.12, 0.9, 0xf0e2c6, { p: [-0.05, 0.34, 0] }).box(1.04, 0.08, 0.94, P.wood, { p: [-0.05, 0.66, 0] }); const H = 1.04 + l * 0.12;
    k.cone(0.92, 0.62 + l * 0.08, 4, l === 3 ? P.teal : P.roof, { p: [-0.05, H, 0], r: [0, Math.PI / 4, 0], jitter: 0.08 }); k.box(0.16, 0.24, 0.04, P.win, { p: [-0.05, 0.72, 0.46], glow: 1 });
    k.ring(0.6, 0.06, 12, P.woodD, { p: [0.78, 0.38, 0], r: [0, Math.PI / 2, 0] }); for (let i = 0; i < 8; i++) { const a = i / 8 * T; k.box(0.24, 0.1, 0.24, P.wood, { p: [0.78, 0.33 + Math.sin(a) * 0.56, Math.cos(a) * 0.56], r: [-a, 0, 0] }); }
    if (l >= 2) k.ball(0.16, P.wheat, { p: [-0.5, 0.44, 0.58], s: [1.1, 1, 0.9] }).ball(0.16, P.wheat, { p: [-0.22, 0.44, 0.6], s: [1.1, 1, 0.9] }); if (l >= 3) k.gem(0.13, P.gold, { p: [-0.05, H + 0.95, 0], glow: 0.9 }); return { head: null, top: 1.8 };
  }
  if (kind === 'lance') {
    const H = 1.7 + l * 0.35; k.cyl(0.95, 1.03, 0.14, 8, P.stone2); k.cyl(0.34, 0.66, H, 4, 0xefe3c8, { p: [0, 0.1, 0], top: 0xffe2a0 }); for (let i = 1; i <= l; i++) k.ring(0.62 - i * 0.09, 0.05, 8, P.gold, { p: [0, 0.2 + i * H / (l + 1.6), 0], glow: 0.4 }); for (let i = 0; i < 4; i++) { const a = i / 4 * T + 0.78; k.cone(0.1, 0.75, 4, P.gold, { p: [Math.sin(a) * 0.68, 0.12, Math.cos(a) * 0.68], r: [Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2] }); }
    const h = new Kit(); h.ring(0.42 + l * 0.03, 0.07, 14, P.gold, { p: [0, 0.42, 0.1], r: [0, 0, 0], glow: 0.7 }).gem(0.27 + l * 0.02, spec === 'prism' ? 0xb8f4ff : 0xfff0a0, { p: [0, 0.42, 0.1], s: [1, 1, 0.6], glow: 1.8 }).box(0.12, 0.3, 0.12, P.iron, { p: [0, -0.02, 0.08] }); for (let i = 0; i < 6; i++) { const a = i / 6 * T; h.cone(0.05, 0.24, 3, P.gold, { p: [Math.cos(a) * 0.56, 0.42 + Math.sin(a) * 0.56, 0.1], r: [0, 0, a - Math.PI / 2], glow: 0.6 }); }
    if (spec === 'zenith') h.ring(0.7, 0.03, 16, 0xffd060, { p: [0, 0.42, 0.1], r: [0.5, 0, 0], glow: 1.2 }); return { head: h, top: H + 0.1 };
  }
  k.cyl(1.12, 1.2, 0.16, 9, P.stone2, { jitter: 0.06 }).cyl(0.8, 0.8, 0.05, 9, 0x8fd8ff, { p: [0, 0.16, 0], glow: 1 }); for (let i = 0; i < 4 + l; i++) { const a = i / (4 + l) * T; k.box(0.24, 0.45 + (i % 2) * 0.22 + l * 0.08, 0.18, P.stone, { p: [Math.sin(a) * 0.98, 0.12, Math.cos(a) * 0.98], r: [0, a, 0] }); if (i % 2) k.gem(0.07, 0xc8ecff, { p: [Math.sin(a) * 0.98, 1.0 + l * 0.08, Math.cos(a) * 0.98], glow: 1.6 }); }
  for (let i = 0; i < 9; i++) { const a = 0.7 + i / 8 * 4.3, r = 0.42 + l * 0.05, w = Math.sin((i + 0.5) / 9 * Math.PI); k.gem(0.09 + 0.1 * w, 0xe4f4ff, { p: [Math.cos(a) * r, 1.25 + l * 0.16 + Math.sin(a) * r, 0], glow: 1.5 }); } return { head: null, top: 1.7 + l * 0.2 };
}

// ------------------------------------------------------------------ foes (all face +z)

export function moreFoe(kind: EKind, k: Kit) {
  const leg = (x: number, z: number, w: number, h: number, s: number, c: number = P.dark) => k.box(w, h, w, c, { p: [x, 0, z], swing: s, hip: h }), eye = (x: number, y: number, z: number, r: number, c: number = P.hot2) => k.gem(r, c, { p: [x, y, z], glow: 2, jitter: 0 });
  if (kind === 'crab') {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box(0.4, 0.06, 0.07, 0x4a2c4c, { p: [s * 0.46, 0.18, -0.2 + i * 0.22], r: [0, 0, s * -0.5], swing: (i % 2 ? 1 : -1) * s * 0.8, hip: 0.24 });
    k.ball(0.46, 0x3a2a58, { p: [0, 0.42, -0.05], s: [1.05, 0.72, 0.95], jitter: 0.14 }, 1); for (let i = 0; i < 5; i++) { const a = i / 5 * T; k.cone(0.1, 0.32, 4, 0x3fc8c0, { p: [Math.sin(a) * 0.26, 0.62, Math.cos(a) * 0.24 - 0.05], r: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], glow: 0.35 }); }
    for (const s of [-1, 1]) { k.ball(0.18, 0x6a3a62, { p: [s * 0.42, 0.34, 0.42], s: [0.8, 0.7, 1.2] }).cone(0.07, 0.24, 4, P.bone, { p: [s * 0.36, 0.34, 0.56], r: [1.4, 0, 0] }).cone(0.07, 0.24, 4, P.bone, { p: [s * 0.48, 0.34, 0.56], r: [1.4, 0, 0] }); k.cyl(0.02, 0.02, 0.2, 4, 0x6a3a62, { p: [s * 0.13, 0.5, 0.34] }); eye(s * 0.13, 0.74, 0.35, 0.07, 0xffd060); }
  } else if (kind === 'jelly') {
    k.ball(0.42, 0x6a3f9a, { p: [0, 0.1, 0], s: [1, 0.72, 1], glow: 0.35, jitter: 0.12 }, 1).ball(0.24, 0x7df9ff, { p: [0, 0.14, 0], glow: 1.4 }); k.ring(0.38, 0.045, 10, 0x9affff, { p: [0, -0.06, 0], glow: 1.1 }); for (let i = 0; i < 6; i++) { const a = i / 6 * T; k.cone(0.045, 0.95 + (i % 2) * 0.35, 4, i % 2 ? 0x9a6ae0 : 0x7df9ff, { p: [Math.sin(a) * 0.24, -1.0 - (i % 2) * 0.32, Math.cos(a) * 0.24], r: [Math.PI, 0, 0], swing: 0.4 * (i % 2 ? 1 : -1), hip: 0.001, glow: 0.6 }); }
  } else if (kind === 'ram') {
    for (const s of [-1, 1]) { leg(s * 0.2, 0.3, 0.13, 0.42, s * 0.8); leg(s * 0.2, -0.32, 0.13, 0.42, -s * 0.8); }
    k.ball(0.42, 0x3a3458, { p: [0, 0.68, -0.08], s: [0.85, 0.85, 1.25], jitter: 0.16 }).ball(0.36, 0x8a96b8, { p: [0, 0.86, 0.08], s: [1, 0.8, 0.9], jitter: 0.16 }).ball(0.23, P.bone, { p: [0, 0.76, 0.55], s: [0.8, 0.95, 1.15] }); for (const s of [-1, 1]) { k.ring(0.19, 0.075, 8, 0xd8c8a8, { p: [s * 0.28, 0.86, 0.46], r: [0, s * 0.5 + Math.PI / 2, 0], jitter: 0.12 }).cone(0.07, 0.3, 5, 0xf4e8d0, { p: [s * 0.33, 0.68, 0.58], r: [1.3, 0, 0] }); eye(s * 0.13, 0.84, 0.72, 0.055); }
  } else if (kind === 'golem') {
    leg(-0.3, 0, 0.32, 0.45, 0.5, 0x48608c); leg(0.3, 0, 0.32, 0.45, -0.5, 0x48608c); k.gem(0.72, 0x6f96c8, { p: [0, 1.05, 0], s: [0.95, 1, 0.8], jitter: 0.2 }).gem(0.32, 0x9fe8ff, { p: [0, 1.05, 0.42], glow: 1.5 }); for (const s of [-1, 1]) { k.gem(0.4, 0xa8ccec, { p: [s * 0.66, 1.42, 0], jitter: 0.16 }).box(0.3, 0.85, 0.32, 0x5a7cac, { p: [s * 0.8, 0.4, 0.12], swing: s * 0.5, hip: 1.25 }).gem(0.24, 0xcfeaff, { p: [s * 0.8, 0.42, 0.16], swing: s * 0.5, hip: 1.25 }); eye(s * 0.1, 1.68, 0.3, 0.07, 0xffffff); } k.gem(0.28, 0xd8eeff, { p: [0, 1.66, 0.1], s: [1, 0.9, 1] });
  } else if (kind === 'shard') { k.gem(0.26, 0x8fb8e4, { p: [0, 0.42, 0], s: [0.8, 1.4, 0.8], jitter: 0.2 }).gem(0.12, 0x9fe8ff, { p: [0, 0.46, 0.14], glow: 1.6 }); leg(-0.1, 0, 0.08, 0.2, 0.9, 0x48608c); leg(0.1, 0, 0.08, 0.2, -0.9, 0x48608c); eye(-0.06, 0.58, 0.16, 0.04, 0xffffff); eye(0.06, 0.58, 0.16, 0.04, 0xffffff);
  } else if (kind === 'puffcap') {
    leg(-0.12, 0, 0.13, 0.22, 0.9, 0xb8a0b0); leg(0.12, 0, 0.13, 0.22, -0.9, 0xb8a0b0); k.cyl(0.18, 0.25, 0.42, 7, 0xe4d4dc, { p: [0, 0.18, 0] }).cone(0.52, 0.44, 9, 0x8a3a9a, { p: [0, 0.56, 0], jitter: 0.12 }).cyl(0.51, 0.34, 0.07, 9, 0xb8ff7a, { p: [0, 0.52, 0], glow: 1 }); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.gem(0.06, 0xd8ff9a, { p: [Math.sin(a) * 0.3, 0.76, Math.cos(a) * 0.3], glow: 1 }); } eye(-0.08, 0.42, 0.22, 0.05, 0x3a1a4a); eye(0.08, 0.42, 0.22, 0.05, 0x3a1a4a); k.box(0.12, 0.03, 0.04, 0x3a1a4a, { p: [0, 0.3, 0.23] });
  } else if (kind === 'moth' || kind === 'queen') {
    const Q = kind === 'queen' ? 2.6 : 1, wc = kind === 'queen' ? 0xe8d8ff : 0x9a7ac8, wd = kind === 'queen' ? 0x7cffb0 : 0xffb060; k.ball(0.2 * Q, 0x4a3a62, { s: [0.85, 0.85, 1.7], jitter: 0.14 }, 1).ball(0.17 * Q, 0xd8c8e8, { p: [0, 0.04 * Q, 0.26 * Q], jitter: 0.1 }); if (kind === 'queen') for (let i = 0; i < 4; i++) k.ball((0.3 - i * 0.05) * Q, i % 2 ? 0x7cffb0 : 0x5a4478, { p: [0, -0.06 * Q, (-0.35 - i * 0.24) * Q], s: [0.8, 0.8, 0.7], glow: i % 2 ? 0.8 : 0 });
    for (const s of [-1, 1]) { const f = { swing: s, hip: -1 }, v = (a: number[]) => a.map((n, i) => n * Q * (i ? 1 : s)); k.add(tri3(v([0, 0, 0.22]), v([1.0, 0.1, 0.42]), v([0.9, 0.05, -0.12])), wc, f).add(tri3(v([0, 0, 0.22]), v([0.9, 0.05, -0.12]), v([0, 0, -0.12])), wc, f).add(tri3(v([0, 0, -0.05]), v([0.78, 0.02, -0.18]), v([0.5, 0, -0.62])), wd, { ...f, glow: 0.5 }).add(tri3(v([0.45, 0.075, 0.22]), v([0.7, 0.09, 0.24]), v([0.62, 0.08, 0.02])), wd, { ...f, glow: 1.4 }); k.cone(0.025 * Q, 0.36 * Q, 3, 0xe8d8b0, { p: [s * 0.08 * Q, 0.12 * Q, 0.34 * Q], r: [0.7, 0, -s * 0.5] }); eye(s * 0.1 * Q, 0.08 * Q, 0.38 * Q, 0.055 * Q, wd); }
    if (kind === 'queen') for (let i = -2; i <= 2; i++) k.cone(0.07, 0.7 - Math.abs(i) * 0.12, 4, P.gold, { p: [i * 0.16, 0.42, 0.55], r: [0, 0, -i * 0.25], glow: 0.6 });
  } else if (kind === 'worm') {
    for (let i = 0; i < 5; i++) k.ball(0.34 - i * 0.035, i % 2 ? 0x7c3440 : 0x5a2434, { p: [0, 0.25 + i * 0.28, -0.42 + i * 0.16 - (i === 4 ? 0.02 : 0)], jitter: 0.12 }); k.cyl(0.34, 0.2, 0.3, 8, 0x8c4048, { p: [0, 1.36, 0.34], r: [1.1, 0, 0] }).cyl(0.24, 0.24, 0.05, 8, 0xff8a3a, { p: [0, 1.5, 0.56], r: [1.1, 0, 0], glow: 1.4 }); for (let i = 0; i < 7; i++) { const a = i / 7 * T; k.cone(0.05, 0.26, 3, P.bone, { p: [Math.cos(a) * 0.3, 1.5 + Math.sin(a) * 0.16, 0.56 + Math.sin(a) * -0.1], r: [1.2, 0, 0] }); }
  } else if (kind === 'blinker') {
    leg(-0.12, 0, 0.09, 0.55, 0.8, 0x2c3464); leg(0.12, 0, 0.09, 0.55, -0.8, 0x2c3464); k.cone(0.3, 0.85, 5, 0x34407c, { p: [0, 0.42, 0], r: [0, 0, 0], jitter: 0.14 }).ball(0.27, 0x4a5cb0, { p: [0, 1.28, 0.05], s: [1, 1.2, 1] }); eye(0, 1.32, 0.3, 0.15, 0x62f0ff); for (const s of [-1, 1]) k.box(0.07, 0.6, 0.07, 0x2c3464, { p: [s * 0.27, 0.52, 0.08], swing: -s * 0.7, hip: 1.0 }).gem(0.09, 0x62f0ff, { p: [s * 0.27, 0.5, 0.1], swing: -s * 0.7, hip: 1.0, glow: 1.6 }); k.ring(0.42, 0.025, 12, 0x62f0ff, { p: [0, 1.28, 0], r: [1.2, 0, 0], glow: 1.4 });
  } else if (kind === 'kraken') {
    k.ball(1.5, 0x24505c, { p: [0, 1.6, -0.2], s: [1, 1.25, 1], jitter: 0.16 }, 1).cone(1.0, 1.9, 7, 0x1c3c4c, { p: [0, 2.7, -0.55], r: [-0.4, 0, 0], jitter: 0.14 }); for (const s of [-1, 1]) k.gem(0.34, 0xffd040, { p: [s * 0.72, 1.9, 1.02], glow: 2.2, jitter: 0 }).box(0.62, 0.16, 0.2, 0x163040, { p: [s * 0.72, 2.18, 1.04], r: [0, 0, -s * 0.35] }); k.cyl(0.62, 0.4, 0.5, 9, 0x102430, { p: [0, 0.65, 1.12], r: [1.4, 0, 0] }).cyl(0.42, 0.42, 0.06, 9, 0x3cf0bc, { p: [0, 0.78, 1.46], r: [1.4, 0, 0], glow: 1.4 }); for (let i = 0; i < 8; i++) { const a = i / 8 * T; k.cone(0.09, 0.34, 4, P.bone, { p: [Math.cos(a) * 0.5, 0.85 + Math.sin(a) * 0.5, 1.4], r: [1.5, 0, 0] }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * T + 0.5, c = Math.cos(a), s = Math.sin(a); for (let j = 0; j < 5; j++) k.ball(0.34 - j * 0.05, j % 2 ? 0x3a8088 : 0x24505c, { p: [c * (1.7 + j * 0.3), 0.2 + Math.sin(j * 0.8 + 0.3) * 1.35, s * (1.7 + j * 0.3)], swing: i % 2 ? 0.16 : -0.16, hip: 0.001 }).gem(0.08, 0x9affe0, { p: [c * (1.9 + j * 0.3), 0.2 + Math.sin(j * 0.8 + 0.3) * 1.35, s * (1.9 + j * 0.3)], swing: i % 2 ? 0.16 : -0.16, hip: 0.001, glow: 0.9 }); }
  } else if (kind === 'giant') {
    leg(-0.62, 0, 0.75, 1.15, 0.32, 0x46587c); leg(0.62, 0, 0.75, 1.15, -0.32, 0x46587c); k.ball(1.35, 0x7c94bc, { p: [0, 2.35, 0], s: [1.05, 1.05, 0.85], jitter: 0.16 }).ball(1.1, 0xeef4ff, { p: [0, 2.95, -0.15], s: [1.25, 0.6, 1], jitter: 0.08 }).gem(0.45, 0x8adcff, { p: [0, 2.15, 1.02], s: [1, 1.4, 0.7], glow: 2 }); for (const s of [-1, 1]) { k.ball(0.78, 0xdce8f8, { p: [s * 1.42, 3.0, 0], s: [1, 0.85, 1], jitter: 0.1 }).box(0.62, 1.6, 0.62, 0x6c84ac, { p: [s * 1.62, 1.3, 0.2], swing: s * 0.32, hip: 2.9 }).gem(0.66, 0xa8dcf8, { p: [s * 1.64, 1.05, 0.3], swing: s * 0.32, hip: 2.9, glow: 0.4 }); for (let i = 0; i < 3; i++) k.cone(0.17, 0.95 - i * 0.2, 5, 0xc8ecff, { p: [s * (1.05 + i * 0.36), 3.45 - i * 0.12, -0.1], r: [0, 0, -s * (0.15 + i * 0.25)], glow: 0.4 }); eye(s * 0.2, 3.62, 0.98, 0.12, 0xffffff); }
    k.ball(0.5, 0x8ca4c8, { p: [0, 3.55, 0.5], s: [1.05, 0.95, 0.95] }); for (let i = -3; i <= 3; i++) k.cone(0.12, 0.85 - Math.abs(i) * 0.12, 4, 0xf4f9ff, { p: [i * 0.13, 3.38, 0.86 - Math.abs(i) * 0.04], r: [Math.PI, 0, 0] });
  } else if (kind === 'tripod') {
    for (let i = 0; i < 3; i++) { const a = i / 3 * T + 0.52, c = Math.sin(a), s = Math.cos(a), sw = i === 0 ? 0.2 : i === 1 ? -0.2 : 0.12; k.cyl(0.13, 0.17, 2.7, 6, 0x4c3a44, { p: [c * 1.15, 2.6, s * 1.15], r: [-s * 0.55, 0, c * 0.55], swing: sw, hip: 5 }).ball(0.26, 0xb0884c, { p: [c * 1.85, 2.7, s * 1.85], swing: sw, hip: 5 }).cone(0.18, 2.8, 6, 0x6c5058, { p: [c * 2.0, 0, s * 2.0], r: [Math.PI - s * 0.1, 0, c * 0.1], swing: sw, hip: 5 }).gem(0.1, 0xff6c1c, { p: [c * 2.02, 2.72, s * 2.02], swing: sw, hip: 5, glow: 1.8 }); }
    k.ball(1.15, 0x6c4c54, { p: [0, 5.3, 0], s: [1.15, 0.62, 1.15], jitter: 0.14 }, 1).cyl(1.42, 1.2, 0.2, 10, 0xb0884c, { p: [0, 5.08, 0] }).ball(0.5, 0xff5a1c, { p: [0, 5.25, 0.98], s: [1, 0.9, 0.7], glow: 2.4 }, 1).ring(0.56, 0.09, 12, 0x3c2c34, { p: [0, 5.25, 1.08], r: [0, 0, 0] }); for (let i = 0; i < 4; i++) { const a = i / 4 * T + 0.78; k.cone(0.12, 0.8, 4, 0xb0884c, { p: [Math.sin(a) * 0.55, 5.85, Math.cos(a) * 0.55], r: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35] }); } for (let i = 0; i < 5; i++) k.cone(0.07, 1.0 + (i % 2) * 0.5, 4, 0x8c5c64, { p: [Math.sin(i * 1.26) * 0.45, 3.65 + (i % 2) * -0.3, Math.cos(i * 1.26) * 0.45], r: [Math.PI, 0, 0] });
  }
}

// ------------------------------------------------------------------ gear. Each piece is modelled where it is worn, so the shop icon and the worn item are one thing.

/** Gear parts turn about the end they grow from, which is easier to place by hand. */
class Smith extends Kit {
  private root(h: number, o: Parameters<Kit['cone']>[4]) { if (!o?.r) return o; const p = o.p ?? [0, 0, 0], v = new THREE.Vector3(0, h / 2, 0).applyEuler(new THREE.Euler(...o.r)); return { ...o, p: [p[0] + v.x, p[1] + v.y - h / 2, p[2] + v.z] as [number, number, number] }; }
  cone(r: number, h: number, n: number, c: number, o?: Parameters<Kit['cone']>[4]) { return super.cone(r, h, n, c, this.root(h, o)); }
  cyl(a: number, b: number, h: number, n: number, c: number, o?: Parameters<Kit['cyl']>[5]) { return super.cyl(a, b, h, n, c, this.root(h, o)); }
}
/** Weapons are held at the origin and point along +z. Helms sit round a head of radius .17 at the origin. */
export function itemModel(id: string): Kit {
  const k: Kit = new Smith();
  const bow = (c: number, g: number, s: number, glow = 0) => { for (const q of [-1, 1]) k.box(0.05, 0.36 * s, 0.05, c, { p: [0, q > 0 ? 0.02 : -0.02 - 0.36 * s, 0.05], r: [q * -0.35, 0, 0], glow }).box(0.04, 0.22 * s, 0.04, c, { p: [0, q > 0 ? 0.32 * s : -0.54 * s, -0.1], r: [q * -0.9, 0, 0], glow }); k.box(0.012, 0.98 * s, 0.012, g, { p: [0, -0.49 * s, -0.2], glow: 0.6 }).box(0.03, 0.03, 0.62, P.wood, { p: [0, 0, 0.1] }).cone(0.05, 0.14, 4, g, { p: [0, 0, 0.42], r: [Math.PI / 2, 0, 0], glow: 0.8 }); };
  switch (id) {
    case 'ashbow': bow(0x9a6a40, 0xf0e4cc, 1); break;
    case 'starbow': bow(0x8f7cff, 0xfff2b0, 1.2, 0.8); for (let j = 0; j < 3; j++) k.gem(0.06, 0xfff2b0, { p: [0, -0.4 + j * 0.4, 0.2], glow: 2 }); break;
    case 'javelin': for (let j = 0; j < 3; j++) k.cyl(0.022, 0.022, 1.3, 5, P.wood, { p: [j * 0.07 - 0.07, 0.02 * j, -0.6], r: [Math.PI / 2, 0, 0] }).cone(0.055, 0.22, 4, 0xd8dde6, { p: [j * 0.07 - 0.07, 0.02 * j, 0.68], r: [Math.PI / 2, 0, 0] }); break;
    case 'crossbow': k.box(0.09, 0.09, 0.7, P.woodD, { p: [0, -0.04, 0.05] }).box(0.8, 0.05, 0.07, 0x5a88b0, { p: [0, 0.02, 0.32] }).box(0.6, 0.05, 0.06, 0x7fb4dc, { p: [0, 0.09, 0.22] }); for (const s of [-1, 0, 1]) k.box(0.025, 0.025, 0.6, P.gold, { p: [s * 0.1, 0.06, 0.24], r: [0, s * 0.2, 0], glow: 0.5 }); break;
    case 'stormstaff': k.cyl(0.03, 0.035, 1.35, 6, 0x4a3a7c, { p: [0, 0, -0.6], r: [Math.PI / 2, 0, 0] }).gem(0.17, 0xc89cff, { p: [0, 0, 0.84], s: [0.8, 0.8, 1.4], glow: 2 }).ring(0.23, 0.03, 10, P.gold, { p: [0, 0, 0.8], r: [0, 0, 0], glow: 0.7 }); for (const s of [-1, 1]) k.cone(0.04, 0.34, 4, P.gold, { p: [s * 0.13, 0, 0.72], r: [1.3, 0, -s * 0.4] }); break;
    case 'sunhammer': k.cyl(0.035, 0.04, 0.95, 6, P.woodD, { p: [0, 0, -0.4], r: [Math.PI / 2, 0, 0] }).box(0.36, 0.3, 0.26, P.gold, { p: [0, -0.15, 0.6], glow: 0.7 }).gem(0.2, 0xffa040, { p: [0, 0, 0.6], s: [1.7, 1, 1], glow: 2 }); for (let j = 0; j < 6; j++) { const a = j / 6 * T; k.cone(0.045, 0.2, 3, 0xffe28a, { p: [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.6], r: [0, 0, a - Math.PI / 2], glow: 1.2 }); } break;

    case 'cap': k.ball(0.2, 0x8a5a38, { p: [0, 0.05, -0.02], s: [1, 0.8, 1.05] }).box(0.24, 0.03, 0.14, 0x6d4226, { p: [0, 0.03, 0.18] }).box(0.03, 0.26, 0.03, 0xff8a4a, { p: [0.14, 0.1, -0.06], r: [-0.6, 0, -0.3] }); break;
    case 'pot': k.ball(0.21, 0xa8b0c0, { p: [0, 0.04, 0], s: [1, 1, 1] }).box(0.28, 0.05, 0.06, P.dark, { p: [0, 0.0, 0.18] }).box(0.04, 0.24, 0.42, 0xd8dde6, { p: [0, 0.1, 0] }); break;
    case 'horned': k.ball(0.21, 0x5a6a88, { p: [0, 0.04, 0] }).ring(0.2, 0.03, 9, P.gold, { p: [0, 0.03, 0] }); for (const s of [-1, 1]) k.cone(0.07, 0.4, 5, P.bone, { p: [s * 0.22, 0.05, 0], r: [0, 0, -s * 0.85] }); break;
    case 'owl': k.ball(0.2, 0x6c5a8c, { p: [0, 0.05, -0.02] }).ball(0.075, 0xfff0a0, { p: [-0.08, 0.05, 0.17], glow: 1.4 }).ball(0.075, 0xfff0a0, { p: [0.08, 0.05, 0.17], glow: 1.4 }).cone(0.045, 0.13, 4, P.gold, { p: [0, -0.08, 0.2], r: [Math.PI, 0, 0] }); for (const s of [-1, 1]) k.cone(0.07, 0.24, 4, 0xa890d0, { p: [s * 0.13, 0.17, 0], r: [0, 0, -s * 0.4] }); break;
    case 'dawn': k.ball(0.19, 0xfff0d0, { p: [0, 0.02, 0] }).ring(0.21, 0.035, 12, P.gold, { p: [0, 0.08, 0], glow: 0.8 }); for (let j = 0; j < 9; j++) { const a = j / 9 * T; k.cone(0.035, 0.24 + (j % 2) * 0.1, 4, 0xffd860, { p: [Math.sin(a) * 0.2, 0.09, Math.cos(a) * 0.2], r: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], glow: 1.3 }); } k.gem(0.06, 0xff7a4a, { p: [0, 0.12, 0.22], glow: 2 }); break;

    case 'hide': plate(k, 0x8a5a38, 0x6d4226); break; case 'iron': plate(k, 0x98a0b4, 0x687088); break;
    case 'spiked': plate(k, 0x5a7090, 0x3c4c68); for (const s of [-1, 1]) for (let j = 0; j < 3; j++) k.cone(0.06, 0.32, 4, 0xd8e4f4, { p: [s * 0.36, 0.08 + j * 0.1, 0.24 - j * 0.22], r: [0, 0, -s * 1.2] }); break;
    case 'mirror': plate(k, 0xe8f0ff, 0xb0a0e0, 0.4); k.gem(0.13, 0xe08cff, { p: [0, -0.12, 0.44], glow: 1.8 }); break;
    case 'king': plate(k, P.gold, 0xb8481c, 0.35); for (const s of [-1, 1]) k.gem(0.1, 0xff5a2a, { p: [s * 0.36, 0.2, 0.2], glow: 2 }).cone(0.08, 0.38, 5, 0xfff0c0, { p: [s * 0.38, 0.12, 0.3], r: [0.5, 0, -s * 0.9] }); break;

    case 'worn': saddle(k, 0x7a5238, 0x9a6a4a); break; case 'trail': saddle(k, 0x5c6c40, 0xc8a060); k.box(0.2, 0.18, 0.24, 0xa87c50, { p: [-0.34, -0.12, -0.3] }).box(0.2, 0.18, 0.24, 0xa87c50, { p: [0.34, -0.12, -0.3] }); break;
    case 'racing': saddle(k, 0x2f6fb8, 0xf4f0e0); break; case 'windsworn': saddle(k, 0x6a4ab0, 0xc8f4ff); for (const s of [-1, 1]) for (let j = 0; j < 3; j++) k.cone(0.05, 0.44 - j * 0.08, 4, 0xe8f8ff, { p: [s * 0.32, 0.06, -0.22 - j * 0.09], r: [-0.9, 0, -s * (0.8 + j * 0.2)], glow: 0.5 }); break;
    case 'comets': saddle(k, 0x2a1c58, P.gold); for (let j = 0; j < 5; j++) k.gem(0.07 - j * 0.008, 0xffd860, { p: [Math.sin(j * 1.8) * 0.18, 0.14, -0.35 - j * 0.12], glow: 2 }); break;

    // crests sit behind the dragon's brow: its head is about .5 wide here
    case 'bone': for (let j = -1; j <= 1; j++) k.cone(0.05, 0.32 - Math.abs(j) * 0.06, 4, P.bone, { p: [j * 0.1, 0.2, 0], r: [-0.4, 0, -j * 0.3] }); break;
    case 'ram': for (const s of [-1, 1]) k.ring(0.2, 0.075, 9, 0xb89868, { p: [s * 0.32, 0.08, 0.02], r: [0, s * 0.4 + Math.PI / 2, 0], jitter: 0.14 }).cone(0.07, 0.24, 5, 0xe8d8b0, { p: [s * 0.36, -0.12, 0.14], r: [1.3, 0, 0] }); break;
    case 'emberc': for (let j = 0; j < 5; j++) k.cone(0.06, 0.4 - j * 0.05, 4, j % 2 ? 0xff5a1c : 0xffb03a, { p: [0, 0.2 - j * 0.02, 0.1 - j * 0.12], r: [-0.55, 0, 0], glow: 1.3 }); break;
    case 'stormc': for (const s of [-1, 1]) k.box(0.05, 0.3, 0.05, 0xb88cff, { p: [s * 0.16, 0.16, 0], r: [0, 0, -s * 0.5], glow: 1.4 }).box(0.05, 0.28, 0.05, 0xe4ccff, { p: [s * 0.2, 0.38, -0.02], r: [0, 0, s * 0.3], glow: 1.6 }); k.gem(0.09, 0xe8d4ff, { p: [0, 0.24, 0.06], glow: 2 }); break;
    case 'suns': k.ring(0.3, 0.035, 16, P.gold, { p: [0, 0.4, -0.1], r: [0, 0, 0], glow: 1 }).gem(0.13, 0xfff2b0, { p: [0, 0.4, -0.1], glow: 2.2 }); for (let j = 0; j < 8; j++) { const a = j / 8 * T; k.cone(0.045, 0.2, 3, 0xffc040, { p: [Math.cos(a) * 0.38, 0.4 + Math.sin(a) * 0.38, -0.1], r: [0, 0, a - Math.PI / 2], glow: 1.4 }); } break;
    default: { // mantles hang from the shoulders, behind (−z)
      const c: Record<string, [number, number, number]> = { wool: [0x8c8474, 0x6c6456, 0], ranger: [0x4a7a48, 0x305a3c, 0], gilded: [0x2f5fa8, P.gold, 0.3], raven: [0x2c2440, 0x9a6ae0, 0.4], phoenix: [0xff6a24, 0xffd050, 1.1] }, [a, b, g] = c[id] ?? [0x888888, 0x666666, 0];
      for (let j = -2; j <= 2; j++) { const x = j * 0.09, L = 0.62 - Math.abs(j) * 0.05; k.add(tri3([x - 0.05, 0, 0], [x + 0.05, 0, 0], [x * 2.1 + 0.08, -L, -0.42]), a, { glow: g * 0.4, jitter: 0.1 }).add(tri3([x - 0.05, 0, 0], [x * 2.1 + 0.08, -L, -0.42], [x * 2.1 - 0.08, -L, -0.42]), a, { glow: g * 0.4, jitter: 0.1 }).box(0.17, 0.05, 0.03, b, { p: [x * 2.1, -L - 0.02, -0.43], glow: g }); }
      k.ring(0.17, 0.05, 8, b, { p: [0, 0.02, 0.02], glow: g }); if (id === 'raven' || id === 'phoenix') for (const s of [-1, 1]) for (let j = 0; j < 3; j++) k.cone(0.045, 0.34 - j * 0.06, 4, b, { p: [s * 0.18, 0.02, -0.04 - j * 0.05], r: [-0.4, 0, -s * (0.9 + j * 0.25)], glow: g });
    }
  }
  return k;
}
/** Barding over the dragon's shoulders; open below, spine at the origin. */
function plate(k: Kit, a: number, b: number, glow = 0) { for (let j = 0; j < 3; j++) for (const s of [-1, 0, 1]) k.box(s ? 0.3 : 0.4, 0.07, 0.3, j % 2 ? b : a, { p: [s * 0.36, s ? -0.06 : 0.1, 0.32 - j * 0.24], r: [-0.12, 0, -s * 0.85], glow: j % 2 ? 0 : glow, jitter: 0.05 }); k.box(0.42, 0.34, 0.07, a, { p: [0, -0.32, 0.46], r: [0.25, 0, 0], glow }); }
function saddle(k: Kit, a: number, b: number) { k.box(0.54, 0.07, 0.66, b, { p: [0, -0.06, 0] }).box(0.36, 0.12, 0.44, a, { p: [0, 0, 0] }).box(0.36, 0.24, 0.08, a, { p: [0, 0.02, -0.24], r: [-0.25, 0, 0] }).box(0.2, 0.18, 0.08, a, { p: [0, 0.04, 0.23], r: [0.2, 0, 0] }); for (const s of [-1, 1]) k.box(0.05, 0.4, 0.12, b, { p: [s * 0.3, -0.42, 0.02], r: [0, 0, s * 0.18] }); }
/** The rider below the neck, seated, facing +z. The hands belong to the weapon. */
export function riderBody(): Kit { const k = new Kit(); k.cyl(0.13, 0.17, 0.4, 7, 0x2f5f7c, { p: [0, 0.06, 0] }).box(0.32, 0.06, 0.24, P.gold, { p: [0, 0.1, 0] }).ball(0.09, 0x3f7a98, { p: [-0.2, 0.42, 0] }).ball(0.09, 0x3f7a98, { p: [0.2, 0.42, 0] }).ball(0.165, 0xeab98c, { p: [0, 0.62, 0.01] }).ball(0.17, 0x5c2c24, { p: [0, 0.65, -0.05], s: [1, 0.95, 0.9] }).box(0.03, 0.045, 0.02, 0x2a1a2c, { p: [-0.06, 0.6, 0.165], jitter: 0 }).box(0.03, 0.045, 0.02, 0x2a1a2c, { p: [0.06, 0.6, 0.165], jitter: 0 }); return k; }
export function riderLegs(): Kit { const k = new Kit(); for (const s of [-1, 1]) k.box(0.13, 0.36, 0.15, 0x5a4030, { p: [s * 0.22, -0.2, 0.08], r: [-0.5, 0, s * 0.5] }).box(0.12, 0.14, 0.24, 0x3a2820, { p: [s * 0.36, -0.32, 0.2] }); return k; }
export function riderArm(s: number): Kit { return new Kit().box(0.09, 0.32, 0.09, 0x2f5f7c, { p: [0, -0.02, 0], r: [1.35, s * -0.25, 0] }).ball(0.065, 0xeab98c, { p: [s * -0.07, 0.05, 0.31] }); }

// ------------------------------------------------------------------ chests

export function chestModel(c: Chest, open: boolean): Kit {
  const k = new Kit(), [a, b, g] = ({ wood: [0x8c5a34, 0x5a4a44, 0xffc040], silver: [0x5a7494, 0xdce6f4, 0x8fe0ff], gold: [0x9a3a2c, 0xffcb52, 0xfff0a0], wyrm: [0x3c2468, 0xff9ae0, 0xff7ad8] } as const)[c];
  k.box(1.7, 0.85, 1.1, a, { jitter: 0.08 }); for (const x of [-0.7, 0, 0.7]) k.box(0.16, 0.9, 1.16, b, { p: [x, -0.01, 0], glow: 0.12 }); k.box(1.76, 0.12, 1.16, b, { p: [0, 0, 0] });
  const y = 0.88, th = open ? -1.15 : 0, z0 = -0.55, at = (py: number, pz: number): [number, number] => [y + py * Math.cos(th) - pz * Math.sin(th), z0 + py * Math.sin(th) + pz * Math.cos(th)];
  for (let i = 0; i < 5; i++) { const u = (i + 0.5) / 5 * Math.PI, py = Math.sin(u) * 0.42, pz = 0.55 - Math.cos(u) * 0.5, [Y, Z] = at(py, pz); k.box(1.7, 0.12, 0.36, a, { p: [0, Y - 0.06, Z], r: [th + u - Math.PI / 2, 0, 0], jitter: 0.08 }); for (const x of [-0.7, 0, 0.7]) k.box(0.16, 0.15, 0.37, b, { p: [x, Y - 0.06, Z], r: [th + u - Math.PI / 2, 0, 0], glow: 0.12 }); }
  if (open) { k.box(1.46, 0.1, 0.9, g, { p: [0, 0.8, 0], glow: 2 }); for (let i = 0; i < 9; i++) k.gem(0.13, i % 2 ? P.gold : g, { p: [Math.sin(i * 2.3) * 0.55, 0.95 + (i % 3) * 0.06, Math.cos(i * 1.7) * 0.3], glow: 1.4 }); } else k.box(0.3, 0.36, 0.1, b, { p: [0, 0.62, 0.56] }).gem(0.1, g, { p: [0, 0.78, 0.64], glow: 1.8 });
  if (c === 'wyrm') for (const s of [-1, 1]) k.cone(0.12, 0.7, 5, P.bone, { p: [s * 0.8, 0.8, 0.45], r: [0.3, 0, -s * 0.7] }); if (c === 'gold' || c === 'wyrm') for (const s of [-1, 1]) k.gem(0.13, g, { p: [s * 0.45, 0.42, 0.6], glow: 1.4 }); return k;
}
export const rarColor = (id: string) => RAR[ITEM[id].rar].color; void gem;

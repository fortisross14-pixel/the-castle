/** A dragon made of maths: a chained spine, membrane wings and a head that looks where it burns. */
import * as THREE from 'three';
import { Kit, col } from './geo.ts';
import { litMat } from './mat.ts';
import type { Breed } from '../sim/defs.ts';
import type { Slot } from '../sim/gear.ts';
import { itemModel, riderArm, riderBody, riderLegs } from './more.ts';

export interface Skin { body: number; back: number; belly: number; wing: number; edge: number; horn: number; eye: number; fire: [number, number, number]; rim: number }
export const SKINS: Record<Breed | 'night', Skin> = {
  cinder: { body: 0xd6402a, back: 0x8c1f2c, belly: 0xffb65c, wing: 0xe8622e, edge: 0xffc44d, horn: 0xffe9c4, eye: 0xffe45c, fire: [0xfff0b0, 0xff8a2a, 0xe0301a], rim: 0xff9a50 },
  rime: { body: 0x3f9fd0, back: 0x24568f, belly: 0xe2fbff, wing: 0x66c8ea, edge: 0xe8fdff, horn: 0xffffff, eye: 0xb8fff4, fire: [0xb4f2ff, 0x3fb8ff, 0x1f5ce0], rim: 0xa8f0ff },
  volt: { body: 0x6a45c8, back: 0x35237a, belly: 0xf2d66a, wing: 0x8c62ee, edge: 0xffe66a, horn: 0xffe9a0, eye: 0xffff9a, fire: [0xe8d4ff, 0xa877ff, 0x6a35ff], rim: 0xcaa8ff },
  night: { body: 0x2c1d44, back: 0x150c24, belly: 0x7a2f6a, wing: 0x452a68, edge: 0xff4a9a, horn: 0xe6d8c8, eye: 0xff5fae, fire: [0xffc0e0, 0xff3f8e, 0x7a1f9a], rim: 0xff4a9a },
};
const N = 22, M = 7, SEG = 0.31;
// thickness and height profile from nose of the neck (0) to tail tip (N-1)
const RAD = [0.15, 0.16, 0.17, 0.2, 0.26, 0.36, 0.43, 0.44, 0.41, 0.36, 0.29, 0.24, 0.2, 0.175, 0.15, 0.13, 0.11, 0.09, 0.075, 0.06, 0.045, 0.02];
const SH = 5, HIP = 9;
const V = () => new THREE.Vector3();
export interface Pose { x: number; y: number; z: number; heading: number; aim: number; speed: number; breathing: boolean; dive: number; hit: number; vy?: number; riderAim?: number; riderAtk?: number }
export type Worn = Partial<Record<Slot, string>>;

export class DragonMesh {
  group = new THREE.Group(); mouth = V(); node: THREE.Vector3[] = Array.from({ length: N }, V); tips = [V(), V()]; glowBoost = 0; scale: number;
  private geo = new THREE.BufferGeometry(); private wgeo = new THREE.BufferGeometry(); private pos: Float32Array; private wpos: Float32Array;
  private head: THREE.Mesh; private jaw: THREE.Mesh; private legs: THREE.Mesh[] = []; private mats: THREE.MeshLambertMaterial[] = []; skin: Skin;
  private roll = 0; private lastH = 0; private t = Math.random() * 9; private open = 0; private ready = false; private flap = 1;
  private rig: THREE.Group | null = null; private torso = new THREE.Group(); private hand = new THREE.Group(); private cape: THREE.Mesh | null = null; private armor: THREE.Mesh | null = null; private crest: THREE.Mesh | null = null; private mat!: THREE.MeshLambertMaterial; private yaw = 0; private M4 = new THREE.Matrix4();

  constructor(scene: THREE.Object3D, skin: Skin, scale = 1) {
    this.skin = skin; this.scale = scale;
    const rim = new THREE.Color(skin.rim), mat = litMat({ instanced: false, flat: true, rim: 0.55, rimColor: rim, double: true }), wm = litMat({ instanced: false, flat: true, rim: 0.25, rimColor: rim, double: true });
    this.mats.push(mat, wm); this.mat = mat;
    // body tube + dorsal spikes + tail fin
    const verts = N * M + (N - 3) * 3 + 6, c: number[] = [], g: number[] = [], idx: number[] = [];
    this.pos = new Float32Array(verts * 3);
    const cb = col(skin.body), ck = col(skin.back), cl = col(skin.belly), mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const up = Math.cos(j / M * Math.PI * 2), s = 0.9 + ((i * 7 + j * 3) % 5) * 0.05;
      const k = up > 0.4 ? mix(cb, ck, (up - 0.4) * 1.5) : up < -0.5 ? cl : cb; c.push(k[0] * s, k[1] * s, k[2] * s); g.push(up < -0.5 ? 0.35 : 0.05);
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; idx.push(a, a + M, b, b, a + M, b + M); }
    const ce = col(skin.edge), cw = col(skin.wing);
    for (let i = 0; i < N - 3; i++) { const o = N * M + i * 3; idx.push(o, o + 1, o + 2); c.push(...ck, ...ce, ...ck); g.push(0.1, 0.7, 0.1); }
    { const o = N * M + (N - 3) * 3; idx.push(o, o + 1, o + 2, o + 3, o + 4, o + 5); for (let i = 0; i < 2; i++) { c.push(...ck, ...ce, ...cw); g.push(0.1, 0.7, 0.3); } }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); this.geo.setAttribute('glow', new THREE.Float32BufferAttribute(g, 1)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3).fill(0.577), 3)); this.geo.setIndex(idx);
    const body = new THREE.Mesh(this.geo, mat); body.frustumCulled = false; body.castShadow = true; this.group.add(body);
    // wings: 13 points a side, membranes then bones
    const W = 13, wc: number[] = [], wg: number[] = [], wi: number[] = [];
    const nb = 6 * 6; // six bones, six verts each
    const per = W + nb; this.wpos = new Float32Array(per * 2 * 3);
    for (let s = 0; s < 2; s++) {
      const o = s * per; const dark = mix(cw, ck, 0.35), lite = mix(cw, ce, 0.45);
      const cc = [cb, cb, dark, ce, lite, ce, lite, ce, lite, ce, dark, lite, dark]; for (const k of cc) wc.push(...k); wg.push(0, 0, 0.1, 0.6, 0.5, 0.6, 0.5, 0.6, 0.5, 0.6, 0.25, 0.4, 0.1);
      wi.push(o + 2, o + 3, o + 4, o + 2, o + 4, o + 5, o + 2, o + 5, o + 6, o + 2, o + 6, o + 7, o + 2, o + 7, o + 8, o + 2, o + 8, o + 9, o + 2, o + 9, o + 10, o + 2, o + 10, o + 1, o + 1, o + 10, o + 11, o + 1, o + 11, o + 12, o + 1, o + 12, o + 0);
      for (let b = 0; b < 6; b++) { const q = o + W + b * 6; for (let i = 0; i < 6; i++) { wc.push(...(b < 2 ? cb : mix(ck, cb, 0.5))); wg.push(0.05); } for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; wi.push(q + i, q + 3 + i, q + j, q + j, q + 3 + i, q + 3 + j); } }
    }
    this.wgeo.setAttribute('position', new THREE.BufferAttribute(this.wpos, 3).setUsage(THREE.DynamicDrawUsage)); this.wgeo.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); this.wgeo.setAttribute('glow', new THREE.Float32BufferAttribute(wg, 1)); this.wgeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(per * 6).fill(0.577), 3)); this.wgeo.setIndex(wi);
    const wings = new THREE.Mesh(this.wgeo, wm); wings.frustumCulled = false; wings.castShadow = true; this.group.add(wings);
    // head
    const S = skin, hk = new Kit();
    hk.ball(0.27, S.body, { p: [0, 0.02, 0], s: [0.95, 0.85, 1.15] }).box(0.3, 0.2, 0.5, S.body, { p: [0, -0.06, 0.36], jitter: 0.08 }).box(0.24, 0.1, 0.34, S.back, { p: [0, 0.1, 0.34], r: [0.14, 0, 0] }).cone(0.05, 0.14, 4, S.horn, { p: [0, 0.13, 0.52] });
    for (const s of [-1, 1]) {
      hk.cone(0.085, 0.75, 5, S.horn, { p: [s * 0.15, 0.14, -0.12], r: [-1.05, 0, -s * 0.22] }).cone(0.055, 0.42, 4, S.horn, { p: [s * 0.24, 0, -0.1], r: [-1.35, 0, -s * 0.5] });
      hk.gem(0.075, S.eye, { p: [s * 0.2, 0.1, 0.17], s: [0.7, 0.9, 1.3], glow: 2.4, jitter: 0 }).box(0.06, 0.05, 0.26, S.back, { p: [s * 0.19, 0.16, 0.18], r: [0.2, 0, s * 0.3] }).gem(0.035, S.fire[1], { p: [s * 0.08, 0.1, 0.6], glow: 1.6 });
      for (let i = 0; i < 3; i++) hk.cone(0.025, 0.09, 3, S.horn, { p: [s * 0.13, -0.06, 0.34 + i * 0.12], r: [Math.PI, 0, 0] });
    }
    const jk = new Kit().box(0.25, 0.09, 0.5, S.belly, { p: [0, -0.09, 0.24] }).box(0.18, 0.03, 0.4, S.fire[1], { p: [0, 0, 0.24], glow: 1.4 }); for (const s of [-1, 1]) jk.cone(0.03, 0.1, 3, S.horn, { p: [s * 0.1, 0, 0.42] });
    this.head = new THREE.Mesh(hk.build(), mat); this.jaw = new THREE.Mesh(jk.build(), mat); this.jaw.position.set(0, -0.06, 0.12); this.head.add(this.jaw); this.head.castShadow = true; this.group.add(this.head);
    for (let i = 0; i < 4; i++) { const b = i > 1 ? 1.15 : 0.85, lk = new Kit().cyl(0.07 * b, 0.13 * b, 0.38 * b, 5, S.body, { p: [0, -0.3 * b, 0], r: [0.5, 0, 0] }).box(0.16 * b, 0.08, 0.24 * b, S.back, { p: [0, -0.4 * b, 0.02] }); for (let j = -1; j <= 1; j++) lk.cone(0.03, 0.13, 3, S.horn, { p: [j * 0.055, -0.38 * b, 0.13 * b], r: [1.7, 0, 0] }); const m = new THREE.Mesh(lk.build(), mat); this.legs.push(m); this.group.add(m); }
    scene.add(this.group);
  }

  /** Seats the rider and puts on whatever is equipped. */
  wear(w: Worn) {
    this.strip(); const mesh = (id: string) => { const m = new THREE.Mesh(itemModel(id).build(), this.mat); m.castShadow = true; return m; }, part = (k: Kit) => { const m = new THREE.Mesh(k.build(), this.mat); m.castShadow = true; return m; };
    const rig = this.rig = new THREE.Group(), t = this.torso = new THREE.Group(), h = this.hand = new THREE.Group(); rig.add(part(riderLegs()), t); t.add(part(riderBody()), h); h.position.set(0, 0.4, 0);
    for (const s of [-1, 1]) { const a = part(riderArm(s)); a.position.set(s * 0.2, 0, 0); h.add(a); } if (w.weapon) { const m = mesh(w.weapon); m.position.set(0, 0.04, 0.4); h.add(m); }
    if (w.helm) { const m = mesh(w.helm); m.position.set(0, 0.64, 0); t.add(m); } if (w.mantle) { this.cape = mesh(w.mantle); this.cape.position.set(0, 0.46, -0.1); t.add(this.cape); }
    if (w.saddle) { const m = mesh(w.saddle); m.position.y = -0.08; rig.add(m); } if (w.plate) { this.armor = mesh(w.plate); this.group.add(this.armor); } if (w.crest) { this.crest = mesh(w.crest); this.crest.position.set(0, 0.02, 0.05); this.head.add(this.crest); }
    this.group.add(rig);
  }
  private strip() { for (const o of [this.rig, this.armor, this.crest]) if (o) { o.removeFromParent(); o.traverse(c => (c as THREE.Mesh).geometry?.dispose()); } this.rig = this.armor = this.crest = this.cape = null; }
  update(dt: number, p: Pose) {
    const S = this.scale, f = new THREE.Vector3(Math.sin(p.heading), 0, Math.cos(p.heading)), side = new THREE.Vector3(Math.cos(p.heading), 0, -Math.sin(p.heading)), up = new THREE.Vector3(0, 1, 0);
    let dh = p.heading - this.lastH; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.lastH = p.heading;
    this.roll += (Math.max(-0.75, Math.min(0.75, -dh / Math.max(dt, 0.004) * 0.16)) - this.roll) * Math.min(1, dt * 6);
    const rs = side.clone().multiplyScalar(Math.cos(this.roll)).addScaledVector(up, Math.sin(this.roll)), ru = up.clone().multiplyScalar(Math.cos(this.roll)).addScaledVector(side, -Math.sin(this.roll));
    const rate = 4.2 + (1 - Math.min(1, p.speed / 9)) * 2.4 + (p.vy && p.vy > 0 ? 3 : 0); this.t += dt * rate * (p.dive > 0 ? 0.2 : 1);
    this.flap += ((p.dive > 0 ? 0 : 1) - this.flap) * Math.min(1, dt * 12);
    const beat = Math.sin(this.t), bob = -Math.sin(this.t - 0.5) * 0.14 * S * this.flap, n = this.node;
    const base = new THREE.Vector3(p.x, p.y + bob, p.z);
    // neck reaches from the shoulders toward the aim, arched like a swan's
    const aimd = new THREE.Vector3(Math.sin(p.aim), 0, Math.cos(p.aim)), sh = base.clone().addScaledVector(f, 0.35 * S);
    const hd = sh.clone().addScaledVector(f, 0.75 * S).addScaledVector(aimd, 0.75 * S); hd.y += (p.breathing ? 0.1 : 0.42) * S;
    const mid = sh.clone().addScaledVector(f, 0.62 * S); mid.y += 0.52 * S;
    for (let i = 0; i <= SH; i++) { const t = 1 - i / SH, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; n[i].set(sh.x * a + mid.x * b + hd.x * c, sh.y * a + mid.y * b + hd.y * c, sh.z * a + mid.z * b + hd.z * c); }
    if (!this.ready) { for (let i = SH + 1; i < N; i++) n[i].copy(sh).addScaledVector(f, -(i - SH) * SEG * S); this.ready = true; }
    const far = n[SH].distanceTo(n[N - 1]) > 12 * S;
    for (let i = SH + 1; i < N; i++) {
      const prev = n[i - 1], cur = n[i], k = (i - SH) / (N - SH);
      if (far) cur.copy(prev).addScaledVector(f, -SEG * S);
      if (i <= HIP) { const w = 0.75; cur.lerp(prev.clone().addScaledVector(f, -SEG * S), w); }
      cur.y += (base.y - 0.05 * S * i * 0.3 + Math.sin(this.t * 0.5 - i * 0.42) * 0.3 * k * S - cur.y) * Math.min(1, dt * 7);
      const wob = Math.sin(this.t * 0.36 - i * 0.5) * dt * 1.5 * k * S; cur.x += side.x * wob; cur.z += side.z * wob;
      const d = cur.clone().sub(prev), L = d.length() || 1; cur.copy(prev).addScaledVector(d, SEG * S / L);
    }
    // skin the spine
    const P = this.pos, dir = V(), sd = V(), uu = V(); let o = 0;
    const ringUp: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      dir.copy(n[Math.max(0, i - 1)]).sub(n[Math.min(N - 1, i + 1)]).normalize();
      const u0 = i <= HIP + 2 ? ru : up; sd.crossVectors(u0, dir).normalize(); uu.crossVectors(dir, sd).normalize(); ringUp.push(uu.clone());
      const r = RAD[i] * S * (i >= SH && i <= HIP ? 1 + beat * 0.03 : 1);
      for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, x = Math.sin(a) * r * 0.92, y = Math.cos(a) * r; P[o++] = n[i].x + sd.x * x + uu.x * y; P[o++] = n[i].y + sd.y * x + uu.y * y; P[o++] = n[i].z + sd.z * x + uu.z * y; }
    }
    for (let i = 0; i < N - 3; i++) {
      const a = n[i + 1], b = n[i + 2], r = RAD[i + 1] * S, u = ringUp[i + 1], h = (i % 2 ? 0.17 : 0.27) * S * (0.6 + RAD[i + 1] * 1.6);
      P[o++] = a.x + u.x * r * 0.9; P[o++] = a.y + u.y * r * 0.9; P[o++] = a.z + u.z * r * 0.9;
      P[o++] = b.x + u.x * (r + h); P[o++] = b.y + u.y * (r + h); P[o++] = b.z + u.z * (r + h);
      P[o++] = b.x + u.x * r * 0.7; P[o++] = b.y + u.y * r * 0.7; P[o++] = b.z + u.z * r * 0.7;
    }
    { const a = n[N - 3], z = n[N - 1]; dir.copy(z).sub(a).normalize(); sd.crossVectors(up, dir).normalize(); for (const s of [-1, 1]) { const e = z.clone().addScaledVector(dir, 0.5 * S), w = n[N - 2].clone().addScaledVector(sd, 0.3 * s * S); for (const v of [n[N - 2], e, w]) { P[o++] = v.x; P[o++] = v.y; P[o++] = v.z; } } }
    this.geo.attributes.position.needsUpdate = true;

    this.wing(0, 1, f, rs, ru, beat, p); this.wing(1, -1, f, rs, ru, beat, p); this.wgeo.attributes.position.needsUpdate = true;

    // head
    this.open += ((p.breathing ? 1 : 0) - this.open) * Math.min(1, dt * 14);
    this.head.position.copy(n[0]).addScaledVector(aimd, 0.12 * S); this.head.scale.setScalar(S * 1.18);
    this.head.rotation.set((p.breathing ? 0.5 : 0.12) + Math.sin(this.t * 0.5) * 0.04, p.aim, -this.roll * 0.4, 'YXZ'); this.jaw.rotation.x = 0.08 + this.open * 0.62;
    this.head.updateMatrixWorld(); this.mouth.set(0, -0.06, 0.62).applyMatrix4(this.head.matrixWorld);
    const tuck = p.dive > 0 ? 0.9 : 0.35 + beat * 0.1;
    this.legs.forEach((m, i) => { const at = n[i < 2 ? SH + 1 : HIP], s = i % 2 ? 1 : -1; m.position.copy(at).addScaledVector(rs, s * 0.3 * S).addScaledVector(up, -0.16 * S); m.scale.setScalar(S); m.rotation.set(tuck, p.heading, s * 0.25, 'YXZ'); });
    if (this.rig) {
      const q = SH + 2, seat = n[q], Z = V().copy(n[q - 1]).sub(n[q + 1]).normalize(), X = V().crossVectors(ringUp[q], Z).normalize(), Y = V().crossVectors(Z, X); this.M4.makeBasis(X, Y, Z);
      this.rig.quaternion.setFromRotationMatrix(this.M4); this.rig.position.copy(seat).addScaledVector(Y, 0.5 * S); this.rig.scale.setScalar(S * 1.12);
      if (this.armor) { this.armor.quaternion.copy(this.rig.quaternion); this.armor.position.copy(n[SH]).addScaledVector(Y, 0.36 * S); this.armor.scale.setScalar(S * 1.1); }
      let to = (p.riderAim ?? p.heading) - p.heading; to = Math.atan2(Math.sin(to), Math.cos(to)); let dy = to - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * Math.min(1, dt * 11); this.torso.rotation.y = this.yaw; const k = p.riderAtk ?? 0; this.hand.rotation.x = -0.12 - k * 0.5; this.hand.position.z = -k * 0.12; this.torso.rotation.x = 0.08 - k * 0.1;
      if (this.cape) this.cape.rotation.x = Math.min(0.75, p.speed * 0.075) + Math.sin(this.t * 1.7) * 0.09;
    }
    for (const m of this.mats) { m.emissive.setRGB(p.hit * 0.9 + this.glowBoost * 0.25, p.hit * 0.25 + this.glowBoost * 0.08, p.hit * 0.15); }
  }

  private wing(w: number, s: number, f: THREE.Vector3, side: THREE.Vector3, up: THREE.Vector3, beat: number, p: Pose) {
    const S = this.scale, per = 13 + 36, P = this.wpos, base = w * per * 3, fl = this.flap, sw = 1 - fl;
    const lag = Math.sin(this.t - 0.7), lag2 = Math.sin(this.t - 1.25);
    const a1 = (0.32 + beat * 0.62) * fl + 0.25 * sw, a2 = (-0.08 + lag * 0.55) * fl - 0.1 * sw, a3 = (-0.05 + lag2 * 0.62) * fl - 0.15 * sw;
    const vec = (a: number, fw: number, L: number) => { const c = Math.cos(a) * L * s; return new THREE.Vector3(side.x * c + up.x * Math.sin(a) * L + f.x * fw, side.y * c + up.y * Math.sin(a) * L + f.y * fw, side.z * c + up.z * Math.sin(a) * L + f.z * fw); };
    const sh = this.node[SH + 1].clone().addScaledVector(side, s * 0.24 * S).addScaledVector(up, 0.2 * S), fold = 1 - sw * 0.62;
    const E = sh.clone().add(vec(a1, (0.3 - sw * 0.9) * S, 0.95 * S * fold)), Wr = E.clone().add(vec(a2, (0.42 - sw * 1.5) * S, 1.05 * S * fold));
    const tips: THREE.Vector3[] = [], th = [0.12, 0.55, 1.02, 1.5], ln = [1.95, 2.05, 1.75, 1.35];
    for (let i = 0; i < 4; i++) { const t = th[i] + sw * (1.35 - th[i]) * 0.8, L = ln[i] * S; tips.push(Wr.clone().add(vec(a3 - i * 0.05 - 0.04, -Math.sin(t) * L, Math.cos(t) * L))); }
    const hip = this.node[HIP].clone().addScaledVector(side, s * 0.22 * S).addScaledVector(up, 0.1 * S);
    const scal = (a: THREE.Vector3, b: THREE.Vector3, to: THREE.Vector3, k: number) => a.clone().add(b).multiplyScalar(0.5).lerp(to, k);
    const inner = E.clone().addScaledVector(f, -1.45 * S).lerp(hip, 0.25);
    const pts = [sh, E, Wr, tips[0], scal(tips[0], tips[1], Wr, 0.2), tips[1], scal(tips[1], tips[2], Wr, 0.2), tips[2], scal(tips[2], tips[3], Wr, 0.18), tips[3], inner, scal(inner, hip, E, 0.12), hip];
    let o = base; for (const v of pts) { P[o++] = v.x; P[o++] = v.y; P[o++] = v.z; }
    const bone = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => { for (const [e, r] of [[a, r0], [b, r1]] as [THREE.Vector3, number][]) for (let i = 0; i < 3; i++) { const q = i / 3 * Math.PI * 2, x = Math.cos(q) * r * S, y = Math.sin(q) * r * S; P[o++] = e.x + f.x * x + up.x * y; P[o++] = e.y + f.y * x + up.y * y; P[o++] = e.z + f.z * x + up.z * y; } };
    bone(sh, E, 0.12, 0.08); bone(E, Wr, 0.085, 0.06); for (let i = 0; i < 4; i++) bone(Wr, tips[i], 0.05, 0.012);
    this.tips[w].copy(tips[0]); void p;
  }
  dispose() { this.strip(); this.group.removeFromParent(); this.geo.dispose(); this.wgeo.dispose(); }
}

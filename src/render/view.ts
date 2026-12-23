/** Draws a Game: turns state and events into instances, particles and light. */
import * as THREE from 'three';
import { CITADEL, RADIUS } from '../sim/game.ts';
import type { Building, Enemy, Ev, Game, Tile } from '../sim/game.ts';
import { BUILD, FOE } from '../sim/defs.ts';
import type { BKind, Breed, EKind, Terrain } from '../sim/defs.ts';
import { HEX, SPACING, dist, hx, hz } from '../sim/hex.ts';
import { Stage, U } from './stage.ts';
import { Fx } from './fx.ts';
import { Batch, litMat } from './mat.ts';
import { DragonMesh, SKINS } from './dragon.ts';
import type { Worn } from './dragon.ts';
import { BIOMES } from './biome.ts';
import { chestModel, itemModel } from './more.ts';
import { ITEM } from '../sim/gear.ts';
import type { Chest } from '../sim/gear.ts';
import type { WorldId } from '../sim/levels.ts';
import * as M from './models.ts';

const back = (t: number) => { const c = 1.9; t = Math.min(1, Math.max(0, t)) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const out = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const HOT = 0xff3f8e;
export const lift = (t: Tile) => (t.terrain === 'hill' ? M.HILL : 0);

export class View {
  s: Stage; fx: Fx; g: Game | null = null; dragon!: DragonMesh; wyrms = new Map<number, DragonMesh>();
  selected: Tile | null = null; ghost: { tile: Tile; kind: BKind } | null = null; showGhosts = false; clock = 0; perch = 0;
  private foeRim = new THREE.Color(0xc45cff); worn: Worn = {}; pets: DragonMesh[] = []; pose: { x: number; y: number; z: number; heading: number } | null = null; bio = BIOMES[1]; private breed: Breed = 'cinder';
  private lit = litMat(); private foeMat = litMat({ rim: 1.5, rimColor: this.foeRim }); private ghostMat = litMat({ fade: true }); private armyMat = litMat({ rim: 0.5, rimColor: new THREE.Color(0xffd890) });
  private b = new Map<string, Batch>(); private tops = new Map<string, number>(); private rise = new Map<number, number>(); private pop = new Map<number, number>();
  private hexGhost: THREE.InstancedMesh; private hexCol: THREE.InstancedBufferAttribute; private selMesh: THREE.Mesh; private rangeMesh: THREE.Mesh; private riftMesh: THREE.InstancedMesh; private riftA: THREE.InstancedBufferAttribute; private dots: Batch; private puffs: THREE.InstancedMesh; private puffA: THREE.InstancedBufferAttribute;
  private rate = { fire: 0, breath: 0, puff: 0, amb: 0, rift: 0 }; private isles!: Batch; private citadel: THREE.Mesh; private citadelY = 0;
  private headBob = 0; private emptyDragon = { heading: 0, a: 0 }; private orbA = 0;

  constructor(stage: Stage) {
    this.s = stage; const sc = stage.scene; this.fx = new Fx(sc); this.ghostMat.opacity = 0.34;
    // raisable land: a glassy outline over the gloom
    const hg = new THREE.CircleGeometry(HEX * 0.93, 6); hg.rotateX(-Math.PI / 2); hg.rotateY(Math.PI / 6);
    this.hexCol = new THREE.InstancedBufferAttribute(new Float32Array(128 * 4), 4); hg.setAttribute('ic', this.hexCol);
    this.hexGhost = new THREE.InstancedMesh(hg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: U.time, uNight: U.night }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 ic; varying vec4 vC; varying vec2 vP; void main(){ vC = ic; vP = position.xz; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uT; varying vec4 vC; varying vec2 vP; void main(){ vec2 p = abs(vP)/${(HEX * 0.93).toFixed(3)}; float d = max(p.x*1.1547, p.x*.57735+p.y); float e = smoothstep(.86,.93,d)*smoothstep(1.02,.975,d); float dash = step(.35,fract(atan(vP.y,vP.x)*3.819 + uT*.25*vC.a)); float a = e*(.35+.65*dash)*.95 + .16 + .10*sin(uT*2.+vP.x) + step(1.5,vC.a)*.25; gl_FragColor = vec4(vC.rgb, a*min(1.,vC.a));\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`,
    }), 128); this.hexGhost.frustumCulled = false; this.hexGhost.renderOrder = 2; sc.add(this.hexGhost);
    const ringShape = new THREE.RingGeometry(HEX * 0.84, HEX * 0.985, 6, 1); ringShape.rotateX(-Math.PI / 2); ringShape.rotateY(Math.PI / 6);
    this.selMesh = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 0.9), transparent: true, opacity: 0.95, depthWrite: false, fog: false })); this.selMesh.renderOrder = 4; this.selMesh.visible = false; sc.add(this.selMesh);
    this.rangeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uT: U.time, c: { value: new THREE.Color(0xffd98a) } }, vertexShader: 'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; uniform float uT; varying vec2 v; void main(){ float d = length(v); float w = fwidth(d)*2.5; float a = smoothstep(1.,1.-w,d); float e = smoothstep(1.-w*2.2,1.-w*1.2,d); float k = .55+.45*step(.4,fract(atan(v.y,v.x)*6.366+uT*.3)); gl_FragColor = vec4(c, a*(.10+e*k*.85)); }' })); this.rangeMesh.visible = false; this.rangeMesh.renderOrder = 6; sc.add(this.rangeMesh);
    // rifts: a tear of light standing on the ground
    const rg = new THREE.PlaneGeometry(1, 1, 1, 6); this.riftA = new THREE.InstancedBufferAttribute(new Float32Array(16 * 2), 2); rg.setAttribute('ia', this.riftA);
    this.riftMesh = new THREE.InstancedMesh(rg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: U.time },
      vertexShader: 'attribute vec2 ia; varying vec2 vU; varying float vA; uniform float uT; void main(){ vU = uv; vA = ia.x; vec4 m = viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float w = 1.3+ia.x*1.2, h = 1.0+ia.x*4.2; m.xyz += (viewMatrix*vec4(0.,1.,0.,0.)).xyz*(position.y+.5)*h; m.x += position.x*w + sin(position.y*7.+uT*3.+ia.y)*.10*w; gl_Position = projectionMatrix*m; }',
      fragmentShader: `uniform float uT; varying vec2 vU; varying float vA; void main(){ float x = abs(vU.x-.5)*2.; float t = vU.y; float w = (.12+.25*vA)*sin(3.1416*pow(t,.6)) + .02; float c = smoothstep(w,w*.2,x); float g = smoothstep(1.,0.,x)*(1.-t)*(1.-t); vec3 col = vec3(1.5,.16,.75)*g*(.3+.35*vA) + vec3(2.4,.7,1.9)*c*(.35+.5*vA)*(.85+.15*sin(uT*23.+t*9.)); gl_FragColor = vec4(col*smoothstep(1.,.75,t),1.);\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`,
    }), 16); this.riftMesh.frustumCulled = false; this.riftMesh.renderOrder = 7; sc.add(this.riftMesh);
    const chev = new THREE.BufferGeometry(); chev.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, -0.26, 0, -0.2, 0, 0, -0.06, 0, 0, 0.3, 0, 0, -0.06, 0.26, 0, -0.2], 3)); chev.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3)); chev.setAttribute('color', new THREE.Float32BufferAttribute(Array(6).fill([1, 0.12, 0.32]).flat(), 3)); chev.setAttribute('glow', new THREE.Float32BufferAttribute(Array(6).fill(2.2), 1)); chev.setAttribute('swing', new THREE.Float32BufferAttribute(Array(12).fill(0), 2));
    this.dots = new Batch(sc, chev, litMat({ double: true }), 260, false);
    // fog banks along the shore
    const pg = new THREE.PlaneGeometry(1, 1); this.puffA = new THREE.InstancedBufferAttribute(new Float32Array(90 * 2), 2); pg.setAttribute('ia', this.puffA);
    this.puffs = new THREE.InstancedMesh(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: U.time, uA: { value: stage.mood.ga }, uB: { value: stage.mood.gb } },
      vertexShader: 'attribute vec2 ia; varying vec2 vU; varying float vK; uniform float uT; void main(){ vU = uv-.5; vK = ia.x; vec4 m = viewMatrix*instanceMatrix*vec4(sin(uT*.15+ia.x*9.)*.7, sin(uT*.3+ia.x*20.)*.18, 0., 1.); m.xy += position.xy*ia.y*vec2(1.5,.4); gl_Position = projectionMatrix*m; vec4 q = projectionMatrix*(viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)+vec4(0.,0.,1.5,0.)); gl_Position.z = q.z/q.w*gl_Position.w; }',
      fragmentShader: 'uniform vec3 uA,uB; varying vec2 vU; varying float vK; void main(){ float d = dot(vU,vU)*4.; float a = smoothstep(1.,0.,d); vec3 c = mix(uA,uB,.55+vU.y*.7+vK*.15); gl_FragColor = vec4(c, a*a*.3); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }',
    }), 90); this.puffs.frustumCulled = false; this.puffs.renderOrder = 1; sc.add(this.puffs);
    this.farIsles();
    this.citadel = this.citadelMesh(); sc.add(this.citadel);
    this.setBreed('cinder');
  }
  private farIsles() {
    this.isles?.dispose(); this.isles = new Batch(this.s.scene, M.isle(), this.lit, 9, false); this.isles.begin();
    [[-34, -26, 1.5], [36, -34, 1.9], [-48, 4, 1.7], [46, 2, 1.3], [-27, -52, 2.2], [30, -60, 1.6], [-62, -40, 2.6], [64, -30, 2.4]].forEach(([x, z, s], i) => this.isles.put(x, 0.2 + (i % 3) * 0.7, z, i * 1.3, s)); this.isles.end();
  }
  /** Dresses the scene for a world: light, sea, ground, and what grows there. */
  setWorld(w: WorldId) {
    if (this.bio.id === w) return; this.bio = BIOMES[w]; M.useBiome(this.bio); this.s.setBiome(this.bio); this.foeRim.set(this.bio.foeRim);
    for (const [k, b] of this.b) if (/^(t:|d:|gh|water)/.test(k)) { b.dispose(); this.b.delete(k); } this.none.clear(); this.farIsles();
  }
  private citadelMesh() {
    // a stand-in seen across the gloom until the bridge is raised
    const m = new THREE.Mesh(M.foeModel('heart'), litMat({ instanced: false, rim: 1.4, rimColor: new THREE.Color(0xff4a9a) })); m.position.set(hx(...CITADEL), -0.5, hz(CITADEL[1])); m.scale.setScalar(1.9); return m;
  }
  setBreed(b: Breed) { this.breed = b; this.dragon?.dispose(); this.dragon = new DragonMesh(this.s.scene, SKINS[b], 1); this.dragon.wear(this.worn); }
  setWorn(w: Worn) { this.worn = { ...w }; this.dragon.wear(this.worn); }

  bind(g: Game) {
    this.g = g; this.setWorld(g.lv.world); for (const p of this.pets) p.dispose(); this.pets = []; this.rise.clear(); this.pop.clear(); this.selected = null; this.ghost = null; for (const w of this.wyrms.values()) w.dispose(); this.wyrms.clear();
    this.setBreed(g.opts.breed); this.citadel.visible = g.lv.goal === 'siege'; this.landChanged();
  }
  private batch(key: string, make: () => THREE.BufferGeometry, cap: number, mat: THREE.Material = this.lit, shadow = true) { let b = this.b.get(key); if (!b) { b = new Batch(this.s.scene, make(), mat, cap, shadow); this.b.set(key, b); } return b; }
  private model(b: { kind: BKind | 'keep'; lvl: number; spec: string }) {
    const k = `b:${b.kind}:${b.lvl}:${b.spec}`; let body = this.b.get(k);
    if (!body) { const m = M.buildingModel(b.kind, b.lvl, b.spec); body = this.batch(k, () => m.body, b.kind === 'keep' ? 1 : 48); if (m.head) this.batch(k + ':h', () => m.head!, 48); this.tops.set(k, m.top); }
    return { body, head: this.b.get(k + ':h'), top: this.tops.get(k)! };
  }
  topOf(b: Building) { return this.model(b).top + lift(b.tile); }

  landChanged() {
    const g = this.g!; const own = [...g.tiles.values()].filter(t => t.owned); this.s.setLand(own);
    // fog hugs the edges of what has been raised
    const m = new THREE.Matrix4(), a = this.puffA.array as Float32Array; let n = 0;
    for (const t of own) for (let i = 0; i < 6 && n < 90; i++) { const an = i * Math.PI / 3, x = t.x + Math.cos(an) * SPACING, z = t.z + Math.sin(an) * SPACING, o = g.tileAt(x, z); if (o?.owned) continue; const k = Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1; m.setPosition(x + (k - 0.5) * 1.5, -1.0 + k * 0.35, z + (k - 0.5)); this.puffs.setMatrixAt(n, m); a[n * 2] = k; a[n * 2 + 1] = 4 + k * 3; n++; }
    this.puffs.count = n; this.puffs.instanceMatrix.needsUpdate = true; this.puffA.needsUpdate = true;
  }
  groundY(x: number, z: number) { const t = this.g?.tileAt(x, z); if (!t || !t.owned || t.terrain !== 'hill') return 0; const d = Math.hypot(x - t.x, z - t.z); return M.HILL * Math.min(1, Math.max(0, (1.86 - d) / 0.64)); }

  // ------------------------------------------------------------ events

  onEvent(e: Ev) {
    const f = this.fx, s = this.s, x = e.x ?? 0, z = e.z ?? 0, y = this.groundY(x, z);
    switch (e.t) {
      case 'raise': this.rise.set(e.tile.k, 0); this.landChanged(); f.decal(x, z, 5, 0.9, 0xfff0d0, 0, 0.8, -0.9); f.burst(26, { x, y: -0.8, z, k: 3, s0: 0.5, s1: 1.4, life: 1, c0: 0xffe9d8, c1: 0xb9a4dc, a: 0.5, drag: 2.5 }, 5, 0.5, 2); s.addShake(0.28); break;
      case 'ruin': f.burst(30, { x, y: 1, z, k: 4, s0: 0.35, s1: 0, life: 1.1, c0: 0xffe08a, c1: 0xffa030, e: 2, g: -3 }, 5, 1.2); break;
      case 'build': case 'upgrade': { this.pop.set(e.b.id, 0); const big = e.b.kind === 'keep'; f.burst(big ? 40 : 14, { x, y: y + 0.2, z, k: 3, s0: 0.3, s1: 0.9, life: 0.7, c0: 0xf3e2c4, c1: 0xcdb798, a: 0.6, drag: 3 }, big ? 7 : 4, 0.3, 0.8); f.burst(e.t === 'upgrade' ? 22 : 8, { x, y: y + 0.6, z, k: 4, s0: 0.24, s1: 0, life: 0.9, c0: 0xfff2b0, c1: 0xffa53a, e: 2.2, g: -2, drag: 1.5 }, 4, 1.6); f.decal(x, z, big ? 6 : 2.6, 0.5, 0xffd890, 0, 0.9, y + 0.08); s.addShake(big ? 0.6 : 0.22); break; }
      case 'sell': f.burst(16, { x, y: y + 0.4, z, k: 3, s0: 0.4, s1: 1.1, life: 0.8, c0: 0xe8d8c0, c1: 0xa89a90, a: 0.55, drag: 3 }, 4, 0.5, 1); break;
      case 'mend': f.burst(26, { x, y: 1, z, k: 4, s0: 0.3, s1: 0, life: 1, c0: 0xd8ff9a, c1: 0x6fd86a, e: 1.8, g: 1.5 }, 3, 1.2, 1.8); break;
      case 'spawn': f.burst(5, { x, y: 0.8, z, k: 1, s0: 0.45, s1: 0.1, life: 0.5, c0: 0xff7ab8, c1: 0x7a1f9a, e: 1.6 }, 2.5, 0.8, 0.6); break;
      case 'boss': s.addShake(0.8); f.decal(e.e.x, e.e.z, 9, 1.2, HOT, 0, 1); f.burst(50, { x: e.e.x, y: 1.5, z: e.e.z, k: 1, s0: 0.9, s1: 0.2, life: 1, c0: 0xff9ac8, c1: 0x6a1f9a, e: 2 }, 9, 0.8, 1); break;
      case 'die': {
        const big = FOE[e.kind as EKind].r > 0.7, c0 = e.burning ? 0xffc060 : 0xc07aff, c1 = e.burning ? 0xff4a1a : 0x3a1a6a, Y = y + (e.y || 0.5);
        f.burst(big ? 26 : 8, { x, y: Y, z, k: 1, s0: big ? 0.8 : 0.42, s1: 0.05, life: big ? 0.8 : 0.5, c0, c1, e: 1.7, g: 1.5 }, big ? 6 : 3.2, 0.9, 0.3); f.burst(big ? 12 : 3, { x, y: Y, z, k: 3, s0: 0.3, s1: 0.9, life: 0.7, c0: 0x4a3a5c, c1: 0x1c1329, a: 0.6, drag: 3, g: 1 }, 2.4, 0.6, 0.3);
        if (big) { s.addShake(0.35); f.decal(x, z, 3.4, 0.45, c0, 0, 0.9); } break;
      }
      case 'bossdead': case 'ward': { const q = e.e ?? e; s.addShake(1); s.addFlash(0xffd0e8, 0.5); s.shockAt(new THREE.Vector3(q.x, 1.5, q.z), 0.07); for (let i = 0; i < 3; i++) f.decal(q.x, q.z, 6 + i * 4, 0.7 + i * 0.3, i % 2 ? 0xffb0d8 : HOT, 0, 0.7); f.burst(90, { x: q.x, y: 2, z: q.z, k: 1, s0: 1.1, s1: 0.1, life: 1.3, c0: 0xff8ac8, c1: 0xa01a70, e: 1.5 }, 12, 0.9, 1.2); break; }
      case 'bhit': if (Math.random() < 0.5) f.burst(3, { x, y: y + 0.7, z, k: 3, s0: 0.15, s1: 0.4, life: 0.5, c0: 0xe0d2b8, c1: 0x978770, a: 0.7, g: -4 }, 2.6, 0.9, 0.9); if (e.b.kind === 'keep') s.addShake(0.12); break;
      case 'bdown': s.addShake(0.6); f.burst(34, { x, y: y + 0.6, z, k: 3, s0: 0.5, s1: 1.7, life: 1.3, c0: 0xcbb9a0, c1: 0x5a4a55, a: 0.75, drag: 2.5 }, 6, 0.7, 1); f.burst(14, { x, y: y + 0.6, z, k: 1, s0: 0.6, s1: 0.1, life: 0.9, c0: 0xffc060, c1: 0xff3a1a, e: 1.8 }, 4, 1, 0.8); break;
      case 'ahit': f.part({ x, y: e.y ?? 0.7, z, k: 4, s0: e.crit ? 1.1 : 0.42, s1: 0, life: 0.16, c0: e.crit ? 0xffd34a : 0xfff0c8, e: 2 }); break;
      case 'clash': f.burst(3, { x, y: 0.7, z, k: 2, s0: 0.05, s1: 0.02, life: 0.22, c0: 0xfff2c0, e: 2.5 }, 5, 0.6, 0.6); break;
      case 'sdie': f.burst(8, { x, y: 0.5, z, k: 4, s0: 0.2, s1: 0, life: 0.8, c0: 0xffe9b0, c1: 0xff9a4a, g: 3, e: 1.6 }, 1.5, 1.2); break;
      case 'bombard': { const a = e.b.aim, h = this.topOf(e.b); f.burst(7, { x: x + Math.sin(a) * 0.9, y: h + 0.9, z: z + Math.cos(a) * 0.9, vx: Math.sin(a) * 3, vz: Math.cos(a) * 3, vy: 2, k: 3, s0: 0.25, s1: 0.9, life: 0.6, c0: 0xfff0d0, c1: 0x8a7a80, a: 0.6, drag: 3 }, 1.4, 0.5); f.part({ x: x + Math.sin(a) * 0.9, y: h + 0.9, z: z + Math.cos(a) * 0.9, k: 0, s0: 1.3, s1: 0.4, life: 0.12, c0: 0xffc060, e: 2.4 }); this.pop.set(-e.b.id, 0); break; }
      case 'boom': { const m = e.kind === 'meteor', n = m ? 26 : e.kind === 'burst' ? 9 : 14; f.burst(n, { x, y: 0.4, z, k: 1, s0: 0.8 * (e.r / 2.2), s1: 0.12, life: 0.6, c0: 0xffb850, c1: 0xff3a14, e: 1.5 }, e.r * 2.4, 0.8, 0.4); f.burst(n / 2, { x, y: 0.3, z, k: 3, s0: 0.5, s1: 1.4, life: 1, c0: 0x6a5a60, c1: 0x2a2030, a: 0.6, drag: 3, g: 1.5 }, e.r * 1.7, 0.6, 0.5); f.burst(8, { x, y: 0.4, z, k: 2, s0: 0.07, s1: 0.02, life: 0.5, c0: 0xffd080, e: 2.5, g: -9 }, 8, 1.1); f.decal(x, z, e.r * 1.15, 0.35, 0xffb050, 0, 1); f.decal(x, z, e.r * 0.9, 5, 0x120810, 2, 0.8, 0.04); s.addShake(m ? 0.3 : 0.14); break; }
      case 'pulse': f.decal(x, z, e.r, 0.7, 0x4fb8ff, 0, 0.42, y + 0.1); f.burst(8, { x, y: y + 1.6, z, k: 4, s0: 0.22, s1: 0.04, life: 0.8, c0: 0xffffff, c1: 0x6fc8ff, e: 1.6, g: -2 }, 5, 0.3); break;
      case 'freeze': f.burst(6, { x, y: 0.7, z, k: 4, s0: 0.26, s1: 0.02, life: 0.5, c0: 0xffffff, c1: 0x8fe6ff, e: 2 }, 2.6, 0.7); break;
      case 'bolt': { const tw = e.src === 'tower', br = this.g!.opts.breed; const p = e.pts as number[]; if (tw) p[1] += 0; else { const rd = this.g!.opts.weapon === 'storm', m0 = rd ? this.dragon.node[7] : this.dragon.mouth; p[0] = m0.x; p[1] = m0.y + (rd ? 1.2 : 0); p[2] = m0.z; } f.bolt(p, tw ? 0xb58cff : br === 'volt' ? 0xd9b8ff : 0x9adfff, tw ? 0.2 : 0.17, 0.2); for (let i = 3; i < p.length; i += 3) f.part({ x: p[i], y: p[i + 1], z: p[i + 2], k: 0, s0: 0.8, s1: 0.2, life: 0.18, c0: 0xcfaaff, e: 1.6 }); break; }
      case 'dive': s.addShake(0.2); f.decal(x, z, 2.4, 0.3, 0xfff0c0, 0, 0.7, 2.8); break;
      case 'inferno': { const sk = this.dragon.skin.fire, r = e.r as number; s.addShake(1); s.addFlash(sk[0], 0.42); s.shockAt(new THREE.Vector3(x, 1.5, z), 0.1); f.decal(x, z, r * 1.1, 0.7, sk[1], 0, 0.9); f.decal(x, z, r * 0.8, 0.55, sk[1], 0, 0.5); f.decal(x, z, r * 0.95, 7, 0x120810, 2, 0.9, 0.04); f.burst(100, { x, y: 0.6, z, k: 1, s0: 1.4, s1: 0.2, life: 0.95, c0: sk[1], c1: sk[2], e: 1.25, drag: 2 }, r * 3, 0.32, 2.6); f.burst(40, { x, y: 1, z, k: 2, s0: 0.1, s1: 0.02, life: 0.9, c0: sk[0], c1: sk[1], e: 3, g: -7 }, 16, 0.7); break; }
      case 'phoenix': s.addFlash(0xffd070, 0.55); s.addShake(0.9); s.shockAt(new THREE.Vector3(x, 2, z), 0.08); f.burst(80, { x, y: 3, z, k: 1, s0: 1.2, s1: 0.1, life: 1, c0: 0xfff0b0, c1: 0xff5a1a, e: 2.2 }, 11, 0.9); break;
      case 'dhit': s.addShake(0.3); f.burst(6, { x, y: 3.1, z, k: 2, s0: 0.08, s1: 0.02, life: 0.3, c0: 0xff7ab0, e: 2.5 }, 6, 0.5); break;
      case 'ddown': s.addShake(0.8); f.burst(40, { x, y: 3, z, k: 1, s0: 0.8, s1: 0.1, life: 1.2, c0: 0xffc060, c1: 0x7a2010, e: 1.7 }, 6, 0.6); break;
      case 'dback': f.burst(40, { x, y: 2, z, k: 1, s0: 0.9, s1: 0.1, life: 0.9, c0: 0xfff0b0, c1: 0xff6a1a, e: 2 }, 6, 1); f.decal(x, z, 5, 0.6, 0xffc060, 0); break;
      case 'orbhit': f.burst(6, { x, y: 1.6, z, k: 0, s0: 0.35, s1: 0.05, life: 0.3, c0: 0xff9ac8, c1: HOT, e: 2 }, 3.5, 0.5); break;
      case 'windup': f.decal(x, z, e.r, e.dur, e.kind === 'frost' ? 0x6fc8ff : e.kind === 'beam' ? 0xff7a2a : e.kind === 'tentacle' ? 0x3cf0bc : 0xff4a5a, 1, 0.8, 0.09); break;
      case 'nova': f.decal(x, z, e.r * 1.05, 0.45, 0xfff0c0, 0, 0.8); f.burst(16, { x, y: 1.4, z, k: 2, s0: 0.07, s1: 0.02, life: 0.4, c0: 0xffe9b0, c1: 0xff9a4a, e: 2.4 }, e.r * 3, 0.2, 0.8); break;
      case 'puff': f.burst(16, { x, y: 0.7, z, k: 0, s0: 0.5, s1: 1.5, life: 1, c0: 0xc8ff7a, c1: 0x5a9a4a, a: 0.5, e: 0.8, drag: 2.5 }, 3.4, 0.5, 0.4); f.decal(x, z, 3, 0.6, 0xa8f04c, 0, 0.5); break;
      case 'shieldup': f.decal(x, z, 4, 0.6, 0xffd060, 0, 1, 2.8); f.burst(36, { x, y: 3, z, k: 4, s0: 0.35, s1: 0, life: 0.9, c0: 0xfff6c0, c1: 0xffb030, e: 2.2 }, 7, 0.8); break;
      case 'rise': f.burst(20, { x, y: 0.4, z, k: 4, s0: 0.28, s1: 0, life: 1, c0: 0xe0f4ff, c1: 0x7ac8ff, e: 2, g: 2 }, 2, 1.8); f.decal(x, z, 1.8, 0.6, 0x9fdcff, 0, 0.9); break;
      case 'spear': { const y0 = 3.4; f.beam(x, y0, z, e.X, 0.6, e.Z, 0.12, 0.18, 0xfff0c8, 1.6); f.burst(5, { x: e.X, y: 0.6, z: e.Z, k: 2, s0: 0.06, s1: 0.02, life: 0.3, c0: 0xfff0c8, e: 2 }, 5, 0.8); break; }
      case 'spitfire': { const dx = e.X - x, dz = e.Z - z, L = Math.hypot(dx, dz) || 1, sk = this.dragon.skin.fire; for (let i = 0; i < 7; i++) f.part({ x: x + dx / L * 0.8, y: 2.5, z: z + dz / L * 0.8, vx: dx / L * 13 + (Math.random() - 0.5) * 2, vy: ((e.Y || 0.4) - 2.5) / L * 13, vz: dz / L * 13 + (Math.random() - 0.5) * 2, k: 1, s0: 0.1, s1: 0.55, life: Math.min(0.4, L / 13), c0: sk[0], c1: sk[1], e: 1.2 }); break; }
      case 'shell': f.burst(8, { x, y: 0.6, z, k: 4, s0: 0.24, s1: 0, life: 0.4, c0: 0xc8fff8, c1: 0x3fc8c0, e: 1.6 }, 3, 0.8); break;
      case 'blink': f.burst(10, { x, y: 1, z, k: 0, s0: 0.5, s1: 0.05, life: 0.35, c0: 0x9af6ff, c1: 0x3a5ac0, e: 1.8 }, 3, 0.8); f.beam(x, 1, z, e.X, 1, e.Z, 0.16, 0.16, 0x62f0ff, 1.4); f.burst(8, { x: e.X, y: 1, z: e.Z, k: 0, s0: 0.1, s1: 0.5, life: 0.3, c0: 0x9af6ff, e: 1.6 }, 2, 0.8); break;
      case 'surface': { const n = e.big ? 60 : 14, wet = this.bio.sea === 1; f.burst(n, { x, y: e.big ? -0.4 : 0.2, z, k: 3, s0: e.big ? 0.7 : 0.3, s1: e.big ? 1.8 : 0.8, life: 1, c0: wet && e.big ? 0xe8ffff : this.bio.rockL, c1: wet && e.big ? 0x5fc8d0 : this.bio.soil, a: 0.75, drag: 2, g: -5 }, e.big ? 9 : 4, 1.5, e.big ? 2 : 0.6); if (e.big) { s.addShake(0.6); f.decal(x, z, 6, 0.8, 0xc8fff4, 0, 0.8, -0.6); } break; }
      case 'dive2': f.burst(40, { x, y: -0.3, z, k: 3, s0: 0.6, s1: 1.6, life: 0.9, c0: 0xe8ffff, c1: 0x5fc8d0, a: 0.7, drag: 2, g: -5 }, 7, 1.2, 1.6); break;
      case 'stare': f.beam(x, 6, z, e.X, 0.3, e.Z, 0.07, 0.95, 0xff5a1c, 1.4); break;
      case 'lance': { const p = e.pts as number[], h = this.topOf(e.b) + 0.42, w = 0.07 + e.b.heat * 0.2; let X = x + Math.sin(e.b.aim) * 0.2, Y = h, Z = z + Math.cos(e.b.aim) * 0.2; for (let i = 0; i < p.length; i += 3) { const ty = p[i + 1] + 0.7 + (i ? 0 : 0); f.beam(X, Y, Z, p[i], ty, p[i + 2], i ? w * 0.7 : w, 0.13, e.b.heat > 0.7 ? 0xfff4d0 : 0xffc860, 1.2 + e.b.heat); if (Math.random() < 0.5) f.part({ x: p[i], y: ty, z: p[i + 2], k: 4, s0: 0.35 + e.b.heat * 0.5, s1: 0, life: 0.2, c0: 0xffe08a, e: 2 }); if (e.b.spec !== 'prism') break; X = p[0]; Y = p[1] + 0.7; Z = p[2]; } break; }
      case 'ramhit': s.addShake(0.18); f.burst(12, { x, y: 0.6, z, k: 3, s0: 0.3, s1: 0.9, life: 0.6, c0: 0xf0f4ff, c1: 0x8a96b0, a: 0.7, drag: 3 }, 4.5, 0.5, 0.4); break;
      case 'zap': f.burst(10, { x, y: this.topOf(e.b) * 0.8, z, k: 2, s0: 0.07, s1: 0.02, life: 0.5, c0: 0x9affff, c1: 0x7a4ae0, e: 2.6 }, 5, 0.9, 0.6); break;
      case 'slam': { if (e.kind !== 'slam' && e.kind !== 'frost') { const c = e.kind === 'beam' ? [0xffd080, 0xff4a14] : [0xe8ffff, 0x3cc8b4]; s.addShake(0.12); f.burst(12, { x, y: 0.3, z, k: 1, s0: 0.8, s1: 0.1, life: 0.55, c0: c[0], c1: c[1], e: 1.4 }, 4, 1.4, 0.6); f.decal(x, z, e.r, 0.3, c[0], 0, 0.8); if (e.kind === 'beam') f.decal(x, z, e.r, 4, 0x120810, 2, 0.8, 0.04); break; } s.addShake(0.75); if (e.kind === 'frost') f.burst(30, { x, y: 0.5, z, k: 4, s0: 0.4, s1: 0, life: 1, c0: 0xffffff, c1: 0x7fd0ff, e: 1.8, g: -3 }, 9, 0.6, 2); f.decal(x, z, e.r * 1.2, 0.5, 0xffb0a0, 0, 1.1); f.burst(34, { x, y: 0.2, z, k: 3, s0: 0.5, s1: 1.6, life: 0.9, c0: 0xc9b9a0, c1: 0x5a4a50, a: 0.7, drag: 3 }, 10, 0.25, 2); break; }
      case 'shielded': f.decal(x, z, 3, 0.25, 0xff6bb0, 0, 0.5); break;
      case 'heartopen': s.addFlash(0xff5aa0, 0.45); s.addShake(1); for (let i = 0; i < 4; i++) f.decal(hx(...CITADEL), hz(CITADEL[1]), 5 + i * 3, 0.6 + i * 0.25, HOT, 0, 1); break;
      case 'level': f.decal(this.dragon.node[5].x, this.dragon.node[5].z, 4, 0.7, 0x7ff6ff, 0, 1); f.burst(30, { x: this.g!.dragon.x, y: 3, z: this.g!.dragon.z, k: 4, s0: 0.4, s1: 0, life: 1, c0: 0xcffcff, c1: 0x3ad0ff, e: 2.2, g: 1 }, 5, 0.8); break;
      case 'assault': { let i = 0; for (const t of e.bridge as Tile[]) this.rise.set(t.k, -(e.bridge.length - i++) * 0.16 - 0.2); this.landChanged(); this.citadel.visible = false; s.addShake(0.8); break; }
      case 'won': { if (this.g!.lv.goal === 'hold') { s.addFlash(0xffe8c0, 0.6); s.addShake(0.6); for (let i = 0; i < 4; i++) f.decal(0, 0, 8 + i * 7, 1 + i * 0.35, i % 2 ? 0xffd070 : 0xffa050, 0, 0.5); f.burst(120, { x: 0, y: 4, z: 0, k: 4, s0: 0.5, s1: 0, life: 2.2, c0: 0xfff2b0, c1: 0xffa030, e: 2, g: -3, drag: 1 }, 14, 1.4, 2); break; } const x0 = hx(...CITADEL), z0 = hz(CITADEL[1]); s.addFlash(0xffe8c0, 0.8); s.addShake(1); s.shockAt(new THREE.Vector3(x0, 3, z0), 0.14); for (let i = 0; i < 5; i++) f.decal(x0, z0, 8 + i * 7, 1 + i * 0.35, i % 2 ? 0xffb040 : 0xff7a4a, 0, 0.5); f.burst(200, { x: x0, y: 4, z: z0, k: 1, s0: 1.8, s1: 0.2, life: 2.2, c0: 0xffc860, c1: 0xff5a2a, e: 1.4, drag: 1 }, 20, 0.9, 3); break; }
    }
  }
  /** Coins fly from a building at dawn. */
  coins(b: Building, n: number) { this.fx.burst(Math.min(12, 3 + n / 3), { x: b.tile.x, y: this.topOf(b), z: b.tile.z, k: 4, s0: 0.3, s1: 0.05, life: 0.9, c0: 0xffe58a, c1: 0xffb01f, e: 2.1, g: -7 }, 3, 1.7); this.pop.set(b.id, 0.35); }

  // ------------------------------------------------------------ frame

  update(dt: number, real: number) {
    const g = this.g; if (!g) return; this.clock += dt;
    this.fx.density = this.s.quality === 0 ? 0.5 : this.s.quality === 1 ? 0.75 : 1;
    for (const [k, b] of this.b) { void k; b.begin(); } this.dots.begin();
    for (const [k, v] of this.rise) { if (v < 1) this.rise.set(k, v + real * 1.5); else this.rise.delete(k); }
    for (const [k, v] of this.pop) { if (v < 1) this.pop.set(k, v + real * 2.6); else this.pop.delete(k); }
    this.tilesPass(g); this.buildingsPass(g); this.foesPass(g, dt); this.shotsPass(g, dt); this.dragonPass(g, dt, real); this.overlay(g, dt);
    for (const b of this.b.values()) b.end(); this.dots.end(); this.fx.flush();
    this.citadelY += dt; if (this.citadel.visible) { this.citadel.position.y = -0.6 + Math.sin(this.citadelY * 0.5) * 0.25; this.citadel.rotation.y = this.citadelY * 0.05; }
  }
  private tilesPass(g: Game) {
    for (const t of g.tiles.values()) {
      if (!t.owned) continue;
      const a = this.rise.get(t.k); let y = 0, s = 1; if (a !== undefined) { if (a <= 0) continue; y = (back(a) - 1) * 5; s = 0.7 + 0.3 * out(a * 1.4); }
      this.batch('t:' + t.terrain, () => M.tileBase(t.terrain), 140).put(t.x, y, t.z, 0, s);
      const built = !!t.b, vr = t.v % 3, key = `d:${t.terrain}:${vr}:${built ? 1 : 0}`;
      if (t.terrain === 'water' || t.terrain === 'bridge') { if (t.terrain === 'water') this.batch('water', M.waterGeo, 60, waterMat, false).put(t.x, y - 0.13, t.z, 0, s); continue; }
      if (t.b?.kind === 'keep') continue;
      if (this.none.has(key)) continue;
      let b = this.b.get(key); if (!b) { const geo = M.tileDecor(t.terrain, vr, built); if (!geo) { this.none.add(key); continue; } b = this.batch(key, () => geo, 60); }
      const pop = a !== undefined ? out(Math.max(0, a * 1.6 - 0.6)) : 1; b.put(t.x, y, t.z, t.terrain === 'mountain' && built ? 0 : (t.v % 6) * Math.PI / 3, s, s * pop, s);
    }
  }
  private none = new Set<string>();
  private buildingsPass(g: Game) {
    const dead = this.batch('rubble', M.rubble, 40);
    for (const b of g.buildings) {
      const t = b.tile, y = lift(t), p = this.pop.get(b.id); let sx = 1, sy = 1; if (p !== undefined) { const q = back(p); sy = 0.35 + 0.65 * q; sx = 1 + (1 - q) * 0.35; }
      if (b.dead && b.kind !== 'keep') { dead.put(t.x, y, t.z, t.v); continue; }
      const m = this.model(b), a = b.kind === 'keep' || b.kind === 'mine' ? 0 : b.kind === 'wall' ? 0 : ((t.v % 3) - 1) * 0.25, lean = b.hit * 0.035;
      m.body.put(t.x, y, t.z, a, sx, sy, sx, b.hit * 0.28, 0, b.off > 0 ? 0.9 : 0, 0, lean, 0); if (b.off > 0 && Math.random() < 0.12) this.fx.part({ x: t.x + (Math.random() - 0.5) * 1.4, y: y + Math.random() * m.top, z: t.z + (Math.random() - 0.5) * 1.4, k: 4, s0: 0.3, s1: 0, life: 0.4, c0: 0xbff4ff, c1: 0x6a8aff, e: 1.8 }); if (b.kind === 'shrine' && Math.random() < 0.05) this.fx.part({ x: t.x + (Math.random() - 0.5) * 1.6, y: y + 0.3, z: t.z + (Math.random() - 0.5) * 1.6, vy: 1.1, k: 4, s0: 0.2, s1: 0, life: 1.4, c0: 0xe0f6ff, c1: 0x8fd0ff, e: 1.6 });
      if (m.head) { const k = this.pop.get(-b.id), r = k !== undefined ? (1 - k) * 0.3 : 0; const fa = g.phase === 'day' ? Math.sin(this.clock * 0.4 + b.id) * 0.8 : b.aim; m.head.put(t.x - Math.sin(fa) * r, y + m.top * sy, t.z - Math.cos(fa) * r, fa, sx, sy, sx); }
      if (b.hp < b.max - 1 && g.fighting()) this.fx.bar(t.x, y + m.top + 1.1, t.z, b.hp / b.max, b.kind === 'keep' ? 2.4 : 1.3, false);
      if (b.kind === 'wall') for (const n of g.neighbours(t)) {
        const o = n.b; if (!o || o.dead || (o.kind === 'wall' && o.id < b.id)) continue; if (o.kind !== 'wall' && (BUILD as any)[o.kind]?.role === 'gold') continue;
        const L = Math.min(b.lvl, o.kind === 'wall' ? o.lvl : b.lvl), k = 'wl:' + L; this.batch(k, () => M.wallLink(L), 60).put((t.x + n.x) / 2, (y + lift(n)) / 2, (t.z + n.z) / 2, Math.atan2(-(n.z - t.z), n.x - t.x), 1, sy, 1, 0, 0, 0, 0, 0, 0);
      }
    }
    if (this.ghost) { const { tile, kind } = this.ghost, k = `g:${kind}`; const geo = () => M.buildingModel(kind, 1, '').body; const pulse = 1 + Math.sin(this.clock * 5) * 0.02; this.batch(k, geo, 1, this.lit, false).put(tile.x, lift(tile) + 0.12 + Math.sin(this.clock * 3) * 0.06, tile.z, 0, pulse, pulse, pulse, 0.12 + Math.sin(this.clock * 5) * 0.08); }
  }
  private foesPass(g: Game, dt: number) {
    const seen = new Set<number>();
    for (const e of g.enemies) {
      if (e.dead) continue; const f = FOE[e.kind];
      if (e.kind === 'nightwyrm') {
        seen.add(e.id); let w = this.wyrms.get(e.id); if (!w) { w = new DragonMesh(this.s.scene, SKINS.night, 1.45); this.wyrms.set(e.id, w); }
        const a = Math.atan2(g.dragon.x - e.x, g.dragon.z - e.z); w.update(dt, { x: e.x, y: 3.4, z: e.z, heading: e.heading, aim: a, speed: e.stun > 0 ? 0 : 6, breathing: e.atk > 0, dive: 0, hit: e.hit * 0.6 }); continue;
      }
      if (e.kind === 'worm' && e.buried) { if (Math.random() < dt * 22) this.fx.burst(2, { x: e.x, y: 0.1, z: e.z, k: 3, s0: 0.3, s1: 0.8, life: 0.6, c0: this.bio.rockL, c1: this.bio.soil, a: 0.8, drag: 3 }, 1.6, 0.9, 0.4); continue; }
      if (e.kind === 'kraken') { if (e.buried) continue; const up = Math.min(out((11 - e.phase) / 0.7), Math.min(1, e.phase / 0.45)); this.batch('e:kraken', () => M.foeModel('kraken'), 8, this.foeMat).put(e.x, -0.9 - (1 - up) * 4.5 + Math.sin(e.t * 1.6) * 0.12, e.z, e.heading, 1.15, 1.15 * (1 + e.hit * 0.04), 1.15, e.hit * 0.06, e.burnT > 0 ? 0.04 : 0, e.slow > 0.05 ? 0.025 : 0, e.t * 2.4, e.atk > 0 ? 0.25 : 0); continue; }
      const y = f.fly ? (e.kind === 'queen' ? 2.7 : 2) + Math.sin(e.t * 3) * 0.25 : this.groundY(e.x, e.z), b = this.batch('e:' + e.kind, () => M.foeModel(e.kind), f.boss || f.fixed ? 8 : 180, this.foeMat);
      const mv = e.stun > 0 ? 0 : 1, giant = e.kind === 'colossus' || e.kind === 'giant', ph = f.fly ? e.t * (e.kind === 'queen' ? 3.4 : e.kind === 'jelly' ? 2.2 : 6) : e.t * f.speed * (1 + e.run * 0.7) * (giant ? 4.5 : e.kind === 'tripod' ? 2.2 : 5.2), hop = f.fly || f.fixed || e.kind === 'tripod' ? 0 : Math.abs(Math.sin(ph)) * 0.07 * mv, lunge = e.atk > 0 ? Math.sin(Math.min(1, e.atk) * 3.14) * 0.35 : 0, s = giant ? 1.15 : e.kind === 'jelly' ? 1 + Math.sin(e.t * 4.4) * 0.07 : 1, sq = e.guard > 0 ? 0.6 : 1;
      const wind = giant && e.stun > 0 && e.phase < 1.6 ? -0.28 : 0;
      b.put(e.x + Math.sin(e.heading) * lunge * 0.3, y + hop, e.z + Math.cos(e.heading) * lunge * 0.3, f.fixed ? e.t * (e.kind === 'spire' ? 0 : 0.5) : e.heading, s, s * sq * (1 + e.hit * 0.05), s, e.hit * (f.boss ? 0.06 : f.fixed ? 0.25 : 0.42), e.burnT > 0 ? (f.boss ? 0.04 : 0.7) : 0, e.stun > 0 && g.opts.breed === 'rime' && !f.boss ? 1 : e.slow > 0.05 ? (f.boss ? 0.025 : 0.55) : 0, ph * mv, lunge * 0.8 + wind);
      if (e.kind === 'ram' && e.run > 0.9 && Math.random() < dt * 14) this.fx.part({ x: e.x - Math.sin(e.heading) * 0.6, y: 0.2, z: e.z - Math.cos(e.heading) * 0.6, vy: 0.7, k: 3, s0: 0.2, s1: 0.7, life: 0.5, c0: 0xf0f4ff, c1: 0xb0bcd0, a: 0.6 });
      if (e.shield && Math.random() < dt * 5) this.fx.part({ x: e.x, y: 0.3, z: e.z, vy: 1.6, k: 4, s0: 0.2, s1: 0, life: 0.6, c0: 0xff9ad0, e: 1.7 });
      if ((e.kind === 'brute' || e.kind === 'golem' || e.kind === 'herald' || e.kind === 'ward' || e.kind === 'spire') && e.hp < e.max - 1) this.fx.bar(e.x, y + (e.kind === 'ward' ? 4 : e.kind === 'spire' ? 4 : 2.5), e.z, e.hp / e.max, e.kind === 'ward' ? 2 : 1.2, true);
    }
    for (const [id, w] of this.wyrms) if (!seen.has(id)) { w.dispose(); this.wyrms.delete(id); }
    for (const s of g.soldiers) this.batch(s.spec === 'ranger' ? 's:r' : 's:k', () => M.knightModel(s.spec === 'ranger'), 60, this.armyMat).put(s.x + Math.sin(s.heading) * s.atk * 0.15, this.groundY(s.x, s.z) + (s.moving ? Math.abs(Math.sin(this.clock * 9 + s.id)) * 0.06 : 0), s.z + Math.cos(s.heading) * s.atk * 0.15, s.heading, s.spec === 'paladin' ? 1.25 : 1.05, undefined, undefined, s.hit * 0.6, 0, s.spec === 'spirit' ? 1 : 0, s.moving ? this.clock * 11 + s.id : 0, s.atk * 0.35);
  }
  private shotsPass(g: Game, dt: number) {
    for (const s of g.shots) {
      const a = Math.atan2(s.tx - s.sx, s.tz - s.sz);
      if (s.kind === 'arrow') { this.batch('arrow', M.arrowModel, 120, this.lit, false).put(s.x, s.y, s.z, a, s.spec && s.spec !== 'rider' ? 1.7 : 1, undefined, undefined, 0, 0, 0, 0, 0.25); if (Math.random() < 0.5) this.fx.part({ x: s.x, y: s.y, z: s.z, k: 0, s0: 0.12, s1: 0.02, life: 0.16, c0: 0xffdf9a, e: 1.2 }); }
      else if (s.kind === 'hammer') { this.batch('hammer', () => itemModel('sunhammer').build(), 6, this.lit, false).put(s.x, s.y, s.z, a, 1.3, undefined, undefined, 0, 0, 0, 0, s.t * 16); this.fx.part({ x: s.x, y: s.y, z: s.z, k: 1, s0: 0.6, s1: 0.1, life: 0.3, c0: 0xffe08a, c1: 0xff8a20, e: 1.6 }); }
      else if (s.kind === 'bomb') { this.batch('bomb', M.bombModel, 40).put(s.x, s.y, s.z, s.t * 9, 1.1, undefined, undefined, 0, 0, 0, 0, s.t * 7); if (Math.random() < 0.7) this.fx.part({ x: s.x, y: s.y, z: s.z, k: 3, s0: 0.14, s1: 0.4, life: 0.4, c0: 0xd8cfd0, c1: 0x8a8090, a: 0.5 }); }
      else if (s.kind === 'meteor') { this.batch('meteor', () => new Kit2().ball(0.55, 0x4a2a2a, { jitter: 0.3 }).ball(0.42, 0xff7a2b, { p: [0, -0.15, 0], glow: 2 }).build(), 16).put(s.x, s.y, s.z, s.t * 6, 1, undefined, undefined, 0, 1, 0, 0, s.t * 5); for (let i = 0; i < 2; i++) this.fx.part({ x: s.x, y: s.y, z: s.z, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, vy: 2, k: 1, s0: 0.8, s1: 0.15, life: 0.45, c0: 0xffd070, c1: 0xff3a14, e: 2 }); if (s.t < 0.05) this.fx.decal(s.tx, s.tz, s.radius, s.dur, 0xffa030, 1, 0.35); }
      else { this.batch('orb', M.orbModel, 200, this.lit, false).put(s.x, s.kind === 'orb' ? 2.6 : s.y, s.z, s.t * 5, s.kind === 'orb' ? 1.05 + Math.sin(s.t * 14) * 0.12 : 0.8); if (Math.random() < dt * 22) this.fx.part({ x: s.x, y: s.kind === 'orb' ? 2.6 : s.y, z: s.z, k: 0, s0: 0.4, s1: 0.05, life: 0.3, c0: HOT, e: 1.4 }); }
    }
    const souls = this.batch('soul', M.soulModel, 260, this.lit, false), coins = this.batch('coin', M.coinModel, 200, this.lit, false);
    for (const p of g.pickups) { const pop = Math.min(1, p.t * 4), y = 0.45 + Math.sin(p.t * 4 + p.id) * 0.12 + (p.pull > 0 ? Math.min(2.4, p.pull * 0.1) : 0) + this.groundY(p.x, p.z) + Math.sin(pop * 3.14) * 0.8; (p.kind === 'soul' ? souls : coins).put(p.x, y, p.z, p.t * 4 + p.id, pop * (p.v > 1.5 ? 1.35 : 1)); }
    this.rate.fire += dt * (this.s.quality === 0 ? 7 : 13);
    if (this.rate.fire > 1) { this.rate.fire = 0; const sk = this.dragon.skin.fire; for (const f of g.fires) { const n = f.r > 1.7 ? 2 : 1; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * f.r; this.fx.part({ x: f.x + Math.cos(a) * d, y: 0.15, z: f.z + Math.sin(a) * d, vy: 1.5 + Math.random(), k: 1, s0: 0.5, s1: 0.1, life: 0.55, c0: sk[1], c1: sk[2], e: 1.6, a: Math.min(1, f.t) }); } } }
  }

  /** By day the dragon idles in wide circles over the castle; by night it is yours. */
  private dragonPass(g: Game, dt: number, real: number) {
    if (this.pose) { // shown off up close
      const p = this.pose, D = this.dragon; D.group.visible = true; D.scale = 1; D.glowBoost = 0; D.update(real, { x: p.x, y: p.y, z: p.z, heading: p.heading, aim: p.heading + Math.sin(this.clock * 0.5) * 0.25, speed: 6, breathing: false, dive: 0, hit: 0, riderAim: p.heading + Math.sin(this.clock * 0.7) * 0.3 }); this.s.fireLight.intensity = 0; return;
    }
    const d = g.dragon, D = this.dragon, S = 0.92 + Math.min(0.55, (d.lvl - 1) * 0.035); D.scale += (S - D.scale) * Math.min(1, real * 2);
    const fight = g.fighting(); D.group.visible = !(d.down > 0 && fight);
    if (fight || g.phase === 'won') {
      const y = 2.9 + this.groundY(d.x, d.z) * 0.5; this.headBob = 0;
      D.glowBoost = d.fury >= 100 ? 0.6 + Math.sin(this.clock * 6) * 0.3 : 0;
      D.update(dt, { x: d.x, y, z: d.z, heading: d.heading, aim: d.breathing ? d.aim : d.heading, speed: Math.hypot(d.vx, d.vz), breathing: d.breathing, dive: d.dash, hit: d.hit, riderAim: d.riderAtk > 0 || d.breathing ? d.riderAim : d.heading, riderAtk: d.riderAtk });
      this.powersPass(g, dt); this.emptyDragon.a = Math.atan2(d.x, d.z);
    } else {
      for (const p of this.pets) p.dispose(); this.pets = [];
      const e = this.emptyDragon; e.a += real * 0.34; const R = this.s.cam.aspect < 0.8 ? 5.8 : 8.6, y = 6.2 + Math.sin(this.clock * 0.6) * 0.5; d.x += (Math.sin(e.a) * R - d.x) * Math.min(1, real * 1.6); d.z += (Math.cos(e.a) * R - d.z) * Math.min(1, real * 1.6); d.heading = e.a + Math.PI / 2; d.aim = d.heading;
      this.headBob = y; D.glowBoost = 0; D.update(real, { x: d.x, y, z: d.z, heading: d.heading, aim: d.heading - 0.15, speed: 4, breathing: false, dive: 0, hit: 0 });
    }
    const L = this.s.fireLight, sk = D.skin.fire;
    if (fight && d.breathing && d.down <= 0) {
      const mo = D.mouth, dx = d.bx - mo.x, dz = d.bz - mo.z, dy = 0.5 - mo.y, len = Math.hypot(dx, dz, dy) || 1, sun = g.has('sunfire') ? 1 : 0;
      const big = g.enemies.some(e => M_FOE[e.kind].r > 0.9 && (e.x - d.bx) ** 2 + (e.z - d.bz) ** 2 < 16) ? 0.3 : 0.85;
      L.color.set(sk[1]); L.intensity += ((46 + Math.random() * 24) * big * (1 + sun * 0.5) - L.intensity) * Math.min(1, dt * 14); L.position.set(mo.x + dx * 0.6, 1.9, mo.z + dz * 0.6);
      if (g.opts.breed !== 'volt') {
        this.rate.breath += dt * (this.s.quality === 0 ? 55 : 92);
        const wide = 0.13 * g.mods.maw, c0 = sun ? 0xffffff : sk[0], sc = 1 + sun * 0.35;
        while (this.rate.breath > 1) { this.rate.breath--; const v = 15 + Math.random() * 4, j = () => (Math.random() - 0.5) * 2 * wide; this.fx.part({ x: mo.x, y: mo.y, z: mo.z, vx: (dx / len + j()) * v + d.vx * 0.6, vy: (dy / len + j() * 0.6) * v, vz: (dz / len + j()) * v + d.vz * 0.6, life: Math.min(0.62, (len + 1.6) / 15), s0: 0.13 * sc, s1: 0.95 * sc * (0.8 + Math.random() * 0.5), k: 1, c0, c1: sk[Math.random() < 0.5 ? 1 : 2], e: 0.95 + sun * 0.35, drag: 0.8 }); }
        if (Math.random() < dt * 14) this.fx.burst(2, { x: d.bx, y: 0.3, z: d.bz, k: 2, s0: 0.06, s1: 0.02, life: 0.5, c0: sk[0], c1: sk[1], e: 2.4, g: -7 }, 5, 1.1);
        if (Math.random() < dt * 5) this.fx.decal(d.bx + (Math.random() - 0.5), d.bz + (Math.random() - 0.5), 1.1, 4, 0x120810, 2, 0.6, 0.04);
      }
      this.s.setFire(d.bx, d.bz, 0.8);
    } else { L.intensity *= Math.exp(-dt * 9); this.s.setFire(L.position.x, L.position.z, L.intensity / 90); }
    if (d.dash > 0) for (let i = 0; i < 3; i++) this.fx.part({ x: d.x + (Math.random() - 0.5), y: 2.4, z: d.z + (Math.random() - 0.5), vy: -2, k: 1, s0: 0.95, s1: 0.1, life: 0.5, c0: sk[0], c1: sk[2], e: 2 });
    if (fight && d.down <= 0 && g.has('orbit')) {
      this.orbA = d.orbit; const n = g.orbCount(), R = g.orbRadius(), big = g.has('corona') ? 1.5 : 1;
      for (let i = 0; i < n; i++) { const a = this.orbA + i * Math.PI * 2 / n, x = d.x + Math.cos(a) * R, z = d.z + Math.sin(a) * R; this.fx.part({ x, y: 1.4, z, k: 0, s0: 0.6 * big, s1: 0.45 * big, life: 0.05, c0: sk[1], e: 1.3 }); this.fx.part({ x, y: 1.4, z, vy: 0.5, k: 1, s0: 0.55 * big, s1: 0.05, life: 0.4, c0: sk[0], c1: sk[2], e: 1.8 }); }
    }
    if (fight && d.fury >= 100 && d.down <= 0 && Math.random() < dt * 26) this.fx.part({ x: d.x + (Math.random() - 0.5) * 2, y: 2.6, z: d.z + (Math.random() - 0.5) * 2, vy: 2, k: 1, s0: 0.4, s1: 0.05, life: 0.6, c0: sk[0], c1: sk[2], e: 1.8 });
  }

  private powersPass(g: Game, dt: number) {
    const d = g.dragon, sk = this.dragon.skin.fire, big = g.has('flight') ? 0.56 : 0.4;
    while (this.pets.length < g.pets.length) this.pets.push(new DragonMesh(this.s.scene, SKINS[this.breed], big)); while (this.pets.length > g.pets.length) this.pets.pop()!.dispose();
    this.pets.forEach((m, i) => { const p = g.pets[i]; m.scale = big; m.group.visible = d.down <= 0; m.update(dt, { x: p.x, y: 2.5 + Math.sin(this.clock * 2 + i * 2) * 0.2, z: p.z, heading: p.heading, aim: p.heading, speed: 7, breathing: p.atk > 0.2, dive: 0, hit: 0 }); });
    const v = g.vortex, nv = g.has('vortex'); if (nv && v.on && d.down <= 0) { const R = (3 + 0.3 * nv) * (g.has('horizon') ? 1.7 : 1), n = this.s.quality === 0 ? 2 : 4; for (let i = 0; i < n; i++) { const a = this.clock * 7 + i * 6.28 / n + Math.random(), h = Math.random(), r = R * (0.22 + h * 0.5); this.fx.part({ x: v.x + Math.cos(a) * r, y: 0.2 + h * 3.4, z: v.z + Math.sin(a) * r, vx: -Math.sin(a) * 9, vz: Math.cos(a) * 9, vy: 1.6, k: 1, s0: 0.6 + h * 0.4, s1: 0.1, life: 0.42, c0: sk[0], c1: sk[2], e: 1.3, drag: 1 }); } if (Math.random() < dt * 3) this.fx.decal(v.x, v.z, R, 0.6, sk[1], 0, 0.35); }
    if (d.wardT > 0) { const a = this.clock * 8; for (let i = 0; i < 2; i++) this.fx.part({ x: d.x + Math.cos(a + i * 3.14) * 1.7, y: 3 + Math.sin(a * 1.7) * 1, z: d.z + Math.sin(a + i * 3.14) * 1.7, k: 4, s0: 0.4, s1: 0, life: 0.4, c0: 0xfff2b0, c1: 0xffb030, e: 2 }); }
  }
  private overlay(g: Game, dt: number) {
    const day = g.phase === 'day', m = new THREE.Matrix4();
    // land that could be raised
    let n = 0; const a = this.hexCol.array as Float32Array, c = new THREE.Color();
    if (day && this.showGhosts) for (const t of g.tiles.values()) {
      if (!g.raisable(t) || n >= 128) continue; const sel = this.selected === t, ok = g.gold >= g.raiseCost(t);
      m.makeTranslation(t.x, -0.42 + Math.sin(this.clock * 1.3 + t.x) * 0.05 + (sel ? 0.25 : 0), t.z); this.hexGhost.setMatrixAt(n, m); c.set(sel ? 0xffe9a0 : ok ? 0xfff4e0 : 0xb7a4d8); a[n * 4] = c.r * 1.25; a[n * 4 + 1] = c.g * 1.25; a[n * 4 + 2] = c.b * 1.25; a[n * 4 + 3] = sel ? 2 : ok ? 0.92 : 0.5; n++;
      const key = `gh:${t.terrain}`; if (t.terrain === 'water') { this.batch('ghw', M.waterGeo, 40, this.ghostMat, false).put(t.x, -0.38, t.z, 0, 0.82); continue; }
      if (t.terrain === 'meadow') continue;
      this.batch(key, () => { const geo = M.tileDecor(t.terrain, 0, false) ?? new Kit2().build(); if (t.terrain === 'hill') return new Kit2().cyl(1.2, 1.6, M.HILL, 6, 0xc9dd8a).build(); return geo; }, 40, this.ghostMat, false).put(t.x, -0.4, t.z, (t.v % 6) * Math.PI / 3, 0.88);
    }
    this.hexGhost.count = n; this.hexGhost.visible = n > 0; this.hexGhost.instanceMatrix.needsUpdate = true; this.hexCol.needsUpdate = true;
    // selection and range
    const sel = day ? this.selected : null; this.selMesh.visible = !!sel && sel.owned; if (sel) { this.selMesh.position.set(sel.x, lift(sel) * 0 + 0.07, sel.z); const k = 1 + Math.sin(this.clock * 5) * 0.015; this.selMesh.scale.set(k, 1, k); }
    let R = 0, rx = 0, rz = 0; if (day) {
      const gh = this.ghost, b = sel?.b;
      if (gh) { const def = BUILD[gh.kind]; if (def.range) { R = def.range[0] * (gh.tile.terrain === 'hill' ? 1.2 : 1); } else if (gh.kind === 'beacon' || gh.kind === 'market' || gh.kind === 'shrine') R = SPACING * 1.45; rx = gh.tile.x; rz = gh.tile.z; }
      else if (b) { if (b.kind === 'keep') R = 8 + b.lvl * 0.4; else if (BUILD[b.kind].range) R = BUILD[b.kind].range![b.lvl - 1] * b.rangeMul; else if (b.kind === 'beacon' || b.kind === 'market' || b.kind === 'shrine') R = SPACING * 1.45; rx = b.tile.x; rz = b.tile.z; }
    }
    this.rangeMesh.visible = R > 0; if (R) { this.rangeMesh.position.set(rx, 0.12, rz); this.rangeMesh.scale.set(R, 1, R); }
    // rifts and the road they will take
    const ra = this.riftA.array as Float32Array; let k = 0; const open = g.fighting() ? 1 : 0.32;
    const src = g.phase === 'won' || g.phase === 'lost' ? [] : g.rifts.map(r => r.tile);
    for (const t of src) { m.makeTranslation(t.x, this.groundY(t.x, t.z), t.z); this.riftMesh.setMatrixAt(k, m); const cur = ra[k * 2] || 0; ra[k * 2] = cur + (open - cur) * Math.min(1, dt * 3); ra[k * 2 + 1] = k * 2.1; k++; if (Math.random() < dt * (open > 0.5 ? 16 : 4)) this.fx.part({ x: t.x + (Math.random() - 0.5) * 1.6, y: 0.1, z: t.z + (Math.random() - 0.5) * 1.6, vy: 1.4 + Math.random() * 2, k: 0, s0: 0.22, s1: 0.02, life: 1, c0: 0xff7ab8, c1: 0x8a2ad0, e: 1.7 }); }
    this.riftMesh.count = k; this.riftMesh.visible = k > 0; this.riftMesh.instanceMatrix.needsUpdate = true; this.riftA.needsUpdate = true;
    if (day && this.showGhosts) for (const r of g.rifts) {
      const p = r.path; for (let i = 0; i + 1 < p.length; i++) for (let j = 0; j < 3; j++) { const t = (j + (this.clock * 0.9) % 1) / 3, x = p[i].x + (p[i + 1].x - p[i].x) * t, z = p[i].z + (p[i + 1].z - p[i].z) * t, u = i + t; const fade = Math.min(1, u * 1.2) * Math.min(1, (p.length - 1.45 - u) * 1.4); if (fade > 0.05) this.dots.put(x, this.groundY(x, z) + 0.16, z, Math.atan2(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z), fade); }
    }
    // chimney smoke by day, fireflies by night
    this.rate.amb += dt * 5; if (this.rate.amb > 1) { this.rate.amb = 0; const b = g.buildings[Math.floor(Math.random() * g.buildings.length)]; if (b && !b.dead && (b.kind === 'farm' || b.kind === 'keep' || b.kind === 'barracks')) this.fx.part({ x: b.tile.x - 0.4, y: this.topOf(b) * 0.75, z: b.tile.z - 0.5, vx: 0.4, vy: 0.9, k: 3, s0: 0.12, s1: 0.6, life: 2.4, c0: 0xffffff, c1: 0xd8cfe0, a: 0.3 }); this.air(g); }
  }
  /** What hangs in the air of each world. */
  private air(g: Game) {
    const night = U.night.value > 0.5, k = this.bio.amb, o = [...g.tiles.values()].filter(t => t.owned), t = o[Math.floor(Math.random() * o.length)], j = () => (Math.random() - 0.5) * 3, at = { x: t.x + j(), z: t.z + j() }, f = this.fx;
    if (k === 'fly' && night) f.part({ ...at, y: 0.4 + Math.random(), vx: j() * 0.2, vy: 0.25, vz: j() * 0.2, k: 0, s0: 0.09, s1: 0.05, life: 2.6, c0: 0xf4ff9a, c1: 0x9adf4a, e: 1.8 });
    else if (k === 'spray') f.part({ ...at, y: 0.2, vx: 0.5, vy: 0.5, k: 0, s0: 0.07, s1: 0.03, life: 2, c0: 0xffffff, c1: night ? 0x62e2dc : 0xd8fff8, a: 0.7, e: night ? 1.5 : 0.5 });
    else if (k === 'snow') for (let i = 0; i < (this.s.quality ? 7 : 3); i++) f.part({ x: at.x + j() * 4, z: at.z + j() * 4, y: 7 + Math.random() * 3, vx: 1.2, vy: -1.9, vz: 0.4, k: 0, s0: 0.1, s1: 0.09, life: 4.5, c0: 0xffffff, c1: 0xdce8ff, a: 0.85, e: night ? 0.35 : 0.1 });
    else if (k === 'spore') for (let i = 0; i < 2; i++) f.part({ x: at.x + j(), z: at.z + j(), y: 0.3 + Math.random() * 2, vx: j() * 0.2, vy: 0.4, vz: j() * 0.2, k: 0, s0: 0.12, s1: 0.03, life: 3.4, c0: i ? 0xff9ae8 : 0x8affe0, c1: 0x7a5ae0, e: night ? 1.9 : 1 });
    else if (k === 'dust') for (let i = 0; i < 2; i++) f.part({ x: at.x + j() * 3, z: at.z + j() * 3, y: 0.3 + Math.random() * 2.5, vx: 2.6, vy: 0.2, vz: 0.6, k: i ? 0 : 3, s0: i ? 0.07 : 0.4, s1: i ? 0.03 : 1.3, life: 2.4, c0: i ? 0xff9a4a : 0xe0a07c, c1: 0xb8603c, a: i ? 0.9 : 0.12, e: i && night ? 1.8 : 0.1 });
  }

  /** Small portraits of real models for the build cards. */
  itemThumb(id: string, size = 144): string {
    const grp = new THREE.Group(), g = itemModel(id).build(), mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), m = new THREE.Mesh(g, mat), s = ITEM[id].slot; if (s === 'weapon') m.rotation.set(0, Math.PI / 2 - 0.35, 0.72, 'ZYX'); else if (s === 'mantle') m.rotation.y = Math.PI * 0.9; else m.rotation.y = 0.4;
    m.updateMatrixWorld(); const bb = new THREE.Box3().setFromObject(m, true), c = bb.getCenter(new THREE.Vector3()), z = bb.getSize(new THREE.Vector3()); m.position.sub(c); m.position.y += z.y / 2; grp.add(m); mat.emissive.set(0x140c1c); return this.shoot(grp, mat, z.y, Math.max(z.x, z.y, z.z * 0.6) * 1.12, 0, size);
  }
  chestThumb(c: Chest, open: boolean, size = 320): string { const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), grp = new THREE.Group(); grp.add(new THREE.Mesh(chestModel(c, open).build(), mat)); return this.shoot(grp, mat, 1.55, 2.5, -0.45, size); }
  thumb(kind: BKind | 'keep' | EKind | Terrain, lvl = 1, spec = '', size = 144): string {
    const foe = kind in FOE, land = kind in M_TERR;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), grp = new THREE.Group(); let top = 2, w = 2;
    if (kind === 'nightwyrm') { const d = new DragonMesh(grp, SKINS.night, 1); for (let i = 0; i < 20; i++) d.update(0.03, { x: 0, y: 1, z: 0, heading: 0.9, aim: 0.6, speed: 6, breathing: true, dive: 0, hit: 0 }); w = 5; top = 2; }
    else if (foe) { const g = M.foeModel(kind as EKind); grp.add(new THREE.Mesh(g, mat)); g.computeBoundingBox(); const bb = g.boundingBox!; top = bb.max.y; w = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, (top - bb.min.y) * 1.05); if (FOE[kind as EKind].fly) { grp.position.y = -bb.min.y; top -= bb.min.y; w = Math.max(w, top * 1.05); } mat.emissive.set(0x3a2a5a); }
    else if (land) { grp.add(new THREE.Mesh(M.tileBase(kind as Terrain), mat)); const d = M.tileDecor(kind as Terrain, 0, false); if (d) grp.add(new THREE.Mesh(d, mat)); if (kind === 'water') grp.add(new THREE.Mesh(M.waterGeo(), mat)); top = 1.4; w = 4.4; }
    else { const m = M.buildingModel(kind as BKind, lvl, spec); grp.add(new THREE.Mesh(m.body, mat)); if (m.head) { const h = new THREE.Mesh(m.head, mat); h.position.y = m.top; h.rotation.y = 0.6; grp.add(h); } top = m.top + (m.head ? 0.9 : kind === 'archer' ? 1.2 : 0.5); w = Math.max(2.9, top * 1.32); }
    return this.shoot(grp, mat, top, w, foe ? 0.5 : -0.5, size);
  }
  private shoot(grp: THREE.Group, mat: THREE.Material, top: number, w: number, ry: number, size: number): string {
    const r = this.s.r, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 80);
    grp.rotation.y = ry; sc.add(grp, new THREE.HemisphereLight(0xffffff, 0xb08a90, 2.1)); const l = new THREE.DirectionalLight(0xfff0d0, 2.6); l.position.set(-2, 4, 3); sc.add(l);
    const D = w / (2 * Math.tan(13 * Math.PI / 180)) * 1.1; cam.position.set(0, top * 0.46 + D * 0.42, D * 0.9); cam.lookAt(0, top * 0.44, 0);
    const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 }), old = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(), tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; rt.texture.colorSpace = THREE.SRGBColorSpace;
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(sc, cam); const px = new Uint8Array(size * size * 4); r.readRenderTargetPixels(rt, 0, 0, size, size, px); r.setRenderTarget(null); r.setClearColor(old, oa); r.toneMapping = tm;
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d')!, im = x.createImageData(size, size);
    for (let yy = 0; yy < size; yy++) for (let i = 0; i < size * 4; i++) im.data[yy * size * 4 + i] = px[(size - 1 - yy) * size * 4 + i];
    x.putImageData(im, 0, 0); rt.dispose(); grp.traverse(o => (o as THREE.Mesh).geometry?.dispose()); mat.dispose(); return cv.toDataURL();
  }
}
import { Kit as Kit2 } from './geo.ts';
import { TERRAIN as M_TERR, FOE as M_FOE } from '../sim/defs.ts';
const waterMat = litMat({ rim: 0.7, rimColor: new THREE.Color(0xbff4ff) });
export type { Enemy }; export { dist, RADIUS };

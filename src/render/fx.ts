/** Particles, ground decals, beams and bars. Particles are animated on the GPU: spawning is the only CPU cost. */
import * as THREE from 'three';
import { NOISE, U } from './stage.ts';

const quad = (n: number) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g; };
class Pool {
  attrs: THREE.InstancedBufferAttribute[] = []; head = 0; lo = Infinity; hi = -1; wrapped = false; n: number; geo: THREE.InstancedBufferGeometry;
  constructor(n: number, names: string[]) { this.n = n; this.geo = quad(n); for (const k of names) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4); a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(k, a); this.attrs.push(a); } }
  next() { const i = this.head; this.head = (this.head + 1) % this.n; if (this.head === 0) this.wrapped = true; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; return i; }
  set(a: number, i: number, x: number, y: number, z: number, w: number) { const d = this.attrs[a].array as Float32Array; i *= 4; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = w; }
  flush() {
    if (this.hi < 0) return;
    for (const a of this.attrs) { a.clearUpdateRanges(); if (this.wrapped) a.addUpdateRange(0, this.n * 4); else a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; }
    this.lo = Infinity; this.hi = -1; this.wrapped = false;
  }
}
const premul: Partial<THREE.ShaderMaterialParameters> = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const c = new THREE.Color();
export interface P { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life?: number; s0?: number; s1?: number; g?: number; drag?: number; c0?: number; c1?: number; a?: number; k?: number; e?: number }
/** kinds: 0 soft additive, 1 flame, 2 spark (stretched), 3 smoke, 4 star */
export class Fx {
  private p = new Pool(2600, ['a0', 'a1', 'a2', 'a3', 'a4']); private d = new Pool(90, ['a0', 'a1', 'a2']); private b = new Pool(420, ['a0', 'a1', 'a2', 'a3']);
  barMesh: THREE.InstancedMesh; private barA: THREE.InstancedBufferAttribute; private barN = 0; density = 1;
  constructor(scene: THREE.Scene) {
    const time = { uT: U.time, uN: { value: NOISE } };
    const pm = new THREE.ShaderMaterial({
      ...premul, uniforms: time,
      vertexShader: `attribute vec4 a0,a1,a2,a3,a4; uniform float uT; varying vec2 vU; varying vec4 vC; varying vec2 vK; varying float vS; varying vec3 vE;
      void main(){ vE = a4.rgb; float t = uT-a0.w, k = t/max(a1.w,.001); if(k<0.||k>=1.||a0.w<-9.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float dr = max(a2.w,.001); vec3 p = a0.xyz + a1.xyz*(1.-exp(-dr*t))/dr + vec3(0.,a2.z*t*t*.5,0.);
        vec3 v = a1.xyz*exp(-dr*t) + vec3(0.,a2.z*t,0.); float kind = floor(a4.w+.01);
        float s = mix(a2.x,a2.y,1.-(1.-k)*(1.-k)); vec4 mv = viewMatrix*vec4(p,1.); vec2 q = position.xy; vU = q; vS = fract(a0.w*7.13+a0.x);
        if(kind==2.){ vec2 d = (viewMatrix*vec4(v,0.)).xy; float L = length(d); d = L>.01? d/L : vec2(0.,1.); mv.xy += (d*q.y*(1.+min(L*.35,5.)) + vec2(d.y,-d.x)*q.x)*s; }
        else { float r = vS*6.28 + t*(vS-.5)*2.5; mv.xy += mat2(cos(r),sin(r),-sin(r),cos(r))*q*s; }
        gl_Position = projectionMatrix*mv; float al = kind==3.? smoothstep(0.,.15,k)*(1.-k) : (1.-k*k); vC = vec4(mix(a3.rgb,a4.rgb,k), al*a3.w); vK = vec2(kind,k); }`,
      fragmentShader: `uniform sampler2D uN; varying vec2 vU; varying vec4 vC; varying vec2 vK; varying float vS; varying vec3 vE;
      void main(){ float d = dot(vU,vU); if(d>1.) discard; float a = 1.-d; float add = 1.; vec3 col = vC.rgb;
        if(abs(vK.x-1.)<.5){ float n = texture2D(uN, vU*.22+vec2(vS,vS*3.+vK.y*.45)).r; a = smoothstep(.12,.62, a*.95 + (n-.5)*1.25 - vK.y*.3); col = mix(vE*.8, vC.rgb, a*a*(1.-vK.y*.6)); a *= .62; add = .45; }
        else if(abs(vK.x-3.)<.5){ float n = texture2D(uN, vU*.2+vS).g; a = smoothstep(.1,.8,a*.8+n*.5-.25); add = 0.; }
        else if(abs(vK.x-4.)<.5){ a = max(0.,1.-abs(vU.x*vU.y)*22.)*a*a; } else a *= a;
        a *= vC.a; gl_FragColor = vec4(col*a, a*(1.-add)*.85);${TAIL}}`,
    });
    const dm = new THREE.ShaderMaterial({
      ...premul, uniforms: time, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: `attribute vec4 a0,a1,a2; uniform float uT; varying vec2 vU; varying vec4 vC; varying vec2 vK;
      void main(){ float t = uT-a0.w, k = t/max(a1.y,.001); if(k<0.||k>=1.||a0.w<-9.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float st = a1.z; float s = st==0.? a1.x*(1.-pow(1.-k,3.)) : a1.x; vU = position.xy; vK = vec2(st,k); vC = a2;
        gl_Position = projectionMatrix*viewMatrix*vec4(a0.x+position.x*s, a0.y, a0.z-position.y*s, 1.); gl_Position.z -= .004*gl_Position.w; }`,
      fragmentShader: `uniform sampler2D uN; varying vec2 vU; varying vec4 vC; varying vec2 vK;
      void main(){ float d = length(vU); if(d>1.) discard; float a=0., add=1.;
        if(abs(vK.x-0.)<.5){ a = smoothstep(.68,.97,d)*smoothstep(1.,.97,d)*(1.-vK.y)*1.3 + smoothstep(1.,.2,d)*.12*(1.-vK.y); }
        else if(abs(vK.x-1.)<.5){ float e = smoothstep(.93,.96,d); a = e*.95 + step(d,vK.y)*.34 + smoothstep(vK.y-.05,vK.y,d)*step(d,vK.y)*.5; }
        else if(abs(vK.x-2.)<.5){ float n = texture2D(uN,vU*.3+vC.r).r; a = smoothstep(1.,.25,d+n*.5-.2)*(1.-vK.y)*.6; add = 0.; }
        a *= vC.a; gl_FragColor = vec4(vC.rgb*a, a*(1.-add));${TAIL}}`,
    });
    const bm = new THREE.ShaderMaterial({
      ...premul, uniforms: time,
      vertexShader: `attribute vec4 a0,a1,a2,a3; uniform float uT; varying vec2 vU; varying vec4 vC;
      void main(){ float t = uT-a0.w, k = t/max(a1.w,.001); if(k<0.||k>=1.||a0.w<-9.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec4 A = viewMatrix*vec4(a0.xyz,1.), B = viewMatrix*vec4(a1.xyz,1.); vec2 d = B.xy-A.xy; float L = max(length(d),.001); d/=L; vec2 n = vec2(-d.y,d.x);
        float w = a2.x*(1.-k*.6); vec4 m = mix(A,B,position.y*.5+.5); m.xy += n*position.x*w + d*position.y*w*.5; vU = position.xy; vC = vec4(a3.rgb, a3.w*(1.-k)); gl_Position = projectionMatrix*m; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; void main(){ float x = 1.-abs(vU.x); float a = x*x*x*vC.a; float core = smoothstep(.72,1.,x); gl_FragColor = vec4((vC.rgb + core*1.6)*a, 0.);${TAIL}}`,
    });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, o: number) => { const e = new THREE.Mesh(g, m); e.frustumCulled = false; e.renderOrder = o; scene.add(e); };
    add(this.d.geo, dm, 5); add(this.p.geo, pm, 9); add(this.b.geo, bm, 10);

    const bg = new THREE.PlaneGeometry(1, 1); this.barA = new THREE.InstancedBufferAttribute(new Float32Array(120 * 4), 4); this.barA.setUsage(THREE.DynamicDrawUsage); bg.setAttribute('bar', this.barA);
    this.barMesh = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'attribute vec4 bar; varying vec2 vU; varying vec4 vB; void main(){ vU = uv; vB = bar; vec4 m = viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); m.xy += position.xy*vec2(bar.y, bar.y*.13+.1); gl_Position = projectionMatrix*m; }',
      fragmentShader: `varying vec2 vU; varying vec4 vB; void main(){ vec2 e = min(vU,1.-vU)*vec2(vB.y/.23,1.); float b = step(.16,min(e.x,e.y)); vec3 f = vB.z>.5? vec3(1.,.13,.4) : mix(vec3(1.,.25,.1),vec3(.62,.9,.3),smoothstep(.2,.7,vB.x)); vec3 col = mix(vec3(.05,.02,.08), vU.x<vB.x? f : vec3(.2,.12,.26), b); gl_FragColor = vec4(col,.92);${TAIL}}`,
    }), 120); this.barMesh.frustumCulled = false; this.barMesh.renderOrder = 12; scene.add(this.barMesh);
  }
  part(o: P) {
    const p = this.p, i = p.next(), e = o.e ?? 1;
    p.set(0, i, o.x, o.y, o.z, U.time.value); p.set(1, i, o.vx ?? 0, o.vy ?? 0, o.vz ?? 0, o.life ?? 0.6); p.set(2, i, o.s0 ?? 0.3, o.s1 ?? 0.1, o.g ?? 0, o.drag ?? 1);
    c.set(o.c0 ?? 0xffffff); p.set(3, i, c.r * e, c.g * e, c.b * e, o.a ?? 1); c.set(o.c1 ?? o.c0 ?? 0xffffff); p.set(4, i, c.r * e, c.g * e, c.b * e, (o.k ?? 0) + 0.1);
  }
  /** n particles thrown outward from a point. */
  burst(n: number, o: P, sp: number, up = 0.5, spread = 0.2) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random(), s = sp * (0.35 + Math.random() * 0.65), h = Math.cos(u * 1.4); this.part({ ...o, x: o.x + (Math.random() - 0.5) * spread, z: o.z + (Math.random() - 0.5) * spread, vx: Math.cos(a) * s * h + (o.vx ?? 0), vz: Math.sin(a) * s * h + (o.vz ?? 0), vy: (o.vy ?? 0) + s * up * (0.4 + Math.random()), life: (o.life ?? 0.6) * (0.6 + Math.random() * 0.7) }); }
  }
  /** style 0 shockwave, 1 filling warning, 2 scorch */
  decal(x: number, z: number, r: number, life: number, color: number, style: 0 | 1 | 2, a = 1, y = 0.06) { const i = this.d.next(); this.d.set(0, i, x, y, z, U.time.value); this.d.set(1, i, r, life, style, 0); c.set(color); this.d.set(2, i, c.r * (style === 2 ? 1 : 1.8), c.g * (style === 2 ? 1 : 1.8), c.b * (style === 2 ? 1 : 1.8), a); }
  beam(x: number, y: number, z: number, X: number, Y: number, Z: number, w: number, life: number, color: number, e = 1.6) { const i = this.b.next(); this.b.set(0, i, x, y, z, U.time.value); this.b.set(1, i, X, Y, Z, life); this.b.set(2, i, w, 0, 0, 0); c.set(color); this.b.set(3, i, c.r * e, c.g * e, c.b * e, 1); }
  bolt(p: number[], color: number, w = 0.2, life = 0.2) {
    for (let i = 0; i + 5 < p.length; i += 3) {
      const [ax, ay, az, bx, by, bz] = p.slice(i, i + 6), L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(2, Math.min(7, Math.round(L / 1.1))); let x = ax, y = ay, z = az;
      for (let j = 1; j <= n; j++) { const t = j / n, k = j === n ? 0 : 0.42; const X = ax + (bx - ax) * t + (Math.random() - 0.5) * k * 2, Y = ay + (by - ay) * t + (Math.random() - 0.5) * k * 2, Z = az + (bz - az) * t + (Math.random() - 0.5) * k * 2; this.beam(x, y, z, X, Y, Z, w, life * (0.7 + Math.random() * 0.6), color); x = X; y = Y; z = Z; }
    }
  }
  private m = new THREE.Matrix4();
  bar(x: number, y: number, z: number, f: number, w: number, foe: boolean) { if (this.barN >= 120) return; this.m.setPosition(x, y, z); this.barMesh.setMatrixAt(this.barN, this.m); const a = this.barA.array as Float32Array, i = this.barN * 4; a[i] = f; a[i + 1] = w; a[i + 2] = foe ? 1 : 0; this.barN++; }
  flush() { this.p.flush(); this.d.flush(); this.b.flush(); this.barMesh.count = this.barN; this.barMesh.visible = this.barN > 0; this.barMesh.instanceMatrix.needsUpdate = true; this.barA.needsUpdate = true; this.barN = 0; }
}

/** Renderer, camera, time of day, the gloom sea, sky and post-processing. */
import * as THREE from 'three';
import { BIOMES, mood } from './biome.ts';
import type { Biome, Mood } from './biome.ts';
export type { Mood } from './biome.ts';

/** Uniforms every material shares. */
export const U = {
  time: { value: 0 }, night: { value: 0 }, rim: { value: new THREE.Color(0xff5fae) },
};
const C = (h: number) => new THREE.Color(h);

const now: Mood = mood(0, 0, 0, 0, 1, [0, 1, 0], 0, 0, 1, 0, 0, 0, 0, 1);
const mixMood = (o: Mood, a: Mood, b: Mood, t: number) => {
  for (const k of ['top', 'mid', 'hor', 'sun', 'hs', 'hg', 'ga', 'gb', 'gg'] as const) o[k].copy(a[k]).lerp(b[k], t);
  o.sunI = a.sunI + (b.sunI - a.sunI) * t; o.hI = a.hI + (b.hI - a.hI) * t; o.night = a.night + (b.night - a.night) * t; o.exp = a.exp + (b.exp - a.exp) * t;
  o.dir.copy(a.dir).lerp(b.dir, t).normalize();
};

function noiseTexture() {
  const n = 128, d = new Uint8Array(n * n * 4), g: number[][] = [];
  const layer = (cells: number, seed: number) => {
    const v = Array.from({ length: cells * cells }, (_, i) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); });
    return (x: number, y: number) => {
      const fx = x / n * cells, fy = y / n * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), sm = (t: number) => t * t * (3 - 2 * t), u = sm(fx - x0), w = sm(fy - y0);
      const at = (a: number, b: number) => v[(b % cells) * cells + (a % cells)];
      return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - w) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * w;
    };
  };
  const a = [layer(4, 1), layer(8, 2), layer(16, 3), layer(32, 4)], b = [layer(6, 5), layer(12, 6), layer(24, 7), layer(48, 8)];
  void g;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    d[i] = 255 * (a[0](x, y) * 0.5 + a[1](x, y) * 0.27 + a[2](x, y) * 0.15 + a[3](x, y) * 0.08);
    d[i + 1] = 255 * (b[0](x, y) * 0.5 + b[1](x, y) * 0.27 + b[2](x, y) * 0.15 + b[3](x, y) * 0.08);
    d[i + 2] = 255 * a[3](x, y); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
export const NOISE = noiseTexture();

const FSQ = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export type Quality = 0 | 1 | 2;

export class Stage {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(36, 1, 1, 400);
  sun = new THREE.DirectionalLight(0xffffff, 1); hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  fireLight = new THREE.PointLight(0xff8a3a, 0, 16, 1.6); keepLight = new THREE.PointLight(0xffb060, 0, 13, 1.7);
  bio: Biome = BIOMES[1]; private keys: Mood[] = [];
  tod = 0; todTarget = 0; siege = 0; siegeTarget = 0;
  quality: Quality = 2; auto = true; w = 1; h = 1;
  shake = 0; shakeScale = 1; flashScale = 1; flash = new THREE.Vector4(1, 1, 1, 0); shock = new THREE.Vector4(0.5, 0.5, 0, 0);
  // camera rig
  look = new THREE.Vector3(); yaw = 0; pitch = 0.9; dist = 40; goal = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0.9, dist: 40, rate: 4 };
  private rt?: THREE.WebGLRenderTarget; private b1?: THREE.WebGLRenderTarget; private b2?: THREE.WebGLRenderTarget; private b3?: THREE.WebGLRenderTarget; private b4?: THREE.WebGLRenderTarget;
  private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh;
  private mBright: THREE.ShaderMaterial; private mBlur: THREE.ShaderMaterial; private mOut: THREE.ShaderMaterial;
  private mask: HTMLCanvasElement; private maskTex: THREE.CanvasTexture; private gloom: THREE.ShaderMaterial; private sky: THREE.ShaderMaterial; private stars!: THREE.Points;
  private ft: number[] = []; private grace = 3; private shT = 0;
  onQuality: (q: Quality) => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.info.autoReset = false;
    const s = this.scene;
    s.fog = new THREE.Fog(0xffffff, 70, 190);
    this.sun.castShadow = true; const sh = this.sun.shadow; sh.mapSize.set(2048, 2048); sh.camera.near = 5; sh.camera.far = 110; sh.bias = -0.0008; sh.normalBias = 0.05; sh.radius = 2.5; sh.intensity = 0.85;
    s.add(this.sun, this.sun.target, this.hemi, this.fireLight, this.keepLight); this.keepLight.position.set(0, 3.2, 1.9);

    this.mask = document.createElement('canvas'); this.mask.width = this.mask.height = 256;
    this.maskTex = new THREE.CanvasTexture(this.mask);
    this.gloom = new THREE.ShaderMaterial({
      uniforms: { uT: U.time, uN: { value: NOISE }, uM: { value: this.maskTex }, uA: { value: now.ga }, uB: { value: now.gb }, uG: { value: now.gg }, uH: { value: now.hor }, uNight: U.night, uD: { value: new THREE.Vector4(0, 0, 0, 0) }, uK: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT,uNight,uK; uniform sampler2D uN,uM; uniform vec3 uA,uB,uG,uH; uniform vec4 uD; varying vec3 vP;
      void main(){
        vec2 p = vP.xz; float d = length(p - vec2(0.,-8.));
        vec2 w = texture2D(uN, p*.011 + uT*.004).rg - .5;
        float a = texture2D(uN, p*.018 + w*.35 + vec2(uT*.007, uT*.003)).r;
        float b = texture2D(uN, p*.047 - w*.5 - vec2(uT*.010, -uT*.006)).g;
        float n = a*.65 + b*.42;
        float land = texture2D(uM, vec2(p.x, -p.y-14.)/128. + .5).r;
        float shore = smoothstep(.06,.5,land);
        float hi = smoothstep(.38,.78, n);
        vec3 c = mix(uA, uB, hi);
        float rim = smoothstep(.55,.62,n)*(1.-smoothstep(.62,.72,n));
        c += uG * rim * mix(.10,.3,uNight);
        c += uG * shore * (.10 + .55*smoothstep(.45,.75,n + shore*.12)) * mix(.55,.8,uNight);
        c = mix(c, c*vec3(.72,.7,.86), (1.-uNight)*smoothstep(.2,.9,land)*.5);
        if(uK>.5 && uK<1.5){ // open water: shallows, rolling foam, glitter
          float sh = smoothstep(.0,.62,land); c = mix(uA, uB, clamp(sh*.95 + (n-.5)*.34 + .08, 0., 1.));
          float wv = texture2D(uN, p*.09 + vec2(uT*.018,-uT*.011) + w*.4).g; float wl = smoothstep(.60,.66,wv)*(1.-smoothstep(.66,.76,wv)); c += uG*wl*mix(.16,.12,uNight);
          float fo = sin(land*17. - uT*1.1 + n*9.); c = mix(c, uG*mix(1.,.55,uNight), smoothstep(.72,1.,fo)*smoothstep(.10,.2,land)*smoothstep(.72,.4,land)*.75);
          float gl = texture2D(uN, p*.21 + vec2(uT*.03,uT*.02)).b * texture2D(uN, p*.17 - vec2(uT*.025,0.)).b; c += uG*smoothstep(.47,.62,gl)*mix(.6,.35,uNight);
        } else if(uK>1.5 && uK<2.5){ // mist full of drifting lights
          float sp = texture2D(uN, p*.31 + vec2(uT*.006,uT*.01)).b * texture2D(uN, p*.23 - vec2(uT*.008,0.)).b; c += uG*smoothstep(.52,.66,sp)*mix(.5,1.5,uNight);
        } else if(uK>2.5){ // dunes, and fire in the cracks
          float du = sin(p.y*1.15 + p.x*.22 + a*13.)*.5+.5; c = mix(uA, uB, du*.55 + hi*.35); c *= 1. - .45*smoothstep(.15,.8,land);
          float q = texture2D(uN, p*.02 + 3.7).r + (texture2D(uN,p*.07).g-.5)*.22; float cr = 1.-smoothstep(.0,.022,abs(q-.52)); c = mix(c, uG*mix(1.1,2.4,uNight)*(.75+.25*sin(uT*.9+p.x*.4)), cr*(1.-smoothstep(.2,.6,land)));
          c += uG*exp(-abs(q-.52)*32.)*.22*mix(.5,1.6,uNight);
        }
        float dl = exp(-dot(p-uD.xy,p-uD.xy)*.05)*uD.z; c += vec3(1.,.4,.12)*dl*(.08+hi*.5);
        c = mix(c, uH, smoothstep(55.,150.,d));
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), this.gloom); sea.rotation.x = -Math.PI / 2; sea.position.y = -1.35; s.add(sea);

    this.sky = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { uT: U.time, uN: { value: NOISE }, uTop: { value: now.top }, uMid: { value: now.mid }, uHor: { value: now.hor }, uSun: { value: now.sun }, uDir: { value: now.dir }, uNight: U.night, uG: { value: now.gg }, uP: { value: new THREE.Vector4() }, uPc: { value: new THREE.Color() }, uRg: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
      fragmentShader: `uniform vec3 uTop,uMid,uHor,uSun,uDir,uG,uPc; uniform vec4 uP; uniform float uNight,uT,uRg; uniform sampler2D uN; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y,0.);
        vec3 c = mix(uHor,uMid,smoothstep(0.,.22,h)); c = mix(c,uTop,smoothstep(.16,.75,h));
        vec3 sd = normalize(vec3(uDir.x, uDir.y*.32, -abs(uDir.z)-.5)); float s = max(dot(d,sd),0.);
        c += uSun*(pow(s,900.)*3. + pow(s,60.)*.30 + pow(s,6.)*.16);
        float band = texture2D(uN, vec2(atan(d.x,-d.z)*.55 + uT*.004, d.y*.5)).r; float cu = smoothstep(.02,.1,h)*smoothstep(.75,.2,h);
        float au = smoothstep(.45,.8, texture2D(uN, vec2(atan(d.x,-d.z)*.9 + sin(h*9.+uT*.12)*.03 + uT*.008, .3)).g) * smoothstep(.08,.24,h)*smoothstep(.7,.25,h);
        c += (vec3(.10,.75,.62)*.55 + uG*.35) * au * uNight * .7;
        c = mix(c, uHor*1.05, smoothstep(.52,.78,band)*cu*(1.-uNight)*.75);
        if(uP.w>0.){ vec3 pd = normalize(uP.xyz); vec3 rx = normalize(cross(pd,vec3(0.,1.,0.))); vec3 uy = cross(rx,pd); vec2 q = vec2(dot(d,rx),dot(d,uy))/uP.w; float L = length(q); float f = step(0.,dot(d,pd));
          float disc = smoothstep(1.,.97,L)*f; float lit = smoothstep(-.7,.9,dot(normalize(vec3(q,sqrt(max(0.,1.-L*L)))),normalize(vec3(-.7,.5,.5)))); float bd = .8+.35*texture2D(uN, vec2(q.x*.08+.2, q.y*.55 + q.x*.06)).r;
          c = mix(c, mix(uMid*.75,uPc*bd,lit*.9+.05), disc*.92); c += uPc*exp(-max(L-1.,0.)*5.)*.10*f*step(1.,L);
          vec2 r = mat2(.94,.34,-.34,.94)*q; r.y *= 3.6; float R = length(r); float rg = smoothstep(1.38,1.44,R)*smoothstep(2.15,2.08,R)*(.45+.55*texture2D(uN,vec2(R*1.7,.3)).r); float hide = disc*step(0.,r.y); c = mix(c, uPc*1.1, rg*f*uRg*(1.-hide)*.8); }
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 14), this.sky); dome.frustumCulled = false; dome.renderOrder = -10; s.add(dome);
    const sp: number[] = []; for (let i = 0; i < 500; i++) { const a = i * 2.39996, y = 0.06 + ((i * 0.618) % 1) * 0.94, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 190, y * 190, Math.sin(a) * r * 190); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.night, uT: U.time, uP: { value: 1 } }, vertexShader: 'uniform float uT,uP; varying float vA; void main(){ float k = fract(sin(dot(position.xz,vec2(12.9,78.2)))*43758.5); vA = .45+.55*sin(uT*(.6+k*2.)+k*40.); vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; gl_PointSize = uP*(1.2+k*2.4); }', fragmentShader: 'uniform float uNight; varying float vA; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(.85,.92,1.)*vA*uNight*smoothstep(.5,.1,d),1.); }' }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; s.add(this.stars);

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs.add(this.quad);
    const sm = (f: string, u: any) => new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.mBright = sm('uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = (texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px).rgb)*.25; float l = max(c.r,max(c.g,c.b)); c *= smoothstep(.95,2.1,l); gl_FragColor = vec4(min(c,vec3(9.)),1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mBlur = sm('uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c = texture2D(t,vUv).rgb*.227; c += (texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316; c += (texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703; gl_FragColor = vec4(c,1.); }', { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.mOut = sm(`uniform sampler2D t,b1,b2; uniform vec4 fl,sh; uniform float ex,as,ni; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 uv = vUv; vec2 q = (uv-sh.xy)*vec2(as,1.); float L = length(q);
        if(sh.w>0.){ float k = L-sh.z; uv -= (q/max(L,.001))/vec2(as,1.)*exp(-k*k*260.)*sh.w; }
        vec3 c = texture2D(t,uv).rgb; vec3 g = texture2D(b1,uv).rgb*.55 + texture2D(b2,uv).rgb*.75; c += g;
        float v = length((vUv-.5)*vec2(.9,1.)); c *= 1.-smoothstep(.42,.95,v)*mix(.32,.62,ni);
        c = aces(c*ex*.82); float l = dot(c,vec3(.3,.59,.11)); c = mix(vec3(l),c,.96); c = mix(c, c*vec3(.94,.98,1.1)+vec3(.0,.0,.012), ni*.5);
        c = mix(c, fl.rgb, fl.a);
        c = mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308,c)); gl_FragColor = vec4(c,1.); }`,
      { t: { value: null }, b1: { value: null }, b2: { value: null }, fl: { value: this.flash }, sh: { value: this.shock }, ex: { value: 1 }, as: { value: 1 }, ni: U.night });
    this.setBiome(BIOMES[1]); this.setQuality(2); this.applyMood(0);
  }

  /** Light, sky and sea of a world. */
  setBiome(b: Biome) {
    this.bio = b; this.keys = [b.day, b.dusk, b.night, b.dawn, b.day]; this.gloom.uniforms.uK.value = b.sea;
    const u = this.sky.uniforms; u.uP.value.set(...b.planet); (u.uPc.value as THREE.Color).set(b.planetC); u.uRg.value = b.ring;
  }
  setQuality(q: Quality) {
    this.quality = q;
    const px = [1, 1.5, 2][q], sz = [1024, 1024, 2048][q];
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, px));
    if (this.sun.shadow.mapSize.x !== sz) { this.sun.shadow.mapSize.set(sz, sz); this.sun.shadow.map?.dispose(); (this.sun.shadow as any).map = null; }
    this.r.toneMapping = q === 0 ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.ft = []; this.grace = 1.5;
    this.resize(); this.onQuality(q);
  }
  resize() {
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.r.setSize(this.w, this.h, false);
    this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix();
    const p = this.r.getPixelRatio(), W = Math.max(2, Math.floor(this.w * p)), H = Math.max(2, Math.floor(this.h * p));
    for (const t of [this.rt, this.b1, this.b2, this.b3, this.b4]) t?.dispose();
    (this.stars.material as THREE.ShaderMaterial).uniforms.uP.value = p;
    if (this.quality === 0) { this.rt = undefined; return; }
    const o = { type: THREE.HalfFloatType, depthBuffer: false }, mk = (d: number) => new THREE.WebGLRenderTarget(Math.max(2, W / d | 0), Math.max(2, H / d | 0), o);
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.quality === 2 ? 4 : 2 });
    this.b1 = mk(4); this.b2 = mk(4); this.b3 = mk(10); this.b4 = mk(10);
  }

  /** Paint the land silhouette the gloom shader lights its shore from. */
  setLand(pts: { x: number; z: number }[]) {
    const c = this.mask.getContext('2d')!; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'lighter';
    for (const p of pts) { const x = 128 + p.x * 2, y = 128 + (p.z + 14) * 2, g = c.createRadialGradient(x, y, 1, x, y, 9.5); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.45, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - 10, y - 10, 20, 20); }
    this.maskTex.needsUpdate = true;
  }
  addShake(a: number) { this.shake = Math.min(1, this.shake + a); }
  addFlash(c: number, a: number) { const k = C(c); this.flash.set(k.r, k.g, k.b, Math.max(this.flash.w, a * this.flashScale)); }
  shockAt(p: THREE.Vector3, amp = 0.05) { const v = p.clone().project(this.cam); this.shock.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, 0, amp * this.flashScale); this.shT = 0.0001; }

  private applyMood(dt: number) {
    if (this.tod < this.todTarget) this.tod = Math.min(this.todTarget, this.tod + dt * 0.62); else if (this.tod > this.todTarget) this.tod = Math.max(this.todTarget, this.tod - dt * 0.9);
    if (this.tod >= 4 && this.todTarget >= 4) { this.tod -= 4; this.todTarget -= 4; }
    this.siege += (this.siegeTarget - this.siege) * Math.min(1, dt * 0.9);
    const i = Math.min(3, Math.floor(this.tod)), f = this.tod - i;
    mixMood(now, this.keys[i], this.keys[i + 1], f * f * (3 - 2 * f));
    if (this.siege > 0.01) mixMood(now, { ...now, dir: now.dir.clone() }, this.bio.siege, this.siege);
    U.night.value = now.night;
    this.sun.color.copy(now.sun); this.sun.intensity = now.sunI; this.hemi.color.copy(now.hs); this.hemi.groundColor.copy(now.hg); this.hemi.intensity = now.hI;
    this.keepLight.intensity = now.night * 13;
    (this.scene.fog as THREE.Fog).color.copy(now.hor);
    this.mOut && (this.mOut.uniforms.ex.value = now.exp); this.r.toneMappingExposure = now.exp * 1.25;
  }
  /** Dusk back to noon, when a run starts from the title: the sun simply climbs again. */
  rewind() { this.tod %= 4; if (this.tod > 1.6) this.goto(4); else this.todTarget = 0; }
  /** 0 day, 1 dusk, 2 night, 3 dawn. Time runs forward. */
  /** Cuts straight to where the camera is heading. */
  cut() { const g = this.goal; this.look.set(g.x, g.y, g.z); this.yaw = g.yaw; this.pitch = g.pitch; this.dist = g.dist; }
  goto(t: number, snap = false) { let g = Math.floor(this.tod / 4) * 4 + t; while (g < this.tod - 0.01) g += 4; this.todTarget = g; if (snap) this.tod = g; }
  get mood() { return now; }

  project(x: number, y: number, z: number) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h, behind: v.z > 1 }; }
  ground(px: number, py: number, y = 0): { x: number; z: number } | null {
    const v = new THREE.Vector3(px / this.w * 2 - 1, 1 - py / this.h * 2, 0.5).unproject(this.cam).sub(this.cam.position);
    if (v.y > -0.01) return null; const t = (y - this.cam.position.y) / v.y; return { x: this.cam.position.x + v.x * t, z: this.cam.position.z + v.z * t };
  }
  /** Camera distance that fits w × h world units of ground on screen. */
  fit(w: number, h: number) { const t = Math.tan(this.cam.fov * Math.PI / 360) * 2; return Math.max(w / (t * this.cam.aspect), h / t); }

  update(dt: number, real: number) {
    U.time.value += dt; this.applyMood(real);
    const g = this.goal, k = 1 - Math.exp(-g.rate * real);
    this.look.x += (g.x - this.look.x) * k; this.look.z += (g.z - this.look.z) * k; this.look.y += (g.y - this.look.y) * k;
    this.yaw += (g.yaw - this.yaw) * k; this.pitch += (g.pitch - this.pitch) * k; this.dist += (g.dist - this.dist) * k;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), c = this.cam;
    c.position.set(this.look.x + Math.sin(this.yaw) * cp * this.dist, this.look.y + sp * this.dist, this.look.z + Math.cos(this.yaw) * cp * this.dist);
    c.lookAt(this.look); const F = this.scene.fog as THREE.Fog; F.near = Math.max(70, this.dist * 1.35); F.far = F.near + 120; // seen from far off, the castle itself stays clear
    this.shake = Math.max(0, this.shake - real * 1.5);
    const s = this.shake * this.shake * this.shakeScale; if (s > 0.0005) { const t = performance.now() / 1000 * 31; c.translateX(Math.sin(t * 1.7) * s * 0.9); c.translateY(Math.sin(t * 2.3) * s * 0.7); c.rotateZ(Math.sin(t * 1.1) * s * 0.03); }
    c.updateMatrixWorld();
    this.flash.w = Math.max(0, this.flash.w - real * 2.4);
    if (this.shT > 0) { this.shT += real; this.shock.z = this.shT * 1.5; this.shock.w *= Math.exp(-real * 3.4); if (this.shT > 1) { this.shT = 0; this.shock.w = 0; } }
    // shadow box follows the view, snapped to texels so edges do not crawl
    const R = Math.min(46, this.dist * 0.62 * Math.max(0.55, Math.min(1.15, this.cam.aspect * 1.1)) + 4), sc = this.sun.shadow.camera;
    if (Math.abs(sc.right - R) > 1) { sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.updateProjectionMatrix(); }
    const st = 2 * R / this.sun.shadow.mapSize.x * 8, lx = Math.round(this.look.x / st) * st, lz = Math.round(this.look.z / st) * st;
    this.sun.target.position.set(lx, 0, lz); this.sun.position.set(lx + now.dir.x * 55, now.dir.y * 55, lz + now.dir.z * 55);
  }
  setFire(x: number, z: number, i: number) { this.gloom.uniforms.uD.value.set(x, z, i, 0); }

  render() {
    this.r.info.reset();
    if (!this.rt) { this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); return; }
    const r = this.r, q = this.quad, run = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { q.material = m; r.setRenderTarget(to); r.render(this.qs, this.qc); };
    r.setRenderTarget(this.rt); r.render(this.scene, this.cam);
    const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const { b1, b2, b3, b4 } = this as any;
    this.mBright.uniforms.t.value = this.rt.texture; this.mBright.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); run(this.mBright, b1);
    const blur = (a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, x: number, y: number) => { this.mBlur.uniforms.t.value = a.texture; this.mBlur.uniforms.d.value.set(x / a.width, y / a.height); run(this.mBlur, b); };
    blur(b1, b2, 1, 0); blur(b2, b1, 0, 1); blur(b1, b3, 1.5, 0); blur(b3, b4, 0, 1.4); blur(b4, b3, 1.4, 0); blur(b3, b4, 0, 2.4);
    const o = this.mOut.uniforms; o.t.value = this.rt.texture; o.b1.value = b1.texture; o.b2.value = b4.texture; o.as.value = this.w / this.h; run(this.mOut, null);
    r.shadowMap.autoUpdate = au;
  }
  /** Step quality down if the device cannot hold the frame rate. Never steps back up mid-session. */
  watch(real: number) {
    if (!this.auto || this.quality === 0 || document.hidden) return;
    if (this.grace > 0) { this.grace -= real; return; }
    if (real > 1) return;
    this.ft.push(real); if (this.ft.length < 90) return;
    const s = this.ft.slice().sort((a, b) => a - b)[60]; this.ft = [];
    if (s > 1 / 42) this.setQuality((this.quality - 1) as Quality);
  }
}

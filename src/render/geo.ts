/** Procedural low-poly kit: small coloured shapes merged into one buffer per model. */
import * as THREE from 'three';

export type RGB = [number, number, number];
const cache = new Map<number, RGB>();
export function col(hex: number): RGB {
  let c = cache.get(hex);
  if (!c) { const k = new THREE.Color(hex); c = [k.r, k.g, k.b]; cache.set(hex, c); }
  return c;
}
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3();

interface Opt { p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] | number; glow?: number; swing?: number; hip?: number; jitter?: number; top?: number }

/** Collects triangles. `glow` lights up at night, `swing` animates legs in the vertex shader. */
export class Kit {
  pos: number[] = []; col: number[] = []; glow: number[] = []; swing: number[] = [];
  private seed = 1;
  private rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  add(g: THREE.BufferGeometry, color: number, o: Opt = {}) {
    const n = g.index ? g.toNonIndexed() : g, a = n.attributes.position as THREE.BufferAttribute;
    const s = o.s ?? 1;
    m4.compose(v.set(...(o.p ?? [0, 0, 0])), q.setFromEuler(e.set(...(o.r ?? [0, 0, 0]))), typeof s === 'number' ? one.set(s, s, s) : one.set(...s));
    const c = col(color), top = o.top !== undefined ? col(o.top) : null, j = o.jitter ?? 0.06;
    let lo = Infinity, hi = -Infinity;
    if (top) for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (y < lo) lo = y; if (y > hi) hi = y; }
    for (let i = 0; i < a.count; i += 3) {
      const k = 1 + (this.rnd() - 0.5) * j * 2;
      for (let t = 0; t < 3; t++) {
        v.fromBufferAttribute(a, i + t);
        const f = top ? (v.y - lo) / (hi - lo) : 0;
        v.applyMatrix4(m4);
        this.pos.push(v.x, v.y, v.z);
        for (let h = 0; h < 3; h++) this.col.push((top ? c[h] + (top[h] - c[h]) * f : c[h]) * k);
        this.glow.push(o.glow ?? 0);
        this.swing.push(o.swing ?? 0, o.hip ?? 0);
      }
    }
    if (n !== g) n.dispose(); g.dispose();
    return this;
  }
  box(w: number, h: number, d: number, c: number, o: Opt = {}) { const p = o.p ?? [0, 0, 0]; return this.add(new THREE.BoxGeometry(w, h, d), c, { ...o, p: [p[0], p[1] + h / 2, p[2]] }); }
  /** Tapered cylinder standing on its base. */
  cyl(rt: number, rb: number, h: number, n: number, c: number, o: Opt = {}) { const p = o.p ?? [0, 0, 0]; return this.add(new THREE.CylinderGeometry(rt, rb, h, n), c, { ...o, p: [p[0], p[1] + h / 2, p[2]] }); }
  cone(r: number, h: number, n: number, c: number, o: Opt = {}) { const p = o.p ?? [0, 0, 0]; return this.add(new THREE.ConeGeometry(r, h, n), c, { ...o, p: [p[0], p[1] + h / 2, p[2]] }); }
  ball(r: number, c: number, o: Opt = {}, d = 0) { return this.add(new THREE.IcosahedronGeometry(r, d), c, o); }
  gem(r: number, c: number, o: Opt = {}) { return this.add(new THREE.OctahedronGeometry(r), c, o); }
  ring(r: number, t: number, n: number, c: number, o: Opt = {}) { return this.add(new THREE.TorusGeometry(r, t, 4, n), c, { ...o, r: o.r ?? [Math.PI / 2, 0, 0] }); }
  tri(a: RGB, b: RGB, c: RGB, color: number, o: Opt = {}) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
    return this.add(g, color, o);
  }
  /** Ring of battlements. */
  merlons(r: number, y: number, n: number, w: number, h: number, c: number, x = 0, z = 0) {
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; this.box(w, h, w * 0.7, c, { p: [x + Math.sin(a) * r, y, z + Math.cos(a) * r], r: [0, a, 0] }); }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.setAttribute('swing', new THREE.Float32BufferAttribute(this.swing, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

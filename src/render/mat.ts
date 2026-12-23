import * as THREE from 'three';
import { U } from './stage.ts';

/**
 * The one lit material. Vertex colours, windows that glow at night, leg swing,
 * and per-instance hit flash / burn / frost from the `fx` attribute (flash, burn, cold, phase).
 */
export function litMat(o: { rim?: number; rimColor?: THREE.Color; instanced?: boolean; flat?: boolean; double?: boolean; fade?: boolean } = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !!o.flat, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  if (o.fade) { m.transparent = true; m.depthWrite = false; }
  const inst = o.instanced !== false;
  m.defines = { ...(inst ? { FX: 1 } : {}) };
  m.onBeforeCompile = s => {
    s.uniforms.uNight = U.night; s.uniforms.uT = U.time; s.uniforms.uRimC = { value: o.rimColor ?? U.rim.value }; s.uniforms.uRim = { value: o.rim ?? 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float glow; varying float vGlow; varying vec3 vVN; varying vec3 vVP;
      #ifdef FX
      attribute vec2 swing; attribute vec4 fx; varying vec4 vFx;
      #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vGlow = glow;
      #ifdef FX
      vFx = fx;
      if (swing.x != 0.) {
        if (swing.y < 0.) { float a = sin(fx.w*2.4)*.75*sign(swing.x); float c=cos(a), s=sin(a); transformed.xy = vec2(c*transformed.x - s*transformed.y, s*transformed.x + c*transformed.y); }
        else { float a = sin(fx.w)*swing.x; float c=cos(a), s=sin(a); transformed.y -= swing.y; transformed.yz = vec2(c*transformed.y - s*transformed.z, s*transformed.y + c*transformed.z); transformed.y += swing.y; }
      }
      #endif`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vVP = -mvPosition.xyz; vVN = transformedNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uNight,uT,uRim; uniform vec3 uRimC; varying float vGlow; varying vec3 vVN; varying vec3 vVP;
      #ifdef FX
      varying vec4 vFx;
      #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vGlow * mix(.35, 2.3, uNight);
      if (uRim > 0.) { float f = 1. - max(dot(normalize(vVN), normalize(vVP)), 0.); totalEmissiveRadiance += uRimC * f*f*f * uRim; }
      #ifdef FX
      if (vFx.y > 0.) totalEmissiveRadiance += vec3(1.5,.42,.06) * vFx.y * (.55+.45*sin(uT*17.+vFx.w*3.));
      if (vFx.z > 0.) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.9,1.), vFx.z*.75); totalEmissiveRadiance += vec3(.12,.42,.62)*vFx.z; }
      if (vFx.x > 0.) totalEmissiveRadiance += diffuseColor.rgb * vFx.x * 4. + vec3(2.,1.6,1.2) * vFx.x * vFx.x;
      #endif`);
  };
  m.customProgramCacheKey = () => 'lit' + (inst ? 1 : 0) + (o.rim ? 1 : 0);
  return m;
}

const D = new THREE.Object3D();
/** An instanced mesh that is refilled each frame: begin(), put()…, end(). */
export class Batch {
  mesh: THREE.InstancedMesh; n = 0; private fx: THREE.InstancedBufferAttribute; private cap: number;
  constructor(scene: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, shadow = true) {
    this.cap = cap; this.fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.fx.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('fx', this.fx);
    this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.count = 0; scene.add(this.mesh);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
  begin() { this.n = 0; }
  put(x: number, y: number, z: number, ry: number, sx = 1, sy = sx, sz = sx, flash = 0, burn = 0, cold = 0, phase = 0, rx = 0, rz = 0) {
    if (this.n >= this.cap) return;
    D.position.set(x, y, z); D.rotation.set(rx, ry, rz, 'YXZ'); D.scale.set(sx, sy, sz); D.updateMatrix();
    this.mesh.setMatrixAt(this.n, D.matrix); const i = this.n * 4, a = this.fx.array as Float32Array; a[i] = flash; a[i + 1] = burn; a[i + 2] = cold; a[i + 3] = phase; this.n++;
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (!this.n) return;
    const m = this.mesh.instanceMatrix; m.clearUpdateRanges(); m.addUpdateRange(0, this.n * 16); m.needsUpdate = true;
    this.fx.clearUpdateRanges(); this.fx.addUpdateRange(0, this.n * 4); this.fx.needsUpdate = true;
  }
}

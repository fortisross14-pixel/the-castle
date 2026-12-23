/** All sound is synthesised: no files, instant load. Buses: music and effects into one gentle limiter. */
type N = AudioNode;
export class Sound {
  ctx: AudioContext | null = null; private out!: GainNode; private mus!: GainNode; private sfx!: GainNode; private rev!: ConvolverNode; private noise!: AudioBuffer;
  musicOn = 0.7; sfxOn = 0.9; private mode: 'day' | 'night' | 'boss' | 'siege' | 'title' | 'none' = 'none'; heat = 0;
  private step = 0; private next = 0; private timer = 0; private last: Record<string, number> = {}; private streak = 0; private streakT = 0;
  private breath?: { g: GainNode; f: BiquadFilterNode }; private pad?: { g: GainNode; o: OscillatorNode[]; f: BiquadFilterNode };

  /** Must be called from a tap. */
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const A = window.AudioContext || (window as any).webkitAudioContext; const c = this.ctx = new A({ latencyHint: 'interactive' });
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.2; lim.connect(c.destination);
      this.out = c.createGain(); this.out.gain.value = 0.9; this.out.connect(lim);
      this.mus = c.createGain(); this.mus.gain.value = this.musicOn * 0.5; this.mus.connect(this.out); this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn * 0.8; this.sfx.connect(this.out);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); }
      this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.5; this.rev.connect(rg); rg.connect(this.out);
      // the breath is one looping roar whose gain follows the flame
      const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6; const g = c.createGain(); g.gain.value = 0; n.connect(f); f.connect(g); g.connect(this.sfx); n.start(); this.breath = { g, f };
      const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 500; const pg = c.createGain(); pg.gain.value = 0; pf.connect(pg); pg.connect(this.mus); pg.connect(this.rev); const o = [0, 1, 2, 3].map(i => { const x = c.createOscillator(); x.type = i % 2 ? 'sawtooth' : 'triangle'; x.detune.value = (i - 1.5) * 7; const xg = c.createGain(); xg.gain.value = i % 2 ? 0.05 : 0.12; x.connect(xg); xg.connect(pf); x.start(); return x; }); this.pad = { g: pg, o, f: pf };
      this.next = c.currentTime + 0.1; this.timer = window.setInterval(() => this.tick(), 90);
    } catch { this.ctx = null; }
  }
  volumes(m: number, s: number) { this.musicOn = m; this.sfxOn = s; if (!this.ctx) return; const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(m * 0.5, t, 0.05); this.sfx.gain.setTargetAtTime(s * 0.8, t, 0.05); }
  pause(p: boolean) { if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); }
  setMode(m: Sound['mode']) { this.mode = m; }

  // ---- building blocks
  private env(t: number, a: number, d: number, v: number, to: N, wet = 0) { const c = this.ctx!, g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.rev); } return g; }
  private tone(type: OscillatorType, f0: number, f1: number, d: number, v: number, o: { t?: number; a?: number; to?: N; wet?: number; lp?: number } = {}) {
    const c = this.ctx!, t = o.t ?? c.currentTime, g = this.env(t, o.a ?? 0.004, d, v, o.to ?? this.sfx, o.wet), s = c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    if (o.lp) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; s.connect(l); l.connect(g); } else s.connect(g); s.start(t); s.stop(t + d + (o.a ?? 0.004) + 0.05);
  }
  private hiss(f0: number, f1: number, q: number, d: number, v: number, o: { t?: number; a?: number; to?: N; wet?: number; type?: BiquadFilterType } = {}) {
    const c = this.ctx!, t = o.t ?? c.currentTime, g = this.env(t, o.a ?? 0.003, d, v, o.to ?? this.sfx, o.wet), s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = o.type ?? 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); s.connect(f); f.connect(g); s.start(t, Math.random()); s.stop(t + d + 0.1);
  }
  private gate(k: string, ms: number) { const n = performance.now(); if (n - (this.last[k] || 0) < ms) return false; this.last[k] = n; return true; }

  setBreath(on: number) { if (!this.breath || !this.ctx) return; const t = this.ctx.currentTime; this.breath.g.gain.setTargetAtTime(on * 0.34, t, on ? 0.04 : 0.12); this.breath.f.frequency.setTargetAtTime(on ? 520 + Math.random() * 160 : 260, t, 0.08); }

  play(id: string, v = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return; const r = 0.94 + Math.random() * 0.12, T = this.ctx.currentTime;
    switch (id) {
      case 'tap': this.tone('triangle', 620 * r, 880 * r, 0.05, 0.12); break;
      case 'no': this.tone('square', 170, 130, 0.12, 0.08, { lp: 700 }); this.tone('square', 150, 110, 0.14, 0.08, { t: T + 0.09, lp: 700 }); break;
      case 'build': this.hiss(900, 200, 0.8, 0.12, 0.5); this.tone('sine', 150 * r, 62, 0.16, 0.6); this.tone('triangle', 520 * r, 520 * r, 0.1, 0.12, { t: T + 0.05, wet: 0.3 }); this.hiss(2400, 1600, 3, 0.05, 0.25, { t: T + 0.1 }); break;
      case 'upgrade': [0, 4, 7, 12].forEach((s, i) => this.tone('triangle', 392 * 2 ** (s / 12), 392 * 2 ** (s / 12), 0.22, 0.16, { t: T + i * 0.06, wet: 0.5 })); this.tone('sine', 130, 60, 0.2, 0.5); break;
      case 'raise': this.hiss(120, 700, 0.7, 0.55, 0.6, { a: 0.18, wet: 0.4 }); this.tone('sine', 55, 105, 0.5, 0.5, { a: 0.1 }); this.tone('triangle', 330 * r, 494 * r, 0.3, 0.12, { t: T + 0.3, wet: 0.6 }); break;
      case 'arrow': if (this.gate(id, 55)) this.hiss(2600 * r, 900, 2.2, 0.07, 0.09); break;
      case 'bombard': if (this.gate(id, 80)) { this.tone('sine', 120 * r, 42, 0.2, 0.42); this.hiss(700, 120, 0.6, 0.12, 0.3); } break;
      case 'boom': if (this.gate(id, 70)) { this.hiss(1100 * r, 70, 0.5, 0.4, 0.5 * v, { type: 'lowpass', wet: 0.2 }); this.tone('sine', 95 * r, 32, 0.32, 0.55 * v); } break;
      case 'pulse': if (this.gate(id, 160)) { this.tone('sine', 1250 * r, 720, 0.25, 0.06, { wet: 0.5 }); this.hiss(5200, 2600, 3, 0.16, 0.07); } break;
      case 'bolt': if (this.gate(id, 90)) { this.hiss(4200 * r, 700, 0.7, 0.13, 0.24); this.tone('sawtooth', 880 * r, 110, 0.1, 0.07); } break;
      case 'die': if (this.gate(id, 38)) { this.tone('triangle', 330 * r * r, 92, 0.11, 0.13); this.hiss(1500 * r, 300, 1.2, 0.08, 0.16); } break;
      case 'big': this.tone('sawtooth', 110, 34, 0.6, 0.28, { lp: 600, wet: 0.4 }); this.hiss(800, 90, 0.6, 0.5, 0.5, { type: 'lowpass' }); break;
      case 'soul': { const n = performance.now(); this.streak = n - this.streakT < 420 ? Math.min(20, this.streak + 1) : 0; this.streakT = n; if (this.gate(id, 32)) { const sc = [0, 2, 4, 7, 9], k = this.streak, f = 523 * 2 ** ((sc[k % 5] + 12 * Math.floor(k / 5)) / 12 / 1); this.tone('sine', f, f, 0.09, 0.075, { wet: 0.25 }); } break; }
      case 'coin': if (this.gate(id, 45)) { this.tone('square', 1318 * r, 1318 * r, 0.04, 0.035, { lp: 5000 }); this.tone('square', 1760 * r, 1760 * r, 0.1, 0.04, { t: T + 0.04, lp: 5000 }); } break;
      case 'hit': if (this.gate(id, 90)) { this.tone('sine', 130 * r, 60, 0.1, 0.22); this.hiss(900 * r, 300, 1, 0.07, 0.2); } break;
      case 'clash': if (this.gate(id, 90)) this.hiss(4600 * r, 3300, 7, 0.09, 0.2, { wet: 0.2 }); break;
      case 'crash': this.hiss(700, 80, 0.5, 0.8, 0.75, { type: 'lowpass', wet: 0.3 }); for (let i = 0; i < 4; i++) this.tone('sine', 170 - i * 22, 50, 0.13, 0.35, { t: T + i * 0.075 }); break;
      case 'dive': this.hiss(500, 2700, 1, 0.3, 0.5, { a: 0.05 }); this.tone('sawtooth', 190, 95, 0.28, 0.12, { lp: 900 }); break;
      case 'inferno': this.roar(1.15); this.hiss(200, 1500, 0.4, 0.25, 0.7, { a: 0.1 }); this.hiss(1900, 60, 0.4, 1.7, 1, { t: T + 0.14, type: 'lowpass', wet: 0.6 }); this.tone('sine', 82, 24, 1.3, 0.95, { t: T + 0.12 }); break;
      case 'roar': this.roar(v); break;
      case 'hurt': if (this.gate(id, 120)) { this.tone('sawtooth', 290 * r, 130, 0.16, 0.17, { lp: 1300 }); this.hiss(1100, 300, 1, 0.1, 0.25); } break;
      case 'down': this.tone('sawtooth', 420, 60, 1.1, 0.26, { lp: 1400, wet: 0.5 }); this.hiss(900, 80, 0.6, 0.9, 0.4, { wet: 0.3 }); break;
      case 'level': [0, 4, 7, 11, 14].forEach((s, i) => this.tone('triangle', 523 * 2 ** (s / 12), 523 * 2 ** (s / 12), 0.42, 0.15, { t: T + i * 0.055, wet: 0.7 })); break;
      case 'boon': [0, 7, 12, 16].forEach((s, i) => this.tone('sine', 440 * 2 ** (s / 12), 440 * 2 ** (s / 12), 0.6, 0.14, { t: T + i * 0.04, wet: 0.8 })); this.hiss(900, 6000, 1, 0.5, 0.1, { a: 0.1 }); break;
      case 'fury': [0, 3, 7, 12].forEach((s, i) => this.tone('sawtooth', 220 * 2 ** (s / 12), 220 * 2 ** (s / 12), 0.35, 0.09, { t: T + i * 0.05, lp: 1800, wet: 0.5 })); break;
      case 'horn': [[0, 0.75], [7, 1.3]].forEach(([s, d], i) => [1, 1.004, 2].forEach(m => this.tone('sawtooth', 110 * 2 ** (s / 12) * m, 110 * 2 ** (s / 12) * m, d, 0.13 / m, { t: T + i * 0.5, a: 0.1, lp: 850, wet: 0.7 }))); break;
      case 'boss': [0, 1, 6].forEach((s, i) => [1, 0.5].forEach(m => this.tone('sawtooth', 146 * 2 ** (s / 12) * m, 138 * 2 ** (s / 12) * m, 1.5, 0.13, { t: T + i * 0.24, a: 0.06, lp: 760, wet: 0.8 }))); this.tone('sine', 60, 28, 1.3, 0.8); break;
      case 'dawn': [0, 4, 7, 12, 16, 19].forEach((s, i) => this.tone('triangle', 349 * 2 ** (s / 12), 349 * 2 ** (s / 12), 1.1, 0.12, { t: T + i * 0.11, wet: 0.9 })); break;
      case 'win': [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((s, i) => [1, 0.5].forEach(m => this.tone('sawtooth', 261 * 2 ** (s / 12) * m, 261 * 2 ** (s / 12) * m, i > 7 ? 2.6 : 0.4, 0.1, { t: T + i * 0.17, lp: 2300, wet: 0.8 }))); break;
      case 'lose': [0, -2, -5, -12].forEach((s, i) => this.tone('sawtooth', 196 * 2 ** (s / 12), 194 * 2 ** (s / 12), 1.3, 0.15, { t: T + i * 0.42, a: 0.08, lp: 700, wet: 0.9 })); break;
      case 'star': [0, 7, 12, 19, 24].forEach((s, i) => this.tone('sine', 587 * 2 ** (s / 12), 587 * 2 ** (s / 12), 0.9, 0.11, { t: T + i * 0.07, wet: 1 })); break;
      case 'chest': for (let i = 0; i < 4; i++) { this.hiss(700 * r, 240, 1.4, 0.07, 0.3 * v, { t: T + i * 0.13 }); this.tone('triangle', 190 + i * 24, 120, 0.08, 0.2 * v, { t: T + i * 0.13 }); } break;
      case 'unlock': this.hiss(300, 7000, 0.6, 0.5, 0.4, { a: 0.02, wet: 0.6 }); this.tone('sine', 120, 45, 0.3, 0.6); [0, 4, 7, 11, 14, 19].forEach((s, i) => this.tone('triangle', 440 * 2 ** (s / 12), 440 * 2 ** (s / 12), 0.7, 0.13, { t: T + 0.05 + i * 0.045, wet: 0.9 })); break;
      case 'bow': if (this.gate(id, 70)) { this.tone('triangle', 520 * r, 210, 0.07, 0.06); this.hiss(3000 * r, 1200, 2, 0.06, 0.07); } break;
      case 'nova': if (this.gate(id, 90)) { this.tone('sine', 210 * r, 60, 0.3, 0.34, { wet: 0.2 }); this.hiss(900, 200, 0.7, 0.2, 0.18); } break;
      case 'lance': if (this.gate(id, 190)) this.tone('sawtooth', 640 * r, 700 * r, 0.2, 0.022, { a: 0.04, lp: 2200, wet: 0.3 }); break;
      case 'blink': if (this.gate(id, 110)) this.tone('sine', 480 * r, 1500, 0.1, 0.07, { wet: 0.4 }); break;
      case 'splash': this.hiss(1300, 260, 0.5, 0.8, 0.6, { wet: 0.4 }); this.tone('sine', 110, 40, 0.5, 0.5); break;
      case 'warn': this.tone('square', 330, 330, 0.12, 0.07, { lp: 1500 }); this.tone('square', 330, 330, 0.16, 0.07, { t: T + 0.2, lp: 1500 }); break;
    }
  }
  private roar(v: number) { const T = this.ctx!.currentTime; this.tone('sawtooth', 95, 165, 0.25, 0.32 * v, { lp: 900, a: 0.05, wet: 0.5 }); this.tone('sawtooth', 165, 62, 0.95, 0.36 * v, { t: T + 0.2, lp: 1000, wet: 0.6 }); this.tone('square', 82, 41, 1, 0.16 * v, { t: T + 0.15, lp: 420 }); this.hiss(850, 260, 1.4, 1, 0.46 * v, { a: 0.12, wet: 0.5 }); }

  // ---- music: a small sequencer that reads the mood of the game
  private tick() {
    const c = this.ctx!; if (c.state !== 'running') return;
    const bpm = this.mode === 'day' || this.mode === 'title' ? 84 : this.mode === 'night' ? 112 : 128, sp = 60 / bpm / 4;
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.22) { this.beat(this.step, this.next, sp); this.step = (this.step + 1) % 128; this.next += sp; }
  }
  private beat(s: number, t: number, sp: number) {
    if (this.mode === 'none' || !this.musicOn) { this.pad!.g.gain.setTargetAtTime(0, t, 0.3); return; }
    const bar = Math.floor(s / 16), q = s % 16, hz = (n: number) => 146.83 * 2 ** (n / 12), M = this.mus;
    const calm = this.mode === 'day' || this.mode === 'title', prog = calm ? [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7], [0, 4, 7, 11], [4, 7, 11, 14], [-7, -3, 0, 5], [-5, 0, 2, 7]] : this.mode === 'siege' ? [[0, 3, 7, 12], [-4, 0, 3, 8], [3, 7, 10, 15], [-2, 2, 5, 10], [0, 3, 7, 12], [-4, 0, 3, 8], [-7, -4, 0, 5], [-5, -1, 2, 7]] : [[0, 3, 7, 12], [0, 3, 7, 12], [-4, 0, 3, 8], [-2, 2, 5, 10], [0, 3, 7, 12], [1, 5, 8, 13], [-4, 0, 3, 8], [-5, -1, 2, 7]];
    const ch = prog[bar % 8];
    if (q === 0) { const p = this.pad!; p.o.forEach((o, i) => o.frequency.setTargetAtTime(hz(ch[i]) * (calm ? 1 : 0.5), t, 0.12)); p.g.gain.setTargetAtTime(calm ? 0.42 : 0.5, t, 0.4); p.f.frequency.setTargetAtTime(calm ? 620 : 380 + this.heat * 900, t, 0.5); }
    if (calm) {
      const pat = [0, -1, 2, -1, 3, -1, 1, 2, -1, 3, -1, 2, 1, -1, 2, -1][q]; if (pat >= 0 && !(this.mode === 'title' && q % 4 === 3)) this.pluck(hz(ch[pat] + 12), t, 0.17);
      if (q === 0 || q === 10) this.pluck(hz(ch[0] - 12), t, 0.22);
      const mel = [14, 12, 11, 7, 9, 11, 7, 4, 12, 14, 16, 14, 11, 9, 7, 4]; if (bar % 4 >= 2 && q % 8 === 4) this.pluck(hz(mel[(bar * 2 + q / 8 | 0) % 16] + 12), t, 0.13, 0.9);
    } else {
      const h = this.heat, boss = this.mode !== 'night', kick = boss ? [0, 3, 6, 8, 11, 14] : [0, 6, 8, 14];
      if (kick.includes(q)) { this.tone('sine', q === 0 ? 118 : 96, 40, 0.24, q === 0 ? 0.8 : 0.5, { t, to: M, wet: 0.12 }); this.hiss(260, 90, 0.8, 0.1, 0.26, { t, to: M }); }
      if (h > 0.25 && q % 4 === 2) this.hiss(3400, 2200, 1.4, 0.045, 0.1 + h * 0.08, { t, to: M });
      if (h > 0.5 && q % 8 === 4) { this.hiss(1500, 600, 0.7, 0.15, 0.36, { t, to: M, wet: 0.25 }); this.tone('triangle', 215, 120, 0.1, 0.26, { t, to: M }); }
      if (q % 2 === 0) this.tone('sawtooth', hz(ch[[0, 0, 2, 0, 1, 0, 2, 1][q / 2]] - 12), hz(ch[[0, 0, 2, 0, 1, 0, 2, 1][q / 2]] - 12), sp * 1.7, 0.1 + h * 0.06, { t, to: M, lp: 480 + h * 900 });
      if ((h > 0.35 || boss) && q % 8 === 0) { const mel = [12, 15, 14, 7, 12, 10, 8, 7, 12, 15, 19, 17, 15, 13, 14, 7], n = mel[(bar * 2 + q / 8) % 16]; [1, 1.005].forEach(m => this.tone('sawtooth', hz(n) * m, hz(n) * m, sp * 7, 0.06, { t, to: M, a: 0.05, lp: 1500, wet: 0.5 })); }
    }
  }
  private pluck(f: number, t: number, v: number, len = 0.6) { this.tone('triangle', f, f, len, v, { t, to: this.mus, a: 0.003, wet: 0.45 }); this.tone('sine', f * 2, f * 2, len * 0.4, v * 0.35, { t, to: this.mus, a: 0.002 }); }
}

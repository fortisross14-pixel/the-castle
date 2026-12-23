import './ui/style.css';
import { ASSAULT_DAY, CITADEL, Game, LAST_DAY } from './sim/game.ts';
import type { Ev, Tile } from './sim/game.ts';
import { BOON, DREAD, FOE } from './sim/defs.ts';
import type { BKind, Breed, EKind, Star } from './sim/defs.ts';
import { dist, hx, hz } from './sim/hex.ts';
import { Stage } from './render/stage.ts';
import type { Quality } from './render/stage.ts';
import { View } from './render/view.ts';
import { UI } from './ui/ui.ts';
import { Sound } from './audio.ts';
import { clearRun, loadProfile, loadRun, saveProfile, saveRun } from './profile.ts';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const P = loadProfile(), snd = new Sound(), stage = new Stage(canvas), view = new View(stage);
let g: Game | null = null;
let screen: 'title' | 'play' | 'result' | 'stars' = 'title';
let paused = false, drafting = false, scale = 1, stop = 0, draftIn = -1, cine = 0, ended = 0, hudT = 0;
const cam = { x: 0, z: 0, zoomD: 1, zoomN: 1 };
const thumbs = new Map<string, string>();

const applySettings = () => { snd.volumes(P.music, P.sfx); stage.shakeScale = P.shake ? 1 : 0; stage.flashScale = P.flash ? 1 : 0.15; };
applySettings();

const ui = new UI({
  build(t, k) { if (!g) return; const b = g.build(t, k); if (!b) return no(); snd.play('build'); buzz(12); deselect(); },
  preview(t, k) { view.ghost = t && k ? { tile: t, kind: k } : null; },
  raise(t) { if (!g || !g.raise(t)) return no(); snd.play('raise'); buzz(18); view.selected = t; pump(); if (g.pendingLevels) { deselect(); return; } t.b ? ui.towerSheet(g, t.b) : ui.buildSheet(g, t); },
  upgrade(b, s) { if (!g || !g.upgrade(b, s)) return no(); snd.play('upgrade'); buzz(20); ui.towerSheet(g, b); },
  sell(b) { if (!g) return; g.sell(b); snd.play('coin'); deselect(); },
  mend() { if (!g || !g.mend()) return no(); snd.play('upgrade'); ui.towerSheet(g, g.keep); },
  close: deselect, night: nightfall, assault, dive() { if (g?.dive()) buzz(12); }, ult() { if (!g) return; if (g.inferno()) buzz(60); },
  pause() { if (!g || screen !== 'play' || drafting || ended) return; paused = true; snd.play('tap'); snd.setBreath(0); ui.pauseMenu(g); },
  resume() { paused = false; ui.closeModal(); snd.play('tap'); saveProfile(P); },
  quit() { paused = false; if (g && g.phase !== 'day') g = null; saveProfile(P); toTitle(); },
  play: startRun, cont() { const r = loadRun(); if (r) try { begin(Game.load(r)); } catch { clearRun(); toTitle(); } },
  stars() { screen = 'stars'; ui.leaveTitle(); snd.play('tap'); snd.setMode('title'); stage.siegeTarget = 0; stage.goto(2); ui.starMap(); }, home: toTitle, buy, set() { applySettings(); saveProfile(P); }, tap() { snd.play('tap'); }, no,
  thumb(k, l = 1, s = '') { const id = k + l + s; let t = thumbs.get(id); if (!t) { t = view.thumb(k, l, s); thumbs.set(id, t); } return t; },
}, P);

function no() { snd.play('no'); buzz(8); }
function buzz(ms: number) { try { navigator.vibrate?.(ms); } catch { /* not allowed in this frame */ } }
function deselect() { view.selected = null; view.ghost = null; ui.closeSheet(); }

// ------------------------------------------------------------------ flow

function toTitle() {
  screen = 'title'; paused = drafting = false; ended = 0; deselect(); ui.mode('none'); ui.coach(''); ui.hush(); ui.closeModal();
  const r = loadRun(); let show = g && g.phase === 'day' ? g : null;
  if (!show && r) try { show = Game.load(r); } catch { clearRun(); }
  g = show ?? showcase(); view.bind(g); view.showGhosts = false; stage.siegeTarget = 0; stage.goto(1, stage.tod === 0); snd.setMode('title'); ui.titleScreen(r ? r.day : 0);
}
/** A grown castle for the title, so a new player sees what they are playing for. */
function showcase() {
  const s = new Game({ seed: 4, stars: { frost: true, storm: true, beacon: true, market: true, roost: true }, breed: P.breed, dread: 0 }); s.gold = 1e4;
  for (let i = 0; i < 24; i++) { const r = [...s.tiles.values()].filter(t => s.raisable(t)).sort((a, b) => dist(a.q, a.r) - dist(b.q, b.r)); s.raise(r[(i * 3) % Math.min(5, r.length)]); }
  for (let i = 0; i < 3; i++) s.upgrade(s.keep);
  for (const k of ['archer', 'farm', 'storm', 'frost', 'farm', 'beacon', 'bombard', 'mine', 'archer', 'market', 'barracks', 'mine', 'farm'] as BKind[]) { const t = [...s.tiles.values()].find(t => s.canBuild(t, k)); if (t) { const b = s.build(t, k); if (b) s.upgrade(b); } }
  s.pendingLevels = 0; s.events.length = 0; return s;
}
function startRun(breed: Breed, dread: number) { P.breed = breed; P.dread = dread; P.runs++; saveProfile(P); clearRun(); begin(new Game({ seed: (Math.random() * 2 ** 31) | 0, stars: { ...P.stars }, breed, dread })); saveRun(g!.save()); }
function begin(n: Game) {
  g = n; screen = 'play'; paused = drafting = false; ended = 0; scale = 1; stop = 0; draftIn = -1; ui.leaveTitle(); view.bind(g); cam.x = cam.z = 0; cam.zoomD = 1;
  stage.siegeTarget = 0; stage.rewind(); snd.start(); snd.play('roar', 0.6); snd.setMode('day'); ui.mode('day'); ui.dayDock(g); view.showGhosts = true; cine = 0;
  ui.say(`Day ${g.day}`, g.day === 1 ? 'Raise the land. Build your castle.' : 'The castle stands.', 2);
  if (g.pendingLevels) draftIn = 0.9;
}
function nightfall() {
  if (!g || g.phase !== 'day' || cine > 0 || drafting) return;
  deselect(); ui.closeModal(); g.startNight(); view.showGhosts = false; ui.mode('night'); stage.goto(2); snd.play('horn'); setTimeout(() => snd.play('roar', 0.9), 900); snd.setMode('night');
  const known: Partial<Record<number, EKind>> = { 1: 'husk', 2: 'skitter', 3: 'wing', 4: 'colossus', 5: 'gnawer', 6: 'brute', 7: 'spitter', 8: 'nightwyrm', 9: 'herald' }, k = known[g.day];
  ui.say(`Night ${g.day}`, k ? `${FOE[k].name}. ${FOE[k].line}` : ['They remember you.', 'The dark is hungry.', 'Hold the light.'][g.day % 3], 3, k && view ? thumbs.get(k + '1') ?? '' : '');
}
function assault() { if (!g || g.phase !== 'day' || g.day < ASSAULT_DAY) return; deselect(); g.startAssault(); view.showGhosts = false; ui.mode('night'); stage.goto(2); stage.siegeTarget = 1; snd.play('horn'); setTimeout(() => snd.play('boss'), 1200); snd.setMode('siege'); cine = 3.4; ui.say('To the citadel', 'Break the three wards.', 3.6); }

function openDraft() {
  if (!g) return; drafting = true; g.input.x = g.input.z = 0; joyEnd(); snd.setBreath(0);
  const offer = g.offer(); if (!offer.length) { g.pendingLevels = 0; drafting = false; return; }
  snd.play('level');
  const fus = offer.some(o => o.rar === 'fusion'), G = g;
  ui.draft(g, offer, fus ? 'Fusion awakens' : g.phase === 'day' ? 'A gift' : `Level ${g.dragon.lvl}`, id => { G.take(id); snd.play(BOON[id].rar === 'fusion' ? 'fury' : 'boon'); buzz(20); ui.closeModal(); drafting = false; scale = 0.2; pump(); if (G.pendingLevels) draftIn = 0.25; else if (G.phase === 'day') { saveRun(G.save()); ui.dayDock(G); } }, g.rerolls > 0 ? () => { G.rerolls--; openDraft(); } : undefined);
}
function buy(s: Star) {
  if (P.stars[s.id] || P.embers < s.cost) return no();
  P.embers -= s.cost; P.stars[s.id] = true; if (s.id === 'rime' || s.id === 'volt') { P.breed = s.id; view.setBreed(s.id); } saveProfile(P); snd.play('star'); buzz(30); ui.starMap(null, s.id);
}
function finish() {
  if (!g) return; const G = g, won = G.phase === 'won', best = G.stats.nights > P.best; P.embers += G.embers().total; P.best = Math.max(P.best, G.stats.nights); if (won) { P.wins++; P.dreadMax = Math.min(DREAD.length - 1, Math.max(P.dreadMax, G.opts.dread + 1)); P.dread = P.dreadMax; }
  saveProfile(P); screen = 'result'; ui.mode('none'); ui.coach(''); ui.result(G, best);
}

// ------------------------------------------------------------------ events: one place for sound, numbers and pacing

function pump() { if (!g) return; const evs = g.events; g.events = []; for (const e of evs) { view.onEvent(e); react(e); } }
function react(e: Ev) {
  if (!g) return;
  switch (e.t) {
    case 'arrow': snd.play('arrow'); break; case 'bombard': snd.play('bombard'); break; case 'boom': snd.play('boom', e.kind === 'meteor' ? 1.2 : 0.8); break; case 'pulse': snd.play('pulse'); break; case 'bolt': snd.play('bolt'); break;
    case 'die': snd.play(FOE[e.kind as EKind].r > 0.7 ? 'big' : 'die'); break; case 'soul': snd.play('soul'); break; case 'coin': snd.play('coin'); break; case 'clash': snd.play('clash'); break;
    case 'bhit': snd.play('hit'); break; case 'bdown': snd.play('crash'); buzz(40); ui.float('Lost!', e.x!, 2.4, e.z!, 0, '#ff8fb8'); break;
    case 'dive': snd.play('dive'); break; case 'inferno': snd.play('inferno'); scale = 0.12; stop = 0.16; break; case 'phoenix': snd.play('inferno'); scale = 0.2; break;
    case 'dhit': snd.play('hurt'); buzz(25); break; case 'ddown': snd.play('down'); buzz(120); snd.setBreath(0); ui.say('Fallen', 'Your dragon rises again in 7 seconds.', 2.2, '', true); break; case 'dback': snd.play('roar'); break;
    case 'furyfull': snd.play('fury'); break; case 'level': snd.play('soul'); draftIn = Math.max(draftIn, 0.28); break; case 'combo': snd.play('coin'); ui.float('+3', g.dragon.x, 4.4, g.dragon.z); break;
    case 'boss': snd.play('boss'); snd.setMode('boss'); buzz(80); ui.say(FOE[e.e.kind as EKind].name, FOE[e.e.kind as EKind].line, 3, '', true); break;
    case 'bossdead': snd.play('inferno'); snd.setMode('night'); scale = 0.1; stop = 0.5; buzz(120); draftIn = 1; break;
    case 'windup': snd.play('warn'); break; case 'slam': snd.play('boom', 1.5); break; case 'wyrmspit': case 'heartfire': snd.play('pulse'); break;
    case 'ward': snd.play('inferno'); scale = 0.15; stop = 0.3; buzz(80); if (e.left) ui.say(e.left === 2 ? 'Two remain' : 'One remains', '', 1.8, '', true); break;
    case 'closing': snd.play('warn'); buzz(80); ui.say('The gloom closes in', 'Your keep is failing. End this now.', 3, '', true); break;
    case 'heartopen': snd.play('boss'); ui.say('The Heart is open', 'Burn it. Dodge everything.', 3, '', true); break;
    case 'ruin': snd.play('level'); if (e.what === 'gold') ui.float(`+${e.g}`, e.x!, 2, e.z!, 0.2); else if (e.what === 'boon') { draftIn = 0.9; } else ui.float('An old tower!', e.x!, 3, e.z!, 0.2); break;
    case 'dawn': dawn(e); break;
    case 'lost': snd.play('lose'); snd.setMode('none'); snd.setBreath(0); clearRun(); ended = 0.01; scale = 0.25; joyEnd(); draftIn = -1; ui.mode('none'); ui.coach(''); break;
    case 'won': snd.play('inferno'); setTimeout(() => snd.play('win'), 700); snd.setMode('none'); snd.setBreath(0); clearRun(); ended = 0.01; scale = 0.15; stop = 0.7; joyEnd(); draftIn = -1; ui.mode('none'); ui.coach(''); stage.siegeTarget = 0; stage.goto(4); break;
  }
}
function dawn(e: Ev) {
  const G = g!; cine = 2.1; snd.setBreath(0); snd.setMode('day'); snd.play('dawn'); joyEnd(); ui.mode('none'); stage.goto(4); cam.x = cam.z = 0; ui.closeModal(); P.best = Math.max(P.best, G.stats.nights); saveProfile(P);
  const pay = e.pay as { b: any; g: number }[], sum = pay.reduce((s, p) => s + p.g, 0) + e.bonus;
  ui.say('Dawn', `Night ${e.night} held. +${sum} gold.`, 2.6);
  pay.forEach((p, i) => { const d = 0.7 + i * Math.min(0.12, 1.1 / pay.length); setTimeout(() => { if (g !== G || screen !== 'play') return; view.coins(p.b, p.g); snd.play('coin'); ui.float(`+${p.g}`, p.b.tile.x, view.topOf(p.b) + 0.6, p.b.tile.z); }, d * 1000); });
  saveRun(G.save());
}

/** The first run teaches itself, one short line at a time. */
function coach() {
  if (!g || screen !== 'play' || drafting || paused || cine > 0 || P.seen.done) { ui.coach(''); return; }
  const s = P.seen, def = g.buildings.filter(b => b.kind !== 'keep' && b.kind !== 'farm' && b.kind !== 'mine').length, eco = g.buildings.some(b => b.kind === 'farm' || b.kind === 'mine'); let t = '';
  if (g.phase === 'day' && g.day === 1) t = ui.sheet ? '' : !eco ? 'Tap green land and build a farm. It pays gold each dawn.' : !def ? 'The pink arrows show where foes will walk. Build an archer tower beside them.' : g.raised === 0 && g.gold >= 6 ? 'Tap an outline in the mist to raise new land.' : 'When you are ready, bring on the night.';
  else if (g.phase === 'night' && g.day === 1) t = !s.moved ? 'Drag anywhere to fly. Your dragon breathes fire by itself.' : !s.soul ? 'Fly over blue souls to grow stronger.' : '';
  else if (g.phase === 'night' && !s.ult && g.dragon.fury >= 100) t = 'Inferno is ready. Tap the glowing button.';
  else if (g.phase === 'night' && g.day >= 2 && !s.dive) t = 'Tap Dive to dash through foes, leaving fire.';
  else if (g.phase === 'day' && g.day === 2 && !ui.sheet && !s.keep) t = 'Tap your keep to upgrade it. Better towers follow.';
  else if (g.phase === 'day' && g.day === ASSAULT_DAY && !ui.sheet && !s.siege) t = 'You can storm the citadel now, or wait and grow.';
  ui.coach(t);
  if (g.day > ASSAULT_DAY) { s.done = true; saveProfile(P); }
}

// ------------------------------------------------------------------ input

const ptr = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; moved: boolean }>(); let joy = -1, pinch = 0; const keys = new Set<string>();
function joyEnd() { joy = -1; ui.joy(false); if (g) { g.input.x = 0; g.input.z = 0; } }
canvas.addEventListener('pointerdown', e => {
  snd.start(); try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false });
  if (g?.fighting() && screen === 'play' && !paused && !drafting && joy < 0) { joy = e.pointerId; ui.joy(true, e.clientX, e.clientY); }
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
});
window.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (Math.hypot(p.x - p.sx, p.y - p.sy) > 9) p.moved = true;
  if (!g || screen !== 'play') return;
  if (g.fighting()) {
    if (e.pointerId !== joy || drafting || paused) return; let x = p.x - p.sx, y = p.y - p.sy; const L = Math.hypot(x, y), R = 52;
    if (L > R * 1.6) { p.sx = p.x - x / L * R * 1.6; p.sy = p.y - y / L * R * 1.6; } // the stick trails a thumb that wanders
    const k = L < 6 ? 0 : Math.min(1, L / R); x = L ? x / L * k : 0; y = L ? y / L * k : 0; g.input.x = x; g.input.z = y; ui.joy(true, p.sx, p.sy, x * R, y * R); if (k > 0.4 && !P.seen.moved) P.seen.moved = true; return;
  }
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.zoomD = Math.max(0.5, Math.min(1.7, cam.zoomD * pinch / d)); pinch = d; return; }
  if (p.moved) { const A = stage.ground(e.clientX - dx, e.clientY - dy), B = stage.ground(e.clientX, e.clientY); if (A && B) { cam.x = Math.max(-20, Math.min(20, cam.x + A.x - B.x)); cam.z = Math.max(-24, Math.min(20, cam.z + A.z - B.z)); stage.look.x += A.x - B.x; stage.look.z += A.z - B.z; } }
});
const up = (e: PointerEvent) => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); pinch = 0; if (e.pointerId === joy) joyEnd(); if (!p || p.moved || e.type === 'pointercancel' || performance.now() - p.t > 600) return; if (g && screen === 'play' && g.phase === 'day' && !drafting && !paused && cine <= 0) tapLand(e.clientX, e.clientY); };
window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
function tapLand(px: number, py: number) {
  const G = g!; let t: Tile | undefined;
  // tall buildings are tapped by what you see, not by the ground behind them
  let bd = 34; for (const b of G.buildings) { const s = stage.project(b.tile.x, view.topOf(b) * 0.5, b.tile.z), d = Math.hypot(s.x - px, (s.y - py) * 0.8); if (d < bd) { bd = d; t = b.tile; } }
  if (!t) { const q = stage.ground(px, py, 0); t = q ? G.tileAt(q.x, q.z) : undefined; if (t && !t.owned) { const w = stage.ground(px, py, -0.4); t = w ? G.tileAt(w.x, w.z) ?? t : t; } }
  if (!t || (!t.owned && !G.raisable(t)) || (t === view.selected && ui.sheet)) { if (ui.sheet) snd.play('tap'); deselect(); return; }
  snd.play('tap'); view.ghost = null; view.selected = t; if (t.b?.kind === 'keep') P.seen.keep = true;
  if (!t.owned) ui.landSheet(G, t); else if (t.b) ui.towerSheet(G, t.b); else ui.buildSheet(G, t);
  // slide the tile clear of the sheet
  const s = stage.project(t.x, 0, t.z), lim = stage.h - (ui.sheet?.offsetHeight ?? 0) - 90; if (s.y > lim) { const a = stage.ground(s.x, s.y), b = stage.ground(s.x, lim); if (a && b) cam.z += a.z - b.z; }
}
canvas.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(e.deltaY * 0.0011); if (g?.fighting()) cam.zoomN = Math.max(0.75, Math.min(1.5, cam.zoomN * k)); else cam.zoomD = Math.max(0.5, Math.min(1.7, cam.zoomD * k)); }, { passive: false });
window.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.repeat) return; const k = e.key.toLowerCase(); keys.add(k); snd.start(); if (!g || screen !== 'play') return;
  if (k === 'escape') { if (paused) { paused = false; ui.closeModal(); } else if (ui.sheet) deselect(); else if (!drafting && !ended) { paused = true; ui.pauseMenu(g); } }
  if (drafting && '1234'.includes(k)) (document.querySelectorAll('.boon')[+k - 1] as HTMLElement | undefined)?.click();
  if (paused || drafting) return; if (g.fighting()) { if (k === ' ') { e.preventDefault(); g.dive(); } if (k === 'e' || k === 'enter') g.inferno(); } else if (k === 'n') nightfall();
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); window.addEventListener('blur', () => { keys.clear(); joyEnd(); });
function keyMove() {
  if (!g || joy >= 0) return; const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0), z = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  if (g.fighting()) { const L = Math.hypot(x, z) || 1; g.input.x = x / L; g.input.z = z / L; if (x || z) P.seen.moved = true; } else { cam.x = Math.max(-20, Math.min(20, cam.x + x * 0.35)); cam.z = Math.max(-24, Math.min(20, cam.z + z * 0.35)); }
}
document.addEventListener('visibilitychange', () => { snd.pause(document.hidden); if (document.hidden && g && screen === 'play' && g.fighting() && !drafting && !paused && !ended) { paused = true; snd.setBreath(0); ui.pauseMenu(g); } });
window.addEventListener('resize', () => { stage.resize(); if (screen === 'stars') ui.starMap(); });
window.addEventListener('pointerdown', () => snd.start(), { once: true });

// ------------------------------------------------------------------ camera

function direct(real: number) {
  const G = stage.goal, tall = stage.cam.aspect < 0.8; if (!g) return;
  if (screen === 'title') { G.x = 0; G.z = tall ? -1 : 0; G.y = tall ? 3.4 : 2.6; G.pitch = 0.2; G.dist = tall ? 44 : 31; G.yaw = Math.sin(performance.now() / 9000) * 0.32; G.rate = 1.6; return; }
  if (screen === 'stars') { G.y = 9; G.pitch = 0.06; G.dist = 40; G.rate = 1.2; G.yaw = 0.2; return; }
  if (g.phase === 'won') { const t = ended; G.x = hx(...CITADEL) * 0.5; G.z = hz(CITADEL[1]) * (t > 2.4 ? 0.1 : 0.85); G.y = 2; G.pitch = t > 2.4 ? 0.26 : 0.6; G.dist = t > 2.4 ? 58 : 40; G.yaw = t * 0.05; G.rate = 1.3; return; }
  if (g.phase === 'lost') { G.x = G.z = 0; G.y = 1.5; G.pitch = 0.62; G.dist = 25 * (tall ? 1.6 : 1); G.yaw += real * 0.12; G.rate = 1.8; return; }
  G.yaw = 0; G.y = 0;
  if (g.phase === 'day') {
    let x0 = 0, x1 = 0, z0 = 0, z1 = 0; for (const t of g.tiles.values()) if (t.owned) { x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z); }
    const w = x1 - x0 + (tall ? 9.5 : 12), h = z1 - z0 + (tall ? 14 : 12);
    G.dist = Math.max(tall ? 40 : 28, stage.fit(tall ? Math.min(w, 33) : w, h)) * cam.zoomD; G.pitch = tall ? 0.98 : 0.92; G.x = (x0 + x1) / 2 + cam.x; G.z = (z0 + z1) / 2 + cam.z + (tall ? 0.4 : 1.2); G.rate = cine > 0 ? 1.6 : 7;
    if (cine > 0) { G.pitch = 0.62; G.dist *= 0.92; } return;
  }
  const d = g.dragon; if (cine > 0) { const k = Math.min(1, (3.4 - cine) / 1.6); G.x = 0; G.z = -8 - 24 * k; G.pitch = 0.5; G.dist = stage.fit(26, 24); G.rate = 2; return; }
  // follow the dragon, look a little ahead, and lean toward home
  const far = g.phase === 'assault' && d.z < -20; G.x = d.x * (far ? 0.9 : 0.8) + d.vx * 0.16; G.z = d.z * (far ? 1 : 0.8) + d.vz * 0.16 + (tall ? 0.8 : 0.4) - (g.heartOpen ? 1 : 0); G.pitch = tall ? 0.93 : 0.88; G.dist = stage.fit(tall ? 19 : 26, tall ? 19 : 19.5) * cam.zoomN * (g.heartOpen ? 1.1 : 1); G.rate = 4.6;
}

// ------------------------------------------------------------------ loop

let last = performance.now();
function frame(t: number) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; const real = Math.min(0.05, Math.max(0.001, raw)); keyMove();
  const run = g && screen !== 'title' && !paused && !drafting; let dt = 0;
  if (g && !paused) {
    if (stop > 0) stop -= real; else scale += (1 - scale) * Math.min(1, real * 3.2);
    if (draftIn > 0 && !drafting) { draftIn -= real; if (g.fighting()) scale = Math.min(scale, 0.35); if (draftIn <= 0 && !ended) { draftIn = -1; if (g.pendingLevels) openDraft(); } }
    dt = drafting ? real * 0.04 : real * scale;
    if (run && g.fighting() && cine <= 0) { const h = g.enemies.length; snd.heat += (Math.min(1, h / 45 + (1 - g.keep.hp / g.keep.max) * 0.4) - snd.heat) * real; (window as any).W?.drive?.(dt); g.update(dt); snd.setBreath(g.fighting() && g.dragon.breathing ? 1 : 0); if (g.pendingLevels && draftIn < 0 && !drafting) draftIn = 0.4; }
    if (g.dragon.xp > 2 && g.day === 1) P.seen.soul = true; pump();
    if (cine > 0) { cine -= real; if (cine <= 0 && g.phase === 'day' && screen === 'play') { ui.mode('day'); ui.dayDock(g); view.showGhosts = true; if (g.pendingLevels) draftIn = 0.3; } }
    if (ended > 0 && screen === 'play') { ended += real; if (ended > (g.phase === 'won' ? 5.4 : 2.9)) finish(); } else if (ended > 0) ended += real;
    if (g.fighting()) { if (g.dragon.dash > 0) P.seen.dive = true; if (g.dragon.fury < 50 && P.seen.full) P.seen.ult = true; if (g.dragon.fury >= 100) P.seen.full = true; }
    direct(real); view.update(dt, real); stage.update(dt, real);
    hudT -= real; if (hudT <= 0 && screen === 'play') { hudT = 0.066; ui.hud(g); coach(); mark(); if (g.phase === 'assault' && g.day >= ASSAULT_DAY) P.seen.siege = true; }
    ui.frame(real, (x, y, z) => stage.project(x, y, z));
  }
  if (!(window as any).W?.skip) stage.render(); if (!paused) stage.watch(raw);
}
function mark() {
  if (!g || !g.fighting() || drafting) return; const l: { x: number; y: number; n: string; home?: boolean }[] = [];
  const add = (x: number, z: number, n: string, home = false) => { const s = stage.project(x, 0.5, z); if (s.behind) { s.x = stage.w - s.x; s.y = stage.h * 2; } l.push({ x: s.x, y: s.y, n, home }); };
  if (g.keep.hit > 0.1 || homeT > 0) { if (g.keep.hit > 0.1) homeT = 12; homeT--; add(0, 0, '', true); }
  if (g.phase === 'assault') { const w = g.enemies.filter(e => e.kind === 'ward').sort((a, b) => Math.hypot(a.x - g!.dragon.x, a.z - g!.dragon.z) - Math.hypot(b.x - g!.dragon.x, b.z - g!.dragon.z))[0] ?? g.enemies.find(e => e.kind === 'heart'); if (w) add(w.x, w.z, '!'); }
  else for (const r of g.rifts) { let n = 0; for (const e of g.enemies) if (!FOE[e.kind].fixed && Math.hypot(e.x - r.tile.x, e.z - r.tile.z) < 8) n++; if (n) add(r.tile.x, r.tile.z, String(n)); }
  ui.markers(l, stage.w, stage.h);
}
let homeT = 0;

stage.onQuality = q => { void q; };
if (P.quality >= 0) { stage.auto = false; stage.setQuality(P.quality as Quality); } else if (Math.min(innerWidth, innerHeight) < 500 && (navigator.hardwareConcurrency || 8) <= 4) stage.setQuality(1);
toTitle(); stage.look.set(0, 6, 0); stage.dist = 60; stage.pitch = 0.1;
document.fonts?.load('700 40px Gotisch').catch(() => {});
requestAnimationFrame(t => { last = t; frame(t); const b = document.getElementById('boot')!; b.style.opacity = '0'; setTimeout(() => b.remove(), 700);
  // draw the card portraits while the title plays, a few per frame, so no sheet ever hitches
  const q = ['farm', 'mine', 'market', 'archer', 'bombard', 'frost', 'storm', 'beacon', 'barracks', 'roost', 'wall', 'keep', 'husk', 'skitter', 'wing', 'colossus', 'gnawer', 'brute', 'spitter', 'nightwyrm', 'herald', 'meadow', 'forest', 'hill', 'mountain', 'water', 'crystal', 'ruin'] as const; let i = 0; const next = () => { if (i < q.length) { ui.h.thumb(q[i++]); setTimeout(next, 30); } }; setTimeout(next, 400);
});
if (location.hash === '#debug') (window as any).W = { skip: false, get g() { return g; }, stage, view, ui, P, snd, cam, get state() { return { screen, paused, drafting, cine, ended, scale }; }, begin, Game };
void LAST_DAY;

import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, medalLine } from '../src/sim/game.ts';
import { BOONS, BREEDS, BUILD, FOE } from '../src/sim/defs.ts';
import { CHESTS, ITEM, ITEMS } from '../src/sim/gear.ts';
import type { Chest } from '../src/sim/gear.ts';
import { LEVELS, TWIST } from '../src/sim/levels.ts';
import { buyStar, crack, freshMeta, frontier, isOpen, perksOf, settle, upgradeItem } from '../src/sim/meta.ts';
import { STARS, starCost, totalCost } from '../src/sim/stars.ts';
import { fromCode, loadProfile, toCode } from '../src/profile.ts';
import type { Breed } from '../src/sim/defs.ts';
import { rng } from '../src/sim/rng.ts';
import { allStars, day, fly, playRun } from './bot.ts';

const fresh = (seed: number, perks = {}, breed: Breed = 'cinder', dread = 0, level = '1-3') => new Game({ seed, level, perks, breed, dread, weapon: 'bow' });
const levels = (g: Game) => { while (g.pendingLevels > 0) { const o = g.offer(); if (!o.length) { g.pendingLevels = 0; break; } g.take(o[0].id); } };
const night = (g: Game, r: () => number) => { const m = { t: 0, x: 0, z: 0 }; for (let i = 0; g.fighting() && i < 20000; i++) { fly(g, 0.8, r, m, 1 / 30); g.update(1 / 30); g.events.length = 0; levels(g); } };

test('the same seed and the same play give the same run', () => {
  const a = playRun(77, 0.6, {}), b = playRun(77, 0.6, {});
  assert.deepEqual(a.hist, b.hist);
});
test('every run ends, for every dragon and with or without stars', () => {
  for (const breed of Object.keys(BREEDS) as Breed[]) for (let s = 0; s < 4; s++) {
    const r = playRun(900 + s * 31, 0.25 + s * 0.2, { level: ['1-1', '1-3', '2-2', '3-3'][s], perks: s % 2 ? allStars() : {}, breed });
    assert.ok(r.g.phase === 'won' || r.g.phase === 'lost', `${breed} ${s}: ${r.g.phase} ${r.hist.at(-1)}`);
  }
});
test('a saved castle comes back exactly', () => {
  const g = fresh(5, allStars()), r = rng(1); levels(g);
  for (let i = 0; i < 3; i++) { day(g, 0.8, r); g.startNight(); night(g, r); levels(g); }
  assert.equal(g.phase, 'day');
  const s = JSON.parse(JSON.stringify(g.save())), h = Game.load(s);
  assert.equal(h.gold, g.gold); assert.equal(h.day, g.day); assert.equal(h.keep.lvl, g.keep.lvl); assert.equal(h.buildings.length, g.buildings.length);
  assert.deepEqual(h.boons, g.boons); assert.equal(h.dragon.lvl, g.dragon.lvl); assert.equal(h.dawnIncome(), g.dawnIncome()); assert.deepEqual(h.preview(), g.preview());
  assert.deepEqual(h.rifts.map(x => x.tile.k), g.rifts.map(x => x.tile.k)); assert.deepEqual(JSON.parse(JSON.stringify(h.save())), s);
});
test('every rift always has a road to the keep', () => {
  for (let s = 1; s < 40; s++) {
    const g = fresh(s), r = rng(s); g.gold = 1e5;
    for (let i = 0; i < 30; i++) {
      const o = [...g.tiles.values()].filter(t => g.raisable(t)); g.raise(o[Math.floor(r() * o.length)]);
      const f = [...g.tiles.values()].filter(t => t.owned && !t.b), t = f[Math.floor(r() * f.length)]; if (t) g.build(t, (['archer', 'wall', 'farm'] as const)[i % 3]);
      assert.ok(g.rifts.length > 0, `seed ${s} step ${i}: no rift`);
      for (const f of g.rifts) assert.equal(f.path.at(-1)!.b?.kind, 'keep', `seed ${s} step ${i}`);
    }
  }
});
test('gold cannot go below zero and refused buys change nothing', () => {
  const g = fresh(9); g.gold = 1; const n = g.buildings.length;
  for (const t of g.tiles.values()) { for (const k of Object.keys(BUILD) as (keyof typeof BUILD)[]) g.build(t, k); g.raise(t); }
  assert.equal(g.gold, 1); assert.equal(g.buildings.length, n);
});
test('the siege opens on its day, not before', () => {
  const g = fresh(3); g.startAssault(); assert.equal(g.phase, 'day'); g.day = g.openDay; g.startAssault(); assert.equal(g.phase, 'assault');
  assert.equal(g.enemies.filter(e => e.kind === 'ward').length, 3);
});
test('a hold level is won at the dawn after its last night', () => {
  const g = fresh(4, allStars(), 'cinder', 0, '1-1'), r = rng(2); levels(g); assert.equal(g.openDay, Infinity);
  for (let i = 0; i < 4 && g.phase === 'day'; i++) { day(g, 0.9, r); g.startNight(); g.keep.hp = g.keep.max; night(g, r); levels(g); }
  assert.equal(g.phase, 'won'); assert.equal(g.stats.nights, 4); assert.equal(g.medal(LEVELS[0].medals[0]) === 'open', false);
});
test('stars, fusions, levels and gear point at things that exist', () => {
  const ids = new Set(STARS.map(s => s.id)); for (const s of STARS) for (const f of s.from) assert.ok(ids.has(f), s.id);
  const b = new Set(BOONS.map(x => x.id)); for (const x of BOONS) for (const n of x.needs ?? []) assert.ok(b.has(n[0]), x.id);
  for (const l of LEVELS) { for (const k of [...Object.values(l.intro), ...Object.values(l.boss)]) assert.ok(FOE[k], `${l.id} ${k}`); assert.equal(l.medals.length, 2); for (const m of l.medals) assert.ok(medalLine(m)); if (l.twist) assert.ok(TWIST[l.twist]); }
});
test('levels open one after another, and rewards are paid once', () => {
  const m = freshMeta(); assert.ok(isOpen(m, LEVELS[0])); assert.ok(!isOpen(m, LEVELS[1]));
  const win = (id: string) => { const g = fresh(1, {}, 'cinder', 0, id); g.phase = 'won'; g.stats.nights = g.lv.nights; return settle(m, g); };
  const a = win('1-1'); assert.equal(a.opens?.id, '1-2'); assert.ok(a.first > 0 && a.medals[0].fresh); assert.ok(isOpen(m, LEVELS[1])); assert.equal(frontier(m).id, '1-2');
  const b = win('1-1'); assert.equal(b.first, 0); assert.ok(!b.opens && !b.medals[0].fresh); for (const l of LEVELS) win(l.id); assert.ok(LEVELS.every(l => isOpen(m, l)));
  const n = freshMeta(), g = fresh(1); g.phase = 'lost'; settle(n, g); assert.ok(!isOpen(n, LEVELS[1]));
});
test('stars cost embers, open their neighbours, and stop at the top', () => {
  const m = freshMeta(); m.embers = 5; for (const s of STARS) buyStar(m, s.id); assert.equal(Object.keys(m.stars).length, 0); assert.equal(m.embers, 5);
  m.embers = 1e6; for (let i = 0; i < 40; i++) for (const s of STARS) buyStar(m, s.id); for (const s of STARS) assert.equal(m.stars[s.id], s.max, s.id); assert.equal(1e6 - m.embers, totalCost); assert.ok(starCost(STARS[0], 0) > 0); assert.ok(Object.keys(perksOf(m)).length > 20);
});
test('chests hold what they promise', () => {
  const rare = ['common', 'rare', 'epic', 'legend'], floor: Record<Chest, number> = { wood: 0, silver: 1, gold: 2, wyrm: 3 }, r = rng(8), m = freshMeta();
  for (const c of Object.keys(CHESTS) as Chest[]) { assert.equal(crack(m, c, r), null); m.chests[c] = 60; for (let i = 0; i < 60; i++) { const o = crack(m, c, r)!; assert.ok(o.scales > 0); assert.ok(Math.max(...o.loot.map(l => rare.indexOf(ITEM[l.item].rar))) >= floor[c], c); for (const l of o.loot) assert.ok(m.gear[l.item]); } assert.equal(m.chests[c], 0); }
  assert.equal(Object.keys(m.gear).length, ITEMS.length); const id = Object.keys(m.gear).find(i => upgradeItem(m, i))!; assert.equal(m.gear[id].lvl, 2);
});
test('a profile from the first version keeps its stars and wins', () => {
  const p = loadProfile({ stars: { heart: true, rime: true, frost: true }, embers: 90, runs: 7, wins: 2, dreadMax: 2, dread: 1, best: 9, breed: 'rime', seen: { done: true }, music: 0.3 });
  assert.equal(p.v, 2); assert.ok(p.embers >= 90); assert.ok(p.stars.rime && p.stars.frost); assert.equal(p.breed, 'rime'); assert.equal(p.music, 0.3); assert.ok(p.welcome); assert.equal(frontier(p).id, '2-1'); assert.equal(p.chests.gold, 1);
  const q = loadProfile({ v: 2, embers: 'x', stars: { nope: 3, frost: 99 }, gear: { bad: 1 }, equip: { helm: 'bad' }, rider: null, chests: null, levels: { '9-9': {} } }); assert.equal(q.embers, 0); assert.ok(q.equip.weapon); assert.equal(q.rider.lvl, 1);
});
test('progress survives a trip through the copy text', () => {
  const p = loadProfile({ v: 2, embers: 77, runs: 4, stars: { f_heart: 2 }, gear: { ashbow: { lvl: 3, n: 1 } }, equip: { weapon: 'ashbow' }, levels: { '1-1': { medals: [true, true, false], dread: 1, best: 4 } } });
  const c = toCode(p); assert.deepEqual(fromCode(`  ${c.slice(0, 40)}\n${c.slice(40)} `), { p, r: null }); assert.deepEqual(fromCode('WYRM1.' + btoa(JSON.stringify(p))), { p, r: null }); for (const bad of ['', 'hello', 'WYRM1.', 'WYRM1.abcd', c.slice(0, 60)]) assert.equal(fromCode(bad), null);
});

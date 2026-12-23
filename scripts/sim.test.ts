import test from 'node:test';
import assert from 'node:assert/strict';
import { ASSAULT_DAY, Game } from '../src/sim/game.ts';
import { BOONS, BREEDS, BUILD, STARS } from '../src/sim/defs.ts';
import type { Breed } from '../src/sim/defs.ts';
import { rng } from '../src/sim/rng.ts';
import { allStars, day, fly, playRun } from './bot.ts';

const fresh = (seed: number, stars = {}, breed: Breed = 'cinder', dread = 0) => new Game({ seed, stars, breed, dread });
const levels = (g: Game) => { while (g.pendingLevels > 0) { const o = g.offer(); if (!o.length) { g.pendingLevels = 0; break; } g.take(o[0].id); } };
const night = (g: Game, r: () => number) => { const m = { t: 0, x: 0, z: 0 }; for (let i = 0; g.fighting() && i < 20000; i++) { fly(g, 0.8, r, m, 1 / 30); g.update(1 / 30); g.events.length = 0; levels(g); } };

test('the same seed and the same play give the same run', () => {
  const a = playRun(77, 0.6, {}), b = playRun(77, 0.6, {});
  assert.deepEqual(a.hist, b.hist);
});
test('every run ends, for every dragon and with or without stars', () => {
  for (const breed of Object.keys(BREEDS) as Breed[]) for (let s = 0; s < 4; s++) {
    const r = playRun(900 + s * 31, 0.25 + s * 0.2, s % 2 ? allStars() : {}, breed);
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
  const g = fresh(3); g.startAssault(); assert.equal(g.phase, 'day'); g.day = ASSAULT_DAY; g.startAssault(); assert.equal(g.phase, 'assault');
  assert.equal(g.enemies.filter(e => e.kind === 'ward').length, 3);
});
test('stars and fusions point at things that exist', () => {
  const ids = new Set(STARS.map(s => s.id)); for (const s of STARS) for (const f of s.from) assert.ok(ids.has(f), s.id);
  const b = new Set(BOONS.map(x => x.id)); for (const x of BOONS) for (const n of x.needs ?? []) assert.ok(b.has(n[0]), x.id);
});

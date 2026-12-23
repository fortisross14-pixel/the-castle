import { DREAD } from './sim/defs.ts';
import type { Breed } from './sim/defs.ts';
import { ITEM, MAXLVL, RIDER_MAX, SLOTS } from './sim/gear.ts';
import type { Slot } from './sim/gear.ts';
import { LEVEL } from './sim/levels.ts';
import { freshMeta } from './sim/meta.ts';
import type { Meta } from './sim/meta.ts';
import { migrateStars, STAR } from './sim/stars.ts';

export interface Profile extends Meta { v: 2; runs: number; wins: number; breed: Breed; level: string; welcome: boolean; seen: Record<string, boolean>; music: number; sfx: number; shake: boolean; flash: boolean; quality: number }
const KEY = 'wyrmlight.profile', RUN = 'wyrmlight.run';
export const fresh = (): Profile => ({ ...freshMeta(), v: 2, runs: 0, wins: 0, breed: 'cinder', level: '1-1', welcome: false, seen: {}, music: 0.7, sfx: 0.9, shake: true, flash: true, quality: -1 });
const get = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const set = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const int = (v: unknown, lo = 0, hi = 1e9) => Math.min(hi, Math.max(lo, Math.floor(Number(v) || 0)));

/** Version 1 had one star map, one endless level and no gear. Stars carry over as ranks; a win there counts as clearing world one. */
export function upgradeProfile(o: any): Profile {
  const p: Profile = { ...fresh(), ...Object.fromEntries(['runs', 'wins', 'breed', 'seen', 'music', 'sfx', 'shake', 'flash', 'quality', 'embers'].filter(k => o[k] !== undefined).map(k => [k, o[k]])) };
  p.stars = migrateStars(o.stars || {}); p.welcome = (o.runs || 0) > 0;
  if (o.wins > 0) {
    for (const id of ['1-1', '1-2', '1-3']) p.levels[id] = { medals: [true, false, false], dread: 0, best: id === '1-3' ? int(o.best) : 0 };
    p.levels['1-3'].dread = int((o.dreadMax || 1) - 1, 0, DREAD.length - 1); p.level = '2-1'; p.chests.silver = 2; p.chests.gold = 1;
  } else if (o.runs > 0) p.chests.wood = 2;
  return p;
}
export function loadProfile(raw: any = get(KEY)): Profile {
  const p = !raw ? fresh() : raw.v === 2 ? ({ ...fresh(), ...raw } as Profile) : upgradeProfile(raw), f = freshMeta();
  // never trust a save blindly: a damaged file should cost a setting, not the game
  p.stars = Object.fromEntries(Object.entries(p.stars || {}).filter(([k, v]) => v && STAR[k]).map(([k, v]) => [k, int(v, 1, STAR[k].max)]));
  p.embers = int(p.embers); p.scales = int(p.scales); p.opened = int(p.opened);
  p.gear = Object.fromEntries(Object.entries(p.gear || {}).filter(([k, v]) => ITEM[k] && v).map(([k, v]) => [k, { lvl: int(v.lvl, 1, MAXLVL), n: int(v.n) }])); if (!Object.keys(p.gear).length) p.gear = f.gear;
  p.equip = Object.fromEntries((Object.keys(SLOTS) as Slot[]).filter(s => p.equip?.[s] && p.gear[p.equip[s]!] && ITEM[p.equip[s]!].slot === s).map(s => [s, p.equip[s]])); p.equip.weapon ??= Object.keys(p.gear).find(i => ITEM[i].slot === 'weapon');
  p.rider = { lvl: int(p.rider?.lvl, 1, RIDER_MAX), xp: int(p.rider?.xp) };
  p.chests = { wood: int(p.chests?.wood), silver: int(p.chests?.silver), gold: int(p.chests?.gold), wyrm: int(p.chests?.wyrm) };
  p.levels = Object.fromEntries(Object.entries(p.levels || {}).filter(([k, v]) => LEVEL[k] && Array.isArray(v?.medals)).map(([k, v]) => [k, { medals: [!!v.medals[0], !!v.medals[1], !!v.medals[2]] as [boolean, boolean, boolean], dread: int(v.dread, -1, DREAD.length - 1), best: int(v.best) }]));
  if (!LEVEL[p.level]) p.level = '1-1'; p.seen ||= {};
  if ((p.breed === 'rime' && !p.stars.rime) || (p.breed === 'volt' && !p.stars.volt)) p.breed = 'cinder';
  return p;
}
/** Progress as text, to carry to another device or to the installed game. */
export const toCode = (p: Profile) => 'WYRM1.' + btoa(unescape(encodeURIComponent(JSON.stringify(p))));
export function fromCode(t: string): Profile | null {
  const m = t.replace(/\s+/g, '').match(/WYRM1\.([A-Za-z0-9+/=]+)/); if (!m) return null;
  try { const o = JSON.parse(decodeURIComponent(escape(atob(m[1])))); return o && o.v === 2 && typeof o.stars === 'object' ? loadProfile(o) : null; } catch { return null; }
}
export const saveProfile = (p: Profile) => set(KEY, p);
export const loadRun = () => { const r = get(RUN); return r && (r.v === 1 || r.v === 2) ? r : null; };
export const saveRun = (r: unknown) => set(RUN, r);
export const clearRun = () => { try { localStorage.removeItem(RUN); } catch { /* private mode */ } };

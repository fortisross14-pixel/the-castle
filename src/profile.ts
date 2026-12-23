import { DREAD, STAR } from './sim/defs.ts';
import type { Breed } from './sim/defs.ts';

export interface Profile { v: 1; embers: number; stars: Record<string, boolean>; runs: number; wins: number; best: number; dreadMax: number; dread: number; breed: Breed; seen: Record<string, boolean>; music: number; sfx: number; shake: boolean; flash: boolean; quality: number }
const KEY = 'wyrmlight.profile', RUN = 'wyrmlight.run';
export const fresh = (): Profile => ({ v: 1, embers: 0, stars: {}, runs: 0, wins: 0, best: 0, dreadMax: 0, dread: 0, breed: 'cinder', seen: {}, music: 0.7, sfx: 0.9, shake: true, flash: true, quality: -1 });
const get = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const set = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export function loadProfile(): Profile {
  const p = { ...fresh(), ...(get(KEY) || {}) } as Profile;
  // never trust a save blindly: a damaged file should cost a setting, not the game
  p.stars = Object.fromEntries(Object.entries(p.stars || {}).filter(([k, v]) => v && STAR[k]));
  p.embers = Math.max(0, Number(p.embers) || 0); p.dreadMax = Math.min(DREAD.length - 1, p.dreadMax || 0); p.dread = Math.min(p.dread || 0, p.dreadMax);
  if ((p.breed === 'rime' && !p.stars.rime) || (p.breed === 'volt' && !p.stars.volt)) p.breed = 'cinder';
  return p;
}
export const saveProfile = (p: Profile) => set(KEY, p);
export const loadRun = () => { const r = get(RUN); return r && r.v === 1 ? r : null; };
export const saveRun = (r: unknown) => set(RUN, r);
export const clearRun = () => { try { localStorage.removeItem(RUN); } catch { /* private mode */ } };

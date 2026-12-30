/**
 * Where progress is kept. One small document {rev, p: profile, r: run} lives in this game's own database.
 * Other games share this web address, so localStorage can be full through no fault of ours: it is only used
 * when the database fails, and for the moment a page closes. A spare copy sits in Cache Storage.
 */
interface Doc { rev: number; by: string; t: number; p: string | null; r: string | null }
export interface SaveState { ok: boolean; at: number; stale: boolean }
type Key = 'p' | 'r';
const DB = 'wyrmlight', LAST = 'wyrmlight.last', OLD: Record<Key, string> = { p: 'wyrmlight.profile', r: 'wyrmlight.run' }, SPARE = 'wyrmlight-save', SPOT = './__save';
const me = Math.random().toString(36).slice(2);
const mem: Record<Key, string | null> = { p: null, r: null };
export const state: SaveState = { ok: true, at: 0, stale: false };
const heard: (() => void)[] = []; export const onSaveState = (f: () => void) => { heard.push(f); }; const tell = () => heard.forEach(f => f());
let known = 0, dirty = false, moving = false, busy: Promise<boolean> | null = null, timer: ReturnType<typeof setTimeout> | undefined, db: IDBDatabase | null = null;

class Slow extends Error {} class Newer extends Error {} class Missing extends Error {}
const within = <T>(p: Promise<T>, ms: number) => new Promise<T>((ok, no) => { const t = setTimeout(() => no(new Slow()), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });
const good = (d: any): d is Doc => !!d && typeof d.rev === 'number' && (d.p === null || typeof d.p === 'string') && (d.r === null || typeof d.r === 'string');

function connect(): Promise<IDBDatabase> {
  if (db) return Promise.resolve(db);
  let q: IDBOpenDBRequest; try { if (typeof indexedDB === 'undefined' || !indexedDB) throw 0; q = indexedDB.open(DB, 1); } catch { return Promise.reject(new Missing()); }
  return new Promise((ok, no) => {
    q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('save')) q.result.createObjectStore('save'); };
    q.onsuccess = () => { const d = q.result; d.onclose = d.onversionchange = () => { try { d.close(); } catch { /* gone already */ } if (db === d) db = null; }; db = d; ok(d); }; q.onerror = () => no(q.error);
  });
}
/** A tablet's database can stop answering after a sleep: every use has a time limit, then a fresh connection and one more try. */
async function using<T>(f: (d: IDBDatabase) => Promise<T>, ms = 3000): Promise<T> {
  for (let i = 0; ; i++) try { return await within(connect().then(f), ms); } catch (e) { if (e instanceof Newer || e instanceof Missing) throw e; try { db?.close(); } catch { /* gone already */ } db = null; if (i) throw e; }
}
const read = () => using(d => new Promise<Doc | null>((ok, no) => { const q = d.transaction('save').objectStore('save').get('doc'); q.onsuccess = () => ok(good(q.result) ? q.result : null); q.onerror = () => no(q.error); }));
/** Compares inside the same write, so an old window can never save over a newer game. */
const write = (doc: Doc) => using(d => new Promise<void>((ok, no) => {
  const t = d.transaction('save', 'readwrite'), s = t.objectStore('save'), q = s.get('doc'); let newer = false;
  q.onsuccess = () => { const c = q.result; if (good(c) && c.by !== me && c.rev > known) { newer = true; t.abort(); } else if (!good(c) || c.by !== me || c.rev < doc.rev) s.put(doc, 'doc'); };
  t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(newer ? new Newer() : t.error || new Error('write'));
}));
const spare = async (doc?: Doc): Promise<Doc | null> => { try { if (typeof caches === 'undefined') return null; return await within((async () => { const c = await caches.open(SPARE); if (doc) { await c.put(SPOT, new Response(JSON.stringify(doc))); return doc; } const r = await c.match(SPOT), d = r && await r.json(); return good(d) ? d : null; })(), 2500); } catch { return null; } };
const local = (doc?: Doc): Doc | null => { try { if (doc) localStorage.setItem(LAST, JSON.stringify(doc)); const d = JSON.parse(localStorage.getItem(LAST) || 'null'); return good(d) ? d : null; } catch { return null; } };
const drop = (...k: string[]) => { try { k.forEach(x => localStorage.removeItem(x)); } catch { /* not allowed here */ } };
const old = (k: Key) => { try { const v = localStorage.getItem(OLD[k]); if (v) JSON.parse(v); return v; } catch { return null; } };

/** Finds the newest copy. `slow` is called when the database will not answer and nothing else was found; it resolves true to stop waiting. */
export async function openStore(slow: () => Promise<boolean>) {
  const here = local(), sp = spare(); let d: Doc | null = null, answered = false; const look = async () => { try { d = await read(); answered = true; } catch (e) { answered = e instanceof Missing; } };
  await look(); const kept = await sp;
  const o = old('p'); if (!answered && !here && !kept && !o) { let stop = false; void slow().then(v => { stop = v; }); while (!answered && !stop) { await look(); if (!answered) await new Promise(f => setTimeout(f, 700)); } }
  // same number, two copies: the database is the one that was compared before writing
  const best = [d, here, kept].filter(good).reduce<Doc | null>((a, b) => (a && a.rev >= b.rev ? a : b), null);
  if (best) { mem.p = best.p; mem.r = best.r; known = best.rev; state.at = best.t; if (best !== d) { dirty = true; } }
  else if (o || old('r')) { mem.p = o; mem.r = old('r'); dirty = moving = true; }
  if (dirty) void flush();
  addEventListener('pagehide', leave); document.addEventListener('visibilitychange', () => { document.hidden ? leave() : void wake(); });
}
export const getItem = (k: Key): any => { try { return JSON.parse(mem[k] || 'null'); } catch { return null; } };
export function setItem(k: Key, v: unknown) { const s = v === null ? null : JSON.stringify(v); if (s === mem[k]) return; mem[k] = s; dirty = true; if (typeof indexedDB === 'undefined' && typeof localStorage === 'undefined') return; clearTimeout(timer); timer = setTimeout(() => void flush(), 60); }

export function flush(): Promise<boolean> {
  return busy ??= (async () => {
    while (dirty && !state.stale) {
      dirty = false; const doc: Doc = { rev: known + 1, by: me, t: Date.now(), ...mem }; let ok = false;
      try {
        await write(doc); known = doc.rev; ok = true; void spare(doc); drop(LAST);
        if (moving) { const b = await read(); if (b && b.p === doc.p && b.r === doc.r) { moving = false; drop(OLD.p, OLD.r); } }
      } catch (e) {
        if (e instanceof Newer) { state.stale = true; tell(); return false; }
        if (!ok) { const l = local(doc), s = await spare(doc); ok = l?.rev === doc.rev || !!s; if (ok) known = doc.rev; }
      }
      const was = state.ok; state.ok = ok; if (ok) state.at = doc.t; else dirty = true; if (was !== ok || ok) tell();
      if (!ok) { clearTimeout(timer); timer = setTimeout(() => void flush(), 6000); return false; }
    }
    return !state.stale;
  })().finally(() => { busy = null; });
}
/** Saves, then reads the save back to be sure. */
export async function saveNow(): Promise<boolean> {
  if (busy) await busy; dirty = true; if (!await flush()) return false; const same = (d: Doc | null) => !!d && d.p === mem.p && d.r === mem.r;
  try { if (same(await read())) return true; } catch { /* look at the other copies */ } return same(local()) || same(await spare());
}
/** The page may be gone in a moment: only localStorage is quick enough to be sure. */
function leave() { if (state.stale || !(dirty || busy)) return; local({ rev: known + 2, by: me, t: Date.now(), ...mem }); dirty = true; void flush(); }
async function wake() { if (state.stale) return; try { const d = await read(); if (d && d.by !== me && d.rev > known) { state.stale = true; tell(); } else if (dirty || !state.ok) { dirty = true; void flush(); } } catch { /* the next save will try again */ } }

declare const __BUILD__: number, __WHEN__: string;
/** Counts up with every change that is published. */
export const BUILD = typeof __BUILD__ === 'undefined' ? 0 : __BUILD__, WHEN = typeof __WHEN__ === 'undefined' ? '' : __WHEN__;
export const versionLine = () => `Version ${BUILD}${WHEN ? `, ${new Date(WHEN).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`;
const get = async (u: string, cache: RequestCache) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { const r = await fetch(u, { cache, signal: c.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.text(); } finally { clearTimeout(t); } };
/** 'new' only once the newer page itself can be fetched, so a refresh is sure to land on it. */
export async function look(): Promise<'same' | 'new' | 'soon' | 'offline'> {
  try { const v = JSON.parse(await get(`./version.json?${Date.now()}`, 'no-store')); if (!(v.build > BUILD)) return 'same'; const m = (await get('./', 'reload')).match(/name="build" content="(\d+)"/); return m && +m[1] > BUILD ? 'new' : 'soon'; } catch { return 'offline'; }
}

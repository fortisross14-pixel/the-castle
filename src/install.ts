/** Putting the game on a home screen, and carrying progress there. */
type Ask = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let ask: Ask | null = null, done = false; const heard: (() => void)[] = [];
const framed = (() => { try { return self !== top; } catch { return true; } })();
const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua), firefox = /Firefox/.test(ua), safari = /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
const running = () => ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches) || (navigator as any).standalone === true;
const web = /^https?:$/.test(location.protocol);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e as Ask; heard.forEach(f => f()); });
addEventListener('appinstalled', () => { ask = null; done = true; heard.forEach(f => f()); });
/** Tells the title screen when the browser changes its mind about installing. */
export const onInstallChange = (f: () => void) => { heard.push(f); };
/** False inside another page, once installed, or where the browser has no such thing. */
export const canInstall = () => web && !framed && !done && !running() && (!!ask || ios || android || !firefox);
export const isIos = ios;
/** Opens the browser's own dialog where there is one; otherwise returns the steps to show. */
export async function install(): Promise<string[] | null> {
  if (ask) { const a = ask; ask = null; await a.prompt(); if ((await a.userChoice).outcome === 'accepted') done = true; heard.forEach(f => f()); return null; }
  if (ios) return ['Tap the Share button in your browser.', 'Choose Add to Home Screen, then Add.'];
  if (android) return ['Open your browser’s menu.', 'Choose Install app or Add to Home screen.'];
  if (safari) return ['Open the File menu.', 'Choose Add to Dock.'];
  return ['Look for the install icon in the address bar, or open the browser menu.', 'Choose Install Wyrmlight.'];
}
/** Offline play, and always the newest version when online. */
export function goOffline() { if (import.meta.env.PROD && web && !framed && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { /* the game works without it */ }); }

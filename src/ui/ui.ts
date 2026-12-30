/** Every panel, button and number on screen. Reads the game, calls back into main.ts. */
import { BOON, BUILD, FOE, KEEP, TERRAIN } from '../sim/defs.ts';
import type { BKind, Boon, EKind, Terrain } from '../sim/defs.ts';
import { WORLD } from '../sim/levels.ts';
import { canBuyAny, canUpgrade, chestCount } from '../sim/meta.ts';
import { saveNow, state as saving } from '../store.ts';
import { look, versionLine } from '../version.ts';
import { canInstall, install, isIos } from '../install.ts';
import { medalLine } from '../sim/game.ts';
import type { Building, Game, Tile } from '../sim/game.ts';
import type { Profile } from '../profile.ts';
import { icon } from './icons.ts';

export interface Hooks {
  build(t: Tile, k: BKind): void; preview(t: Tile | null, k: BKind | null): void; raise(t: Tile): void; upgrade(b: Building, spec?: string): void; sell(b: Building): void; mend(): void; close(): void;
  night(): void; assault(): void; dive(): void; ult(): void; pause(): void; resume(): void; quit(): void; begin(): void; tab(t: string): void; code(): string; check(t: string): { bad: boolean; line: string }; use(t: string): Promise<boolean>; fix(): void; cont(): void; set(): void; tap(): void; no(): void;
  thumb(k: BKind | 'keep' | EKind | Terrain, l?: number, s?: string): string;
}
const $ = (h: string) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild as HTMLElement; };
const cost = (n: number) => `<span class="cost">${icon('coin')}${n}</span>`;
/** Every world has its own words for the same ground. */
export const landName = (g: Game, t: Terrain) => WORLD[g.lv.world].names[t] ?? TERRAIN[t].name;
export const buildName = (g: Game, k: BKind) => (k === 'mill' ? WORLD[g.lv.world].names.mill : undefined) ?? BUILD[k].name;
export const foeName = (g: Game, k: EKind) => (k === 'heart' ? WORLD[g.lv.world].heart : FOE[k].name);
const n0 = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);

export class UI {
  root = document.getElementById('ui')!; h: Hooks; p: Profile;
  top!: HTMLElement; bars!: HTMLElement; dock!: HTMLElement; pad!: HTMLElement; xp!: HTMLElement; boss!: HTMLElement; combo!: HTMLElement; stick!: HTMLElement; coachEl!: HTMLElement; banner!: HTMLElement; sheet: HTMLElement | null = null; modal: HTMLElement | null = null; title: HTMLElement | null = null;
  private refs: Record<string, HTMLElement> = {}; private floats: { el: HTMLElement; t: number; x: number; y: number; z: number; d: number }[] = []; private marks: HTMLElement[] = []; private shown = { gold: -1, coach: '', combo: 0 }; private bt = 0;

  constructor(h: Hooks, p: Profile) {
    this.h = h; this.p = p;
    this.root.append(
      this.xp = $('<div id="xp" class="hide"><i></i></div>'),
      this.top = $(`<div id="top" class="hide"><div class="pill gold"><span>${icon('coin')}</span><span class="num" data-r="gold">0</span><small data-r="inc"></small></div><div class="pill" id="when"><h2 data-r="day"></h2><small data-r="sub"></small></div><button class="round" aria-label="Pause">${icon('pause')}</button></div>`),
      this.bars = $(`<div id="bars" class="hide"><div class="bar kp"><u></u><i></i><span>${icon('keep')}<b class="num" data-r="khp"></b></span></div><div class="bar dr"><u></u><i></i><span>${icon('flame')}<b class="num" data-r="dhp"></b></span></div></div>`),
      this.boss = $('<div id="boss" class="hide"><h3></h3><div class="bar"><u></u><i></i></div></div>'),
      this.combo = $('<div id="combo" class="hide"></div>'),
      this.dock = $('<div id="dock" class="hide"></div>'),
      this.pad = $(`<div id="pad" class="hide"><button class="act" id="bDive" aria-label="Dive"><span class="fill"></span>${icon('dive')}<b></b></button><button class="act" id="bUlt" aria-label="Inferno"><span class="fill"></span>${icon('inferno')}</button></div>`),
      this.stick = $('<div id="stick" class="hide"><i></i></div>'),
      this.coachEl = $('<div id="coach" class="hide" role="status"></div>'),
      this.banner = $('<div id="banner" class="hide" role="status"></div>'),
    );
    this.root.querySelectorAll('[data-r]').forEach(e => { this.refs[(e as HTMLElement).dataset.r!] = e as HTMLElement; });
    this.top.querySelector('.round')!.addEventListener('click', () => h.pause());
    const press = (id: string, f: () => void) => { const b = this.pad.querySelector(id)!; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); }); };
    press('#bDive', () => h.dive()); press('#bUlt', () => h.ult());
  }
  show(e: HTMLElement, on: boolean) { e.classList.toggle('hide', !on); }
  /** Which cluster of controls is on screen. */
  mode(m: 'none' | 'day' | 'night') { this.show(this.top, m !== 'none'); this.show(this.bars, m !== 'none'); this.show(this.dock, m === 'day'); this.show(this.pad, m === 'night'); this.show(this.xp, m === 'night'); this.bars.querySelector('.dr')!.classList.toggle('hide', m !== 'night'); if (m !== 'night') { this.show(this.boss, false); this.show(this.combo, false); this.show(this.stick, false); this.marks.forEach(x => this.show(x, false)); } if (m !== 'day') this.closeSheet(); }

  // ------------------------------------------------------------ hud

  hud(g: Game) {
    const R = this.refs, gold = Math.floor(g.gold);
    if (gold !== this.shown.gold) { if (gold > this.shown.gold) { const e = this.top.querySelector('.gold') as HTMLElement; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } this.shown.gold = gold; R.gold.textContent = String(gold); }
    const night = g.fighting();
    R.inc.textContent = night ? '' : `+${g.dawnIncome()}`; R.day.textContent = g.phase === 'assault' ? 'The siege' : `${night ? 'Night' : 'Day'} ${g.day}`;
    R.sub.textContent = g.phase === 'assault' ? (g.heartOpen ? 'Break the Heart' : `Wards left: ${g.enemies.filter(e => e.kind === 'ward').length}`) : night ? `${g.enemies.length + g.groups.reduce((s, q) => s + q.count - q.sent, 0)} foes left` : g.lv.goal === 'hold' ? (g.day >= g.lv.nights ? 'The last night' : `Hold ${g.lv.nights} nights`) : g.day < g.openDay ? `Siege from day ${g.openDay}` : g.day >= g.lastDay ? 'The last day' : `${g.lastDay - g.day} ${g.lastDay - g.day === 1 ? 'day' : 'days'} left`;
    const set = (el: Element, f: number) => { f = Math.max(0, Math.min(1, f)); (el.querySelector('i') as HTMLElement).style.transform = (el.querySelector('u') as HTMLElement).style.transform = `scaleX(${f})`; el.classList.toggle('low', f < 0.3); };
    const [k, d] = [...this.bars.children]; set(k, g.keep.hp / g.keep.max); R.khp.textContent = String(Math.ceil(g.keep.hp));
    if (night) {
      const q = g.dragon; set(d, q.hp / q.max); R.dhp.textContent = q.down > 0 ? `Back in ${Math.ceil(q.down)}` : String(Math.ceil(q.hp));
      (this.xp.firstElementChild as HTMLElement).style.transform = `scaleX(${q.xp / q.need})`;
      const u = this.pad.querySelector('#bUlt') as HTMLElement, v = this.pad.querySelector('#bDive') as HTMLElement; u.style.setProperty('--v', String(q.fury / 100)); u.classList.toggle('on', q.fury >= 100);
      v.style.setProperty('--v', String(q.charges >= g.mods.dives ? 1 : 1 - q.dashCd / g.mods.diveCd)); v.classList.toggle('no', q.charges < 1); v.querySelector('b')!.textContent = g.mods.dives > 1 ? String(q.charges) : '';
      const b = g.enemies.find(e => FOE[e.kind].boss && (e.kind !== 'heart' || g.heartOpen)); this.show(this.boss, !!b); if (b) { this.boss.querySelector('h3')!.textContent = foeName(g, b.kind); set(this.boss.querySelector('.bar')!, b.hp / b.max); this.boss.querySelector('.bar')!.classList.remove('low'); }
      const c = g.combo; this.show(this.combo, c >= 8); if (c >= 8 && c !== this.shown.combo) { this.combo.innerHTML = `${c}<small>in a row</small>`; this.combo.style.transform = `scale(${1 + Math.min(0.5, c / 160)})`; } this.shown.combo = c;
    }
  }
  dayDock(g: Game) {
    const last = g.day >= g.lastDay && g.lv.goal === 'siege', can = g.day >= g.openDay; this.dock.innerHTML = '';
    const foes = g.preview().map(f => `<div class="foe${FOE[f.kind].boss ? ' boss' : ''}"><img alt="${FOE[f.kind].name}" src="${this.h.thumb(f.kind)}"><b class="num">${FOE[f.kind].boss && f.count === 1 ? '' : f.count}</b></div>`).join('');
    if (!last) { const t = $(`<button id="tonight" aria-label="Tonight's foes"><span>Tonight</span>${foes}</button>`); t.addEventListener('click', () => { this.h.tap(); this.foes(g); }); this.dock.append(t); }
    if (can) { const a = $(`<button class="big hot">${icon('sword')}${last ? 'Storm the citadel' : 'Siege'}</button>`); a.addEventListener('click', () => { this.h.tap(); this.siege(g); }); this.dock.append(a); }
    if (!last) { const b = $(`<button class="big" id="bNight">${icon('moon')}Nightfall</button>`); b.addEventListener('click', () => this.h.night()); this.dock.append(b); }
  }
  float(text: string, x: number, y: number, z: number, delay = 0, color = '') { if (this.floats.length > 26) return; const el = $(`<div class="float">${text}</div>`); if (color) el.style.color = color; el.style.opacity = '0'; this.root.append(el); this.floats.push({ el, t: -delay, x, y, z, d: 1.15 }); }
  frame(dt: number, project: (x: number, y: number, z: number) => { x: number; y: number }) {
    for (const f of this.floats) { f.t += dt; if (f.t < 0) continue; const k = f.t / f.d, s = project(f.x, f.y, f.z), pop = Math.min(1, f.t * 7); f.el.style.opacity = String(k < 0.65 ? 1 : Math.max(0, 1 - (k - 0.65) / 0.35)); f.el.style.transform = `translate(${s.x}px,${s.y - 46 * (1 - (1 - k) * (1 - k))}px) translate(-50%,-50%) scale(${0.5 + pop * 0.5 + Math.sin(pop * 3.14) * 0.3})`; }
    this.floats = this.floats.filter(f => { if (f.t > f.d) { f.el.remove(); return false; } return true; });
    if (this.bt > 0) { this.bt -= dt; if (this.bt <= 0.5) this.banner.classList.add('out'); if (this.bt <= 0) this.show(this.banner, false); }
  }
  say(title: string, line = '', dur = 2.4, img = '', low = false) { this.banner.className = low ? 'lo' : ''; this.banner.innerHTML = `${img ? `<img alt="" src="${img}">` : ''}<h1></h1><p></p>`; this.banner.querySelector('h1')!.textContent = title; this.banner.querySelector('p')!.textContent = line; if (title.length > 17) this.banner.classList.add('long'); void this.banner.offsetWidth; this.banner.classList.add('in'); this.bt = dur; }
  hush() { this.bt = Math.min(this.bt, 0.01); }
  coach(t: string) { if (t === this.shown.coach) return; this.shown.coach = t; this.show(this.coachEl, false); if (t) { this.coachEl.textContent = t; void this.coachEl.offsetWidth; this.show(this.coachEl, true); } }
  /** Arrows at the screen edge for trouble you cannot see. */
  markers(list: { x: number; y: number; n: string; home?: boolean }[], w: number, h: number) {
    const m = 40; let i = 0;
    for (const t of list) {
      if (t.x > 8 && t.x < w - 8 && t.y > 8 && t.y < h - 8) continue; if (i >= 6) break;
      let e = this.marks[i]; if (!e) { e = $('<div class="mark"></div>'); this.root.append(e); this.marks.push(e); } i++;
      const cx = w / 2, cy = h / 2, dx = t.x - cx, dy = t.y - cy, k = Math.min((cx - m) / Math.max(1, Math.abs(dx)), (cy - m - 60) / Math.max(1, Math.abs(dy))); e.style.transform = `translate(${cx + dx * k}px,${cy + dy * k}px)`; e.style.setProperty('--a', `${Math.atan2(dx, -dy)}rad`); e.className = 'mark' + (t.home ? ' home' : ''); e.innerHTML = t.home ? icon('keep') : t.n;
    }
    for (; i < this.marks.length; i++) this.show(this.marks[i], false);
  }
  joy(on: boolean, x = 0, y = 0, dx = 0, dy = 0) { this.show(this.stick, on); if (on) { this.stick.style.left = x + 'px'; this.stick.style.top = y + 'px'; (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; } }

  // ------------------------------------------------------------ day sheets

  closeSheet() { if (this.sheet) { this.sheet.remove(); this.sheet = null; this.h.preview(null, null); if (!this.title) this.dock.style.visibility = ''; } }
  private open(html: string) { const anim = !this.sheet; this.sheet?.remove(); this.sheet = $(`<div id="sheet">${html}</div>`); if (!anim) this.sheet.style.animation = 'none'; this.root.append(this.sheet); this.dock.style.visibility = 'hidden'; return this.sheet; }
  private on(q: string, f: () => void) { this.sheet?.querySelector(q)?.addEventListener('click', f); }

  landSheet(g: Game, t: Tile) {
    const c = g.raiseCost(t), T = TERRAIN[t.terrain];
    this.open(`<div class="hd"><img alt="" src="${this.h.thumb(t.terrain)}"><div><h2>${landName(g, t.terrain)}</h2><p>${T.line}</p></div><button class="big ${g.gold < c ? 'off' : ''}">Raise ${cost(c)}</button></div>`);
    this.on('.big', () => this.h.raise(t));
  }
  buildSheet(g: Game, t: Tile, sel: BKind | null = null) {
    const opts = g.options(t); if (!opts.length) { this.open(`<div class="hd"><img alt="" src="${this.h.thumb(t.terrain)}"><div><h2>${landName(g, t.terrain)}</h2><p>${TERRAIN[t.terrain].line}</p></div></div>`); return; }
    const prev = this.sheet?.querySelector('.cards')?.scrollLeft ?? 0;
    const d = sel && BUILD[sel]; const inc = sel && BUILD[sel].income ? g.incomeOf(sel, 1, t) : 0;
    const head = d ? `<div class="hd"><div><h2>${buildName(g, sel!)}</h2><p>${inc ? `Pays <b style="color:var(--gold)">${inc} gold</b> every dawn here.` : d.line}</p></div><button class="big ${g.gold < g.buildCost(sel!) ? 'off' : ''}">Build ${cost(g.buildCost(sel!))}</button></div>` : `<div class="hd"><div><h2>${landName(g, t.terrain)}</h2><p>${TERRAIN[t.terrain].line}</p></div></div>`;
    const s = this.open(head + `<div class="cards">${opts.map(k => `<button class="card ${g.gold < g.buildCost(k) ? 'poor' : ''} ${k === sel ? 'sel' : ''}" data-k="${k}"><img alt="" src="${this.h.thumb(k)}"><span>${buildName(g, k)}</span><em class="num">${cost(g.buildCost(k))}</em></button>`).join('')}</div>`);
    const cs = s.querySelector('.cards')!; cs.scrollLeft = prev;
    cs.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => { const k = (c as HTMLElement).dataset.k as BKind; if (k === sel) { this.h.build(t, k); return; } this.h.tap(); this.h.preview(t, k); this.buildSheet(g, t, k); }));
    if (sel) this.on('.hd .big', () => this.h.build(t, sel));
  }
  private stats(b: Building, l: number, g: Game): [string, string][] {
    const o: [string, string][] = [], i = l - 1; if (b.kind === 'keep') return [['Health', String(Math.round(KEEP.hp[i] * b.max / KEEP.hp[b.lvl - 1]))], ['Arrow damage', String(Math.round(KEEP.dmg[i] * 1.5))], ['Dawn gold', String(8 + 6 * l)]];
    const d = BUILD[b.kind];
    if (d.income) o.push(['Dawn gold', String(g.incomeOf(b.kind, l, b.tile))]);
    if (d.dmg && d.rate) o.push(['Damage a second', String(n0(d.dmg[i] * d.rate[i] * b.dmgMul * 1.5 * b.haste * g.towerRate * (b.spec === 'volley' ? 3 : 1))) + (b.kind === 'lance' ? ` to ${n0(d.dmg[i] * b.dmgMul * 1.5 * b.haste * g.towerRate * (b.spec === 'zenith' ? 10 : 5))}` : '')]);
    if (d.range) o.push(['Range', String(n0(d.range[i] * b.rangeMul))]);
    if (b.kind === 'beacon') o.push(['Faster fire', Math.round(d.rate![i] * 100 * b.magic) + '%']); if (b.kind === 'roost') o.push(['Breath', '+' + Math.round(d.dmg![i] * 100 * b.magic) + '%']); if (b.kind === 'barracks') o.push(['Knights', String(1 + l + g.has('oath'))]);
    o.push(['Health', String(Math.round(d.hp[i] * b.max / d.hp[b.lvl - 1]))]); return o;
  }
  towerSheet(g: Game, b: Building) {
    const keep = b.kind === 'keep', d = keep ? null : BUILD[b.kind as BKind], block = g.upBlock(b), max = block === 'max', a = this.stats(b, b.lvl, g), z = max ? a : this.stats(b, b.lvl + 1, g);
    const name = keep ? KEEP.names[b.lvl - 1] : b.spec ? d!.spec!.find(s => s.id === b.spec)!.name : buildName(g, b.kind as BKind), spec = !keep && b.lvl === 2 && d!.spec && !block.includes('keep');
    let act = '';
    if (max) act = '<button class="big alt" disabled>Fully built</button>'; else if (block === 'keep') act = `<button class="big alt" disabled>${icon('lock')}Upgrade the keep first</button>`; else if (!spec) act = `<button class="big up ${block ? 'off' : ''}">${icon('up')}${keep ? 'Raise the ' + KEEP.names[b.lvl] : 'Upgrade'} ${cost(g.upCost(b))}</button>`;
    const mend = keep && g.mendCost() > 0 ? `<button class="big alt mend ${g.gold < g.mendCost() ? 'off' : ''}">Mend ${cost(g.mendCost())}</button>` : '';
    const line = keep ? (b.lvl < 4 ? `Lets other buildings reach level ${Math.min(3, b.lvl + 1)}.` : 'If it falls, all is lost.') : b.spec ? d!.spec!.find(s => s.id === b.spec)!.line : d!.line;
    this.open(`<div class="hd"><img alt="" src="${this.h.thumb(b.kind, b.lvl, b.spec)}"><div><h2>${name}</h2><p>${line}</p></div>${keep ? '' : `<button class="big alt sell">Sell ${cost(g.refund(b))}</button>`}</div>
      <div class="stats">${a.map(([k, v], i) => `<span><s>${k}</s> ${v}${v !== z[i][1] ? ` <b>${icon('up')}${z[i][1]}</b>` : ''}</span>`).join('')}</div>
      <div class="row">${spec ? d!.spec!.map(s => `<button class="spec ${block ? 'off' : ''}" data-s="${s.id}"><h3>${s.name}</h3><p>${s.line} ${cost(g.upCost(b))}</p></button>`).join('') : mend + act}</div>`);
    this.on('.up', () => this.h.upgrade(b)); this.on('.sell', () => this.h.sell(b)); this.on('.mend', () => this.h.mend()); this.sheet!.querySelectorAll('.spec').forEach(e => e.addEventListener('click', () => this.h.upgrade(b, (e as HTMLElement).dataset.s)));
  }
  foes(g: Game) { this.open(`<div class="hd" style="min-height:0"><div><h2>Tonight</h2></div></div>${g.preview().map(f => `<div class="hd"><img alt="" src="${this.h.thumb(f.kind)}"><div><b>${FOE[f.kind].name}${f.count > 1 ? ` × ${f.count}` : ''}</b><p>${FOE[f.kind].line}</p></div></div>`).join('')}`); }

  // ------------------------------------------------------------ modals

  closeModal() { this.modal?.remove(); this.modal = null; }
  private pop(html: string, id = '') { this.closeModal(); this.modal = $(`<div class="modal" ${id ? `id="${id}"` : ''} role="dialog">${html}</div>`); this.root.append(this.modal); return this.modal; }

  draft(g: Game, offer: Boon[], why: string, pick: (id: string) => void, reroll?: () => void) {
    const m = this.pop(`<h1>${why}</h1><div class="boons">${offer.map((b, i) => {
      const have = g.has(b.id), fz = BOON && Object.values(BOON).filter(f => f.needs && !g.has(f.id) && f.needs.some(n => n[0] === b.id) && f.needs.some(n => n[0] !== b.id && g.has(n[0]) >= n[1])).map(f => f.name)[0];
      return `<button class="boon ${b.rar}" data-i="${b.id}" style="animation-delay:${i * 0.08}s"><span class="ic">${icon(b.icon)}</span><h3>${b.name}</h3><p>${b.line}</p>${b.rar === 'fusion' ? '<span class="tag">Fusion</span>' : b.max > 1 ? `<span class="pips">${Array.from({ length: b.max }, (_, j) => `<i class="${j <= have ? 'f' : ''}"></i>`).join('')}</span>` : `<span class="tag">${b.rar === 'epic' ? 'Epic' : 'Rare'}</span>`}${fz && b.rar !== 'fusion' ? `<span class="fz">Leads to ${fz}</span>` : ''}</button>`;
    }).join('')}</div>${reroll ? `<button class="big alt rr">${icon('dice')}Reroll</button>` : ''}`);
    const t0 = performance.now(); // a thumb already dragging must not pick a card by accident
    m.querySelectorAll('.boon').forEach(b => b.addEventListener('click', () => { if (performance.now() - t0 < 350) return; pick((b as HTMLElement).dataset.i!); }));
    m.querySelector('.rr')?.addEventListener('click', () => reroll!());
  }
  siege(g: Game) {
    const r = g.readiness(), w = r < 0.3 ? 'Hopeless' : r < 0.5 ? 'Grim' : r < 0.68 ? 'Risky' : r < 0.85 ? 'Fair' : 'Strong';
    const m = this.pop(`<h1>Storm ${WORLD[g.lv.world].citadel.replace('The ', 'the ')}?</h1><div class="gauge"><i style="left:${4 + r * 92}%"></i></div><p><b style="color:var(--bone);font-size:24px">Odds: ${w}</b></p><p>${g.armySize()} knights will march. Break three wards, then the Heart. If your keep falls, the run ends.</p><div class="tiny" style="width:min(400px,100%)"><button class="big alt no">Not yet</button><button class="big hot go">March</button></div>`);
    m.querySelector('.no')!.addEventListener('click', () => { this.h.tap(); this.closeModal(); }); m.querySelector('.go')!.addEventListener('click', () => { this.closeModal(); this.h.assault(); });
  }
  pauseMenu(g: Game) {
    const own = Object.entries(g.boons).map(([k, n]) => `<span>${icon(BOON[k].icon)}${BOON[k].name}${n > 1 ? ' ' + n : ''}</span>`).join('');
    const m = this.pop(`<h1>${g.lv.id} ${g.lv.name}</h1><ul class="md">${['Win the level', ...g.lv.medals.map(medalLine)].map((t, i) => { const v = i ? g.medal(g.lv.medals[i - 1]) : 'open'; return `<li class="${v === 'ok' ? 'f' : v === 'no' ? 'no' : ''}">${icon(v === 'no' ? 'x' : 'medal')}<span>${t}</span></li>`; }).join('')}</ul><div class="mine">${own}</div>${this.settings()}<div class="tiny" style="width:min(400px,100%)"><button class="big alt q">Leave</button><button class="big r">Resume</button></div><p>Your castle is saved every dawn.</p>`);
    this.bindSettings(m); m.querySelector('.r')!.addEventListener('click', () => this.h.resume()); m.querySelector('.q')!.addEventListener('click', () => this.h.quit());
  }
  private settings() { const p = this.p; return `<div class="set"><label for="sM">Music<input id="sM" type="range" min="0" max="1" step=".05" value="${p.music}"></label><label for="sS">Sounds<input id="sS" type="range" min="0" max="1" step=".05" value="${p.sfx}"></label><label for="sK">Screen shake<input id="sK" type="checkbox" ${p.shake ? 'checked' : ''}></label><label for="sF">Bright flashes<input id="sF" type="checkbox" ${p.flash ? 'checked' : ''}></label></div>`; }
  private bindSettings(m: HTMLElement) { const v = (i: string) => m.querySelector('#' + i) as HTMLInputElement, f = () => { this.p.music = +v('sM').value; this.p.sfx = +v('sS').value; this.p.shake = v('sK').checked; this.p.flash = v('sF').checked; this.h.set(); }; ['sM', 'sS', 'sK', 'sF'].forEach(i => v(i).addEventListener('input', f)); }

  private savedLine() { if (!saving.ok) return 'Not saved'; if (!saving.at) return 'Nothing to save yet'; const d = new Date(saving.at), t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); return `Saved ${d.toDateString() === new Date().toDateString() ? `today at ${t}` : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${t}`}`; }
  settingsSheet() {
    const m = this.pop(`<h1>Settings</h1>${this.settings()}<div class="set kv"><div><span class="sv">${this.savedLine()}</span><button class="big alt sn">Save now</button></div><div><span class="vr">${versionLine()}</span>${self === top ? '<button class="big alt up2">Look for update</button>' : ''}</div></div><div class="tiny" style="width:min(400px,100%)"><button class="big alt mv">Move my progress</button><button class="big ok2">Done</button></div>`); m.classList.add('solid'); this.bindSettings(m);
    m.querySelector('.ok2')!.addEventListener('click', () => { this.h.tap(); this.closeModal(); }); m.querySelector('.mv')!.addEventListener('click', () => { this.h.tap(); this.moveSheet(); });
    m.querySelector('.sn')!.addEventListener('click', async () => { this.h.tap(); const l = m.querySelector('.sv')!; l.textContent = 'Saving…'; l.textContent = await saveNow() ? `${this.savedLine()}, and checked` : 'Could not save'; });
    m.querySelector('.up2')?.addEventListener('click', async e => {
      const b = e.target as HTMLButtonElement, l = m.querySelector('.vr')!; this.h.tap(); b.disabled = true; l.textContent = 'Looking…'; const r = await look(); if (!m.isConnected) return;
      if (r === 'new') { l.textContent = 'Updating…'; if (await saveNow()) { location.reload(); return; } l.textContent = 'Could not save your game first, so nothing was changed'; } else l.textContent = r === 'same' ? `${versionLine()} is the newest` : r === 'soon' ? 'A new version is on its way. Try again in a minute' : 'No internet right now'; b.disabled = false;
    });
  }
  /** Progress as a file; a tablet's share sheet where there is one. */
  private async file() { const f = new File([this.h.code()], 'wyrmlight-save.txt', { type: 'text/plain' }); if (isIos && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch { return false; } } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; }
  /** Progress lives in one browser; this carries it to another. */
  moveSheet() {
    const m = this.pop(`<h1>Move my progress</h1><p>Copy it or save a file here, then paste or open it in the other place.</p><div class="tiny" style="width:min(400px,100%)"><button class="big cp">Copy</button><button class="big fl2">Save a file</button></div><label class="pst" for="code">Paste progress here<textarea id="code" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea></label><button class="big alt of">Open a file</button><input class="hide" type="file" accept=".txt,text/plain" aria-label="Open a file"><p class="msg" role="status"></p><div class="tiny" style="width:min(400px,100%)"><button class="big alt bk2">Back</button><button class="big use" disabled>Use it</button></div>`); m.classList.add('solid');
    const t = m.querySelector('textarea')!, u = m.querySelector('.use') as HTMLButtonElement, msg = m.querySelector('.msg')!, inp = m.querySelector('input')!; let sure = false;
    const typed = () => { u.disabled = !t.value.trim(); sure = false; u.textContent = 'Use it'; msg.textContent = ''; }; t.addEventListener('input', typed); m.querySelector('.bk2')!.addEventListener('click', () => { this.h.tap(); this.settingsSheet(); });
    m.querySelector('.cp')!.addEventListener('click', async () => { this.h.tap(); const c = this.h.code(); try { await navigator.clipboard.writeText(c); msg.textContent = 'Copied. Paste it in the other place.'; } catch { t.value = c; t.focus(); t.select(); msg.textContent = 'Select all of this text and copy it.'; } });
    m.querySelector('.fl2')!.addEventListener('click', async () => { this.h.tap(); if (await this.file()) msg.textContent = 'Saved as wyrmlight-save.txt.'; }); m.querySelector('.of')!.addEventListener('click', () => { this.h.tap(); inp.click(); });
    const use = async () => { const e = this.h.check(t.value); if (e.bad) { msg.textContent = 'That is not Wyrmlight progress. Copy all of it and try again.'; this.h.no(); return; } if (!sure) { sure = true; msg.textContent = `${e.line} It replaces what is here.`; u.textContent = 'Replace'; return; } if (!await this.h.use(t.value)) msg.textContent = 'Could not save it here, so nothing was changed.'; };
    u.addEventListener('click', () => void use()); inp.addEventListener('change', async () => { const f = inp.files?.[0]; if (!f) return; t.value = (await f.text()).slice(0, 2e6); inp.value = ''; typed(); void use(); });
  }
  private warnEl: HTMLElement | null = null;
  /** Stays on screen for as long as saving fails. */
  warn(on: boolean) { if (on === !!this.warnEl) return; this.warnEl?.remove(); this.warnEl = null; if (on) { this.warnEl = $('<button id="warn" role="alert">Your progress is not being saved. Tap here.</button>'); this.root.append(this.warnEl); this.warnEl.addEventListener('click', () => this.h.fix()); } }
  failSheet(done: () => void) {
    const m = this.pop('<h1>Not saving</h1><p>This browser has no room left, or does not allow games to save. Keep a file now, so nothing is lost.</p><p class="msg" role="status"></p><div class="tiny" style="width:min(400px,100%)"><button class="big alt ag">Try again</button><button class="big fl2">Save a file</button></div><button class="big alt ok2">Keep playing</button>'); m.classList.add('solid'); const msg = m.querySelector('.msg')!;
    m.querySelector('.ag')!.addEventListener('click', async () => { this.h.tap(); msg.textContent = 'Trying…'; msg.textContent = await saveNow() ? 'Saved. All is well again.' : 'Still not saving.'; }); m.querySelector('.fl2')!.addEventListener('click', async () => { this.h.tap(); if (await this.file()) msg.textContent = 'Open it later under Settings, Move my progress.'; }); m.querySelector('.ok2')!.addEventListener('click', () => { this.h.tap(); done(); });
  }
  staleSheet() { if (this.root.querySelector('#stale')) return; const m = $('<div class="modal solid" id="stale" role="alertdialog"><h1>A newer game exists</h1><p>You played in another window after this one. Load that game, so nothing newer is lost.</p><button class="big">Load the newest</button></div>'); this.root.append(m); m.querySelector('.big')!.addEventListener('click', () => location.reload()); }
  async installSheet() {
    const steps = await install(); if (!steps) return; const p = this.p, some = p.runs > 0 || Object.keys(p.levels).length > 0;
    const m = this.pop(`<h1>Install Wyrmlight</h1><ol class="steps">${steps.map(s => `<li>${s}</li>`).join('')}${isIos && some ? '<li>Bring your progress along: copy it now, then paste it in the installed game, under Settings.</li>' : ''}</ol>${isIos && some ? '<button class="big alt cp">Copy my progress</button>' : ''}<button class="big ok2">Done</button>`); m.classList.add('solid');
    m.querySelector('.ok2')!.addEventListener('click', () => { this.h.tap(); this.closeModal(); }); m.querySelector('.cp')?.addEventListener('click', async e => { const b = e.target as HTMLElement; this.h.tap(); try { await navigator.clipboard.writeText(this.h.code()); b.textContent = 'Copied'; } catch { this.moveSheet(); } });
  }
  held: { level: string; day: number } | null = null;
  titleScreen(run: { level: string; day: number } | null) {
    this.held = run;
    this.closeModal(); this.title?.remove(); const p = this.p, first = !p.runs && !Object.keys(p.levels).length;
    const T = (t: string, ic: string, name: string, n: number) => `<button class="tile" data-t="${t}">${icon(ic)}<span>${name}</span>${n ? `<b class="num">${n > 9 ? '9+' : n}</b>` : ''}</button>`;
    this.title = $(`<div id="title"><div><h1>Wyrmlight</h1><p>One castle. One dragon. One last light.</p></div><div class="go">${run ? `<button class="big c">${icon('flame')}Continue ${run.level}, day ${run.day}</button>` : `<button class="big n">${icon('flame')}${first ? 'Take flight' : 'Play'}</button>`}
      <div class="tiles">${T('map', 'globe', 'World', 0)}${T('stars', 'star', 'Stars', canBuyAny(p))}${T('rider', 'helm', 'Rider', Object.keys(p.gear).filter(i => canUpgrade(p, i)).length)}${T('chests', 'chest', 'Chests', chestCount(p))}</div>
      <div class="tiny low">${canInstall() ? `<button class="big alt in2">${icon('down')}Install</button>` : ''}<button class="big alt o">${icon('gear')}Settings</button></div></div></div>`);
    this.root.append(this.title); const q = (s: string, f: () => void) => this.title!.querySelector(s)?.addEventListener('click', f); q('.c', () => this.h.cont()); q('.n', () => this.h.begin()); q('.o', () => { this.h.tap(); this.settingsSheet(); }); q('.in2', () => { this.h.tap(); void this.installSheet(); });
    this.title.querySelectorAll('.tile').forEach(e => e.addEventListener('click', () => this.h.tab((e as HTMLElement).dataset.t!)));
  }
  leaveTitle() { this.title?.remove(); this.title = null; this.closeModal(); }
}

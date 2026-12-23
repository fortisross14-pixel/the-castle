/** Every panel, button and number on screen. Reads the game, calls back into main.ts. */
import { BOON, BREEDS, BUILD, DREAD, FOE, KEEP, STARS, TERRAIN } from '../sim/defs.ts';
import type { BKind, Boon, Breed, EKind, Star, Terrain } from '../sim/defs.ts';
import { ASSAULT_DAY, LAST_DAY } from '../sim/game.ts';
import type { Building, Game, Tile } from '../sim/game.ts';
import type { Profile } from '../profile.ts';
import { icon } from './icons.ts';

export interface Hooks {
  build(t: Tile, k: BKind): void; preview(t: Tile | null, k: BKind | null): void; raise(t: Tile): void; upgrade(b: Building, spec?: string): void; sell(b: Building): void; mend(): void; close(): void;
  night(): void; assault(): void; dive(): void; ult(): void; pause(): void; resume(): void; quit(): void; play(breed: Breed, dread: number): void; cont(): void; stars(): void; home(): void; buy(s: Star): void; set(): void; tap(): void; no(): void;
  thumb(k: BKind | 'keep' | EKind | Terrain, l?: number, s?: string): string;
}
const $ = (h: string) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild as HTMLElement; };
const cost = (n: number) => `<span class="cost">${icon('coin')}${n}</span>`;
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
    R.sub.textContent = g.phase === 'assault' ? (g.heartOpen ? 'Break the Heart' : `Wards left: ${g.enemies.filter(e => e.kind === 'ward').length}`) : night ? `${g.enemies.length + g.groups.reduce((s, q) => s + q.count - q.sent, 0)} foes left` : g.day < ASSAULT_DAY ? `Siege from day ${ASSAULT_DAY}` : g.day >= LAST_DAY ? 'The last day' : `${LAST_DAY - g.day} days left`;
    const set = (el: Element, f: number) => { f = Math.max(0, Math.min(1, f)); (el.querySelector('i') as HTMLElement).style.transform = (el.querySelector('u') as HTMLElement).style.transform = `scaleX(${f})`; el.classList.toggle('low', f < 0.3); };
    const [k, d] = [...this.bars.children]; set(k, g.keep.hp / g.keep.max); R.khp.textContent = String(Math.ceil(g.keep.hp));
    if (night) {
      const q = g.dragon; set(d, q.hp / q.max); R.dhp.textContent = q.down > 0 ? `Back in ${Math.ceil(q.down)}` : String(Math.ceil(q.hp));
      (this.xp.firstElementChild as HTMLElement).style.transform = `scaleX(${q.xp / q.need})`;
      const u = this.pad.querySelector('#bUlt') as HTMLElement, v = this.pad.querySelector('#bDive') as HTMLElement; u.style.setProperty('--v', String(q.fury / 100)); u.classList.toggle('on', q.fury >= 100);
      v.style.setProperty('--v', String(q.charges >= g.mods.dives ? 1 : 1 - q.dashCd / g.mods.diveCd)); v.classList.toggle('no', q.charges < 1); v.querySelector('b')!.textContent = g.mods.dives > 1 ? String(q.charges) : '';
      const b = g.enemies.find(e => FOE[e.kind].boss && (e.kind !== 'heart' || g.heartOpen)); this.show(this.boss, !!b); if (b) { this.boss.querySelector('h3')!.textContent = FOE[b.kind].name; set(this.boss.querySelector('.bar')!, b.hp / b.max); this.boss.querySelector('.bar')!.classList.remove('low'); }
      const c = g.combo; this.show(this.combo, c >= 8); if (c >= 8 && c !== this.shown.combo) { this.combo.innerHTML = `${c}<small>in a row</small>`; this.combo.style.transform = `scale(${1 + Math.min(0.5, c / 160)})`; } this.shown.combo = c;
    }
  }
  dayDock(g: Game) {
    const last = g.day >= LAST_DAY, can = g.day >= ASSAULT_DAY; this.dock.innerHTML = '';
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
  say(title: string, line = '', dur = 2.4, img = '', low = false) { this.banner.className = low ? 'lo' : ''; this.banner.innerHTML = `${img ? `<img alt="" src="${img}">` : ''}<h1></h1><p></p>`; this.banner.querySelector('h1')!.textContent = title; this.banner.querySelector('p')!.textContent = line; void this.banner.offsetWidth; this.banner.classList.add('in'); this.bt = dur; }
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
    this.open(`<div class="hd"><img alt="" src="${this.h.thumb(t.terrain)}"><div><h2>${T.name}</h2><p>${T.line}</p></div><button class="big ${g.gold < c ? 'off' : ''}">Raise ${cost(c)}</button></div>`);
    this.on('.big', () => this.h.raise(t));
  }
  buildSheet(g: Game, t: Tile, sel: BKind | null = null) {
    const opts = g.options(t); if (!opts.length) { this.open(`<div class="hd"><img alt="" src="${this.h.thumb(t.terrain)}"><div><h2>${TERRAIN[t.terrain].name}</h2><p>${TERRAIN[t.terrain].line}</p></div></div>`); return; }
    const prev = this.sheet?.querySelector('.cards')?.scrollLeft ?? 0;
    const d = sel && BUILD[sel]; const inc = sel && BUILD[sel].income ? g.incomeOf(sel, 1, t) : 0;
    const head = d ? `<div class="hd"><div><h2>${d.name}</h2><p>${inc ? `Pays <b style="color:var(--gold)">${inc} gold</b> every dawn here.` : d.line}</p></div><button class="big ${g.gold < d.cost[0] ? 'off' : ''}">Build ${cost(d.cost[0])}</button></div>` : `<div class="hd"><div><h2>${TERRAIN[t.terrain].name}</h2><p>${TERRAIN[t.terrain].line}</p></div></div>`;
    const s = this.open(head + `<div class="cards">${opts.map(k => `<button class="card ${g.gold < BUILD[k].cost[0] ? 'poor' : ''} ${k === sel ? 'sel' : ''}" data-k="${k}"><img alt="" src="${this.h.thumb(k)}"><span>${BUILD[k].name}</span><em class="num">${cost(BUILD[k].cost[0])}</em></button>`).join('')}</div>`);
    const cs = s.querySelector('.cards')!; cs.scrollLeft = prev;
    cs.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => { const k = (c as HTMLElement).dataset.k as BKind; if (k === sel) { this.h.build(t, k); return; } this.h.tap(); this.h.preview(t, k); this.buildSheet(g, t, k); }));
    if (sel) this.on('.hd .big', () => this.h.build(t, sel));
  }
  private stats(b: Building, l: number, g: Game): [string, string][] {
    const o: [string, string][] = [], i = l - 1; if (b.kind === 'keep') return [['Health', String(Math.round(KEEP.hp[i] * b.max / KEEP.hp[b.lvl - 1]))], ['Arrow damage', String(Math.round(KEEP.dmg[i] * 1.5))], ['Dawn gold', String(8 + 6 * l)]];
    const d = BUILD[b.kind];
    if (d.income) o.push(['Dawn gold', String(g.incomeOf(b.kind, l, b.tile))]);
    if (d.dmg && d.rate) o.push(['Damage a second', String(n0(d.dmg[i] * d.rate[i] * b.dmgMul * 1.5 * b.haste * g.towerRate * (b.spec === 'volley' ? 3 : 1)))]);
    if (d.range) o.push(['Range', String(n0(d.range[i] * b.rangeMul))]);
    if (b.kind === 'beacon') o.push(['Faster fire', Math.round(d.rate![i] * 100 * b.magic) + '%']); if (b.kind === 'roost') o.push(['Breath', '+' + Math.round(d.dmg![i] * 100 * b.magic) + '%']); if (b.kind === 'barracks') o.push(['Knights', String(1 + l + g.has('oath'))]);
    o.push(['Health', String(Math.round(d.hp[i] * (1 + 0.3 * g.has('stone'))))]); return o;
  }
  towerSheet(g: Game, b: Building) {
    const keep = b.kind === 'keep', d = keep ? null : BUILD[b.kind as BKind], block = g.upBlock(b), max = block === 'max', a = this.stats(b, b.lvl, g), z = max ? a : this.stats(b, b.lvl + 1, g);
    const name = keep ? KEEP.names[b.lvl - 1] : b.spec ? d!.spec!.find(s => s.id === b.spec)!.name : d!.name, spec = !keep && b.lvl === 2 && d!.spec && !block.includes('keep');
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
    const m = this.pop(`<h1>Storm the citadel?</h1><div class="gauge"><i style="left:${4 + r * 92}%"></i></div><p><b style="color:var(--bone);font-size:24px">Odds: ${w}</b></p><p>${g.armySize()} knights will march. Break three wards, then the Heart. If your keep falls, the run ends.</p><div class="tiny" style="width:min(400px,100%)"><button class="big alt no">Not yet</button><button class="big hot go">March</button></div>`);
    m.querySelector('.no')!.addEventListener('click', () => { this.h.tap(); this.closeModal(); }); m.querySelector('.go')!.addEventListener('click', () => { this.closeModal(); this.h.assault(); });
  }
  pauseMenu(g: Game) {
    const own = Object.entries(g.boons).map(([k, n]) => `<span>${icon(BOON[k].icon)}${BOON[k].name}${n > 1 ? ' ' + n : ''}</span>`).join('');
    const m = this.pop(`<h1>Paused</h1><div class="mine">${own}</div>${this.settings()}<div class="tiny" style="width:min(400px,100%)"><button class="big alt q">Leave</button><button class="big r">Resume</button></div><p>Your castle is saved every dawn.</p>`);
    this.bindSettings(m); m.querySelector('.r')!.addEventListener('click', () => this.h.resume()); m.querySelector('.q')!.addEventListener('click', () => this.h.quit());
  }
  private settings() { const p = this.p; return `<div class="set"><label for="sM">Music<input id="sM" type="range" min="0" max="1" step=".05" value="${p.music}"></label><label for="sS">Sounds<input id="sS" type="range" min="0" max="1" step=".05" value="${p.sfx}"></label><label for="sK">Screen shake<input id="sK" type="checkbox" ${p.shake ? 'checked' : ''}></label><label for="sF">Bright flashes<input id="sF" type="checkbox" ${p.flash ? 'checked' : ''}></label></div>`; }
  private bindSettings(m: HTMLElement) { const v = (i: string) => m.querySelector('#' + i) as HTMLInputElement, f = () => { this.p.music = +v('sM').value; this.p.sfx = +v('sS').value; this.p.shake = v('sK').checked; this.p.flash = v('sF').checked; this.h.set(); }; ['sM', 'sS', 'sK', 'sF'].forEach(i => v(i).addEventListener('input', f)); }

  titleScreen(hasRun: number) {
    this.closeModal(); this.title?.remove(); const p = this.p;
    this.title = $(`<div id="title"><div><h1>Wyrmlight</h1><p>One castle. One dragon. One last light.</p></div><div class="go">${hasRun ? `<button class="big c">${icon('flame')}Continue day ${hasRun}</button>` : ''}<button class="big n ${hasRun ? 'alt' : ''}">${hasRun ? 'New game' : `${icon('flame')}Take flight`}</button>${p.runs || p.embers ? `<div class="tiny"><button class="big alt s">${icon('star')}Stars${p.embers ? ` <span style="color:var(--ember)">${icon('ember')}${p.embers}</span>` : ''}</button><button class="big alt o">Settings</button></div>` : ''}</div></div>`);
    this.root.append(this.title); const q = (s: string, f: () => void) => this.title!.querySelector(s)?.addEventListener('click', f);
    q('.c', () => this.h.cont()); q('.s', () => this.h.stars()); q('.n', () => { if (!p.runs && !p.stars.rime) this.h.play('cinder', 0); else { this.h.tap(); this.newGame(); } });
    q('.o', () => { this.h.tap(); const m = this.pop(`<h1>Settings</h1>${this.settings()}<button class="big">Done</button>`); this.bindSettings(m); m.querySelector('.big')!.addEventListener('click', () => { this.h.tap(); this.closeModal(); }); });
  }
  leaveTitle() { this.title?.remove(); this.title = null; this.closeModal(); }
  newGame() {
    const p = this.p; let br = p.breed, dr = p.dread; const col: Record<Breed, string> = { cinder: '#ff7a2b', rime: '#5fc4ee', volt: '#9a6cff' };
    const draw = () => {
      const m = this.pop(`<h1>Choose your dragon</h1><div class="breeds">${(Object.keys(BREEDS) as Breed[]).map(b => { const ok = b === 'cinder' || p.stars[b]; return `<button class="breed ${b === br ? 'sel' : ''} ${ok ? '' : 'off'}" data-b="${b}"><div class="orb" style="background:${col[b]}">${icon(ok ? ({ cinder: 'flame', rime: 'frost', volt: 'bolt' } as const)[b] : 'lock')}</div><h3>${BREEDS[b].name}</h3><p>${ok ? BREEDS[b].line : 'Hatch it among the stars.'}</p></button>`; }).join('')}</div>${p.dreadMax ? `<div class="dread"><button class="round dn" aria-label="Less dread">−</button><div><h3>Dread ${dr}</h3><p>${DREAD[dr]}${dr ? ` Embers +${dr * 20}%.` : ''}</p></div><button class="round upp" aria-label="More dread">+</button></div>` : ''}<div class="tiny" style="width:min(420px,100%)"><button class="big alt bk">Back</button><button class="big ok">Take flight</button></div>`);
      m.querySelectorAll('.breed').forEach(e => e.addEventListener('click', () => { const b = (e as HTMLElement).dataset.b as Breed; if (b !== 'cinder' && !p.stars[b]) { this.h.no(); return; } br = b; this.h.tap(); draw(); }));
      m.querySelector('.dn')?.addEventListener('click', () => { dr = Math.max(0, dr - 1); this.h.tap(); draw(); }); m.querySelector('.upp')?.addEventListener('click', () => { dr = Math.min(p.dreadMax, dr + 1); this.h.tap(); draw(); });
      m.querySelector('.bk')!.addEventListener('click', () => { this.h.tap(); this.closeModal(); }); m.querySelector('.ok')!.addEventListener('click', () => this.h.play(br, dr));
    }; draw();
  }
  result(g: Game, best: boolean) {
    const won = g.phase === 'won', e = g.embers(), s = g.stats, rows: [string, number][] = []; if (s.nights) rows.push([`${s.nights} ${s.nights === 1 ? 'night' : 'nights'} held`, e.nights]); if (e.kills) rows.push([`${s.kills} foes slain`, e.kills]); if (s.bosses) rows.push([`${s.bosses} ${s.bosses === 1 ? 'giant' : 'giants'} felled`, e.bosses]); if (won) rows.push(['The Heart broken', e.win]); const more = e.total - e.nights - e.kills - e.bosses - e.win; if (more > 0) rows.push([e.mult > 1 ? 'Bonus' : 'For the brave', more]);
    const cheap = STARS.filter(x => !this.p.stars[x.id] && x.cost <= this.p.embers && (!x.from.length || x.from.some(f => this.p.stars[f]))).length;
    const m = this.pop(`<h1>${won ? 'Dawn, forever' : 'The light goes out'}</h1><p>${won ? (g.opts.dread < DREAD.length - 1 ? `The gloom is broken. Dread ${g.opts.dread + 1} awaits.` : 'The gloom is broken, at its very worst.') : `The keep fell on ${g.day >= ASSAULT_DAY && g.assaultT > 0 ? 'the march' : 'night ' + g.day}. ${best && this.p.runs > 1 ? 'Your best yet.' : 'But embers remember.'}`}</p><div class="tally">${rows.map(([k, v], i) => `<div style="animation-delay:${0.3 + i * 0.22}s"><span>${k}</span><b class="num">+${v}</b></div>`).join('')}<div class="t" style="animation-delay:${0.4 + rows.length * 0.22}s"><span>Embers</span><span class="num">${icon('ember')} ${e.total}</span></div></div><div class="tiny" style="width:min(420px,100%);flex-direction:column"><button class="big s">${icon('star')}${cheap ? 'Light a star' : 'See the stars'}</button><button class="big alt a">Fly again</button></div>`);
    m.querySelector('.s')!.addEventListener('click', () => this.h.stars()); m.querySelector('.a')!.addEventListener('click', () => this.h.home());
  }
  starMap(sel: Star | null = null, fresh = '') {
    const p = this.p, lit = (id: string) => !!p.stars[id], near = (s: Star) => !s.from.length || s.from.some(lit); sel ??= STARS.find(s => !lit(s.id) && near(s) && s.cost <= p.embers) ?? STARS.find(s => !lit(s.id) && near(s)) ?? STARS[0];
    const tall = innerHeight > innerWidth * 1.15, X = (s: Star) => (tall ? s.x * 0.94 + 3 : s.x * 1.5 + 5), Y = (s: Star) => (tall ? s.y * 1.28 - 10 : s.y * 0.95 + 1), W = tall ? 100 : 160, H = tall ? 118 : 96;
    const lines = STARS.flatMap(s => s.from.map(f => { const o = STARS.find(q => q.id === f)!; return `<line class="ln ${lit(s.id) && lit(f) ? 'on' : ''}" x1="${X(o)}" y1="${Y(o)}" x2="${X(s)}" y2="${Y(s)}"/>`; })).join('');
    const stars = STARS.map(s => { const on = lit(s.id), av = near(s) && !on, can = av && s.cost <= p.embers, r = s.big ? 3.1 : 2.2, c = on ? '#ffe2a0' : can ? '#ff9a4a' : av ? '#b9a4e4' : '#5a4686'; return `<g class="st" data-s="${s.id}" transform="translate(${X(s)} ${Y(s)})"><circle r="6.500" fill="transparent"/>${on ? `<circle r="${r * 2.1}" fill="url(#gl)"/>` : ''}${s === sel ? '<circle r="5" fill="none" stroke="#74f0ff" stroke-width=".6"/>' : ''}<path fill="${c}" d="M0 ${-r * 1.7}L${r * 0.42} ${-r * 0.42} ${r * 1.7} 0 ${r * 0.42} ${r * 0.42} 0 ${r * 1.7} ${-r * 0.42} ${r * 0.42} ${-r * 1.7} 0 ${-r * 0.42} ${-r * 0.42}z">${can ? '<animate attributeName="opacity" values="1;.45;1" dur="1.4s" repeatCount="indefinite"/>' : ''}${fresh === s.id ? '<animateTransform attributeName="transform" type="scale" values="4;1" dur=".5s"/>' : ''}</path></g>`; }).join('');
    const on = lit(sel.id), av = near(sel) && !on;
    const m = this.pop(`<div class="bar0"><h1>The Wyrm's stars</h1><span class="emb num">${icon('ember')}${p.embers}</span><button class="round" aria-label="Close">${icon('x')}</button></div><svg id="sky" viewBox="0 0 ${W} ${H}"><defs><radialGradient id="gl"><stop offset="0" stop-color="#ffcb52" stop-opacity=".75"/><stop offset="1" stop-color="#ff7a2b" stop-opacity="0"/></radialGradient></defs>${lines}${stars}</svg><div id="info"><div><h3>${sel.name}</h3><p>${sel.line}</p></div>${on ? `<span style="color:var(--gold);font-weight:800">${icon('check')} Lit</span>` : av ? `<button class="big ${p.embers < sel.cost ? 'off' : ''}">Light <span class="cost">${icon('ember')}${sel.cost}</span></button>` : `<span style="color:var(--mute)">${icon('lock')} ${sel.cost}</span>`}</div>`, 'stars');
    m.style.animation = 'none'; m.querySelectorAll('.st').forEach(e => e.addEventListener('click', () => { this.h.tap(); this.starMap(STARS.find(s => s.id === (e as SVGElement).dataset.s)!); }));
    m.querySelector('.round')!.addEventListener('click', () => this.h.home()); const s0 = sel; m.querySelector('#info .big')?.addEventListener('click', () => this.h.buy(s0));
  }
}

/** The screens between battles: the world map, the star trees, the rider, the chests, and the reckoning after a run. */
import { BREEDS, DREAD, FOE } from '../sim/defs.ts';
import type { Breed, EKind } from '../sim/defs.ts';
import type { Game } from '../sim/game.ts';
import { medalLine } from '../sim/game.ts';
import { CHESTS, ITEM, ITEMS, itemPerks, MAXLVL, needCopies, needScales, PERK, RAR, riderNeed, RIDER_MAX, SLOTS } from '../sim/gear.ts';
import type { Chest, Loot, Slot } from '../sim/gear.ts';
import { goalLine, LEVEL, LEVELS, levelsOf, TWIST, WORLD, WORLDS } from '../sim/levels.ts';
import type { Level, WorldId } from '../sim/levels.ts';
import { canBuyAny, canUpgrade, chestCount, dreadCap, frontier, isOpen, medalsIn, worldOpen } from '../sim/meta.ts';
import type { Payout } from '../sim/meta.ts';
import { STAR, STARS, starCost, starLine, starOpen, TREES } from '../sim/stars.ts';
import type { Star, TreeId } from '../sim/stars.ts';
import type { Profile } from '../profile.ts';
import { icon, path } from './icons.ts';

export type Tab = 'map' | 'stars' | 'rider' | 'chests';
export interface MetaHooks {
  go(t: Tab): void; title(): void; world(w: WorldId): void; fly(level: string, breed: Breed, dread: number): void; cont(): void; saved(): { level: string; day: number } | null;
  star(id: string): boolean; equip(slot: Slot, id: string): void; upItem(id: string): boolean; crack(c: Chest): { loot: Loot[]; scales: number } | null;
  item(id: string): string; chest(c: Chest, open: boolean): string; foe(k: EKind): string; play(s: string, v?: number): void; settings(): void; save(): void;
}
const $ = (h: string) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild as HTMLElement; };
const COL: Record<Breed, string> = { cinder: '#ff7a2b', rime: '#5fc4ee', volt: '#9a6cff' }, BI: Record<Breed, string> = { cinder: 'flame', rime: 'frost', volt: 'bolt' };
const SI: Record<Slot, string> = { weapon: 'sword', helm: 'helm', mantle: 'cape', crest: 'horn', saddle: 'saddle', plate: 'shield' };
export const CORDER: Chest[] = ['wood', 'silver', 'gold', 'wyrm'];
const num = (v: number) => (v >= 10000 ? (v / 1000).toFixed(1) + 'k' : String(v));
export const perkLines = (id: string, lvl: number) => Object.entries(itemPerks({ ...ITEM[id], fx: undefined }, lvl)).map(([k, v]) => { const p = PERK[k]; return p.pct ? `${p.less ? '−' : '+'}${Math.round(v * 100)}% ${p.name}` : `+${Math.round(v)} ${p.name}`; });

export class Screens {
  root: HTMLElement; h: MetaHooks; p: Profile; el: HTMLElement | null = null; over: HTMLElement | null = null; tab: Tab = 'map';
  w: WorldId = 1; lv = '1-1'; dread = 0; tree: TreeId = 'flame'; star = ''; slot: Slot = 'weapon'; item = '';
  constructor(root: HTMLElement, h: MetaHooks, p: Profile) { this.root = root; this.h = h; this.p = p; }
  close() { this.el?.remove(); this.el = null; this.over?.remove(); this.over = null; }

  private shell(tab: Tab, head: string, body: string) {
    const p = this.p, same = this.el && this.tab === tab, sc = same ? this.el!.querySelector('.card2,.shelf')?.scrollTop ?? 0 : 0; this.tab = tab; this.el?.remove();
    const st = canBuyAny(p), up = Object.keys(p.gear).filter(i => canUpgrade(p, i)).length, ch = chestCount(p), T = (t: Tab, ic: string, name: string, n: number) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}" ${t === tab ? 'aria-current="page"' : ''}>${icon(ic)}<span>${name}</span>${n ? `<b class="num">${n > 9 ? '9+' : n}</b>` : ''}</button>`;
    this.el = $(`<div id="meta" class="m-${tab} ${same ? '' : 'in'}"><header><button class="round bk" aria-label="Back to title">${icon('left')}</button><div class="hh">${head}</div><div class="purse"><span class="emb num">${icon('ember')}${num(p.embers)}</span><span class="scl num">${icon('scale')}${num(p.scales)}</span></div></header><main>${body}</main><nav>${T('map', 'globe', 'World', 0)}${T('stars', 'star', 'Stars', st)}${T('rider', 'helm', 'Rider', up)}${T('chests', 'chest', 'Chests', ch)}</nav></div>`);
    this.root.append(this.el); const box = this.el.querySelector('.card2,.shelf'); if (box) box.scrollTop = sc;
    this.on('.bk', () => { this.h.play('tap'); this.h.title(); }); this.all('nav button', e => { const t = e.dataset.t as Tab; if (t === this.tab) return; this.h.play('tap'); this.h.go(t); });
  }
  private on(q: string, f: () => void) { this.el?.querySelector(q)?.addEventListener('click', f); }
  private all(q: string, f: (e: HTMLElement) => void) { this.el?.querySelectorAll(q).forEach(e => e.addEventListener('click', () => f(e as HTMLElement))); }

  // ------------------------------------------------------------ world map

  /** Stands on the level the player most likely wants next. */
  aim(id = '') { const l = LEVEL[id] ?? frontier(this.p); this.w = l.world; this.lv = l.id; this.dread = Math.min(this.dread, dreadCap(this.p, l.id)); }
  map() {
    const p = this.p, W = WORLD[this.w], ls = levelsOf(this.w), open = worldOpen(p, this.w), L = LEVEL[this.lv].world === this.w ? LEVEL[this.lv] : ls[0], ok = isOpen(p, L), pr = p.levels[L.id], run = this.h.saved(), here = run?.level === L.id;
    const node = (l: Level, i: number) => { const o = isOpen(p, l), m = p.levels[l.id]?.medals ?? [], nx = o && !m[0]; return `<button class="node ${l.id === L.id ? 'sel' : ''} ${o ? '' : 'lock'} ${m[0] ? 'won' : ''} ${nx ? 'next' : ''} ${i === ls.length - 1 ? 'end' : ''}" data-l="${l.id}" aria-label="Level ${l.id}, ${l.name}${o ? '' : ', locked'}"><span class="hx">${o ? l.id : icon('lock')}</span><i>${[0, 1, 2].map(j => `<u class="${m[j] ? 'f' : ''}"></u>`).join('')}</i></button>`; };
    const foes = [...new Set<EKind>(['husk', ...Object.values(L.intro), ...Object.values(L.boss)])].sort((a, b) => +!!FOE[a].boss - +!!FOE[b].boss), cap = dreadCap(p, L.id), tw = L.twist && TWIST[L.twist]; this.dread = Math.min(this.dread, cap); const dr = this.dread;
    const breeds = (['cinder', 'rime', 'volt'] as Breed[]).filter(b => b === 'cinder' || p.stars[b]);
    const why = open ? `Win ${LEVELS[L.idx - 1]?.id} to open this level.` : `Win ${LEVELS[ls[0].idx - 1]?.id} to reach this world.`;
    this.shell('map', '', `<div class="wh"><button class="round pv" aria-label="Previous world" ${this.w === 1 ? 'disabled' : ''}>${icon('left')}</button><div><h1>${W.name}</h1><p>${W.line}</p><p class="ct">${icon('medal')}<b class="num">${medalsIn(p, this.w)} of ${ls.length * 3}</b></p></div><button class="round nx" aria-label="Next world" ${this.w === 5 ? 'disabled' : ''}>${icon('right')}</button></div>
      <div class="path">${ls.map(node).join('')}</div>
      <section class="card2"><div class="tt"><h2>${L.name}</h2><p><b>${goalLine(L)}.</b>${tw ? ` ${tw.name}: ${tw.line}` : ''}</p></div>
      ${ok ? `<div class="fs">${foes.map(f => `<img class="${FOE[f].boss ? 'bs' : ''}" alt="${FOE[f].name}" title="${FOE[f].name}" src="${this.h.foe(f)}">`).join('')}</div>
      <ul class="md">${['Win the level', ...L.medals.map(medalLine)].map((t, i) => `<li class="${pr?.medals[i] ? 'f' : ''}">${icon('medal')}<span>${t}</span></li>`).join('')}</ul>
      ${breeds.length > 1 || cap ? `<div class="op">${breeds.length > 1 ? `<button class="br" aria-label="Dragon: ${BREEDS[p.breed].name}. Tap to change"><i style="background:${COL[p.breed]}">${icon(BI[p.breed])}</i>${BREEDS[p.breed].name}</button>` : ''}${cap ? `<div class="dr"><button class="round dn" aria-label="Less dread" ${dr ? '' : 'disabled'}>−</button><div><b>Dread ${dr}</b><small>${dr ? `${DREAD[dr]} Embers +${dr * 20}%.` : 'Raise it for more embers and better chests.'}</small></div><button class="round upp" aria-label="More dread" ${dr < cap ? '' : 'disabled'}>+</button></div>` : ''}</div>` : ''}
      <div class="tiny">${here ? `<button class="big alt fl">Start over</button><button class="big ct2">${icon('flame')}Continue day ${run!.day}</button>` : `<button class="big fl">${icon('flame')}${pr?.medals[0] ? 'Fly again' : 'Fly'}</button>`}</div>` : `<p class="why">${icon('lock')} ${why}</p>`}</section>`);
    const turn = (d: number) => { this.w = (this.w + d) as WorldId; const l = levelsOf(this.w), n = l.find(x => isOpen(p, x) && !p.levels[x.id]?.medals[0]) ?? l[0]; this.lv = n.id; this.h.play('tap'); this.h.world(this.w); this.map(); };
    this.on('.pv', () => turn(-1)); this.on('.nx', () => turn(1)); this.all('.node', e => { this.lv = e.dataset.l!; this.dread = Math.min(this.dread, dreadCap(p, this.lv)); this.h.play(isOpen(p, LEVEL[this.lv]) ? 'tap' : 'no'); this.map(); });
    this.on('.br', () => { p.breed = breeds[(breeds.indexOf(p.breed) + 1) % breeds.length]; this.h.play('tap'); this.h.world(this.w); this.h.save(); this.map(); });
    this.on('.dn', () => { this.dread--; this.h.play('tap'); this.map(); }); this.on('.upp', () => { this.dread++; this.h.play('tap'); this.map(); }); this.on('.ct2', () => this.h.cont());
    this.on('.fl', () => { if (run) this.ask(`Leave your castle in ${run.level}?`, `It stands on day ${run.day}. Starting this level gives it up.`, 'Keep it', 'Start', () => this.h.fly(L.id, p.breed, this.dread)); else this.h.fly(L.id, p.breed, this.dread); });
  }
  ask(t: string, line: string, no: string, yes: string, f: () => void) { this.over?.remove(); const m = this.over = $(`<div class="modal solid" role="dialog"><h1>${t}</h1><p>${line}</p><div class="tiny" style="width:min(400px,100%)"><button class="big alt n">${no}</button><button class="big y">${yes}</button></div></div>`); this.root.append(m); m.querySelector('.n')!.addEventListener('click', () => { this.h.play('tap'); m.remove(); this.over = null; }); m.querySelector('.y')!.addEventListener('click', () => { m.remove(); this.over = null; f(); }); }

  // ------------------------------------------------------------ star trees

  stars(fresh = '') {
    const p = this.p, R = p.stars, T = TREES[this.tree], ss = STARS.filter(s => s.tree === this.tree), rank = (s: Star) => R[s.id] || 0, can = (s: Star) => starOpen(s, R) && starCost(s, rank(s)) <= p.embers;
    const sel = STAR[this.star]?.tree === this.tree ? STAR[this.star] : ss.find(can) ?? ss.find(s => starOpen(s, R) && rank(s) < s.max) ?? ss[0]; this.star = sel.id;
    const tall = innerHeight > innerWidth * 1.1, W = tall ? 100 : 190, H = tall ? 112 : 92, X = (s: Star) => (tall ? 50 + (s.x - 50) * 0.94 : 95 + (s.x - 50) * 1.8), Y = (s: Star) => (tall ? s.y * 1.2 - 5 : s.y * 0.98 - 3);
    const lines = ss.flatMap(s => s.from.map(f => { const o = STAR[f], on = rank(s) && rank(o); return `<line class="${on ? 'on' : rank(o) ? 'av' : ''}" x1="${X(o)}" y1="${Y(o)}" x2="${X(s)}" y2="${Y(s)}"/>`; })).join('');
    const nodes = ss.map(s => { const n = rank(s), op = starOpen(s, R), full = n >= s.max, c = can(s), r = s.big ? 5.6 : 4.5, a0 = -Math.PI / 2, arcs = s.max > 1 ? Array.from({ length: s.max }, (_, i) => { const g = 0.16, a = a0 + i / s.max * 6.283 + g, b = a0 + (i + 1) / s.max * 6.283 - g, q = r + 1.35; return `<path d="M${Math.cos(a) * q} ${Math.sin(a) * q}A${q} ${q} 0 0 1 ${Math.cos(b) * q} ${Math.sin(b) * q}" class="pip ${i < n ? 'f' : ''}"/>`; }).join('') : `<circle r="${r + 1.35}" class="pip ${n ? 'f' : ''}"/>`;
      return `<g class="st ${full ? 'full' : n ? 'some' : op ? 'open' : 'shut'} ${c ? 'can' : ''}" data-s="${s.id}" transform="translate(${X(s)} ${Y(s)})"><circle r="7.600" fill="transparent"/>${c ? `<circle class="hal" r="${r + 3}"/>` : ''}${s === sel ? `<circle class="sl" r="${r + 2.9}"/>` : ''}<g class="${fresh === s.id ? 'pop' : ''}"><circle class="bg" r="${r}"/>${arcs}<svg x="${-r * 0.62}" y="${-r * 0.62}" width="${r * 1.24}" height="${r * 1.24}" viewBox="0 0 24 24"><path class="ic" fill-rule="evenodd" d="${path(op ? s.icon : 'lock')}"/></svg></g></g>`; }).join('');
    const n = rank(sel), full = n >= sel.max, op = starOpen(sel, R), cost = starCost(sel, n), tot = (t: TreeId) => STARS.filter(s => s.tree === t).reduce((a, s) => [a[0] + (R[s.id] || 0), a[1] + s.max], [0, 0]), nn = (t: TreeId) => STARS.filter(s => s.tree === t && can(s)).length;
    this.shell('stars', '', `<div class="trees" style="--c:${T.color}">${(Object.keys(TREES) as TreeId[]).map(t => `<button data-r="${t}" class="${t === this.tree ? 'on' : ''}" style="--c:${TREES[t].color}">${icon(TREES[t].icon)}<span>${TREES[t].name}<small class="num">${tot(t).join('/')}</small></span>${nn(t) ? '<b></b>' : ''}</button>`).join('')}</div>
      <svg id="sky" style="--c:${T.color}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${T.name} stars">${lines}${nodes}</svg>
      <div id="info"><div><h3>${sel.name}${sel.max > 1 ? ` <small class="num">${n}/${sel.max}</small>` : ''}</h3><p>${n && !full && sel.v ? `${starLine(sel, n)} <b class="nx2">Next: ${starLine(sel, n + 1).match(/[\d.]+%?|once|twice|three times/)?.[0] ?? ''}</b>` : starLine(sel, Math.max(1, n))}</p></div>${full ? `<span class="lit">${icon('check')} Lit</span>` : op ? `<button class="big ${p.embers < cost ? 'off' : ''}">${n ? 'Raise' : 'Light'} <span class="cost">${icon('ember')}${cost}</span></button>` : `<span class="shutl">${icon('lock')} Light a star beside it</span>`}</div>`);
    this.all('.trees button', e => { this.tree = e.dataset.r as TreeId; this.star = ''; this.h.play('tap'); this.stars(); }); this.el!.querySelectorAll('.st').forEach(e => e.addEventListener('click', () => { this.star = (e as SVGElement).dataset.s!; this.h.play('tap'); this.stars(); }));
    this.on('#info .big', () => { if (this.h.star(sel.id)) this.stars(sel.id); });
  }

  // ------------------------------------------------------------ rider and dragon

  rider() {
    const p = this.p, r = p.rider, need = riderNeed(r.lvl), max = r.lvl >= RIDER_MAX, eq = p.equip, items = ITEMS.filter(i => i.slot === this.slot), cur = ITEM[this.item]?.slot === this.slot ? this.item : eq[this.slot] ?? items.find(i => p.gear[i.id])?.id ?? items[0].id; this.item = cur;
    const slotb = (s: Slot) => { const id = eq[s], up = Object.keys(p.gear).some(i => ITEM[i].slot === s && canUpgrade(p, i)); return `<button class="slot ${s === this.slot ? 'on' : ''}" data-s="${s}" style="--c:${id ? RAR[ITEM[id].rar].color : '#5a4686'}" aria-label="${SLOTS[s].name}">${id ? `<img alt="" src="${this.h.item(id)}"><em class="num">${p.gear[id].lvl}</em>` : icon(SI[s])}<span>${SLOTS[s].name}</span>${up ? '<b></b>' : ''}</button>`; };
    const I = ITEM[cur], own = p.gear[cur], rar = RAR[I.rar], on = eq[this.slot] === cur, nc = own ? needCopies(I, own.lvl) : 0, ns = own ? needScales(I, own.lvl) : 0, top = own && own.lvl >= MAXLVL, up = own && canUpgrade(p, cur);
    this.shell('rider', '', `<div class="rl"><h1>Rider <span class="num">level ${r.lvl}</span></h1><div class="bar xpb"><i style="transform:scaleX(${max ? 1 : r.xp / need})"></i><span class="num">${max ? 'At the peak' : `${r.xp} / ${need}`}</span></div></div><div class="gap"></div>
      <section class="card2"><div class="slots">${(Object.keys(SLOTS) as Slot[]).map(slotb).join('')}</div>
      <div class="items">${items.map(i => { const o = p.gear[i.id]; return `<button class="it ${i.id === cur ? 'on' : ''} ${o ? '' : 'un'}" data-i="${i.id}" style="--c:${RAR[i.rar].color}" aria-label="${o ? i.name : 'Not found yet'}"><img alt="" src="${this.h.item(i.id)}">${o ? `<em class="num">${o.lvl}</em>` : ''}${eq[i.slot] === i.id ? `<u>${icon('check')}</u>` : ''}${o && canUpgrade(p, i.id) ? '<b></b>' : ''}</button>`; }).join('')}</div>
      <div class="det" style="--c:${rar.color}"><div><h3>${own ? I.name : 'Not found yet'}</h3><p class="rr2">${rar.name} ${SLOTS[I.slot].name.toLowerCase()}${own ? `, level ${own.lvl}` : ''}</p></div>${own ? `<p>${perkLines(cur, own.lvl).map((t, j) => { const nx = !top && perkLines(cur, own.lvl + 1)[j]; return `<span>${t}${nx && nx !== t ? `<b>${icon('up')}${nx.match(/[\d]+%?/)?.[0]}</b>` : ''}</span>`; }).join('')}</p>${I.line ? `<p class="fx">${I.line}</p>` : ''}` : `<p>Look for it in chests.</p>`}
      ${own ? `<div class="tiny">${on ? `<button class="big alt" disabled>${icon('check')}Worn</button>` : '<button class="big eq">Wear</button>'}${top ? '<button class="big alt" disabled>Top level</button>' : `<button class="big ${up ? 'lv' : 'alt lv off'}"><span class="lvb">Upgrade<small class="num">${own.n}/${nc} copies · ${icon('scale')}${ns}</small></span></button>`}</div>` : ''}</div></section>`);
    this.all('.slot', e => { this.slot = e.dataset.s as Slot; this.item = ''; this.h.play('tap'); this.rider(); }); this.all('.it', e => { this.item = e.dataset.i!; this.h.play('tap'); this.rider(); });
    this.on('.eq', () => { this.h.equip(this.slot, cur); this.rider(); }); this.on('.lv', () => { if (this.h.upItem(cur)) { this.rider(); this.el!.querySelector('.det')!.classList.add('pop2'); } });
  }

  // ------------------------------------------------------------ chests

  chests() {
    const p = this.p, any = chestCount(p), how: Record<Chest, string> = { wood: 'Hold 3 nights, or earn a medal.', silver: 'Win a level for the first time.', gold: 'Finish a world.', wyrm: 'Earn every medal in a world.' };
    this.shell('chests', '', `<div class="shelf"><h1>${any ? 'Your chests' : 'No chests yet'}</h1><p class="found">${Object.keys(p.gear).length} of ${ITEMS.length} items found</p>${CORDER.map(c => `<button class="ch ${p.chests[c] ? '' : 'none'}" data-c="${c}"><img alt="" src="${this.h.chest(c, false)}"><div><h3>${CHESTS[c].name}</h3><p>${CHESTS[c].line}</p><p class="how">${how[c]}</p></div>${p.chests[c] ? `<b class="num">${p.chests[c]}</b>` : ''}</button>`).join('')}</div>`);
    this.all('.ch', e => { const c = e.dataset.c as Chest; if (!p.chests[c]) { this.h.play('no'); return; } this.unbox(c); });
  }
  /** The good bit. `done` runs when the player has had enough. */
  unbox(c: Chest, done: () => void = () => this.chests()) {
    const got = this.h.crack(c); if (!got) { done(); return; } this.over?.remove(); const p = this.p, best = got.loot[got.loot.length - 1], bc = RAR[ITEM[best.item].rar].color;
    const m = this.over = $(`<div class="modal" id="unbox" role="dialog" aria-label="${CHESTS[c].name}" style="--c:${bc}"><div class="rays"></div><button class="cb" aria-label="Open the chest"><img class="shut" alt="" src="${this.h.chest(c, false)}"><img class="open" alt="" src="${this.h.chest(c, true)}"></button><h1>${CHESTS[c].name}</h1><p class="hint">Tap to open</p><div class="loot"></div><div class="tiny act2"></div></div>`); this.root.append(m); this.h.play('chest', 0.7);
    let st = 0, i = 0, timer = 0; const loot = m.querySelector('.loot')!;
    const card = (l: Loot) => { const I = ITEM[l.item], R = RAR[I.rar], o = p.gear[l.item]; const e = $(`<div class="lc ${I.rar}" style="--c:${R.color}"><img alt="" src="${this.h.item(l.item)}"><h3>${I.name}</h3><p>${R.name} ${SLOTS[I.slot].name.toLowerCase()}</p><span class="tg">${l.fresh ? 'New' : l.melt ? `${icon('scale')}${l.melt}` : `+${l.n} ${l.n === 1 ? 'copy' : 'copies'}`}</span>${l.fresh && p.equip[I.slot] !== l.item ? '<button class="wear">Wear</button>' : canUpgrade(p, l.item) ? '<span class="cu">Can upgrade</span>' : ''}</div>`); void o; e.querySelector('.wear')?.addEventListener('click', ev => { ev.stopPropagation(); this.h.equip(I.slot, l.item); (ev.target as HTMLElement).outerHTML = `<span class="cu">${icon('check')} Worn</span>`; }); return e; };
    const end = () => { st = 3; const left = CORDER.filter(x => p.chests[x]), a = m.querySelector('.act2')!; a.innerHTML = `${left.length ? '<button class="big alt dn2">Done</button><button class="big nx3">Open next</button>' : '<button class="big dn2">Done</button>'}`; a.querySelector('.dn2')!.addEventListener('click', () => { this.h.play('tap'); m.remove(); this.over = null; done(); }); a.querySelector('.nx3')?.addEventListener('click', () => this.unbox(p.chests[c] ? c : left[left.length - 1], done)); };
    const next = () => { clearTimeout(timer); if (!m.isConnected) return; if (i < got.loot.length) { const l = got.loot[i++], R = ITEM[l.item].rar; loot.append(card(l)); this.h.play(R === 'legend' ? 'win' : R === 'epic' ? 'star' : R === 'rare' ? 'boon' : 'coin'); timer = window.setTimeout(next, R === 'legend' ? 900 : 480); } else { m.querySelector('.hint')!.innerHTML = `${icon('scale')} ${got.scales} scales`; m.querySelector('.hint')!.classList.add('sc'); this.h.play('coin'); end(); } };
    const open = () => { if (st) return; st = 1; m.classList.add('shake'); this.h.play('chest', 1.2); timer = window.setTimeout(() => { st = 2; m.classList.remove('shake'); m.classList.add('burst'); m.querySelector('.hint')!.textContent = ''; this.h.play('unlock'); timer = window.setTimeout(next, 420); }, 620); };
    m.addEventListener('click', () => { if (st === 0) open(); else if (st === 2) next(); });
  }

  // ------------------------------------------------------------ after a run

  result(g: Game, o: Payout) {
    this.close(); const L = g.lv, e = g.embers(), s = g.stats, rows: [string, number][] = [], W = WORLD[L.world]; if (s.nights) rows.push([`${s.nights} ${s.nights === 1 ? 'night' : 'nights'} held`, e.nights]); if (e.kills) rows.push([`${s.kills} foes slain`, e.kills]); if (s.bosses) rows.push([`${s.bosses} ${s.bosses === 1 ? 'giant' : 'giants'} felled`, e.bosses]); if (o.won) rows.push(['The level won', e.win]); const more = e.total - e.nights - e.kills - e.bosses - e.win; if (more > 0) rows.push([e.mult > 1 ? 'Bonus' : 'For the brave', more]); if (o.first) rows.push(['Won for the first time', o.first]);
    const n = o.chests.length, last = L.n === levelsOf(L.world).length, nw = o.opens && o.opens.world !== L.world, title = !o.won ? 'The light goes out' : last && o.medals[0].fresh ? (L.idx === LEVELS.length - 1 ? 'The first dawn' : `${W.name} freed`) : L.goal === 'siege' ? 'The Heart is broken' : 'Dawn, and you stand';
    const sub = o.won ? (nw ? `A new world opens: ${WORLD[o.opens!.world].name}.` : o.opens ? `${o.opens.id} is open.` : L.idx === LEVELS.length - 1 ? 'Every world is free. Dread and medals remain.' : `${L.id} ${L.name}`) : `The keep fell on ${g.assaultT > 0 ? 'the march' : `night ${g.day}`}. Embers remember.`;
    const next = o.won ? LEVELS[L.idx + 1] : L;
    const m = this.over = $(`<div class="modal" id="result" role="dialog"><h1>${title}</h1><p>${sub}</p>${o.won ? `<ul class="md rm">${['Win the level', ...L.medals.map(medalLine)].map((t, i) => `<li class="${o.medals[i].got ? 'f' : ''} ${o.medals[i].fresh ? 'new' : ''}" style="animation-delay:${0.3 + i * 0.25}s">${icon('medal')}<span>${t}</span></li>`).join('')}</ul>` : ''}
      <div class="tally">${rows.map(([k, v], i) => `<div style="animation-delay:${0.4 + i * 0.14}s"><span>${k}</span><b class="num">+${v}</b></div>`).join('')}<div class="t" style="animation-delay:${0.5 + rows.length * 0.14}s"><span>Embers</span><span class="num">${icon('ember')} ${o.embers + o.first}</span></div></div>
      ${o.rider.xp ? `<div class="rx"><span>${icon('helm')} Rider ${o.rider.to > o.rider.from ? `reached level ${o.rider.to}` : `level ${o.rider.to}`}</span><b class="num">+${o.rider.xp} xp</b></div>` : ''}
      ${n ? `<div class="prize">${o.chests.map((c, i) => `<img alt="${CHESTS[c].name}" style="animation-delay:${0.9 + i * 0.12}s" src="${this.h.chest(c, false)}">`).join('')}</div>` : ''}
      <div class="tiny" style="width:min(420px,100%);flex-wrap:wrap">${n ? `<button class="big ch1" style="flex:1 1 100%">${icon('chest')}${n > 1 ? `Open ${n} chests` : 'Open your chest'}</button>` : ''}<button class="big alt mp">World map</button><button class="big ${n ? 'alt' : ''} nx4">${o.won ? (next ? `Next: ${next.id}` : 'Fly again') : 'Try again'}</button></div></div>`);
    this.root.append(m); if (o.won) o.medals.forEach((x, i) => { if (x.fresh) setTimeout(() => { if (m.isConnected) this.h.play('star', 0.7); }, 300 + i * 250); });
    const leave = (f: () => void) => { m.remove(); this.over = null; f(); }, go = next ?? L; m.querySelector('.mp')!.addEventListener('click', () => leave(() => { this.aim(go.id); this.h.play('tap'); this.h.go('map'); })); m.querySelector('.nx4')!.addEventListener('click', () => leave(() => { this.aim(go.id); this.h.play('tap'); if (o.won) this.h.go('map'); else this.h.fly(L.id, g.opts.breed, g.opts.dread); }));
    m.querySelector('.ch1')?.addEventListener('click', () => leave(() => { this.aim(go.id); this.h.go('chests'); const c = CORDER.filter(x => this.p.chests[x]); if (c.length) this.unbox(c[0]); }));
  }
  /** Greets players of the first version. */
  welcome() { const m = this.over = $(`<div class="modal solid" role="dialog"><h1>The sky has grown</h1><ul class="md wl"><li class="f">${icon('globe')}<span>Five worlds and ${LEVELS.length} levels to win, each with medals to earn.</span></li><li class="f">${icon('star')}<span>Four star trees. Your old stars and embers came with you.</span></li><li class="f">${icon('helm')}<span>A rider on your dragon, with gear for both. Chests are waiting.</span></li></ul><button class="big">Show me</button></div>`); this.root.append(m); m.querySelector('.big')!.addEventListener('click', () => { this.h.play('tap'); m.remove(); this.over = null; }); }
  worlds() { return WORLDS.length; }
}

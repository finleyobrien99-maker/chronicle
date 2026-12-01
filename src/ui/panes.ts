// HTML for the sidebar panels. Everything from the simulation arrives as text with [[link]] tokens.
import { ACTS, ERAS, ORIGINS } from '../shared/data';
import { G } from '../state';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function tok(t: string) {
  return esc(t).replace(/\[\[(p|s|c):(-?\d+):([^\]]*)\]\]/g, (_, k, id, name) => {
    if (k === 'p') return `<a class="pl" data-p="${id}" tabindex="0">${name}</a>`;
    if (k === 's') return `<a class="sl" data-s="${id}" tabindex="0">${name}</a>`;
    const c = G.polCol[+id]; return `<a class="cv" data-c="${id}" tabindex="0" style="color:${c ? `rgb(${c})` : 'inherit'}">${name}</a>`;
  });
}
export const yearStr = (y: number) => y < 0 ? `${(-y).toLocaleString('en-GB')} BCE` : `${y || 1} CE`;
export const fmt = (n: number) => n < 1000 ? String(Math.round(n)) : n < 1e6 ? (n / 1000).toFixed(n < 1e4 ? 1 : 0) + 'k' : (n / 1e6).toFixed(2) + 'M';
const money = (n: number) => n < 10 ? n.toFixed(2) : n < 1000 ? n.toFixed(0) : fmt(n);
const capFirst = (s: string) => s.replace(/^(<a[^>]*>)?the /, (m, a) => (a ?? '') + 'The ');

export function relTag(r: { war: boolean; r: number }) {
  if (r.war) return '<span class="tag war">At war</span>'; if (r.r > 40) return '<span class="tag ok">Friendly</span>'; if (r.r > 10) return '<span class="tag">Cordial</span>'; if (r.r > -20) return '<span class="tag">Wary</span>'; return '<span class="tag">Hostile</span>';
}
export function paneYou(me: any) {
  const p = me?.pol; if (!p || !p.alive) return `<div class="empty"><h2>Your people are gone</h2><p>Every people falls in the end. Click any settlement on the map and choose <b>Watch over this people</b> to carry on.</p></div>`;
  const gods = me.gods;
  return `<div class="hd"><h2 style="color:rgb(${p.col})">${esc(p.name).replace(/^the /, 'The ')}</h2></div>
  <p class="sub">${p.era} · ${p.gov === 'band' ? 'hunter-gatherer band' : p.gov === 'city' ? 'city-state' : p.gov}${p.ruler ? ` · ${esc(p.ruler.title)} <a class="pl" data-p="${p.ruler.uid}" tabindex="0">${esc(p.ruler.name)}</a>, ${p.ruler.age}` : ''}</p>
  <div class="stats"><div><b>${fmt(p.pop)}</b><span>people</span></div><div><b>${p.nS}</b><span>${p.nS === 1 ? 'settlement' : 'settlements'}</span></div><div><b>${p.wars ? `${p.wars} war${p.wars > 1 ? 's' : ''}` : 'Peace'}</b><span>${p.rels.length} neighbours</span></div></div>
  <h3>God actions <span class="pips">${[0, 1, 2, 3, 4].map(k => `<i class="${k < gods.left ? '' : 'off'}"></i>`).join('')}</span></h3>
  <div class="acts">${ACTS.map(a => `<button class="act" data-act="${a.id}" ${gods.left <= 0 ? 'disabled' : ''}><b>${a.n}</b><span>${a.d}</span></button>`).join('')}</div>
  <p class="note">Day ${gods.day + 1}. In multiplayer these refill once a real day. <button id="nextDay" class="mini">Next day</button></p>
  <h3>Knowledge</h3>${p.tgt ? `<p class="note" style="margin:0 0 8px">Working towards <b class="ink">${esc(p.tgt.n.toLowerCase())}</b> · ${Math.min(99, Math.round(p.tgt.pct * 100))}%</p>` : ''}
  <div class="chips">${p.techs.map((t: string) => `<span class="chip">${esc(t)}</span>`).join('')}${p.next.map((t: string) => `<span class="chip nx">${esc(t)}</span>`).join('')}</div>
  <p class="note">Dashed ones are within reach. What they find next depends on their land, their numbers, their scholars and who they trade with.</p>
  <h3>Neighbours</h3>${p.rels.length ? p.rels.map((r: any) => `<div class="rel">${capFirst(tok(r.tok))}${relTag(r)}</div>`).join('') : '<p class="note">No contact with other peoples yet.</p>'}
  <p style="margin-top:14px"><button data-s="${p.capitalId}">Show their capital</button> <button data-pc="${p.id}">Their notable people</button></p>`;
}
const status = (f: number) => f >= .99 ? 'Fed' : f >= .9 ? 'Stretched' : f >= .75 ? 'Hungry' : 'Starving';
export function paneSett(s: any) {
  if (!s) return `<div class="empty"><h2>Inspect</h2><p>Click any settlement on the map to see who lives there, what they make, what things cost and what has happened to them.</p><p>Zoom right in and you'll see the people themselves walking between home and work. Click one to read their life.</p></div>`;
  const type = !s.alive ? 'Ruins' : s.camp ? 'Camp' : s.pop < 150 ? 'Village' : s.pop < 1500 ? 'Town' : s.pop < 15000 ? 'City' : 'Great city';
  const maxJ = Math.max(1, ...s.jobs.map((j: any) => j.n));
  const isMine = s.polityId === G.player;
  return `<div class="hd"><h2>${esc(s.name)}</h2></div><p class="sub">${type} of ${tok(s.polity)}${s.capital ? ' · capital' : ''} · ${esc(s.culture)} people</p>
  ${s.alive ? `<div class="stats"><div><b>${fmt(s.pop)}</b><span>people</span></div><div><b>${status(s.foodRatio)}</b><span>food at ${money(s.foodPrice)}× normal price</span></div><div><b>${money(s.avgInc)}</b><span>average earnings</span></div></div>
  <div class="kv"><span>Children</span><b>${s.kids}</b><span>Elders</span><b>${s.old}</b><span>Households</span><b>${s.households}</b><span>Founded</span><b>${yearStr(s.founded)}${s.founder ? ` by ${tok(s.founder)}` : ''}</b><span>Trade roads</span><b>${s.routes}</b>${s.ruler ? `<span>Ruled by</span><b>${tok(s.ruler)}</b>` : ''}</div>
  ${!isMine && s.alive ? `<p><button class="go" id="adopt" data-c="${s.polityId}">Watch over this people</button></p>` : ''}
  <h3>Who does what</h3><div class="jobs">${s.jobs.sort((a: any, b: any) => b.n - a.n).map((j: any) => `<div class="jrow"><span class="jn"><i style="background:${j.col}"></i>${esc(j.name)}</span><span class="jb"><i style="width:${j.n / maxJ * 100}%;background:${j.col}"></i></span><span class="jv">${j.n}</span><span class="ji" title="yearly earnings per worker">${money(j.inc)}</span></div>`).join('')}</div>
  <p class="note">Last column: what a worker earns a year. People drift towards whatever pays best, so the jobs follow the prices.</p>
  <h3>Market</h3><table class="mkt"><thead><tr><th>Good</th><th>Price</th><th>Made/yr</th><th>In store</th></tr></thead><tbody>${s.goods.map((g: any) => { const r = g.price / g.base; return `<tr><td>${esc(g.name)}</td><td class="${r > 1.3 ? 'up' : r < .7 ? 'dn' : ''}">${money(g.price)}${r > 1.3 ? ' ▲' : r < .7 ? ' ▼' : ''}</td><td>${money(g.prod)}</td><td>${money(g.stock)}</td></tr>`; }).join('')}</tbody></table>
  <p class="note">▲ dear, ▼ cheap compared with normal. Merchants carry goods to wherever they fetch more.</p>
  ${s.blds.length ? `<h3>Built</h3><div class="chips">${s.blds.map((b: any) => `<span class="chip">${b.n} ${esc(b.name.toLowerCase())}</span>`).join('')}${s.walls ? '<span class="chip">walled</span>' : ''}</div>` : ''}
  <h3>Meet the people</h3><div class="plist">${s.people.map((p: any) => `<button data-p="${p.uid}"><span>${esc(p.name)} <small>${esc(p.title || p.job)}</small></span><small>${p.age}</small></button>`).join('')}</div>` : ''}
  <h3>Its story</h3>${s.hist.length ? `<ol class="log">${s.hist.map(([y, t]: [number, string]) => `<li><span class="y">${yearStr(y)}</span><span>${tok(t)}</span></li>`).join('')}</ol>` : '<p class="note">Nothing worth writing down yet.</p>'}`;
}
const skillWord = (s: number) => s >= 1.5 ? 'gifted' : s >= 1.15 ? 'master' : s >= .85 ? 'skilled' : s >= .6 ? 'journeyman' : 'apprentice';
export function panePerson(p: any) {
  if (!p) return `<div class="empty"><h2>People</h2><p>Click a name anywhere, or zoom right into a town and click someone walking about.</p></div>`;
  const fam = (label: string, v: string | string[]) => { const a = Array.isArray(v) ? v : v ? [v] : []; return a.length ? `<span>${label}</span><b>${a.map(tok).join(', ')}</b>` : ''; };
  const canTouch = p.alive && G.me?.pol?.id !== undefined && p.polity?.includes(`[[c:${G.player}:`) && G.gods.left > 0 && !(p.flags & 2);
  return `<div class="hd"><h2>${esc(p.name)}</h2></div>
  <p class="sub">${p.title ? esc(p.title) + ' · ' : ''}${p.alive ? `${esc(p.job)}, ${p.age}` : `${yearStr(p.born)} – ${yearStr(p.died)}, died ${esc(p.cause)} aged ${p.age}`}${p.sett ? ` · ${tok(p.sett)}` : ''}${p.polity ? `, ${tok(p.polity)}` : ''}</p>
  ${p.alive ? `<div class="stats"><div><b>${skillWord(p.skill)}</b><span>at their trade</span></div><div><b>${money(p.wealth)}</b><span>savings</span></div><div><b>${p.hunger ? 'Hungry' : p.health > .8 ? 'Healthy' : p.health > .5 ? 'Poorly' : 'Ill'}</b><span>health</span></div></div>` : ''}
  ${p.traits.length ? `<div class="chips" style="margin-bottom:10px">${p.traits.map((t: string) => `<span class="chip">${t}</span>`).join('')}${p.notable ? '<span class="chip nx">remembered by history</span>' : ''}</div>` : ''}
  ${canTouch ? `<p><button class="go" id="touch" data-u="${p.uid}">Touch this soul (god action)</button></p>` : ''}
  <h3>Family</h3><div class="kv">${fam('Parents', [p.father, p.mother].filter(Boolean))}${fam(p.spouseAlive ? 'Spouse' : 'Late spouse', p.spouse)}${fam('Children', p.children)}${fam('Siblings', p.siblings)}${fam('Grandparents', p.grandparents)}${!p.father && !p.mother && !p.spouse && !p.children.length ? '<span>Family</span><b>None remembered</b>' : ''}</div>
  <p class="note">${esc(p.culture)} by birth, of the ${esc(p.family)} family.</p>
  <h3>Life</h3>${p.story.length ? `<ol class="log">${p.story.map(([y, t]: [string, string]) => `<li><span class="y">${y}</span><span>${tok(t)}</span></li>`).join('')}</ol>` : '<p class="note">Most of this life has been lost to history.</p>'}`;
}
export function paneChron(filter: string) {
  const f = G.logs.filter(l => filter === 'all' ? l.imp >= 1 : filter === 'mine' ? l.p === G.player : l.imp >= 2).slice(-180).reverse();
  return `<div class="filters"><button data-f="all" class="${filter === 'all' ? 'on' : ''}">Notable</button><button data-f="mine" class="${filter === 'mine' ? 'on' : ''}">My people</button><button data-f="big" class="${filter === 'big' ? 'on' : ''}">World-changing</button></div>
  ${f.length ? `<ol class="log">${f.map(l => `<li class="${l.imp >= 2 ? 'big' : ''}"><span class="y">${yearStr(l.y)}</span><span>${capFirst(tok(l.t))}</span></li>`).join('')}</ol>` : '<p class="note">History hasn’t written anything here yet. Speed things up.</p>'}`;
}
export function paneNotables(pol: any, list: any) {
  if (!pol || !list) return '<p class="note">Loading…</p>';
  const row = (q: any) => `<button data-p="${q.uid}" class="${q.alive ? '' : 'dead'}"><span>${esc(q.name)} <small>${esc(q.role)}</small></span><small>${q.alive ? `born ${yearStr(q.born)}` : `${yearStr(q.born)} – ${yearStr(q.died)}`}</small></button>`;
  return `<div class="hd"><h2 style="color:rgb(${pol.col});font-size:22px">${esc(pol.name).replace(/^the /, 'The ')}</h2></div><p class="sub">Rulers, founders, inventors, generals and prophets. Their lives are kept forever; everyone else is remembered for a few generations.</p>
  <h3>Living</h3><div class="plist">${list.living.map(row).join('') || '<p class="note">None.</p>'}</div><h3>Remembered</h3><div class="plist">${list.dead.map(row).join('') || '<p class="note">No one yet.</p>'}</div>`;
}
export function startScreen() {
  return `<h2>Choose where history begins</h2><p>It’s 10,000 BCE. Small bands of hunter-gatherers are scattered across the real Earth. Pick the one you’ll watch over. Every one of them, and everyone else, lives a full life on their own.</p>
  <div class="origins">${ORIGINS.map((o, k) => `<button data-o="${k}">${esc(o[0])}</button>`).join('')}</div><p class="note">Fertile river valleys tend to discover farming first. Cold or remote places make for a harder, stranger story.</p>`;
}
export { ERAS };

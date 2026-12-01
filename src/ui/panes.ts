// HTML for the sidebar panels. Everything from the simulation arrives as text with [[link]] tokens.
import { ACTS, ACT_GROUPS, ERAS, Bd } from '../shared/data';
import { G } from '../state';
import { dateOf } from '../shared/time';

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
// The god's toolbox, then the people you're following.
export function panePowers(me: any, armed: string, size: number) {
  const tools = ACT_GROUPS.map(g => `<h4 class="pg">${esc(g)}</h4><div class="powers">${ACTS.filter(a => a.g === g).map(a =>
    `<button class="pw${a.id === armed ? ' on' : ''}" data-act="${a.id}" title="${esc(a.d)}"><i>${a.icon}</i><b>${esc(a.n)}</b></button>`).join('')}</div>`).join('');
  const sel = ACTS.find(a => a.id === armed);
  const help = sel ? `<div class="pwhelp"><b>${sel.icon} ${esc(sel.n)}</b><span>${esc(sel.d)}</span>${sel.id === 'spawn' ? `<div class="sizes">${[10, 100, 1000].map(n => `<button data-size="${n}" class="${n === size ? 'on' : ''}">${n.toLocaleString('en-GB')}</button>`).join('')}</div>` : ''}<small>Click the map as many times as you like. Press Esc or Done to put it down.</small></div>`
    : '<p class="note">Pick a power, then click the map. No limits: use them as often as you like, on anyone.</p>';
  const p = me?.pol;
  const follow = !p || !p.alive
    ? (G.pols.some(x => x?.alive) ? '<h3>Following</h3><p class="note">Nobody yet. Click a town and choose <b>Watch over this people</b> to follow them here.</p>'
      : '<h3>An empty Earth</h3><p class="note">Nobody lives here yet. Pick <b>Drop people</b>, choose how many, and click on land. Drop as many groups as you like, wherever you like. Each one becomes its own people.</p>')
    : `<h3>Following</h3><div class="hd"><h2 style="color:rgb(${p.col})">${esc(p.name).replace(/^the /, 'The ')}</h2></div>
  <p class="sub">${p.era} · ${p.gov === 'band' ? 'hunter-gatherer band' : p.gov === 'city' ? 'city-state' : p.gov}${p.ruler ? ` · ${esc(p.ruler.title)} <a class="pl" data-p="${p.ruler.uid}" tabindex="0">${esc(p.ruler.name)}</a>, ${p.ruler.age}` : ''}</p>
  <div class="stats"><div><b>${fmt(p.pop)}</b><span>people</span></div><div><b>${p.nS}</b><span>${p.nS === 1 ? 'settlement' : 'settlements'}</span></div><div><b>${p.wars ? `${p.wars} war${p.wars > 1 ? 's' : ''}` : 'Peace'}</b><span>${p.rels.length} neighbours</span></div></div>
  <h3>Knowledge</h3>${p.tgt ? `<p class="note" style="margin:0 0 8px">Working towards <b class="ink">${esc(p.tgt.n.toLowerCase())}</b> · ${Math.min(99, Math.round(p.tgt.pct * 100))}%</p>` : ''}
  <div class="chips">${p.techs.map((t: string) => `<span class="chip">${esc(t)}</span>`).join('')}${p.next.map((t: string) => `<span class="chip nx">${esc(t)}</span>`).join('')}</div>
  <h3>Rule</h3><div class="kv"><span>Claim</span><b>${esc(p.claim)}</b><span>Legitimacy</span><b>${Math.round(p.legitimacy*100)}%</b>${p.challenger ? `<span>Challenger</span><b>${tok(p.challenger)}</b>` : ''}</div>
  <h3>Neighbours</h3>${p.rels.length ? p.rels.map((r: any) => `<div class="rel">${capFirst(tok(r.tok))}${relTag(r)}</div>`).join('') : '<p class="note">No contact with other peoples yet.</p>'}
  <p style="margin-top:14px"><button data-s="${p.capitalId}">Show their capital</button> <button data-pc="${p.id}">Their notable people</button></p>`;
  return `<div class="hd"><h2>God powers</h2></div>${help}${tools}${follow}`;
}
const status = (f: number) => f >= .99 ? 'Fed' : f >= .9 ? 'Stretched' : f >= .75 ? 'Hungry' : 'Starving';
export function paneSett(s: any) {
  if (!s) return `<div class="empty"><h2>Inspect</h2><p>Click any settlement on the map to see who lives there, what they make, what things cost and what has happened to them.</p><p>Zoom right in and you'll see the people themselves walking between home and work. Click one to read their life.</p></div>`;
  const type = !s.alive ? 'Ruins' : s.camp ? 'Camp' : s.pop < 150 ? 'Village' : s.pop < 1500 ? 'Town' : s.pop < 15000 ? 'City' : 'Great city';
  const maxJ = Math.max(1, ...s.jobs.map((j: any) => j.n));
  const isMine = s.polityId === G.player;
  return `<button class="back" data-view="atlas">← Settlement atlas</button><div class="hd"><h2>${esc(s.name)}</h2></div><p class="sub">${type} of ${tok(s.polity)}${s.capital ? ' · capital' : ''} · ${esc(s.culture)} people</p>
  ${s.alive ? `<div class="stats"><div><b>${fmt(s.pop)}</b><span>people</span></div><div><b>${status(s.foodRatio)}</b><span>food at ${money(s.foodPrice)}× normal price</span></div><div><b>${money(s.avgInc)}</b><span>average earnings</span></div></div>
  <div class="kv"><span>Children</span><b>${s.kids}</b><span>Elders</span><b>${s.old}</b><span>Households</span><b>${s.households}</b><span>Founded</span><b>${yearStr(s.founded)}${s.founder ? ` by ${tok(s.founder)}` : ''}</b><span>Trade roads</span><b>${s.routes}</b>${s.ruler ? `<span>Ruled by</span><b>${tok(s.ruler)}</b>` : ''}</div>
  ${!isMine && s.alive ? `<p><button class="go" id="adopt" data-polity="${s.polityId}">Watch over this people</button></p>` : ''}
  <h3>Town ledger</h3><div class="kv"><span>Taxes collected</span><b>${money(s.taxes)}</b><span>Local treasury</span><b>${money(s.budget)}</b><span>Discontent</span><b>${Math.round(s.grievance*100)}%${s.speaker ? ` · ${tok(s.speaker)}` : ''}</b><span>Soil condition</span><b>${Math.round(s.soil*100)}%</b><span>Woodland remaining</span><b>${Math.round(s.woodland*100)}%</b>${s.quarantine ? '<span>Quarantine</span><b>Trade roads closed</b>' : ''}</div>
  ${s.politics ? `<h3>Town politics</h3>
  ${s.politics.guilds.length ? s.politics.guilds.map((g: any) => `<div class="guild"><b>${esc(g.name)}</b><span>Master ${tok(g.master)} · ${g.members} members · purse ${money(g.purse)}${g.closed ? ' · closed to outsiders' : ''}${g.hall ? ' · has a guildhall' : ''}</span></div>`).join('') : '<p class="note">No guilds yet. They form once a trade has enough hands and the town is big enough.</p>'}
  <div class="kv">${s.politics.debtors ? `<span>In debt</span><b>${s.politics.debtors} people owe ${money(s.politics.owed)}</b>` : ''}${s.politics.lenders.map((l: any) => `<span>Lender</span><b>${tok(l.who)} · ${l.n} debtors, ${money(l.amt)}</b>`).join('')}${s.politics.benefactors.map((b: any) => `<span>Benefactor</span><b>${tok(b.who)} paid for ${esc(b.what)}</b>`).join('')}<span>Wells</span><b>${s.politics.wells}</b>${s.politics.lastFire ? `<span>Last great fire</span><b>${yearStr(s.politics.lastFire)}</b>` : ''}</div>` : ''}
  ${s.council.length ? `<h3>Granary council</h3><p>${s.council.map(tok).join(', ')}</p><div class="kv"><span>Grain in reserve</span><b>${money(s.reserve)}</b><span>Relief this year</span><b>${money(s.relief)}</b></div>` : ''}
  <h3>Who does what</h3><div class="jobs">${s.jobs.sort((a: any, b: any) => b.n - a.n).map((j: any) => `<div class="jrow"><span class="jn"><i style="background:${j.col}"></i>${esc(j.name)}</span><span class="jb"><i style="width:${j.n / maxJ * 100}%;background:${j.col}"></i></span><span class="jv">${j.n}</span><span class="ji" title="yearly earnings per worker">${money(j.inc)}</span></div>`).join('')}</div>
  <p class="note">Last column: what a worker earns a year. People drift towards whatever pays best, so the jobs follow the prices.</p>
  <h3>Market</h3><table class="mkt"><thead><tr><th>Good</th><th>Price</th><th>Made/yr</th><th>In store</th></tr></thead><tbody>${s.goods.map((g: any) => { const r = g.price / g.base; return `<tr><td>${esc(g.name)}</td><td class="${r > 1.3 ? 'up' : r < .7 ? 'dn' : ''}">${money(g.price)}${r > 1.3 ? ' ▲' : r < .7 ? ' ▼' : ''}</td><td>${money(g.prod)}</td><td>${money(g.stock)}</td></tr>`; }).join('')}</tbody></table>
  <p class="note">▲ dear, ▼ cheap compared with normal. Merchants carry goods to wherever they fetch more.</p>
  ${s.blds.length ? `<h3>Built</h3><div class="chips">${s.blds.map((b: any) => `<span class="chip">${b.n} ${esc(b.name.toLowerCase())}</span>`).join('')}${s.walls ? '<span class="chip">walled</span>' : ''}</div>` : ''}
  <h3>Local speech</h3><p class="note">${Math.round(s.sharedWords*100)}% of these everyday words match those of your people.</p><div class="kv">${s.words.map(([meaning,word]:string[])=>`<span>${esc(meaning)}</span><b>${esc(word)}</b>`).join('')}</div>
  <h3>Meet the people</h3><div class="plist">${s.people.map((p: any) => `<button data-p="${p.uid}"><span>${esc(p.name)} <small>${esc(p.title || p.job)}</small></span><small>${p.age}</small></button>`).join('')}</div>` : ''}
  <h3>Control and conflict</h3><p>Held by ${tok(s.holder)}${s.occupation ? ' since '+yearStr(s.occupation) : ''}.</p>${s.sieges.map((q:any)=>`<p>${yearStr(q.start)} · ${q.outcome ? tok(q.outcome)+' in '+yearStr(q.end) : 'Under siege'}</p>`).join('')}${s.revolt>-1000000?`<p>Last revolt in ${yearStr(s.revolt)}.</p>`:''}${s.memorial>-1000000?`<p>The town commemorated its losses in ${yearStr(s.memorial)}.</p>`:''}
  <h3>Its story</h3>${s.hist.length ? `<ol class="log">${s.hist.map(([y, t]: [number, string]) => `<li><span class="y">${yearStr(y)}</span><span>${tok(t)}</span></li>`).join('')}</ol>` : '<p class="note">Nothing worth writing down yet.</p>'}`;
}
const skillWord = (s: number) => s >= 1.5 ? 'gifted' : s >= 1.15 ? 'master' : s >= .85 ? 'skilled' : s >= .6 ? 'journeyman' : 'apprentice';
export function panePerson(p: any) {
  if (!p) return `<div class="empty"><h2>People</h2><p>Click a name anywhere, or zoom right into a town and click someone walking about.</p></div>`;
  const fam = (label: string, v: string | string[]) => { const a = Array.isArray(v) ? v : v ? [v] : []; return a.length ? `<span>${label}</span><b>${a.map(tok).join(', ')}</b>` : ''; };
  return `<button class="back" data-view="journal">← Bookmarked lives</button><div class="hd"><h2>${esc(p.name)}</h2></div>
  <p class="sub">${p.title ? esc(p.title) + ' · ' : ''}${p.alive ? `${esc(p.job)}, ${p.age}` : `${yearStr(p.born)} – ${yearStr(p.died)}, died ${esc(p.cause)} aged ${p.age}`}${p.sett ? ` · ${tok(p.sett)}` : ''}${p.polity ? `, ${tok(p.polity)}` : ''}</p>
  ${p.alive ? `<div class="stats"><div><b>${skillWord(p.skill)}</b><span>at their trade</span></div><div><b>${money(p.wealth)}</b><span>savings</span></div><div><b>${p.hunger ? 'Hungry' : p.health > .8 ? 'Healthy' : p.health > .5 ? 'Poorly' : 'Ill'}</b><span>health</span></div></div>` : ''}
  ${p.traits.length ? `<div class="chips" style="margin-bottom:10px">${p.traits.map((t: string) => `<span class="chip">${t}</span>`).join('')}${p.notable ? '<span class="chip nx">remembered by history</span>' : ''}</div>` : ''}
  <button data-bookmark="${p.uid}" data-name="${esc(p.name)}" aria-pressed="${G.bookmarks.has(p.uid)}">${G.bookmarks.has(p.uid) ? "Remove bookmark" : "Bookmark this life"}</button>
  ${p.alive ? `<div class="pact">${[['hero', '✨ Raise a hero'], ['madness', '🌀 Madness'], ['smite', '⚡ Lightning']].filter(([id]) => id !== 'hero' || !(p.flags & 2)).map(([id, n]) => `<button data-pact="${id}" data-u="${p.uid}">${n}</button>`).join('')}</div>` : ''}
  ${p.alive && p.lastHunger != null ? `<p class="note">Last went hungry in ${yearStr(p.lastHunger)}.${G.year - p.lastHunger <= 6 ? ' Food security weighs more heavily in migration decisions.' : ''}</p>` : ''}
  ${p.belief?.founder ? `<h3>Belief</h3><p>${esc(p.belief.name)} · ${esc(p.belief.norm)}</p>` : ''}
  ${p.flags & 64 ? '<p class="chip">Veteran</p>' : ''}
  ${p.mentor ? `<h3>Apprenticeship</h3><p>Trained by ${tok(p.mentor)} · ${p.trust >= 4 ? 'trusted mentor' : 'mentor'}</p>` : ''}
  ${p.needs ? `<h3>How they feel</h3><div class="needs">${[['Food', p.needs.hunger], ['Safety', p.needs.safety], ['Belonging', p.needs.belonging], ['Standing', p.needs.status]].map(([k, v]) => `<div class="need ${/hungry|Afraid|Lonely|Overlooked/.test(v) ? 'bad' : /Remembers|Uneasy|Settled|Getting/.test(v) ? 'mid' : 'good'}"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div><p class="note">These weigh on what they do next: whether they move, which trade they chase, who they follow.</p>` : ''}
  ${p.bonds?.inst && (p.bonds.inst.guild || p.bonds.inst.debt || p.bonds.inst.owedBy || p.bonds.inst.renown) ? `<h3>Standing</h3><div class="kv">${p.bonds.inst.guild ? `<span>Guild</span><b>${p.bonds.inst.guild.master ? 'Master of the ' : 'Member of the '}${esc(p.bonds.inst.guild.name)}</b>` : ''}${p.bonds.inst.debt ? `<span>Owes</span><b>${money(p.bonds.inst.debt.amt)} to ${tok(p.bonds.inst.debt.to)}</b>` : ''}${p.bonds.inst.owedBy ? `<span>Is owed</span><b>${money(p.bonds.inst.owedAmt)} by ${p.bonds.inst.owedBy} people</b>` : ''}${p.bonds.inst.renown ? `<span>Renown</span><b>${p.bonds.inst.renown >= 20 ? 'Famous in town' : p.bonds.inst.renown >= 8 ? 'Well known' : 'Respected'}</b>` : ''}</div>` : ''}
  ${p.bonds && (p.bonds.friend || p.bonds.rival || p.bonds.patron || p.bonds.clients.length) ? `<h3>Friends and rivals</h3><div class="kv">${fam('Close friend', p.bonds.friend)}${fam('Rival', p.bonds.rival)}${p.bonds.rival ? `<span>Grudge</span><b>${p.bonds.grudge > 190 ? 'Murderous' : p.bonds.grudge > 120 ? 'Bitter' : p.bonds.grudge > 60 ? 'Simmering' : 'Fading'}</b>` : ''}${fam('Patron', p.bonds.patron)}${fam('Protégés', p.bonds.clients)}</div>` : ''}
  ${p.service?.length?`<h3>Military service</h3><ol class="log">${p.service.map((s:any)=>`<li><span class="y">${s.year}</span><span>${tok(s.text)} ${s.report>=0?`<button data-battle="${s.report}">Battle report</button>`:''}</span></li>`).join('')}</ol>`:''}
  ${p.guardian?`<p>Raised by ${tok(p.guardian)}.</p>`:''}<h3>Family</h3><div class="kv">${fam('Parents', [p.father, p.mother].filter(Boolean))}${fam(p.spouseAlive ? 'Spouse' : 'Late spouse', p.spouse)}${fam('Children', p.children)}${fam('Siblings', p.siblings)}${fam('Grandparents', p.grandparents)}${!p.father && !p.mother && !p.spouse && !p.children.length ? '<span>Family</span><b>None remembered</b>' : ''}</div>
  <p class="note">${esc(p.culture)} by birth, of the ${esc(p.family)} family.</p>
  <h3>Life</h3>${p.story.length ? `<ol class="log">${p.story.map(([y, t]: [string, string]) => `<li><span class="y">${y}</span><span>${tok(t)}</span></li>`).join('')}</ol>` : '<p class="note">Most of this life has been lost to history.</p>'}`;
}
export function paneChron(filter: string) {
  const f = G.logs.filter(l => filter === 'all' ? l.imp >= 1 : filter === 'mine' ? l.p === G.player : l.imp >= 2).slice(-180).reverse();
  return `<button data-wars="-1">Wars and peace treaties</button><div class="filters"><button data-f="all" class="${filter === 'all' ? 'on' : ''}">Notable</button><button data-f="mine" class="${filter === 'mine' ? 'on' : ''}">My people</button><button data-f="big" class="${filter === 'big' ? 'on' : ''}">World-changing</button></div>
  ${f.length ? `<ol class="log">${f.map(l => `<li class="${l.imp >= 2 ? 'big' : ''}"><span class="y">${l.d !== undefined ? dateOf(l.d) + ' ' : ''}${yearStr(l.y)}</span><span>${capFirst(tok(l.t))}</span></li>`).join('')}</ol>` : '<p class="note">History hasn’t written anything here yet. Speed things up.</p>'}`;
}
export function paneNotables(pol: any, list: any) {
  if (!pol || !list) return '<p class="note">Loading…</p>';
  const row = (q: any) => `<button data-p="${q.uid}" class="${q.alive ? '' : 'dead'}"><span>${esc(q.name)} <small>${esc(q.role)}</small></span><small>${q.alive ? `born ${yearStr(q.born)}` : `${yearStr(q.born)} – ${yearStr(q.died)}`}</small></button>`;
  return `<div class="hd"><h2 style="color:rgb(${pol.col});font-size:22px">${esc(pol.name).replace(/^the /, 'The ')}</h2></div><p class="sub">Rulers, founders, inventors, generals and prophets. Their lives are kept forever; everyone else is remembered for a few generations.</p>
  <button data-wars="${pol.id}">Campaigns of this people</button><h3>Living</h3><div class="plist">${list.living.map(row).join('') || '<p class="note">None.</p>'}</div><h3>Remembered</h3><div class="plist">${list.dead.map(row).join('') || '<p class="note">No one yet.</p>'}</div>`;
}
export function startScreen() {
  return `<h2>An empty Earth</h2><p>It’s 10,000 BCE and nobody lives here yet. You’re the god. Drop people wherever you like, 10, 100 or 1,000 at a time, and watch them spread, farm, trade, fight and build over thousands of years. Every one of them lives a full life of their own.</p>
  <p>You have every power with no limits: raise heroes, send prophets, flood valleys, raise new land from the sea, drop meteors.</p>
  <button id="begin" class="go">Create the world</button>`;
}
export { ERAS };

export function paneJournal() {
  const rows = Array.from(G.bookmarks, ([uid, name]) =>
    `<button data-p="${uid}"><span>${esc(name)}</span><small>Read life →</small></button>`).join('');
  const ruler = G.me?.pol?.ruler;
  return `<div class="hd"><h2>Bookmarked lives</h2></div>
    <p class="sub">Bookmark someone from their life story to follow them through this world.</p>
    <div class="plist">${rows}</div>
    ${!rows && ruler ? `<h3>Meet your ruler</h3><div class="plist"><button data-p="${ruler.uid}">${esc(ruler.name)} <small>${esc(ruler.title)}</small></button></div>` : ''}`;
}

export function paneAtlas() {
  return `<div class="hd"><h2>Settlement atlas</h2></div>
    <label class="atlas-search">Find a settlement or people<input type="search" id="atlasSearch" autocomplete="off"></label>
    <div class="filters"><button data-scope="world">World</button><button data-scope="mine">My people</button></div>
    <div id="atlasResults"></div>`;
}

export function atlasResults(query: string, mine: boolean, page: number) {
  const term = query.trim().toLowerCase();
  const matches = G.settSorted.filter(s => (!mine || s.p === G.player) &&
    (s.name.toLowerCase().includes(term) || G.pols[s.p]?.name.toLowerCase().includes(term)));
  const size = 20;
  const last = Math.max(0, Math.ceil(matches.length / size) - 1);
  page = Math.min(page, last);
  const start = page * size;
  const rows = matches.slice(start, start + size).map(s => {
    const pol = G.pols[s.p];
    return `<button data-s="${s.id}"><span><b>${esc(s.name)}</b><small>${esc(pol?.name ?? '')}${pol?.capital === s.id ? ' · capital' : ''}</small></span><span>${fmt(s.pop)}</span></button>`;
  }).join('');
  return { page, html: rows ? `<div class="atlas-caption"><span>${start + 1}–${Math.min(start + size, matches.length)} of ${matches.length}</span><span>Population ↓</span></div>
    <div class="plist atlas-list">${rows}</div>${last ? `<div class="filters"><button data-page="-1" ${page === 0 ? 'disabled' : ''}>Previous</button><button data-page="1" ${page === last ? 'disabled' : ''}>Next</button></div>` : ''}`
    : '<p class="note">No settlements match this search.</p>' };
}

// A single building: who paid for it, who lives there, who works there.
const PUBLIC_BLDS = new Set<number>([Bd.TEMPLE, Bd.GRANARY, Bd.WELL, Bd.MARKET, Bd.LIBRARY, Bd.HOSPITAL, Bd.UNI, Bd.BARRACKS, Bd.DOCK, Bd.WALL, Bd.CENTRE, Bd.PALACE]);
export function paneBuilding(b: any) {
  if (!b) return `<div class="empty"><h2>Nothing standing here</h2><p>Whatever was here has gone. Zoom in and click another building.</p></div>`;
  const home = b.type === Bd.HOUSE, field = b.type === Bd.FIELD || b.type === Bd.PASTURE;
  const payer = b.sponsor ? (b.sponsor.kind === 'person' ? tok(b.sponsor.who) : esc(b.sponsor.name)) : PUBLIC_BLDS.has(b.type) ? 'the town, out of its taxes' : '';
  const hh = b.households.map((h: any) => `<div class="hh"><b>${tok(h.head)}</b><span>${esc(h.job)} · ${h.n === 1 ? 'lives alone' : `${h.n} in the household`}${h.kids ? `, ${h.kids} ${h.kids === 1 ? 'child' : 'children'}` : ''}</span><i class="cls ${h.class.split(' ')[0].toLowerCase()}">${esc(h.class)}</i></div>`).join('');
  return `${b.settId >= 0 ? `<button class="back" data-s="${b.settId}">← Back to the town</button>` : ''}<div class="hd"><h2>${esc(home ? 'Home' : b.name)}</h2></div>
  <p class="sub">${b.sett ? `${b.alive ? 'In' : 'In the ruins of'} ${tok(b.sett)}` : 'Abandoned'}${b.style ? ` · ${esc(b.style.toLowerCase())} style` : ''}${b.built ? ` · built ${yearStr(b.built)}` : ''}</p>
  <div class="kv">${payer ? `<span>Paid for by</span><b>${payer}</b>` : ''}${home ? `<span>Lives here</span><b>${b.residents ? `${b.residents} ${b.residents === 1 ? 'person' : 'people'}` : 'Nobody right now'}</b>` : ''}${b.workersTotal ? `<span>${field ? 'Worked by' : 'Works here'}</span><b>${b.workersTotal} ${b.workersTotal === 1 ? 'person' : 'people'}</b>` : ''}</div>
  ${b.guild ? `<h3>The guild</h3><div class="kv"><span>Guild</span><b>${esc(b.guild.name)}</b><span>Master</span><b>${tok(b.guild.master)}</b><span>Members</span><b>${b.guild.members}</b><span>Purse</span><b>${money(b.guild.purse)}</b><span>Founded</span><b>${yearStr(b.guild.founded)}</b>${b.guild.closed ? '<span>Rules</span><b>Closed to outsiders</b>' : ''}</div>` : ''}
  ${home ? (hh ? `<h3>Who lives here</h3><p class="note">Families nearer the middle of town tend to be better off.</p>${hh}` : '<p class="note">Empty for now. A family will move in when the town needs the room.</p>') : ''}
  ${b.workers.length ? `<h3>${field ? 'Who works this land' : 'Who works here'}</h3><div class="wk">${b.workers.map((w: any) => `<span>${tok(w.who)} <i>${esc(w.job.toLowerCase())}, ${w.age}</i></span>`).join('')}</div>${b.workersTotal > b.workers.length ? `<p class="note">and ${b.workersTotal - b.workers.length} more.</p>` : ''}` : (!home && !field && b.alive ? '<p class="note">Nobody works here at the moment.</p>' : '')}`;
}

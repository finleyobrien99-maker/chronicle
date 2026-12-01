// Answers the UI's questions about places, peoples and persons.
import { W, NG, GOODS, NJ, JOBS, Jb, BLD_NAME, NB, Bd, ERAS, TECHS, JOBS as J2 } from '../shared/data';
import { S, F_NOTABLE, sTok, type Settlement } from './state';
import { meanings,intelligibility } from './names';
import { hash } from './rng';
import { lifeStory, nameOfUid, pLink, titles, epithets, personRec } from './people';
import { cTok, civName, getRel, rulerSlot } from './polity';
import { claimR } from './tiles';
import { wantedBlds } from './economy';
import { townPolitics, BLD_ONE } from './institutions';

export function settInfo(id: number) {
  const s = S.setts[id]; if (!s) return null; const p = S.pols[s.polity], P = S.ppl;
  const goods: any[] = []; for (let g = 0; g < NG; g++) if (s.stock[g] > .05 || s.prod[g] > .05 || s.demand[g] > .05) goods.push({ g, name: GOODS[g].name, stock: s.stock[g], price: s.price[g], base: GOODS[g].base, prod: s.prod[g], dem: s.demand[g] });
  const jobs: any[] = []; for (let j = 2; j < NJ; j++) if (s.jobN[j] > 0) jobs.push({ j, name: JOBS[j].plural, n: s.jobN[j], inc: s.jobInc[j], col: JOBS[j].col });
  const blds: any[] = []; for (let t = 2; t < NB; t++) if (s.cnt[t] > 0 && t !== Bd.RUIN) blds.push({ name: BLD_NAME[t], n: s.cnt[t] });
  // a few residents to meet: notables first, then a random handful
  const res = s.res.filter(i => P.alive[i] && P.sett[i] === s.id);
  const notable = res.filter(i => P.flags[i] & F_NOTABLE).slice(0, 12); const rest = res.filter(i => !(P.flags[i] & F_NOTABLE));
  const sample: number[] = []; for (let k = 0; k < Math.min(18, rest.length); k++) sample.push(rest[Math.floor(hash(id, k, S.year) * rest.length)]);
  const person = (i: number) => ({ uid: P.uid[i], name: nameOfUid(P.uid[i]), age: S.year - P.born[i], job: JOBS[P.job[i]].name, title: titles.get(P.uid[i]) ?? '', notable: !!(P.flags[i] & F_NOTABLE) });
  const kids = res.filter(i => S.year - P.born[i] < 15).length, old = res.filter(i => S.year - P.born[i] >= 60).length;
  return {
    id, name: s.name, alive: s.alive, camp: s.camp, pop: s.alive ? res.length : 0, polity: cTok(p), polityId: p.id, capital: p.capital === s.id, culture: S.cults[s.culture].name,
    founded: s.founded, founder: s.founder ? pLink(s.founder) : '', foodRatio: s.foodRatio, foodPrice: s.foodPrice, avgInc: s.avgInc, wealth: s.wealth, walls: s.walls,
    goods, jobs, blds, hist: s.hist.slice().reverse(), routes: s.routes, kids, old, households: s.households, era: ERAS[p.era],
    people: [...new Set([...notable, ...sample])].map(person), ruler: rulerSlot(p) >= 0 ? `${titles.get(p.ruler) ?? ''} ${pLink(p.ruler)}` : '',
    grievance:s.grievance, speaker:s.speaker && P.slot(s.speaker)>=0?pLink(s.speaker):'', soil:s.soil, woodland:s.woodland, quarantine:s.quarantine>S.year,
    words: S.cults[s.culture].lexicon.map((word,i)=>[meanings[i],word]),
    sharedWords: S.pols[S.player] ? intelligibility(S.cults[s.culture].lexicon,S.cults[S.pols[S.player].culture].lexicon) : 0,
    council: s.council.map(pLink), reserve:s.reserve, relief:s.relief, taxes:s.taxIn, budget:s.budget,
    holder:cTok(p),occupation:s.occupiedSince,revolt:s.lastRevolt,memorial:s.memorial,sieges:S.sieges.filter(q=>q.town===s.id).slice(-8).map(q=>({start:q.start,end:q.end,outcome:q.outcome})),
    queue: s.queueLen, politics: s.camp ? null : townPolitics(s),
  };
}
export function polityInfo(id: number) {
  const p = S.pols[id]; if (!p) return null; const rs = rulerSlot(p), P = S.ppl;
  const next = TECHS.filter(t => t.c && !p.techs.has(t.id) && t.r.every(r => p.techs.has(r))).map(t => t.n);
  const rels = [...p.contacts].filter(o => S.pols[o].alive).map(o => { const r = getRel(id, o); return { tok: cTok(S.pols[o]), war: r.war, r: r.r }; });
  return {
    id, name: civName(p), tok: cTok(p), col: p.col, alive: p.alive, era: ERAS[p.era], eraN: p.era, gov: p.gov, pop: p.pop, nS: p.nS, culture: S.cults[p.culture].name,
    claim:p.claim,legitimacy:p.legitimacy,challenger:p.challenger ? pLink(p.challenger) : '',
    ruler: rs >= 0 ? { uid: p.ruler, title: titles.get(p.ruler) ?? '', name: nameOfUid(p.ruler), age: S.year - P.born[rs], traits: '' } : null,
    techs: TECHS.filter(t => p.techs.has(t.id)).map(t => t.n), next, tgt: p.tgt ? { n: TECHS.find(t => t.id === p.tgt)!.n, pct: p.rp / TECHS.find(t => t.id === p.tgt)!.c } : null,
    wars: p.wars.size, rels, treasury: p.treasury, tax: p.tax, soldiers: p.soldiers, capital: S.setts[p.capital] ? sTok(S.setts[p.capital]) : '',
    capitalId: p.capital, faith: p.faith > S.year,
  };
}
export function notablePeople(polId: number) {
  const P = S.ppl, out: any[] = [];
  for (let i = 0; i < P.hi; i++) if (P.alive[i] && (P.flags[i] & F_NOTABLE) && S.setts[P.sett[i]]?.polity === polId) out.push({ uid: P.uid[i], name: nameOfUid(P.uid[i]), alive: true, born: P.born[i], died: 0, role: titles.get(P.uid[i]) || JOBS[P.job[i]].name, ruler: S.pols[polId].ruler === P.uid[i] });
  const dead: any[] = [];
  for (const f of S.famous.values()) if (S.setts[f.sett]?.polity === polId || S.pols[polId].ruler === f.uid) dead.push({ uid: f.uid, name: nameOfUid(f.uid), alive: false, born: f.born, died: f.died, role: titles.get(f.uid) || J2[f.job].name, ruler: false });
  dead.sort((a, b) => b.died - a.died);
  out.sort((a, b) => (b.ruler ? 1 : 0) - (a.ruler ? 1 : 0) || a.born - b.born);
  return { living: out.slice(0, 80), dead: dead.slice(0, 80) };
}
export function person(uid: number) { const st = lifeStory(uid); if (!st) return null; return { ...st, ep: epithets.get(uid) ?? '' }; }

/** People to draw walking about: where they live and where they work. */
// Where everyone in a town lives and works. The rich get the houses nearest the centre.
interface Layout { s: Settlement; res: number[]; houses: number[]; byType: Map<number, number[]>; rank: Map<number, number>; r: number }
function layout(s: Settlement): Layout {
  const P = S.ppl;
  const houses = s.blds.filter(i => S.bT[i] === Bd.HOUSE).sort((a, b) => ((a % W - s.x) ** 2 + ((a / W | 0) - s.y) ** 2) - ((b % W - s.x) ** 2 + ((b / W | 0) - s.y) ** 2));
  const byType = new Map<number, number[]>();
  for (const i of s.blds) { const t = S.bT[i]; let l = byType.get(t); if (!l) byType.set(t, l = []); l.push(i); }
  const res = s.res.filter(i => P.alive[i] && P.sett[i] === s.id);
  const purse = (i: number) => { const sp = P.slot(P.spouse[i]); return P.wealth[i] + (sp >= 0 ? P.wealth[sp] : 0); };
  const ranked = res.filter(i => S.year - P.born[i] >= 15).sort((a, b) => purse(b) - purse(a)), rank = new Map<number, number>();
  ranked.forEach((i, k) => rank.set(P.uid[i], k / Math.max(1, ranked.length - 1)));
  return { s, res, houses, byType, rank, r: claimR(s) };
}
// a household shares one key: the couple's lower uid, or a child's mother
function householdKey(i: number) {
  const P = S.ppl;
  return P.slot(P.spouse[i]) >= 0 ? Math.min(P.uid[i], P.spouse[i]) : (S.year - P.born[i] < 15 ? (P.mother[i] || P.uid[i]) : P.uid[i]);
}
function standing(L: Layout, i: number) { const hk = householdKey(i); return L.rank.get(hk) ?? L.rank.get(S.ppl.uid[i]) ?? hash(hk, 7); }
function homeOf(L: Layout, i: number) {
  const hk = householdKey(i), pct = standing(L, i);
  return L.houses.length ? L.houses[Math.min(L.houses.length - 1, Math.floor((pct * .8 + hash(hk, 1) * .2) * L.houses.length))] : L.s.tile;
}
function workOf(L: Layout, i: number, home: number) {
  const P = S.ppl, s = L.s, j = P.job[i];
  const bl = L.byType.get(JOBS[j].bld);
  if (bl && bl.length) return bl[Math.floor(hash(P.uid[i], 2) * bl.length)];
  if (j === Jb.FORAGER || j === Jb.HUNTER || j === Jb.WOODCUTTER || j === Jb.FISHER || j === Jb.HERDER) { const a = hash(P.uid[i], 4) * 6.283, d = L.r * (.4 + hash(P.uid[i], 5) * .6); return Math.round(s.y + Math.sin(a) * d) * W + Math.round(s.x + Math.cos(a) * d); }
  if (j === Jb.BUILDER || j === Jb.MERCHANT || j === Jb.SOLDIER) return s.blds.length ? s.blds[Math.floor(hash(P.uid[i], 6) * s.blds.length)] : s.tile;
  return home;
}
export function walkers(x0: number, y0: number, x1: number, y1: number, max: number, priority?: number[]) {
  const P = S.ppl, out: number[] = [];
  const setts = S.setts.filter(s => s.alive && s.x >= x0 - 15 && s.x <= x1 + 15 && s.y >= y0 - 15 && s.y <= y1 + 15);
  const per = Math.max(10, Math.floor(max / Math.max(1, setts.length)));
  for (const s of setts) {
    const L = layout(s), res = L.res;
    if (priority) {
      const important = new Set(priority);
      important.add(S.pols[s.polity].ruler);
      for (const uid of priority) {
        const slot = P.slot(uid);
        if (slot >= 0) { important.add(P.mother[slot]); important.add(P.father[slot]); important.add(P.spouse[slot]); }
      }
      const score = (i: number) => important.has(P.uid[i]) ? 2 : P.flags[i] ? 1 : 0;
      res.sort((a, b) => score(b) - score(a));
    }
    for (let k = 0; k < Math.min(per, res.length) && out.length < max * 6; k++) {
      const i = res[priority || res.length <= per ? k : Math.floor(hash(s.id, k, 3) * res.length)];
      const home = homeOf(L, i);
      out.push(P.uid[i], home, workOf(L, i, home), P.job[i], S.year - P.born[i], P.sex[i]);
    }
  }
  return out;
}
// Everything known about one building: who paid for it, who lives in it, who works there.
export function buildingInfo(tile: number) {
  const t = S.bT[tile]; if (!t) return null;
  const s = S.setts[S.bS[tile]], P = S.ppl, sp = S.sponsor[tile];
  let sponsor: any = null;
  if (sp > 0) sponsor = { kind: 'person', who: pLink(sp) };
  else if (sp < 0) { const g = S.guilds[-sp - 1]; if (g) sponsor = { kind: 'guild', name: g.name }; }
  const out: any = { tile, type: t, name: BLD_ONE[t], built: S.builtYear[tile], style: ERAS[S.bE[tile]] ?? '', sponsor, sett: s ? sTok(s) : null, settId: s?.id ?? -1, alive: !!s?.alive, households: [], workers: [], workersTotal: 0, residents: 0, guild: null };
  if (t === Bd.GUILDHALL) { const g = S.guilds.find(g => g.hall === tile && g.alive); if (g) out.guild = { name: g.name, master: pLink(g.master), members: s ? s.jobN[g.job] : 0, purse: g.purse, closed: g.closed, founded: g.founded }; }
  if (!s || !s.alive) return out;
  const L = layout(s), homes = new Map<number, number[]>(), workers: number[] = [];
  for (const i of L.res) {
    const home = homeOf(L, i);
    if (home === tile) { const hk = householdKey(i); let h = homes.get(hk); if (!h) homes.set(hk, h = []); h.push(i); }
    if (JOBS[P.job[i]].bld !== Bd.HOUSE && workOf(L, i, home) === tile) workers.push(i);
  }
  for (const [, members] of homes) {
    members.sort((a, b) => P.born[a] - P.born[b]);
    const head = members[0], pct = standing(L, head);
    out.households.push({ head: pLink(P.uid[head]), job: JOBS[P.job[head]].name, n: members.length, kids: members.filter(i => S.year - P.born[i] < 15).length, wealth: P.wealth[head], class: pct < .15 ? 'Well-off' : pct < .55 ? 'Comfortable' : pct < .85 ? 'Getting by' : 'Poor' });
    out.residents += members.length;
  }
  out.households.sort((a: any, b: any) => b.wealth - a.wealth);
  out.households = out.households.slice(0, 16);
  out.workersTotal = workers.length;
  out.workers = workers.sort((a, b) => P.skill[b] - P.skill[a]).slice(0, 20).map(i => ({ who: pLink(P.uid[i]), job: JOBS[P.job[i]].name, age: S.year - P.born[i] }));
  return out;
}
export function playerView() {
  const p = S.pols[S.player]; if (!p) return null;
  return { pol: polityInfo(S.player) };
}
void personRec; void ERAS; void wantedBlds;

// Peoples and states: rulers are real people, succession follows real family lines,
// knowledge is discovered by real people, and wars kill real soldiers.
import { openWar,explainWar,makePeace,score,treatyYear } from './treaties';
export { makePeace } from './treaties';
import { muster } from './war';
import { TECHS, ERAS, ERASTEP, Gd, Jb, Ev, Dc, R_HORSE, Bd, W } from '../shared/data';
import { S, F_NOTABLE, F_INVENTOR, F_GENERAL, F_VETERAN, key, log, sHist, sTok, type Polity, type Settlement, type Rel, type Culture } from './state';
import { hash, R, ri, pick, clamp } from './rng';
import { newLang, mutateLang, word } from './names';
import { addEv, makeNotable, pLinkSlot, pLink, titles, die, fullName, nameOfUid, epithets } from './people';
import { lineTiles, ruinAt, settsNear } from './tiles';
import { following } from './bonds';
import { masterSet } from './institutions';

export const cTok = (p: Polity) => `[[c:${p.id}:${civName(p)}]]`;
export const cTokCap = (p: Polity) => { const n = civName(p); return `[[c:${p.id}:${n[0].toUpperCase() + n.slice(1)}]]`; };
export function civName(p: Polity) {
  const b = p.base;
  switch (p.gov) { case 'chiefdom': return `${b} Chiefdom`; case 'kingdom': return `Kingdom of ${b}`; case 'empire': return `${b} Empire`; case 'republic': return `Republic of ${b}`; case 'city': return `City of ${b}`; default: return `the ${b}`; }
}
function hsl(h: number, s: number, l: number): [number, number, number] { const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; }

export function newCulture(parent: Culture | null): Culture {
  const lang = parent ? mutateLang(parent.lang) : newLang();
  const lexicon=parent?parent.lexicon.slice():Array.from({length:6},()=>word(lang,1));
  if(parent)lexicon[ri(0,lexicon.length-1)]=word(lang,1);
  const c: Culture = { lexicon, id: S.cults.length, lang, name: word(lang, 2, true), parent: parent ? parent.id : -1, male: [], female: [], founded: S.year };
  S.cults.push(c); return c;
}
export function newPolity(parent: Polity | null, culture: number): Polity {
  const h = (S.pols.length * 137.508 + S.seed % 360) % 360;
  const p: Polity = {
    claim:'Founding',legitimacy:.75,challenger:0,
    id: S.pols.length, base: word(S.cults[culture].lang, 2), culture, col: hsl(h, .66, .58), techs: new Set(parent ? parent.techs : ['fire', 'tools']), era: parent ? parent.era : 0,
    ruler: 0, capital: -1, alive: true, founded: S.year, faith: -1e9, inspire: -1e9, fury: -1e9, rep: parent ? parent.rep : false, gov: '', parent: parent ? parent.id : -1,
    reign: { start: S.year, conq: 0, lost: 0, disc: 0, found: 0, built: 0 }, rp: 0, tgt: null, nS: 1, pop: 0, list: [], contacts: new Set(), wars: new Set(), treasury: 0, tax: 0,
    agg: null, dynasty: -1, lastElect: S.year, wageBill: 0, taxTotal: 0, soldiers: 0, prodigy: -1e9,
  };
  S.pols.push(p); if (parent) getRel(p.id, parent.id).r = 25; return p;
}
export function getRel(a: number, b: number): Rel {
  const k = key(a, b); let r = S.rels.get(k);
  if (!r) { r = { current:-1,reason:'',pact:false,truce:-1000000, warsFought:0, r: 0, war: false, weary: 0, since: 0, border: 0, trade: 0, att: -1, gen: -1, met: false }; S.rels.set(k, r); }
  return r;
}
function titleFor(p: Polity, female: boolean) {
  switch (p.gov) { case 'kingdom': return female ? 'Queen' : 'King'; case 'empire': return female ? 'Empress' : 'Emperor'; case 'republic': return p.era >= 7 ? 'President' : 'Consul'; case 'city': return female ? 'Lady' : 'Lord'; default: return 'Chief'; }
}
export function setRuler(p: Polity, slot: number, how: string) {
  const P = S.ppl; p.ruler = P.uid[slot]; p.dynasty = P.family[slot]; makeNotable(slot); const t = titleFor(p, P.sex[slot] === 0); titles.set(p.ruler, t);
  p.claim=how.includes('inherit')?'Blood succession':how.includes('elect')?'Election':how.includes('elder')?'Council choice':how==='rebel'?'Rebellion':how.includes('seized')?'Seizure':'Founding';
  p.legitimacy=p.claim==='Seizure'||p.claim==='Rebellion'?.42:.78;
  p.challenger=0;
  p.reign = { start: S.year, conq: 0, lost: 0, disc: 0, found: 0, built: 0 };
  addEv(p.ruler, Ev.RULER, p.id, p.era >= 2 ? 1 : 0); void how;
}
export function rulerSlot(p: Polity) { return S.ppl.slot(p.ruler); }
export const rulerRef = (p: Polity) => { const sl = rulerSlot(p); return sl >= 0 ? `${titles.get(p.ruler) ?? ''} ${pLinkSlot(sl)}`.trim() : ''; };

export function updateGov(p: Polity) {
  const e = p.era, n = p.nS; let g: string;
  if (e === 0) g = 'band'; else if (e === 1) g = n >= 3 ? 'chiefdom' : 'band'; else if (p.rep) g = 'republic'; else if (n >= 12) g = 'empire'; else if (n >= 3) g = 'kingdom'; else g = 'city';
  if (g !== p.gov) {
    const old = p.gov; p.gov = g; const sl = rulerSlot(p); if (sl >= 0) titles.set(p.ruler, titleFor(p, S.ppl.sex[sl] === 0));
    if (old && (g === 'chiefdom' || g === 'kingdom' || g === 'empire')) log(p, `The ${p.base} ${g === 'empire' ? 'proclaimed an empire' : g === 'kingdom' ? 'crowned their first monarch' : 'united under a single chief'}: ${cTok(p)}${sl >= 0 ? `, under ${rulerRef(p)}` : ''}.`, g === 'empire' ? 2 : 1);
  }
}

// ---------- succession: real family lines ----------
function livingChildren(uid: number, p: Polity) {
  const P = S.ppl, out: number[] = [];
  for (let i = 0; i < P.hi; i++) if (P.alive[i] && (P.father[i] === uid || P.mother[i] === uid) && S.setts[P.sett[i]]?.polity === p.id) out.push(i);
  return out.sort((a, b) => P.born[a] - P.born[b]);
}
function bestCommoner(p: Polity, s: Settlement | undefined, minAge = 25) {
  const P = S.ppl; let best = -1, bs = -1; const masters = masterSet();
  for (const i of s ? s.res : []) { if (!P.alive[i] || P.sett[i] !== s!.id) continue; const age = S.year - P.born[i]; if (age < minAge) continue; const sc = P.wealth[i] + P.skill[i] * 10 + (P.job[i] === Jb.NOBLE ? 50 : 0) + following(i) * 8 + P.renown[i] * 2 + (masters.has(P.uid[i]) ? 12 : 0) + R() * 5 + (age > 35 ? 5 : 0); if (sc > bs) { bs = sc; best = i; } }
  return best;
}
export function succeed(p: Polity, deadUid: number) {
  if (!p.alive) return; const cap = S.setts[p.capital]; const deadTitle = titles.get(deadUid) ?? 'Chief';
  const r = p.reign, len = S.year - r.start; const f = S.famous.get(deadUid);
  let ep = r.conq >= 3 ? 'the Conqueror' : r.lost >= 2 ? 'the Unlucky' : r.disc >= 3 ? 'the Wise' : r.found >= 3 ? 'the Founder' : r.built >= 150 ? 'the Builder' : len >= 40 ? 'the Old' : len <= 2 ? 'the Brief' : '';
  if (!ep && f && (f.traits & 2) && R() < .5) ep = 'the Cruel'; if (!ep && f && (f.traits & 8) && R() < .5) ep = 'the Pious';
  if (ep && !epithets.has(deadUid)) epithets.set(deadUid, ep); const deadName = pLink(deadUid);
  let h = -1, how = '';
  if (p.rep) { h = bestCommoner(p, cap, 35); how = 'was elected'; }
  else if (p.era >= 2) {
    const kids = livingChildren(deadUid, p); const adults = kids.filter(i => S.year - S.ppl.born[i] >= 16);
    h = adults[0] ?? kids[0] ?? -1; how = h >= 0 ? (S.year - S.ppl.born[h] < 16 ? 'inherited the throne as a child' : 'inherited the throne') : '';
    if (h < 0) { h = bestCommoner(p, cap); how = 'seized the throne, founding a new dynasty'; }
  } else { h = bestCommoner(p, cap, 30); how = 'was chosen by the elders'; }
  if (h < 0) for (const s of p.list) { h = bestCommoner(p, s, 18); if (h >= 0) break; }
  if (h < 0) return;
  // an heir's bitter rival with a following of their own may grab the throne instead
  if (!p.rep && p.era >= 2 && how.startsWith('inherited')) {
    const P = S.ppl, u = P.slot(P.rival[h]);
    if (u >= 0 && P.grudge[u] > 100 && (P.traits[u] & 1) && following(u) >= 2 && S.setts[P.sett[u]]?.polity === p.id && S.year - P.born[u] >= 18 && R() < .35) {
      const heir = P.uid[h]; addEv(P.uid[u], Ev.USURPED, heir); makeNotable(u); setRuler(p, u, 'usurped');
      log(p, `${deadTitle} ${deadName} of ${cTok(p)} died. Their heir ${pLinkSlot(h)} was pushed aside by a bitter rival, ${pLinkSlot(u)}, who seized the throne with the backing of their clients.`, S.player === p.id ? 2 : 1);
      return;
    }
  }
  setRuler(p, h, how);
  log(p, `${deadTitle} ${deadName} of ${cTok(p)} died. ${pLinkSlot(h)} ${how}.`, S.player === p.id ? 1 : 0);
}

// ---------- knowledge ----------
function inventor(p: Polity, job: number) {
  const P = S.ppl; const cands: number[] = [];
  for (const s of p.list) for (const i of s.res) if (P.alive[i] && S.year - P.born[i] >= 16 && (P.job[i] === job || R() < .02)) { cands.push(i); if (cands.length > 60) break; }
  if (!cands.length) for (const s of p.list) for (const i of s.res) if (P.alive[i] && S.year - P.born[i] >= 16) { cands.push(i); if (cands.length > 20) break; }
  if (!cands.length) return -1;
  // the curious and the gifted are likelier to stumble on something new
  cands.sort((a, b) => (P.skill[b] + (P.traits[b] & 256 ? .5 : 0) + (P.flags[b] & 2 ? 2 : 0)) - (P.skill[a] + (P.traits[a] & 256 ? .5 : 0) + (P.flags[a] & 2 ? 2 : 0)) + .2*(hash(P.uid[b],S.year,job)-hash(P.uid[a],S.year,job)));
  return cands[0];
}
export function learn(p: Polity, ti: number, spread: Polity | null) {
  const t = TECHS[ti]; const first = !S.discovered.has(t.id); S.discovered.add(t.id); p.techs.add(t.id);
  if (spread) { if (S.player === p.id || ['agriculture', 'writing', 'bronze', 'iron', 'industry'].includes(t.id)) log(p, `${cTokCap(p)} learned ${t.n.toLowerCase()} from ${cTok(spread)}.`, S.player === p.id ? 1 : 0); return; }
  const i = inventor(p, t.inv); if (p.reign) p.reign.disc++;
  if (i < 0) { log(p, `${cTokCap(p)} discovered ${t.n.toLowerCase()}.`, first ? 2 : 1); return; }
  makeNotable(i, F_INVENTOR); addEv(S.ppl.uid[i], Ev.INVENTED, ti);
  const s = S.setts[S.ppl.sett[i]]; sHist(s, `${fullName(i)} discovered ${t.n.toLowerCase()} here.`);
  log(p, `${pLinkSlot(i)} of ${sTok(s)} discovered ${t.n.toLowerCase()}${first ? ', the first in the world to do so' : ''}.`, first ? 2 : S.player === p.id ? 1 : 0);
}
export const eraOf = (T: Set<string>) => { let e = 0; ERASTEP.forEach((s, k) => { if (s.every(t => T.has(t))) e = k + 1; }); return e; };

export function polityYear(p: Polity) {
  const L = p.list; if (!p.alive) return;
  if (!L.length) {
    p.alive = false; log(p, `${cTokCap(p)} have vanished from history.`, S.player === p.id ? 2 : 1);
    for (const o of [...p.wars]) makePeace(p,S.pols[o],'white peace'); p.wars.clear();
    if (S.player === p.id) { // your people live on through their descendants, or whoever took their land
      const kin = (q: Polity) => { let c: Polity | undefined = q; for (let g = 0; c && g < 40; g++) { if (c.parent === p.id) return true; c = S.pols[c.parent]; } return false; };
      const heirs = S.pols.filter(q => q.alive && q.list.length && (kin(q) || q.culture === p.culture)).sort((a, b) => b.pop - a.pop);
      const next = heirs[0] ?? S.pols.filter(q => q.alive && q.list.length).sort((a, b) => b.pop - a.pop)[0];
      if (next) { S.player = next.id; S.ownDirty = true; log(next, `Your people live on as ${cTok(next)}.`, 2); }
    }
    return;
  }
  let cap = S.setts[p.capital]; if (!cap || !cap.alive || cap.polity !== p.id) { cap = L.reduce((m, s) => s.pop > m.pop ? s : m); p.capital = cap.id; }
  const a = { pop: 0, maxPop: 0, fert: 0, fr: 0, river: 0, water: 0, grass: 0, hills: 0, forest: 0, res: 0, trade: 0, spec: 0, nS: L.length, scholars: 0 };
  let soldiers = 0;
  for (const s of L) {
    a.pop += s.pop; if (s.pop > a.maxPop) a.maxPop = s.pop; const st = s.st; a.fert += st.fert; a.fr += st.fr; a.river += st.river; a.water += st.water; a.grass += st.grass; a.hills += st.hills; a.forest += st.forest; a.res |= st.res;
    a.trade += s.ftrade; a.scholars += s.jobSkill[Jb.SCHOLAR]; soldiers += s.jobSkill[Jb.SOLDIER];
    for (let j = Jb.POTTER; j <= Jb.DOCTOR; j++) a.spec += s.jobN[j];
  }
  p.pop = a.pop; p.nS = L.length; p.agg = a; p.soldiers = soldiers;
  // money: taxes in, wages out
  p.tax = p.gov === 'band' ? 0 : p.gov === 'chiefdom' ? .05 : p.gov === 'republic' ? (p.era >= 7 ? .25 : .1) : p.gov === 'empire' ? .13 : .1;
  p.treasury += p.taxTotal * .6 - p.wageBill; p.treasury = Math.max(-50, p.treasury * .98); p.taxTotal = 0; p.wageBill = 0;
  const grievance=L.reduce((total,s)=>total+s.grievance*s.pop,0)/Math.max(1,p.pop);
  p.legitimacy=clamp(p.legitimacy*.97+.03*(.85-grievance)+(p.faith>S.year?.003:0),.05,1);
  if(p.legitimacy<.58 && cap.speaker && cap.speaker!==p.ruler && S.ppl.slot(cap.speaker)>=0){
    p.challenger=cap.speaker;
    if(R()<(1-p.legitimacy)*grievance*.025){
      const old=p.ruler,heir=S.ppl.slot(p.challenger);
      setRuler(p,heir,'seized');addEv(old,Ev.DEPOSED,p.id,1);
      log(p,`${pLink(p.ruler)} displaced ${pLink(old)} after households in ${sTok(cap)} challenged the levy.`,2);
    }
  }else p.challenger=0;
  // research: done by the whole people, sped up by scholars, genius and wise rulers
  const rs = rulerSlot(p); const wise = rs >= 0 && (S.ppl.traits[rs] & 4) ? 1.4 : 1;
  const popF = clamp(Math.log10(a.pop + a.spec * 3 + a.scholars * 25 + 10) - 1, .2, 4.6), insp = (p.inspire > S.year ? 4 : 1) * (p.prodigy > S.year ? 2 : 1);
  const avail: number[] = []; TECHS.forEach((t, k) => { if (t.c && !p.techs.has(t.id) && t.r.every(r => p.techs.has(r))) avail.push(k); });
  for (const k of avail) { const t = TECHS[k]; let n = 0, from: Polity | null = null; for (const o of p.contacts) { const op = S.pols[o]; if (op.alive && op.techs.has(t.id)) { n++; from = op; } } if (n && R() < Math.min(.005, n * .0007) * (insp > 1 ? 2 : 1)) learn(p, k, from); }
  if (!p.tgt || p.techs.has(p.tgt)) { let bt = -1, bs = -1; for (const k of avail) { const t = TECHS[k]; if (p.techs.has(t.id)) continue; const sc = (t.f ? t.f(a) : 1) * (.5 + R()) / Math.pow(t.c, .3); if (sc > bs) { bs = sc; bt = k; } } p.tgt = bt >= 0 ? TECHS[bt].id : null; }
  if (p.tgt) { const k = TECHS.findIndex(t => t.id === p.tgt), t = TECHS[k]; p.rp += Math.pow(popF, 1.7) * wise * insp * (.5 + R()) * (t.f ? t.f(a) : 1); if (p.rp >= t.c) { p.rp -= t.c; p.tgt = null; learn(p, k, null); } }
  const e = eraOf(p.techs);
  if (e > p.era) {
    p.era = e; log(p, `${cTokCap(p)} entered the ${ERAS[e]}.`, S.player === p.id ? 2 : 1);
    if ((e === 6 || e === 7) && !p.rep && p.nS >= 2 && R() < .45) {
      p.rep = true; const old = rulerSlot(p); if (old >= 0) addEv(p.ruler, Ev.DEPOSED, p.id, 0); p.gov = ''; updateGov(p);
      const h = bestCommoner(p, cap, 35); if (h >= 0) { setRuler(p, h, 'elected'); p.lastElect = S.year; }
      log(p, `Revolution! The ${p.base} overthrew their monarch${old >= 0 ? ' ' + pLinkSlot(old) : ''} and declared ${cTok(p)}${h >= 0 ? `, led by ${pLinkSlot(h)}` : ''}.`, 2);
    }
  }
  updateGov(p);
  if (rulerSlot(p) < 0) succeed(p, p.ruler);
  if (p.rep && S.year - p.lastElect >= 10) { const h = bestCommoner(p, cap, 35); if (h >= 0 && S.ppl.uid[h] !== p.ruler) { setRuler(p, h, 'elected'); if (S.player === p.id) log(p, `${pLinkSlot(h)} was elected ${titles.get(S.ppl.uid[h])} of ${cTok(p)}.`, 0); } p.lastElect = S.year; }
  if (p.nS >= 8 && R() < .0012 * (p.nS - 6) * (1+2*Math.max(...L.map(s=>s.grievance))) * (p.faith > S.year ? .25 : 1) && S.pols.filter(x => x.alive).length < 60) civilWar(p, cap);
}
function civilWar(p: Polity, cap: Settlement) {
  const far = p.list.filter(s => s !== cap).sort((a, b) => Math.hypot(b.x - cap.x, b.y - cap.y) + 160*(b.grievance-a.grievance) - Math.hypot(a.x - cap.x, a.y - cap.y));
  const take = far.slice(0, Math.max(2, Math.floor(far.length * .35)));
  const nc = newPolity(p, take[0].culture); for (const t of take) { t.polity = nc.id; sHist(t, `Rose in rebellion against ${civName(p)}.`); }
  nc.capital = take[0].id; nc.nS = take.length; nc.list = take; p.list = p.list.filter(s => !take.includes(s)); updateGov(nc);
  const spokesman=S.ppl.slot(take[0].speaker);
  const rs = S.ppl.slot(p.ruler), foe = rs >= 0 ? S.ppl.slot(S.ppl.rival[rs]) : -1, foeHere = foe >= 0 && take.some(t => t.id === S.ppl.sett[foe]);
  const h = foeHere ? foe : spokesman>=0 && S.ppl.sett[spokesman]===take[0].id ? spokesman : bestCommoner(nc, take[0], 25); if (h >= 0) { setRuler(nc, h, 'rebel'); epithets.set(S.ppl.uid[h], 'the Rebel'); }
  S.needOwn = true;
  log(p, `Civil war! ${h >= 0 ? pLinkSlot(h) : 'Rebels'} led ${take.length} settlements to break away from ${cTok(p)}, forming ${cTok(nc)}.`, 2);
  const r = getRel(p.id, nc.id); r.r = -80; r.met = true; p.contacts.add(nc.id); nc.contacts.add(p.id); startWar(p,nc,'civil war');
}

// ---------- diplomacy and war ----------
const traitAggr = (uid: number) => { const sl = S.ppl.slot(uid); if (sl < 0) return 0; const t = S.ppl.traits[sl]; return (t & 1 ? 1 : 0) + (t & 2 ? 1 : 0) + (t & 32 ? .5 : 0) - (t & 128 || t & 64 ? .7 : 0); };
export function mil(T: Set<string>) { let m = 1; const add: Record<string, number> = { copper: .3, bronze: .6, iron: .7, herding: .2, feudalism: .7, gunpowder: 2, industry: 2.5, combustion: 3, flight: 3, computers: 2 }; for (const k in add) if (T.has(k)) m += add[k]; return m; }
export function computeContacts() {
  for (const p of S.pols) p.contacts = new Set(); const border = new Map<number, number>();
  for (const s of S.setts) {
    if (!s.alive) continue; const ps = S.pols[s.polity];
    for (const t of settsNear(s.x, s.y, 60)) {
      if (t.id <= s.id || t.polity === s.polity) continue; const pt = S.pols[t.polity];
      const rg = 14 + 2 * Math.max(ps.era, pt.era) + (ps.techs.has('sailing') || pt.techs.has('sailing') ? 8 : 0) + (ps.techs.has('navigation') || pt.techs.has('navigation') ? 25 : 0);
      const d2 = (s.x - t.x) ** 2 + (s.y - t.y) ** 2; if (d2 > rg * rg) continue;
      ps.contacts.add(pt.id); pt.contacts.add(ps.id); const k = key(ps.id, pt.id); if (d2 < 144) border.set(k, (border.get(k) || 0) + 1);
      const r = getRel(ps.id, pt.id); if (!r.met) { r.met = true; if (ps.id === S.player || pt.id === S.player) { const me = ps.id === S.player ? ps : pt, ot = me === ps ? pt : ps; log(me, `${cTokCap(me)} met ${cTok(ot)} for the first time.`, 1); } }
    }
  }
  for (const [k, r] of S.rels) r.border = border.get(k) || 0;
}
export function startWar(att:Polity,def:Polity,reason=explainWar(att,def)) {
  const rel=getRel(att.id,def.id);if(att===def || !att.alive || !def.alive || rel.war)return;
  declare(rel,att,def,att,reason);
  for(const id of def.contacts){const ally=S.pols[id];if(id===att.id || !ally.alive || !getRel(def.id,id).pact)continue;
    const other=getRel(id,att.id);if(!other.war && other.truce<=S.year)declare(other,ally,att,ally,'a defensive pact');}
}
export function declare(r: Rel, a: Polity, b: Polity, instigator?:Polity,reason?:string) {
  const att = instigator ?? (traitAggr(a.ruler) >= traitAggr(b.ruler) ? a : b), def = att === a ? b : a;
  openWar(att,def,reason??explainWar(att,def));
  r.warsFought++; r.war = true; r.weary = 0; r.since = S.year; r.att = att.id; a.wars.add(b.id); b.wars.add(a.id);
  const force=muster(att,def);muster(def,att);
  r.gen=force?.commander??0;const g=S.ppl.slot(r.gen);
  const me = att.id === S.player || def.id === S.player;
  log(att, `${rulerRef(att) ? rulerRef(att) + ' of ' : ''}${cTok(att)} declared war on ${cTok(def)}${g >= 0 ? `. ${pLinkSlot(g)} leads the army` : ''}.`, me ? 2 : (att.gov === 'empire' || def.gov === 'empire' ? 1 : 0));
}
export function diplomacy() {
  treatyYear();
  for (const [k, r] of S.rels) {
    const A = S.pols[Math.floor(k / 4096)], B = S.pols[k % 4096]; if (!A || !B || !A.alive || !B.alive) { r.war = false; continue; }
    if (!A.contacts.has(B.id) && !r.war) { r.r *= .98; continue; }
    const ag = traitAggr(A.ruler) + traitAggr(B.ruler);
    r.r += -r.border * .12 + r.trade * .35 - ag * .35 + (R() - .5) * 3 - (A.culture !== B.culture ? .15 : 0); r.r = clamp(r.r * .993, -100, 100);
    if (!r.war) { if(r.r>55 && r.trade>0)r.pact=true;if(r.r<15)r.pact=false;
      if (S.year>=r.truce && r.r < -40 && R() < .009*(1+Math.max(0,ag)) && A.wars.size<2 && B.wars.size<2) {const attacker=ag>0 && traitAggr(A.ruler)>=traitAggr(B.ruler)?A:B;startWar(attacker,attacker===A?B:A);} }
    else {
      r.weary++; if(r.weary%6===0){muster(A,B);muster(B,A);}
      const w=S.wars[r.current];if(w && (!A.list.length || !B.list.length || (r.weary>=4 && R()<Math.min(.42,r.weary/180+Math.abs(score(w))*.026))))makePeace(A,B);
    }
  }
}
function casualties(s: Settlement, n: number, where: Settlement) {
  const P = S.ppl; let k = 0; const pool = s.res.filter(i => P.alive[i] && P.sett[i] === s.id && (P.job[i] === Jb.SOLDIER || (P.sex[i] === 1 && S.year - P.born[i] >= 16 && S.year - P.born[i] < 50)));
  pool.sort((a,b)=>Number(P.job[b]===Jb.SOLDIER)-Number(P.job[a]===Jb.SOLDIER) || hash(P.uid[a],where.id,S.year)-hash(P.uid[b],where.id,S.year));
  for (const i of pool) { if (k >= n) break; if (R() < .7) { die(i, Dc.BATTLE, where.id); k++; } else { addEv(P.uid[i], Ev.BATTLE, where.id); P.flags[i] |= F_VETERAN; if (R() < .3) { P.health[i]=Math.max(.2,P.health[i]-.35); addEv(P.uid[i], Ev.WOUNDED); } } }
  return k;
}
export function battle(r: Rel, att: Polity, def: Polity) {
  const LA = att.list.filter(s => s.alive && s.polity === att.id), LD = def.list.filter(s => s.alive && s.polity === def.id); if (!LA.length || !LD.length) return;
  let best = 1e9, sa: Settlement | null = null, sd: Settlement | null = null;
  for (const a of LA) for (const d of LD) { const q = (a.x - d.x) ** 2 + (a.y - d.y) ** 2; if (q < best) { best = q; sa = a; sd = d; } }
  if (!sa || !sd || best > 50 * 50) return;
  const wa = clamp(sa.stock[15] / (sa.jobSkill[Jb.SOLDIER] * .2 + 1), 0, 1), wd = clamp(sd.stock[15] / (sd.jobSkill[Jb.SOLDIER] * .2 + 1), 0, 1);
  const rationNeed=Math.max(1,sa.jobN[Jb.SOLDIER]+sa.adults*.12)*(.2+Math.sqrt(best)*.015)/(sa.routes?1.3:1);
  const grain=Math.min(sa.stock[Gd.GRAIN],rationNeed), meat=Math.min(sa.stock[Gd.MEAT],rationNeed-grain);
  sa.stock[Gd.GRAIN]-=grain;sa.stock[Gd.MEAT]-=meat;
  sa.demand[Gd.GRAIN]+=rationNeed;sa.price[Gd.GRAIN]*=1+Math.min(.12,rationNeed/(1+sa.stock[Gd.GRAIN])*.04);
  const supplied=.65+.35*(grain+meat)/rationNeed;
  const A = supplied*(att.soldiers * 1.2 + sa.adults * .12) * mil(att.techs) * (1 + wa * .4) * (att.fury > S.year ? 1.5 : 1) * (.55 + R() * .9);
  const D = (def.soldiers * .6 + sd.jobSkill[Jb.SOLDIER] * 1.5 + sd.adults * .2) * mil(def.techs) * (1 + wd * .4) * (def.fury > S.year ? 1.5 : 1) * (sd.walls ? 1.7 : 1) * (sd.cnt[Bd.BARRACKS] ? 1.2 : 1) * (.55 + R() * .9);
  S.travellers.push({ path: lineTiles(sa.y * W + sa.x, sd.y * W + sd.x), kind: 'army', col: att.col });
  const me = att.id === S.player || def.id === S.player; const g = S.ppl.slot(r.gen);
  const lossA = casualties(sa, Math.ceil(ri(1, 4) + sa.jobN[Jb.SOLDIER] * (A > D ? .08 : .25)), sd);
  if (A > D) {
    const lossD = casualties(sd, Math.ceil(ri(2, 6) + sd.adults * .06), sd);
    for (let k = ri(1, 4); k > 0; k--) { const bl = sd.blds.filter(i => S.bT[i] !== Bd.CENTRE); if (bl.length) ruinAt(pick(bl)); }
    const loot = .4; for (let gI = 0; gI < sd.stock.length; gI++) { const m = sd.stock[gI] * loot; sd.stock[gI] -= m; sa.stock[gI] += m; } sd.raided = S.year;
    if (A > D * 1.7 && R() < .5) {
      sHist(sd, `Conquered by ${civName(att)}.`); if (g >= 0) addEv(r.gen, Ev.BATTLE, sd.id);
      log(att, `${cTokCap(att)} conquered ${sTok(sd)} from ${cTok(def)}${g >= 0 ? `, led by ${pLinkSlot(g)}` : ''}. ${lossD} defenders fell.`, me ? 2 : 1);
      for (const i of sd.res) if (S.ppl.alive[i] && S.ppl.sett[i] === sd.id && S.ppl.flags[i] & F_NOTABLE) addEv(S.ppl.uid[i], Ev.CAPTURED, sd.id, att.id);
      sd.polity = att.id; S.needOwn = true; att.reign.conq++; def.reign.lost++;
      if (def.capital === sd.id) { def.capital = -1; const rs = rulerSlot(def); if (rs >= 0 && S.ppl.sett[rs] === sd.id && R() < .5) die(rs, Dc.BATTLE, sd.id); }
      def.list = def.list.filter(s => s !== sd); att.list.push(sd);
    } else { sHist(sd, `Sacked by ${civName(att)}; ${lossD} died.`); if (me || R() < .2) log(att, `${cTokCap(att)} sacked ${sTok(sd)} of ${cTok(def)}. ${lossD} died defending it.`, me ? 1 : 0); }
  } else { if (me || R() < .15) log(def, `${cTokCap(def)} beat back ${cTok(att)} at ${sTok(sd)}; ${lossA} attackers fell.`, me ? 1 : 0); }
  if (g >= 0 && S.ppl.slot(r.gen)===g && R() < .05) { die(g, Dc.BATTLE, sd.id); r.gen = -1; }
  void nameOfUid; void F_NOTABLE; void R_HORSE;
}

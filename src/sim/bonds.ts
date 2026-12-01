// Friends, rivals and patrons. People meet a handful of their neighbours each year; some become
// close friends, some fall out, and the rich take promising young people under their wing.
// These bonds feed back into where people move, who leads, and occasionally who gets killed.
import { Ev, Dc, Jb, T_AMBITIOUS, T_CRUEL, T_KIND, T_CHARMING, T_GREEDY, T_CAUTIOUS } from '../shared/data';
import { S, F_NOTABLE, log, sHist, sTok, type Settlement } from './state';
import { R } from './rng';
import { addEv, die, pLink, makeNotable, titles } from './people';
import { personInstitutions } from './institutions';

const P = () => S.ppl;
const adult = (i: number, s: Settlement) => { const p = P(); return p.alive[i] && p.sett[i] === s.id && S.year - p.born[i] >= 14; };
const kin = (a: number, b: number) => {
  const p = P();
  return (p.mother[a] && p.mother[a] === p.mother[b]) || (p.father[a] && p.father[a] === p.father[b]) || p.mother[a] === p.uid[b] || p.father[a] === p.uid[b] || p.mother[b] === p.uid[a] || p.father[b] === p.uid[a] || p.spouseSl[a] === b;
};
/** True if this person's friend, by uid, is alive and living in the same place. */
export function friendNearby(i: number) { const p = P(), f = p.slot(p.friend[i]); return f >= 0 && p.sett[f] === p.sett[i]; }

function befriend(a: number, b: number) {
  const p = P();
  if (p.friend[a] && P().slot(p.friend[a]) >= 0) return;
  p.friend[a] = p.uid[b]; addEv(p.uid[a], Ev.FRIEND, p.uid[b]);
  if (!p.friend[b] || p.slot(p.friend[b]) < 0) { p.friend[b] = p.uid[a]; addEv(p.uid[b], Ev.FRIEND, p.uid[a]); }
}
function feud(a: number, b: number, why: number) {
  const p = P(); if (p.rival[a] || p.rival[b]) return;
  p.rival[a] = p.uid[b]; p.rival[b] = p.uid[a]; p.grudge[a] = 60; p.grudge[b] = 45;
  if (p.friend[a] === p.uid[b]) p.friend[a] = 0; if (p.friend[b] === p.uid[a]) p.friend[b] = 0;
  addEv(p.uid[a], Ev.RIVAL, p.uid[b], why); addEv(p.uid[b], Ev.RIVAL, p.uid[a], why);
}

export function bondsYear(s: Settlement) {
  const p = P(), res = s.res, n = res.length; if (n < 4) return;
  const pol = S.pols[s.polity];
  // a few chance meetings between neighbours
  const meetings = Math.min(90, 3 + (n >> 2));
  for (let k = 0; k < meetings; k++) {
    const a = res[Math.floor(R() * n)], b = res[Math.floor(R() * n)];
    if (a === b || !adult(a, s) || !adult(b, s) || kin(a, b)) continue;
    const ta = p.traits[a], tb = p.traits[b], ageGap = Math.abs(p.born[a] - p.born[b]);
    const sameTrade = p.job[a] === p.job[b] && p.job[a] > Jb.ELDER;
    const liking = (sameTrade ? 1.2 : 0) + (ageGap < 8 ? 1 : 0) + (p.belief[a] && p.belief[a] === p.belief[b] ? .8 : 0)
      + ((ta | tb) & T_KIND ? .5 : 0) + ((ta | tb) & T_CHARMING ? .6 : 0) - ((ta | tb) & T_CRUEL ? .8 : 0);
    const friction = (sameTrade && p.skill[a] > .85 && p.skill[b] > .85 ? 1 : 0) + ((ta & T_AMBITIOUS) && (tb & T_AMBITIOUS) ? 1.2 : 0)
      + ((ta | tb) & T_GREEDY ? .5 : 0) + ((ta | tb) & T_CRUEL ? .6 : 0) - ((ta | tb) & T_KIND ? .7 : 0);
    if (friction > liking && R() < .05 * friction) feud(a, b, sameTrade ? 1 : (ta & tb & T_AMBITIOUS) ? 2 : 3);
    else if (liking > 0 && R() < .12 * liking) befriend(a, b);
  }
  // the well-off take promising youngsters under their wing
  if (!s.camp && n >= 20) for (let k = 0; k < 5; k++) {
    const a = res[Math.floor(R() * n)], b = res[Math.floor(R() * n)];
    if (a === b || !adult(a, s) || !adult(b, s) || kin(a, b)) continue;
    const ageA = S.year - p.born[a], ageB = S.year - p.born[b];
    if (ageA < 30 || ageB > 30 || p.patron[b] || p.clients[a] >= 5) continue;
    if (p.wealth[a] < Math.max(12, s.avgInc * 7) || p.wealth[b] * 3 > p.wealth[a]) continue;
    if (R() < .35 + (p.traits[b] & T_CHARMING ? .2 : 0)) {
      p.patron[b] = p.uid[a]; p.clients[a]++;
      addEv(p.uid[b], Ev.PATRON, p.uid[a]); addEv(p.uid[a], Ev.CLIENT, p.uid[b]);
    }
  }
  // upkeep: patrons support clients; grudges grow, fade or turn deadly
  for (const i of res) {
    if (!p.alive[i] || p.sett[i] !== s.id) continue;
    if (p.patron[i]) {
      const ps = p.slot(p.patron[i]);
      if (ps < 0) p.patron[i] = 0;
      else if (p.sett[ps] === s.id) { const gift = p.wealth[ps] * .01; p.wealth[ps] -= gift; p.wealth[i] += gift; if (p.job[ps] === p.job[i]) p.skill[i] += .01; }
    }
    if (!p.rival[i]) continue;
    const rs = p.slot(p.rival[i]); if (rs < 0) { p.rival[i] = 0; p.grudge[i] = 0; continue; }
    let g = p.grudge[i] - 3 - (p.traits[i] & T_KIND ? 5 : 0);
    if (p.wealth[rs] > p.wealth[i] * 1.5 + 5) g += 6; // envy
    if (p.uid[rs] === pol.ruler || p.uid[rs] === s.speaker || s.council.includes(p.uid[rs])) g += 10; // the rival got power
    if (p.hunger[i]) g += 4;
    p.grudge[i] = Math.max(0, Math.min(255, g));
    if (p.grudge[i] < 15) {
      addEv(p.uid[i], Ev.RECONCILED, p.uid[rs]); if (p.rival[rs] === p.uid[i]) { p.rival[rs] = 0; p.grudge[rs] = 0; addEv(p.uid[rs], Ev.RECONCILED, p.uid[i]); }
      p.rival[i] = 0; continue;
    }
    if (p.grudge[i] > 160 && p.sett[rs] === s.id && (p.traits[i] & T_CRUEL || p.hunger[i] > 1) && !(p.traits[i] & T_CAUTIOUS) && R() < .05) murder(i, rs, s);
  }
}
function murder(killer: number, victim: number, s: Settlement) {
  const p = P(), vUid = p.uid[victim], kUid = p.uid[killer]; const pol = S.pols[s.polity];
  const wasRuler = vUid === pol.ruler, notable = (p.flags[victim] & F_NOTABLE) !== 0, title = titles.get(vUid);
  p.rival[killer] = 0; p.grudge[killer] = 0;
  addEv(kUid, Ev.KILLED, vUid); die(victim, Dc.MURDER, s.id);
  sHist(s, `${pLink(vUid)} was killed by their rival ${pLink(kUid)}.`);
  if (wasRuler || notable || pol.id === S.player) {
    makeNotable(killer);
    log(pol, wasRuler ? `${title ?? 'The ruler'} ${pLink(vUid)} of ${sTok(s)} was assassinated by their rival ${pLink(kUid)}.` : `${pLink(vUid)} was murdered in ${sTok(s)} by their rival ${pLink(kUid)}.`, wasRuler ? 2 : pol.id === S.player ? 1 : 0);
  }
}

// ---------- what people feel, for decisions and for the person panel ----------
const PRESTIGE: number[] = []; PRESTIGE[Jb.MERCHANT] = .3; PRESTIGE[Jb.SCHOLAR] = .4; PRESTIGE[Jb.PRIEST] = .3; PRESTIGE[Jb.NOBLE] = .7; PRESTIGE[Jb.SMITH] = .2; PRESTIGE[Jb.DOCTOR] = .4; PRESTIGE[Jb.JEWELLER] = .25; PRESTIGE[Jb.SOLDIER] = .1;
/** How much a job appeals to someone who wants to be looked up to. */
export function prestigePull(i: number, j: number) { const t = P().traits[i]; const want = (t & T_AMBITIOUS ? 1 : 0) + (t & T_GREEDY ? .5 : 0); return 1 + (PRESTIGE[j] ?? 0) * want; }
/** Is this place frightening right now? Recent raids, plague, or war on the doorstep. */
export function danger(s: Settlement) { return (S.year - s.raided < 5 ? .6 : 0) + (S.year - s.plagueY < 3 ? .4 : 0) + (S.pols[s.polity].wars.size ? .2 : 0); }
export function belongsHere(i: number) {
  const p = P(), s = p.sett[i]; let b = 0;
  if (p.spouseSl[i] >= 0) b += 1; if (friendNearby(i)) b += .8;
  const m = p.slot(p.mother[i]), f = p.slot(p.father[i]); if ((m >= 0 && p.sett[m] === s) || (f >= 0 && p.sett[f] === s)) b += .6;
  if (p.belief[i] && S.setts[s]?.majority === p.belief[i]) b += .4;
  return b;
}
export function needs(i: number) {
  const p = P(), s = S.setts[p.sett[i]]; const res = s.res;
  let richer = 0, seen = 0; for (let k = 0; k < Math.min(40, res.length); k++) { const j = res[Math.floor((k * 7919 + i) % res.length)]; if (!p.alive[j]) continue; seen++; if (p.wealth[j] > p.wealth[i]) richer++; }
  const rank = seen ? 1 - richer / seen : .5, d = danger(s), b = belongsHere(i);
  return {
    hunger: p.hunger[i] ? 'Going hungry' : S.year - p.lastHunger[i] <= 6 ? 'Remembers hunger' : 'Well fed',
    safety: d >= .6 ? 'Afraid' : d > 0 ? 'Uneasy' : 'Safe',
    belonging: b >= 1.4 ? 'Rooted' : b >= .6 ? 'Settled' : 'Lonely',
    status: rank > .85 ? 'Looked up to' : rank > .4 ? 'Getting by' : 'Overlooked',
  };
}
export function bondsOf(i: number) {
  const p = P(), clients: string[] = [];
  if (p.clients[i]) { const s = S.setts[p.sett[i]]; for (const j of s.res) if (p.alive[j] && p.patron[j] === p.uid[i]) clients.push(pLink(p.uid[j])); }
  return {
    friend: p.friend[i] ? pLink(p.friend[i]) : '', rival: p.rival[i] ? pLink(p.rival[i]) : '', grudge: p.grudge[i],
    patron: p.patron[i] ? pLink(p.patron[i]) : '', clients, inst: personInstitutions(i),
  };
}
/** Someone with a following: their clients back them when power is up for grabs. */
export const following = (i: number) => P().clients[i];

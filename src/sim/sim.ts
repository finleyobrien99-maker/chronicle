// One year of history: people live and die, markets clear, towns grow, peoples rise and fall.
import { T_AMBITIOUS, T_CAUTIOUS, W, H, Jb, NJ, Ev, Dc, ORIGINS, lonlatToTile, Bd, Bi, isWater, START_YEAR, Gd } from '../shared/data';
import { S, F_FOUNDER, F_PRODIGY, newMarket, mkStats, log, sHist, sTok, type Settlement, type Polity } from './state';
import { R, ri, pick, clamp, seedRng } from './rng';
import { word, PLAGUE_A, PLAGUE_B } from './names';
import { spawn, birth, die, addEv, makeNotable, mortality, deathCause, pLinkSlot, newFamily, setDeathHook, setPolLink, fullName } from './people';
import { recomputeOwn, findSite, gridAdd, rebuildGrid, setB, ruinAt, decayMap, lineTiles, nearSett, settsNear, deriveTerrain, landOk, siteScore } from './tiles';
import { economy, initMarket, jobOpen } from './economy';
import { newPolity, newCulture, setRuler, polityYear, computeContacts, diplomacy, cTok, cTokCap, succeed, civName, updateGov } from './polity';
import { newRoutes, tradeYear } from './trade';

import { armyYear } from './war';
import { recordHistory } from './history';
import { communityYear } from './community';
import { institutionsYear, closedTo } from './institutions';
import { bondsYear, prestigePull, danger, belongsHere, bondsOf, needs } from './bonds';
import { setBondQueries } from './people';
const P = () => S.ppl;
export const MAXS = 700;
export const SOFT_CAP = 150000; // keeps the browser fast: births slow as the world nears this many people

// ---------- settlements ----------
export function newSett(p: Polity, culture: number, x: number, y: number): Settlement {
  const s = {
    id: S.setts.length, name: word(S.cults[culture].lang, R() < .5 ? 2 : 3), polity: p.id, culture, x, y, tile: y * W + x, founded: S.year, founder: 0, alive: true,
    camp: !p.techs.has('agriculture'), pop: 0, adults: 0, households: 0, blds: [], nCore: 0, coreR: 1, st: mkStats(), foodRatio: 1, wealth: 0, budget: 0, labour: 10,
    soil:1, woodland:1, grievance:0, speaker:0, quarantine:-1000000, guilds: [], lastFire: -1e9, debtors: 0, owed: 0,
    formerOwner:-1,majority:0, council:[], reserve:0, relief:0, lastRelief:-1e9,
    hist: [], routes: 0, ftrade: 0, raided: -1e9, walls: false, plagueY: -1e9, plagueName: '', blessUntil: -1e9, lastFam: -1e9, toolsRatio: 0,
    avgInc: 1, foodPrice: 1, taxIn: 0, queueLen: 0, tradeProfit: 0, res: [], foodNeed: 0, moved: 0,
  } as unknown as Settlement;
  newMarket(s); initMarket(s); S.setts.push(s); gridAdd(s); S.needOwn = true;
  const i = s.tile; if (S.bT[i]) ruinAt(i, true); setB(i, Bd.CENTRE, s, p.era);
  return s;
}
export function moveTo(i: number, s: Settlement) { const p = P(); const old = S.setts[p.sett[i]]; if (old) old.pop--; p.sett[i] = s.id; s.pop++; s.res.push(i); }
/** Pull whole families (couples plus their young children) out of a settlement. */
function takeFamilies(s: Settlement, frac: number, leader: number) {
  const p = P(), want = Math.max(4, Math.round(s.pop * frac)), out = new Set<number>(); const res = s.res.filter(i => p.alive[i] && p.sett[i] === s.id);
  const kids = new Map<number, number[]>(); for (const i of res) if (S.year - p.born[i] < 15) { for (const par of [p.mother[i], p.father[i]]) { if (!par) continue; let l = kids.get(par); if (!l) kids.set(par, l = []); l.push(i); } }
  const addFam = (i: number) => { if (out.has(i)) return; out.add(i); const sp = p.slot(p.spouse[i]); if (sp >= 0 && p.sett[sp] === s.id) out.add(sp); for (const k of kids.get(p.uid[i]) ?? []) out.add(k); if (sp >= 0) for (const k of kids.get(p.uid[sp]) ?? []) out.add(k); };
  if (leader >= 0) addFam(leader);
  const adults = res.filter(i => S.year - p.born[i] >= 16).sort(() => R() - .5);
  for (const i of adults) { if (out.size >= want) break; addFam(i); }
  return [...out];
}
function pickLeader(s: Settlement) {
  const p = P(); let best = -1, bs = -1;
  for (const i of s.res) { if (!p.alive[i] || p.sett[i] !== s.id) continue; const age = S.year - p.born[i]; if (age < 18 || age > 55) continue; const sc = (p.traits[i] & 1 ? 2 : 0) + (p.traits[i] & 32 ? 1 : 0) + p.skill[i] + R() * 1.5; if (sc > bs) { bs = sc; best = i; } }
  return best;
}
function found(s: Settlement, frac: number, mn: number, mx: number) {
  if (S.nAlive >= MAXS) return; const p = S.pols[s.polity], agri = p.techs.has('agriculture');
  const site = findSite(s.x, s.y, mn, mx, agri, agri ? 9 : 6); if (!site) return;
  const leader = pickLeader(s); if (leader < 0) return;
  const group = takeFamilies(s, frac, leader); if (group.length < 6) return;
  let np = p; const cap = S.setts[p.capital]; const far = cap ? Math.hypot(site.x - cap.x, site.y - cap.y) : 0;
  if (far > (s.camp ? 18 : 35) && S.pols.filter(x => x.alive).length < 90 && R() < (s.camp ? .5 : .15)) {
    const cu = far > 26 && R() < .7 ? newCulture(S.cults[s.culture]).id : s.culture; np = newPolity(p, cu); updateGov(np);
  }
  const t = newSett(np, np === p ? s.culture : np.culture, site.x, site.y); S.nAlive++;
  for (const i of group) moveTo(i, t);
  const L = P(); makeNotable(leader, F_FOUNDER); addEv(L.uid[leader], Ev.FOUNDED, t.id); t.founder = L.uid[leader];
  if (np !== p) {
    np.capital = t.id; setRuler(np, leader, 'founder');
    sHist(t, `Founded by ${fullName(leader)}, who broke away from ${civName(p)}.`);
    log(np, s.camp ? `A band led by ${pLinkSlot(leader)} broke away from ${cTok(p)} and became ${cTok(np)}.` : `Settlers led by ${pLinkSlot(leader)} left ${cTok(p)} and founded a new people, ${cTok(np)}.`, p.id === S.player ? 1 : 0);
  } else if (!s.camp) {
    if (p.reign) p.reign.found++; sHist(t, `Founded by ${group.length} settlers from ${s.name}, led by ${fullName(leader)}.`);
    log(p, `${pLinkSlot(leader)} led ${group.length} settlers from ${sTok(s)} to found ${sTok(t)}.`, p.id === S.player ? 1 : 0);
  } else sHist(t, `Founded by a band from ${s.name} under ${fullName(leader)}.`);
  S.travellers.push({ path: lineTiles(s.tile, t.tile), kind: 'settlers', col: np.col });
}
function moveCamp(s: Settlement) {
  const site = findSite(s.x, s.y, 3, 10, false, 6); if (!site) return;
  for (const i of s.blds.slice()) ruinAt(i); s.x = site.x; s.y = site.y; s.tile = site.y * W + site.x; s.coreR = 1;
  setB(s.tile, Bd.CENTRE, s, S.pols[s.polity].era); rebuildGrid(); S.needOwn = true; sHist(s, 'The band moved on to new hunting grounds.');
}
function abandon(s: Settlement) {
  s.alive = false; for (const i of s.blds.slice()) ruinAt(i); S.needOwn = true; rebuildGrid();
  const near = settsNear(s.x, s.y, 40).filter(t => t.polity === s.polity).sort((a, b) => ((a.x - s.x) ** 2 + (a.y - s.y) ** 2) - ((b.x - s.x) ** 2 + (b.y - s.y) ** 2))[0] ?? nearSett(s.x, s.y, 60, s.id);
  const p = P(); for (const i of s.res) if (p.alive[i] && p.sett[i] === s.id) { if (near) { moveTo(i, near); addEv(p.uid[i], Ev.MOVED, near.id); } else die(i, Dc.HUNGER); }
  if (!s.camp || s.polity === S.player) log(S.pols[s.polity], `${sTok(s)} was abandoned.`, s.polity === S.player ? 1 : 0);
}
export function plagueHit(s: Settlement, name: string, origin: boolean) {
  if (!s.alive) return; const pol = S.pols[s.polity], p = P(); const wells = Math.min(1, s.cnt[Bd.WELL] * 300 / Math.max(1, s.pop)); const sev = (pol.techs.has('medicine') ? .06 : .3 + R() * .2) * (1 - .35 * wells); let lost = 0;
  const illness=1+PLAGUE_A.findIndex(a=>name.includes(a))*PLAGUE_B.length+PLAGUE_B.findIndex(b=>name.endsWith(b));
  for (const i of s.res) { if (!p.alive[i] || p.sett[i] !== s.id || p.immunity[i]===illness) continue; const age = S.year - p.born[i]; const q = sev * (age < 5 || age > 60 ? 1.5 : 1) * (2 - p.health[i]) * .6; if (R() < q) { die(i, Dc.PLAGUE); lost++; } else { p.immunity[i]=illness; if (R() < .03) addEv(p.uid[i], Ev.SURVIVED_PLAGUE, s.id); } }
  if (s.council.length && lost>0) {s.quarantine=S.year+2;sHist(s,'The council closed the market roads for two years.');}
  s.plagueY = S.year; s.plagueName = name; sHist(s, `${name[0].toUpperCase() + name.slice(1)} killed ${lost} people.`);
  if (origin || pol.id === S.player) log(pol, `${name[0].toUpperCase() + name.slice(1)} ${origin ? 'broke out in' : 'reached'} ${sTok(s)}, killing ${lost}.`, pol.id === S.player ? 1 : origin && lost > 60 ? 2 : 0);
  for (const r of S.routes) { const o = r.a === s.id ? r.b : r.b === s.id ? r.a : -1; if (o < 0) continue; const t = S.setts[o]; if (t.alive && s.quarantine<=S.year && t.quarantine<=S.year && S.year - t.plagueY > 20 && R() < .5) S.pendPlague.push({ s: o, y: S.year + ri(1, 3), name }); }
}

// ---------- people, year by year ----------
const KIN = (a: number, b: number) => { const p = P(); return (p.mother[a] && p.mother[a] === p.mother[b]) || (p.father[a] && p.father[a] === p.father[b]) || p.mother[a] === p.uid[b] || p.father[a] === p.uid[b] || p.mother[b] === p.uid[a] || p.father[b] === p.uid[a]; };
function chooseJob(i: number, s: Settlement, pol: Polity, open: number[], first: boolean) {
  const p = P(), cur = p.job[i]; let best = -1, bv = -1, curV = 0; const t = p.traits[i];
  const parent = p.slot(p.sex[i] ? p.father[i] : p.mother[i]); const pj = parent >= 0 ? p.job[parent] : -1;
  for (const j of open) {
    if (j === Jb.NOBLE && !(p.family[i] === pol.dynasty || p.wealth[i] > s.avgInc * 30)) continue;
    let v = s.jobMarg[j] * (j === cur ? Math.max(.65, p.skill[i]) : .65);
    if (first && j === pj) v *= 1.4;
    if (t & 1024 && (j === Jb.SOLDIER || j === Jb.MINER || j === Jb.QUARRIER)) v *= 1.15; if (t & 256 && j === Jb.SCHOLAR) v *= 1.3; if (t & 8 && j === Jb.PRIEST) v *= 1.4;
    if (t & 16 && j === Jb.MERCHANT) v *= 1.3; if (t & 32 && j === Jb.SOLDIER) v *= 1.3;
    v *= prestigePull(i, j);
    if (s.guilds.length && j !== cur && closedTo(i, s, j)) v *= .25; // closed guilds keep outsiders out
    v *= .85 + R() * .3; if (j === cur) curV = v; if (v > bv) { bv = v; best = j; }
  }
  if (best < 0) return;
  if (first || (best !== cur && bv > curV * 1.3)) {
    p.job[i] = best; p.skill[i] = first ? .4 + R() * .2 : Math.max(.4, p.skill[i] * .5); p.jobYears[i] = 0;
    if (first && best > Jb.ELDER) {
      // Prefer the parent whose trade shaped this choice, then a local practitioner.
      let mentor = parent;
      const eligible = (slot: number) => slot >= 0 && slot !== i && p.alive[slot] && p.sett[slot] === s.id && p.job[slot] === best && p.jobYears[slot] >= 5;
      if (!eligible(mentor)) {
        mentor = -1;
        for (let k=0;k<Math.min(8,s.res.length);k++) {
          const candidate=s.res[(p.uid[i]+k)%s.res.length];
          if (eligible(candidate)) { mentor=candidate; break; }
        }
      }
      if (mentor >= 0) {
        p.mentor[i]=p.uid[mentor]; p.trust[i]=1;
        p.skill[i]=Math.max(p.skill[i],p.skill[mentor]*.65);
        addEv(p.uid[i],Ev.APPRENTICE,p.uid[mentor],best);
      }
    }
    if (p.flags[i] & F_PRODIGY) p.skill[i] = 1.6;
    if (!s.camp || first) addEv(p.uid[i], Ev.JOB, best);
  }
}
function peopleYear() {
  const p = P(), Y = S.year;
  for (const s of S.setts) if (s.alive) { s.pop = 0; s.adults = 0; s.households = 0; s.jobN.fill(0); s.jobSkill.fill(0); s.res = []; s.taxIn = 0; s.wealth = 0; }
  const open: (number[] | undefined)[] = []; const med: number[] = [];
  for (const pol of S.pols) med[pol.id] = pol.techs.has('computers') ? .15 : pol.techs.has('electricity') ? .25 : pol.techs.has('medicine') ? .45 : 1;
  const capF = clamp(1.4 - p.count / SOFT_CAP, .05, 1);
  const singles = new Map<number, [number[], number[]]>(); const births: [number, number][] = []; const movers: number[] = []; const refugees: number[] = [];
  for (let i = 0; i < p.hi; i++) {
    if (!p.alive[i]) continue;
    let s = S.setts[p.sett[i]];
    if (!s || !s.alive) { const n = s ? nearSett(s.x, s.y, 80) : null; if (!n) { die(i, Dc.HUNGER); continue; } p.sett[i] = n.id; s = n; }
    const pol = S.pols[s.polity], age = Y - p.born[i];
    let ol = open[s.id]; if (!ol) { ol = []; for (let j = 2; j < NJ; j++) if (jobOpen(s, pol, j)) ol.push(j); open[s.id] = ol; }
    // death
    let m = mortality(age, med[pol.id]); if (p.hunger[i]) m += .025 * p.hunger[i] + (age < 5 ? .04 : 0); m *= 1 + (1 - p.health[i]) * 1.5;
    if (R() < m) { die(i, deathCause(age, p.hunger[i] > 0, s.camp)); continue; }
    if(p.army[i]) { p.income[i]=0;continue; }
    // hunger and health
    if (s.foodRatio < .98) { const poor = p.wealth[i] < s.avgInc * 2; if (R() < (1 - s.foodRatio) * (poor ? 1.7 : .5)) p.hunger[i] = Math.min(9, p.hunger[i] + 1); else p.hunger[i] = 0; } else p.hunger[i] = 0;
    if (p.hunger[i]) p.lastHunger[i] = Y;
    p.health[i] = clamp(p.health[i] + (p.hunger[i] ? -.12 : .05 + (s.jobN[Jb.DOCTOR] ? .03 : 0)) - (age > 60 ? .015 : 0), .2, 1);
    // work
    if (age < 15) p.job[i] = Jb.CHILD;
    else if (p.job[i] === Jb.CHILD) chooseJob(i, s, pol, ol, true);
    else if (age >= (pol.techs.has('medicine') ? 65 : 58) && p.job[i] !== Jb.ELDER && p.uid[i] !== pol.ruler && R() < .25) p.job[i] = Jb.ELDER;
    else if (p.job[i] !== Jb.ELDER && R() < (p.income[i] < s.avgInc * .5 ? .12 : .04)) chooseJob(i, s, pol, ol, false);
    const j = p.job[i];
    if (j > Jb.ELDER) { p.skill[i] += (1.3 - p.skill[i]) * .07 * (p.traits[i] & 512 ? .5 : 1); if (p.flags[i] & F_PRODIGY) p.skill[i] = Math.max(p.skill[i], 1.6); if (++p.jobYears[i] === 12 && !s.camp) addEv(p.uid[i], Ev.MASTER, j); }
    if (p.mentor[i] && p.trust[i]<5 && p.jobYears[i]<=5) {
      const teacher=p.slot(p.mentor[i]);
      if(teacher>=0 && p.sett[teacher]===s.id && p.job[teacher]===j) {p.trust[i]++;p.skill[i]+=Math.max(0,p.skill[teacher]-p.skill[i])*.06;}
    }
    const inc = j > Jb.ELDER ? s.jobInc[j] * p.skill[i] : 0; const tax = inc * pol.tax; s.taxIn += tax; pol.taxTotal += tax; p.income[i] = inc;
    if (age >= 15) { const w0 = p.wealth[i]; p.wealth[i] = Math.max(0, p.wealth[i] * .97 + inc - tax - s.foodPrice * .9); if (w0 < 200 && p.wealth[i] >= 200 && !s.camp) addEv(p.uid[i], Ev.RICH); }
    s.pop++; if (age >= 15) s.adults++; s.jobN[j]++; s.jobSkill[j] += j > Jb.ELDER ? p.skill[i] : 0; s.res.push(i); s.wealth += p.wealth[i];
    const spS = p.spouseSl[i];
    if (age >= 16 && (p.sex[i] === 1 ? true : spS < 0) && (spS >= 0 || age >= 22)) s.households++;
    // marriage and children
    if (age >= 16 && age <= 45 && spS < 0) { let l = singles.get(s.id); if (!l) singles.set(s.id, l = [[], []]); l[p.sex[i]].push(i); }
    if (p.sex[i] === 0 && age >= 16 && age <= 44 && spS >= 0 && !p.army[spS] && p.sett[spS] === s.id) {
      const pol2 = pol; const modern = pol2.techs.has('computers') ? .3 : pol2.techs.has('electricity') ? .45 : pol2.techs.has('industry') ? .7 : 1;
      const f = .3 * capF * s.foodRatio * s.foodRatio * (age < 35 ? 1 : age < 40 ? .6 : .25) * modern * (pol2.faith > Y ? 1.1 : 1) * (s.camp ? (s.pop < 15 ? .72 : s.pop < 45 ? .6 : .48) : 1);
      if (R() < f) births.push([i, spS]);
    }
    // the poor and hungry go looking for a better life
    if (age >= 16 && age <= 40 && spS < 0 && R() < .05 && (s.foodRatio < .85 || p.income[i] < s.avgInc * .4 || (R() < .3 && belongsHere(i) < .3))) movers.push(i);
    else if (spS >= 0 && p.sex[i] === 1 && age >= 18 && !s.camp && R() < (p.traits[i] & T_CAUTIOUS ? .06 : .025) && danger(s) >= .6) refugees.push(i);
  }
  // births
  for (const [m, f] of births) {
    if (!p.alive[m]) continue; const s = S.setts[p.sett[m]]; const c = birth(m, p.alive[f] ? f : -1); s.res.push(c); s.pop++;
    if (R() < (S.pols[s.polity].techs.has('medicine') ? .001 : .008)) die(m, Dc.CHILDBIRTH);
  }
  // marriages: first within the settlement (a few tries each), then between small neighbouring bands
  const leftW = new Map<number, number[]>(), leftM: [number, number[]][] = [];
  for (const [sid, [men, women]] of singles) {
    const usedM = new Uint8Array(men.length);
    for (const w of women) {
      if (R() > .35 || !men.length) continue;
      for (let t = 0; t < 6; t++) { const k = Math.floor(R() * men.length), m = men[k]; if (usedM[k] || Math.abs(p.born[m] - p.born[w]) > 15 || KIN(m, w)) continue; marry(m, w); usedM[k] = 1; break; }
    }
    if (S.setts[sid].pop < 80) { leftW.set(sid, women.filter(w => p.slot(p.spouse[w]) < 0)); leftM.push([sid, men.filter((_, k) => !usedM[k])]); }
  }
  for (const [sid, men] of leftM) {
    if (!men.length || R() > .5) continue; const s = S.setts[sid];
    for (const t of settsNear(s.x, s.y, 30)) {
      const women = leftW.get(t.id); if (t.id === sid || !women || !women.length) continue; if (t.culture !== s.culture && R() < .7) continue;
      const m = men.pop()!, w = women.pop()!; if (Math.abs(p.born[m] - p.born[w]) > 15) { if (!men.length) break; continue; }
      marry(m, w); if (p.alive[w] && p.sett[w] !== s.id) { moveTo(w, s); addEv(p.uid[w], Ev.MOVED, s.id, 4); }
      if (!men.length) break;
    }
  }
  // migration
  for (const i of movers) {
    if (!p.alive[i] || p.spouseSl[i] >= 0) continue;
    const s = S.setts[p.sett[i]];
    const remembersHunger = Y - p.lastHunger[i] <= 6;
    const foodWeight = remembersHunger ? 4 : 2;
    const incomeWeight = p.traits[i] & T_AMBITIOUS ? 1.3 : 1;
    const mother = p.slot(p.mother[i]), father = p.slot(p.father[i]);
    const nearKin = (id: number) => (mother >= 0 && p.sett[mother] === id) || (father >= 0 && p.sett[father] === id);
    const mentor=p.slot(p.mentor[i]), friend=p.slot(p.friend[i]), patron=p.slot(p.patron[i]);
    const appeal = (t: Settlement) => (friend>=0 && p.sett[friend]===t.id ? .5 : 0) + (patron>=0 && p.sett[patron]===t.id ? .4 : 0) + (p.belief[i] && t.majority===p.belief[i] ? .3 : 0) + foodWeight*t.foodRatio + incomeWeight*t.avgInc/Math.max(.1,t.foodPrice) + (nearKin(t.id) ? .6 : 0) + (mentor>=0 && p.sett[mentor]===t.id ? p.trust[i]*.12 : 0) - (Y-t.raided < 5 ? (p.traits[i]&T_CAUTIOUS ? 1 : .5) : 0);
    let best: Settlement | null = null;
    const threshold = appeal(s) * 1.15;
    let bv = threshold;
    for (const t of settsNear(s.x, s.y, 30)) { if (t === s || (t.culture !== s.culture && t.polity !== s.polity)) continue; const v = appeal(t) + R() * .2; if (v > bv) { bv = v; best = t; } }
    if (best) { moveTo(i, best); addEv(p.uid[i], Ev.MOVED, best.id, nearKin(best.id) && !nearKin(s.id) ? 3 : remembersHunger && best.foodRatio > s.foodRatio ? 1 : best.avgInc / Math.max(.1,best.foodPrice) > s.avgInc / Math.max(.1,s.foodPrice) ? 2 : 0); s.moved++; }
  }
  // families flee raids, plague and war for somewhere safer, taking their children
  for (const i of refugees) {
    if (!p.alive[i]) continue; const s = S.setts[p.sett[i]]; const here = danger(s);
    let best: Settlement | null = null, bv = -1e9;
    for (const t of settsNear(s.x, s.y, 25)) { if (t === s || t.camp || (t.culture !== s.culture && t.polity !== s.polity)) continue; const v = (here - danger(t)) * 3 + t.foodRatio - (t.pop > s.pop * 3 ? .3 : 0) + R() * .3; if (danger(t) < here && v > bv) { bv = v; best = t; } }
    if (!best) continue;
    const sp = p.spouseSl[i]; const fam = [i]; if (sp >= 0 && p.sett[sp] === s.id) fam.push(sp);
    for (const k of s.res) if (p.alive[k] && p.sett[k] === s.id && Y - p.born[k] < 15 && (p.father[k] === p.uid[i] || (sp >= 0 && p.mother[k] === p.uid[sp]))) fam.push(k);
    for (const k of fam) { moveTo(k, best); if (k !== i) addEv(p.uid[k], Ev.MOVED, best.id, 5); }
    addEv(p.uid[i], Ev.FLED, s.id, best.id); s.moved += fam.length;
  }
}
export function marry(m: number, w: number) { const p = P(); p.spouse[m] = p.uid[w]; p.spouse[w] = p.uid[m]; p.spouseSl[m] = w; p.spouseSl[w] = m; addEv(p.uid[m], Ev.MARRIED, p.uid[w]); addEv(p.uid[w], Ev.MARRIED, p.uid[m]); }

// ---------- the yearly tick ----------
export function tick(visual: boolean) {
  S.year++; const Y = S.year;
  for (const pol of S.pols) pol.list = []; S.nAlive = 0; for (const s of S.setts) if (s.alive) { S.pols[s.polity].list.push(s); S.nAlive++; }
  if (R() < .02) S.droughts.push({ x: ri(0, W), y: ri(0, H), r: ri(20, 60), end: Y + ri(5, 25) }); S.droughts = S.droughts.filter(d => d.end > Y);
  for (let k = S.pendPlague.length - 1; k >= 0; k--) { const q = S.pendPlague[k]; if (q.y <= Y) { S.pendPlague.splice(k, 1); plagueHit(S.setts[q.s], q.name, false); } }
  peopleYear();
  for (const s of S.setts) if (s.alive) { economy(s, S.pols[s.polity]); communityYear(s); bondsYear(s); institutionsYear(s, S.pols[s.polity]); }
  tradeYear(visual);
  for (const pol of S.pols) if (pol.alive) polityYear(pol);
  diplomacy(); armyYear();
  // towns grow, split, move and die
  const n = S.setts.length;
  for (let k = 0; k < n; k++) {
    const s = S.setts[k]; if (!s.alive) continue; const pol = S.pols[s.polity];
    if (s.camp && pol.techs.has('agriculture')) { s.camp = false; sHist(s, 'The people put down roots and began to farm.'); }
    if (s.pop < 3) { abandon(s); continue; }
    if (s.camp) { if ((s.pop >= 30 && s.foodRatio < .97 && R() < .06) || (s.pop > 45 && R() < .03)) found(s, .4, 7, 15); else if (s.foodRatio < .8 && R() < .2) moveCamp(s); }
    else if (((s.foodRatio < .93 && s.pop > 100) || s.pop > 3000) && R() < .05) found(s, .2, 10, pol.techs.has('sailing') ? 30 : 22);
    if (s.foodRatio < .75 && s.pop > 80 && Y - s.lastFam > 30) { s.lastFam = Y; sHist(s, 'Famine.'); log(pol, `Famine struck ${sTok(s)}.`, pol.id === S.player ? 1 : 0); }
    if (!pol.techs.has('medicine') && s.pop > 1200 && R() < .0008 * (s.jobN[Jb.HERDER]>s.pop*.08 ? 1.25 : 1)) plagueHit(s, `the ${pick(PLAGUE_A)} ${pick(PLAGUE_B)}`, true);
  }
  if (Y % 10 === 0) { computeContacts(); newRoutes(); decayMap(); }
  if (S.needOwn && Y % 3 === 0) recomputeOwn();
  if (Y % 50 === 0) recordHistory();
}

// ---------- a fresh world ----------
export function startWorld(seed: number, origin: number) {
  S.seed = seed; seedRng(seed); S.year = START_YEAR; deriveTerrain();
  const order = ORIGINS.map((_, k) => k).filter(k => k !== origin); order.unshift(origin);
  for (const k of order) {
    const [, lon, lat] = ORIGINS[k]; const t0 = lonlatToTile(lon, lat); let x0 = t0 % W, y0 = (t0 / W) | 0; let site = -1;
    let bs = -1e9; // the best camping ground near the named homeland
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const x = x0 + dx, y = y0 + dy; if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2 || dx * dx + dy * dy > 81) continue; const i = y * W + x; if (!landOk(i) || S.biome[i] === Bi.MOUNT || S.river[i] || isWater(S.biome[i]) || nearSett(x, y, 8)) continue; const sc = siteScore(x, y, false) - Math.hypot(dx, dy) * .3; if (sc > bs) { bs = sc; site = i; } }
    if (site < 0) continue; x0 = site % W; y0 = (site / W) | 0;
    const cu = newCulture(null); const pol = newPolity(null, cu.id); updateGov(pol); const s = newSett(pol, cu.id, x0, y0); pol.capital = s.id; S.nAlive++;
    // a band: a handful of families and their elders
    const fams = k === origin ? 6 : ri(4, 6); let chief = -1;
    for (let f = 0; f < fams; f++) {
      const fam = newFamily(cu.id); const age = ri(20, 40);
      const m = spawn(s, age, 1, fam), w = spawn(s, age - ri(0, 6), 0, fam); marry(m, w);
      for (let c = ri(0, 3); c > 0; c--) { const k2 = spawn(s, ri(0, 14), R() < .5 ? 0 : 1, fam, P().uid[m], P().uid[w]); void k2; }
      if (R() < .5) spawn(s, ri(55, 68), R() < .5 ? 0 : 1, fam);
      if (chief < 0 || R() < .3) chief = R() < .5 ? m : w;
    }
    for (const i of [...Array(P().hi).keys()]) if (P().alive[i] && P().sett[i] === s.id) s.res.push(i);
    s.pop = s.res.length; setRuler(pol, chief, 'first'); s.founder = P().uid[chief]; addEv(P().uid[chief], Ev.FOUNDED, s.id);
    sHist(s, `The ${cu.name} made camp here under ${fullName(chief)}.`);
  }
  S.player = 0; rebuildGrid(); recomputeOwn(); recordHistory();
  for (const s of S.setts) s.stock[Gd.FORAGE] = s.pop;
  const pol = S.pols[0]; log(pol, `${cTokCap(pol)}, a band of ${S.setts[0].pop} hunter-gatherers led by ${pLinkSlot(P().slot(pol.ruler))}, made camp at ${sTok(S.setts[0])}.`, 1);
}
setDeathHook(uid => { for (const pol of S.pols) if (pol.alive && pol.ruler === uid) { succeed(pol, uid); break; } });
setPolLink(id => S.pols[id] ? cTok(S.pols[id]) : '');
export { F_PRODIGY };
setBondQueries(bondsOf, needs);

// Town politics: guilds with real members and masters, moneylenders and the people in their debt,
// the rich paying for public works to win standing, wells, and the fires that wooden towns invite.
import { Jb, JOBS, Ev, BLD_NAME, Dc, Bd, BLD_COST, Gd, T_AMBITIOUS, T_PIOUS, T_GREEDY, T_KIND, T_CHARMING } from '../shared/data';
import { S, F_NOTABLE, log, sHist, sTok, type Settlement, type Polity, type Guild } from './state';
import { R } from './rng';
import { addEv, die, pLink, makeNotable, nameOfUid } from './people';
import { ruinAt, placeBuilding, isCore } from './tiles';
import { W } from '../shared/data';

export const GUILD_TRADES = [Jb.POTTER, Jb.WEAVER, Jb.TOOLMAKER, Jb.SMELTER, Jb.SMITH, Jb.JEWELLER, Jb.BRICKMAKER, Jb.MERCHANT, Jb.BUILDER, Jb.MINER, Jb.FISHER];
const GUILD_WORD: Record<number, string> = { [Jb.POTTER]: 'Potters', [Jb.WEAVER]: 'Weavers', [Jb.TOOLMAKER]: 'Toolmakers', [Jb.SMELTER]: 'Smelters', [Jb.SMITH]: 'Smiths', [Jb.JEWELLER]: 'Goldsmiths', [Jb.BRICKMAKER]: 'Brickmakers', [Jb.MERCHANT]: 'Merchants', [Jb.BUILDER]: 'Masons', [Jb.MINER]: 'Miners', [Jb.FISHER]: 'Fishers' };
export const BLD_ONE = ['', 'Town centre', 'Home', 'Field', 'Pasture', 'Granary', 'Temple', 'Workshop', 'Mine', 'Market', 'Harbour', 'Barracks', 'Library', 'Palace', 'Factory', 'Railway station', 'Power station', 'Hospital', 'University', 'Ruin', 'Wall', 'Kiln', 'Weaving shed', 'Forge', 'Quarry', 'Lumber camp', 'Well', 'Guildhall'];
// public works someone might pay for out of their own pocket
const PUBLIC = new Set<number>([Bd.TEMPLE, Bd.GRANARY, Bd.WELL, Bd.MARKET, Bd.LIBRARY, Bd.HOSPITAL, Bd.UNI, Bd.BARRACKS, Bd.DOCK]);

const P = () => S.ppl;
export function guildOf(s: Settlement, job: number): Guild | null { for (const id of s.guilds) { const g = S.guilds[id]; if (g.alive && g.job === job) return g; } return null; }
export function masterSet() { const m = new Set<number>(); for (const g of S.guilds) if (g.alive) m.add(g.master); return m; }
/** A closed guild keeps outsiders out: you need a parent or a mentor already in the trade. */
export function closedTo(i: number, s: Settlement, j: number) {
  const g = guildOf(s, j); if (!g || !g.closed) return false; const p = P();
  for (const par of [p.father[i], p.mother[i], p.mentor[i]]) { const k = p.slot(par); if (k >= 0 && p.job[k] === j) return false; }
  return true;
}
function value(s: Settlement, t: number) { const [wd, stn, brk, lab] = BLD_COST[t]; return wd * s.price[Gd.WOOD] + stn * s.price[Gd.STONE] + brk * s.price[Gd.BRICKS] + lab * s.avgInc * .3; }

/** Called when a building goes up: a wealthy local may pay for it to win standing. */
export function findSponsor(s: Settlement, t: number, tile: number) {
  if (!PUBLIC.has(t) || s.camp) return; const p = P(), cost = value(s, t) * 1.5; let best = -1, bs = 0;
  for (let k = 0; k < Math.min(60, s.res.length); k++) {
    const i = s.res[Math.floor(R() * s.res.length)]; if (!p.alive[i] || p.sett[i] !== s.id || S.year - p.born[i] < 25 || p.wealth[i] < cost * 2) continue;
    const tr = p.traits[i]; const sc = p.wealth[i] * (1 + (tr & T_AMBITIOUS ? .6 : 0) + (t === Bd.TEMPLE && tr & T_PIOUS ? 1 : 0) + (tr & T_KIND ? .4 : 0) - (tr & T_GREEDY ? .6 : 0));
    if (sc > bs) { bs = sc; best = i; }
  }
  if (best < 0 || R() > .6) { s.budget -= cost * .3; return; }
  p.wealth[best] -= cost; S.sponsor[tile] = p.uid[best]; p.renown[best] = Math.min(255, p.renown[best] + (t === Bd.TEMPLE || t === Bd.HOSPITAL || t === Bd.UNI ? 6 : 3));
  addEv(p.uid[best], Ev.FUNDED, t, s.id);
  if (t === Bd.TEMPLE || p.renown[best] >= 9) { makeNotable(best); sHist(s, `${pLink(p.uid[best])} paid for a new ${BLD_ONE[t].toLowerCase()}.`); }
}

export function institutionsYear(s: Settlement, pol: Polity) {
  if (s.camp || !s.res.length) return;
  const p = P(), Y = S.year, rate = pol.techs.has('banking') ? .05 : pol.techs.has('currency') ? .08 : .12;
  // ---------- one pass over the townsfolk ----------
  const best = new Map<number, [number, number]>(); // trade -> [most skilled slot, skill]
  const lenders: number[] = [], needy: number[] = []; let debtors = 0, owed = 0;
  const lendAt = Math.max(30, s.avgInc * 15);
  for (const i of s.res) {
    if (!p.alive[i] || p.sett[i] !== s.id) continue; const j = p.job[i], age = Y - p.born[i];
    const g = s.guilds.length ? guildOf(s, j) : null;
    if (g) { const dues = p.income[i] * .03; p.wealth[i] = Math.max(0, p.wealth[i] - dues); g.purse += dues; if (p.hunger[i] && g.purse > 1) { const aid = Math.min(g.purse * .1, s.foodPrice); g.purse -= aid; p.wealth[i] += aid; } }
    if (j > Jb.ELDER) { const b = best.get(j); if (!b || p.skill[i] > b[1]) best.set(j, [i, p.skill[i]]); }
    if (p.debt[i] > 0) {
      const c = p.slot(p.creditor[i]);
      if (c < 0) { p.debt[i] = 0; p.creditor[i] = 0; continue; } // the lender died and the debt died with them
      p.debt[i] *= 1 + rate * (p.traits[c] & T_GREEDY ? 1.5 : p.traits[c] & T_KIND ? .5 : 1);
      const pay = Math.min(p.debt[i], p.wealth[i] * .35); p.wealth[i] -= pay; p.wealth[c] += pay; p.debt[i] -= pay;
      if (p.debt[i] < .05) { p.debt[i] = 0; addEv(p.uid[i], Ev.REPAID, p.creditor[i]); p.creditor[i] = 0; continue; }
      if (p.debt[i] > Math.max(15, p.income[i] * 8) && R() < .08) {
        addEv(p.uid[i], Ev.DEFAULTED, p.creditor[i]); p.wealth[i] = 0;
        if (!p.rival[i] && !p.rival[c] && !(p.traits[c] & T_KIND)) { p.rival[c] = p.uid[i]; p.rival[i] = p.uid[c]; p.grudge[c] = 90; p.grudge[i] = 70; addEv(p.uid[c], Ev.RIVAL, p.uid[i], 3); }
        p.debt[i] = 0; p.creditor[i] = 0; s.grievance = Math.min(1, s.grievance + .01); continue;
      }
      debtors++; owed += p.debt[i];
    }
    if (age >= 25 && p.wealth[i] > lendAt && lenders.length < 8) lenders.push(i);
    else if (age >= 16 && age < 60 && !p.debt[i] && (p.hunger[i] || p.wealth[i] < s.foodPrice * .5) && needy.length < 40) needy.push(i);
  }
  // ---------- moneylenders tide the poor over, at a price ----------
  if (lenders.length && pol.techs.has('pottery')) for (let k = 0; k < Math.min(needy.length, lenders.length * 3); k++) {
    const b = needy[k], l = lenders[k % lenders.length]; const amt = Math.max(1, s.foodPrice * 1.5 + s.avgInc * .5); if (p.wealth[l] < amt * 3) continue;
    p.wealth[l] -= amt; p.wealth[b] += amt; p.debt[b] = amt; p.creditor[b] = p.uid[l]; addEv(p.uid[b], Ev.BORROWED, p.uid[l]); debtors++; owed += amt;
  }
  s.debtors = debtors; s.owed = owed;
  // ---------- guilds form, choose masters, build halls, fold ----------
  if (pol.era >= 3 && s.pop >= 200) for (const j of GUILD_TRADES) {
    if (s.jobN[j] < 8 || guildOf(s, j) || R() > .03) continue; const m = best.get(j); if (!m) continue;
    const g: Guild = { id: S.guilds.length, sett: s.id, job: j, name: `${GUILD_WORD[j]}' Guild of ${s.name}`, master: p.uid[m[0]], founded: Y, purse: 0, alive: true, hall: -1, closed: R() < .6 };
    S.guilds.push(g); s.guilds.push(g.id); makeNotable(m[0]); addEv(g.master, Ev.GUILDMASTER, g.id);
    sHist(s, `The ${GUILD_WORD[j].toLowerCase()} of ${s.name} formed a guild under ${pLink(g.master)}${g.closed ? ', and closed the trade to outsiders' : ''}.`);
    if (pol.id === S.player) log(pol, `The ${GUILD_WORD[j].toLowerCase()} of ${sTok(s)} formed a guild under ${pLink(g.master)}.`, 1);
  }
  for (const id of s.guilds) {
    const g = S.guilds[id]; if (!g.alive) continue;
    if (s.jobN[g.job] < 3) { g.alive = false; sHist(s, `The ${g.name} broke up.`); continue; }
    const m = p.slot(g.master);
    if (m < 0 || p.sett[m] !== s.id || p.job[m] !== g.job) { const b = best.get(g.job); if (b) { g.master = p.uid[b[0]]; makeNotable(b[0]); addEv(g.master, Ev.GUILDMASTER, g.id); } }
    else if (p.renown[m] < 30) p.renown[m]++;
    if (g.hall >= 0 && S.bT[g.hall] !== Bd.GUILDHALL) g.hall = -1;
    if (g.hall < 0 && g.purse > value(s, Bd.GUILDHALL) * 1.5 && s.jobN[g.job] >= 12 && placeBuilding(s, Bd.GUILDHALL, pol.era)) {
      g.hall = s.blds[s.blds.length - 1]; g.purse -= value(s, Bd.GUILDHALL); S.sponsor[g.hall] = -(g.id + 1); sHist(s, `The ${g.name} built itself a guildhall.`);
    }
  }
  s.guilds = s.guilds.filter(id => S.guilds[id].alive);
  // ---------- fire: crowded wooden towns burn; wells and brick keep it down ----------
  const houses = s.cnt[Bd.HOUSE];
  if (houses > 60 && pol.era >= 1 && Y - s.lastFire > 30) { // only real towns pack enough roofs together to burn
    const wells = Math.min(1, s.cnt[Bd.WELL] * 300 / Math.max(1, s.pop)), brick = pol.era >= 7 ? .25 : pol.techs.has('masonry') && s.stock[Gd.BRICKS] > 20 ? .6 : 1;
    if (R() < .0012 * Math.min(4, houses / 80) * (1 - .7 * wells) * brick) greatFire(s, pol);
  }
}
export function greatFire(s: Settlement, pol: Polity) {
  const p = P(), hs = s.blds.filter(i => S.bT[i] === Bd.HOUSE); if (!hs.length) return;
  const c = hs[Math.floor(R() * hs.length)], cx = c % W, cy = (c / W) | 0, r = 2 + Math.floor(R() * 3); let burnt = 0;
  for (const i of s.blds.slice()) { const t = S.bT[i]; if (!isCore(t) || t === Bd.WALL) continue; const dx = i % W - cx, dy = ((i / W) | 0) - cy; if (dx * dx + dy * dy <= r * r && R() < .75) { ruinAt(i); burnt++; } }
  let dead = 0; const share = Math.min(.5, burnt / Math.max(1, s.cnt[Bd.HOUSE] + burnt));
  for (const i of s.res) { if (!p.alive[i] || p.sett[i] !== s.id || R() > share) continue; if (R() < .06) { die(i, Dc.FIRE, s.id); dead++; } else { addEv(p.uid[i], Ev.FIRE, s.id); p.wealth[i] *= .5; } }
  s.lastFire = S.year; sHist(s, `A great fire burnt down ${burnt} buildings and killed ${dead}.`);
  if (pol.id === S.player || burnt > 25) log(pol, `A great fire swept through ${sTok(s)}, destroying ${burnt} buildings. ${dead} died.`, pol.id === S.player ? 1 : 0);
}

// ---------- for the panels ----------
export function townPolitics(s: Settlement) {
  const p = P();
  const guilds = s.guilds.map(id => S.guilds[id]).filter(g => g.alive).map(g => ({ name: g.name, master: pLink(g.master), members: s.jobN[g.job], purse: g.purse, closed: g.closed, founded: g.founded, hall: g.hall >= 0 }));
  const lent = new Map<number, [number, number]>();
  for (const i of s.res) if (p.alive[i] && p.sett[i] === s.id && p.debt[i] > 0) { const e = lent.get(p.creditor[i]) ?? [0, 0]; e[0]++; e[1] += p.debt[i]; lent.set(p.creditor[i], e); }
  const lenders = [...lent].sort((a, b) => b[1][1] - a[1][1]).slice(0, 4).map(([uid, [n, amt]]) => ({ who: pLink(uid), n, amt }));
  const by = new Map<number, number[]>(); for (const i of s.blds) { const u = S.sponsor[i]; if (u > 0) { const l = by.get(u) ?? []; l.push(S.bT[i]); by.set(u, l); } }
  // only benefactors the town still remembers by name
  const benefactors = [...by].filter(([uid]) => nameOfUid(uid) !== 'someone lost to history').sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([uid, ts]) => ({ who: pLink(uid), what: [...new Set(ts)].map(t => { const k = ts.filter(x => x === t).length; return k > 1 ? `${k} ${BLD_NAME[t].toLowerCase()}` : `a ${BLD_ONE[t].toLowerCase()}`; }).join(', '), n: ts.length }));
  return { guilds, lenders, debtors: s.debtors, owed: s.owed, households: s.households, benefactors, wells: s.cnt[Bd.WELL], lastFire: s.lastFire > -1e8 ? s.lastFire : null };
}
export function personInstitutions(i: number) {
  const p = P(), s = S.setts[p.sett[i]]; const g = guildOf(s, p.job[i]);
  let owedBy = 0, owedAmt = 0; if (p.wealth[i] > 20) for (const k of s.res) if (p.alive[k] && p.creditor[k] === p.uid[i]) { owedBy++; owedAmt += p.debt[k]; }
  return {
    guild: g ? { name: g.name, master: g.master === p.uid[i], masterTok: pLink(g.master) } : null,
    debt: p.debt[i] > 0 ? { amt: p.debt[i], to: pLink(p.creditor[i]) } : null, owedBy, owedAmt, renown: p.renown[i],
  };
}
void JOBS; void T_CHARMING; void F_NOTABLE;

// God powers. Sandbox rules: no limits, and every people on Earth is fair game.
import { preach } from './community';
import { W, H, Bd, Dc, Ev, Gd, Jb, isWater, Bi, B_FORAGE, TECHS, T_CRUEL, T_AMBITIOUS, T_KIND, T_WISE } from '../shared/data';
import { S, F_PRODIGY, F_PROPHET, log, sHist, sTok, type Settlement, type Polity } from './state';
import { R, ri, pick } from './rng';
import { PLAGUE_A, PLAGUE_B } from './names';
import { addEv, die, makeNotable, pLinkSlot, fullName, spawn, newFamily } from './people';
import { ruinAt, nearSett, settsNear, lineTiles, landOk, placeBuilding, deriveTile } from './tiles';
import { cTok, cTokCap, getRel, declare, newCulture, newPolity, updateGov, setRuler, learn } from './polity';
import { newSett, plagueHit, marry, abandon, moveTo } from './sim';
import { greatFire } from './institutions';

type Result = { ok: boolean; msg: string };
const P = () => S.ppl;
const no = (msg: string): Result => ({ ok: false, msg });
const xy = (t: number) => [t % W, (t / W) | 0] as const;
const alivePol = (id: number) => S.pols[id] && S.pols[id].alive ? S.pols[id] : null;
function inArea(x: number, y: number, r: number, f: (t: number, d: number) => void) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const Y = y + dy, d = Math.hypot(dx, dy); if (Y < 0 || Y >= H || d > r + .3) continue;
    f(Y * W + (((x + dx) % W) + W) % W, d);
  }
}
// the town a click means: the one that owns the tile, or the nearest within a few tiles
function townAt(tile: number): Settlement | null {
  const o = tile >= 0 ? S.own[tile] : -1;
  if (o >= 0 && S.setts[o]?.alive) return S.setts[o];
  const [x, y] = xy(tile); return nearSett(x, y, 5);
}
const residents = (s: Settlement) => s.res.filter(i => P().alive[i] && P().sett[i] === s.id);

// ---------- reshaping the land ----------
function setTile(i: number, b: number, e: number) {
  const wet = isWater(b);
  if (wet && S.bT[i]) ruinAt(i, true);
  S.biome[i] = b; S.elev[i] = wet ? 0 : Math.max(1, Math.min(255, Math.round(e)));
  if (wet) { S.river[i] = 0; S.wear[i] = 0; }
  S.res[i] = wet ? 0 : S.res[i];
  if (!S.terraEdited[i]) S.terraEdited[i] = 1;
  S.terraDirty.push(i);
}
function settle(x: number, y: number, r: number) {
  inArea(x, y, r + 2, t => deriveTile(t));
  // towns whose centre went under the sea are lost
  for (const s of settsNear(x, y, r + 3)) if (isWater(S.biome[s.tile])) drown(s);
  S.needOwn = true; S.ownDirty = true;
}
function drown(s: Settlement) {
  let dead = 0;
  for (const i of residents(s)) if (R() < .4) { die(i, Dc.DROWNED, s.id); dead++; }
  sHist(s, `The land sank beneath the sea. ${dead} drowned.`);
  log(S.pols[s.polity], `${sTok(s)} sank beneath the sea. ${dead} drowned; the rest fled.`, 2);
  abandon(s);
}
const latOf = (y: number) => 78 - y * (360 / W);

// ---------- people ----------
function addFamilies(s: Settlement, n: number, culture: number) {
  const p = P(); let made = 0, chief = -1;
  const add = (slot: number) => { s.res.push(slot); s.pop++; made++; return slot; };
  while (made < n) {
    const fam = newFamily(culture);
    if (n - made === 1) { const k = add(spawn(s, ri(18, 40), R() < .5 ? 0 : 1, fam)); if (chief < 0) chief = k; break; }
    const age = ri(18, 40), m = add(spawn(s, age, 1, fam)), w = add(spawn(s, Math.max(16, age - ri(0, 6)), 0, fam)); marry(m, w);
    for (let c = Math.min(n - made, ri(0, 4)); c > 0; c--) add(spawn(s, ri(0, 14), R() < .5 ? 0 : 1, fam, p.uid[m], p.uid[w]));
    if (made < n && R() < .3) add(spawn(s, ri(52, 66), R() < .5 ? 0 : 1, fam));
    if (chief < 0 || R() < .12) chief = R() < .5 ? m : w;
  }
  return chief;
}
function campSites(x: number, y: number, n: number) {
  const out: number[] = [y * W + x];
  const cand: [number, number][] = [];
  inArea(x, y, 12, (t, d) => { if (d < 3 || !landOk(t) || S.biome[t] === Bi.MOUNT) return; cand.push([t, B_FORAGE[S.biome[t]] + S.fert[t] * .5 + (S.radj[t] ? .4 : 0) - d * .03 + R() * .2]); });
  cand.sort((a, b) => b[1] - a[1]);
  for (const [t] of cand) {
    if (out.length >= n) break;
    const [tx, ty] = xy(t);
    if (out.every(o => { const [ox, oy] = xy(o); return (ox - tx) ** 2 + (oy - ty) ** 2 >= 16; }) && !nearSett(tx, ty, 4)) out.push(t);
  }
  return out;
}
function spawnPeople(tile: number, n: number): Result {
  const [x, y] = xy(tile);
  if (!landOk(tile)) return no('Drop them on land. Ice and sea are no good.');
  const host = nearSett(x, y, 2.5);
  if (host) {
    addFamilies(host, n, host.culture);
    sHist(host, `${n} newcomers arrived out of nowhere.`);
    return { ok: true, msg: `${n} newcomers appeared in ${sTok(host)} and settled in.` };
  }
  const cu = newCulture(null), pol = newPolity(null, cu.id); updateGov(pol);
  // big crowds spread out over several camps
  const camps = n <= 150 ? 1 : Math.min(10, Math.round(n / 120)), sites = campSites(x, y, camps);
  let chief = -1, first: Settlement | null = null;
  sites.forEach((t, k) => {
    const [sx, sy] = xy(t), s = newSett(pol, cu.id, sx, sy); S.nAlive++;
    const share = Math.floor(n / sites.length) + (k < n % sites.length ? 1 : 0);
    const c = addFamilies(s, share, cu.id);
    s.stock[Gd.FORAGE] = s.pop;
    if (!first) { first = s; pol.capital = s.id; chief = c; }
  });
  const s0 = first as Settlement | null; if (!s0) return no('There was no room for them there.');
  setRuler(pol, chief, 'first'); s0.founder = P().uid[chief]; addEv(P().uid[chief], Ev.FOUNDED, s0.id);
  sHist(s0, `The ${cu.name} appeared here under ${fullName(chief)}.`);
  if (!alivePol(S.player)) S.player = pol.id;
  S.needOwn = true; S.ownDirty = true;
  return { ok: true, msg: `${n} people appeared and made camp at ${sTok(s0)}${sites.length > 1 ? ` and ${sites.length - 1} camps nearby` : ''}. They call themselves ${cTok(pol)}.` };
}

// ---------- the powers ----------
export function godAct(id: string, tile: number, uid: number, size = 100): Result {
  const p = P(), Y = S.year;
  const [x, y] = tile >= 0 ? xy(tile) : [0, 0];
  const person = uid ? p.slot(uid) : -1;
  const needPerson = () => person < 0 ? no('Zoom right in and click on a person.') : null;
  const needTown = () => townAt(tile);
  let msg = '', town: Settlement | null = null;
  switch (id) {
    case 'spawn': return report(spawnPeople(tile, Math.max(1, Math.min(1000, size | 0))));
    case 'hero': {
      const e = needPerson(); if (e) return e; const pol = S.pols[S.setts[p.sett[person]].polity];
      p.flags[person] |= F_PRODIGY; makeNotable(person, F_PRODIGY); p.skill[person] = 1.6; p.health[person] = 1; p.traits[person] |= 256; addEv(p.uid[person], Ev.PRODIGY);
      pol.prodigy = Math.max(pol.prodigy, Y + 50); msg = `The gods touched ${pLinkSlot(person)}. They will be remembered.`; break;
    }
    case 'smite': {
      const e = needPerson(); if (e) return e; const name = pLinkSlot(person), sid = p.sett[person];
      makeNotable(person); die(person, Dc.LIGHTNING, sid); msg = `Lightning struck ${name} dead in ${sTok(S.setts[sid])}.`; break;
    }
    case 'madness': {
      const e = needPerson(); if (e) return e; const s = S.setts[p.sett[person]], pol = S.pols[s.polity];
      p.traits[person] = (p.traits[person] | T_CRUEL | T_AMBITIOUS) & ~(T_KIND | T_WISE); makeNotable(person);
      if (pol.ruler === p.uid[person]) { pol.legitimacy = Math.max(.05, pol.legitimacy - .3); s.grievance = Math.min(1, s.grievance + .25); msg = `Madness took hold of ${pLinkSlot(person)}, ruler of ${cTok(pol)}. Their people live in fear.`; }
      else { const rs = p.slot(pol.ruler); if (rs >= 0 && p.sett[rs] === s.id) { p.rival[person] = pol.ruler; p.grudge[person] = 200; } msg = `Madness took hold of ${pLinkSlot(person)} of ${sTok(s)}.`; }
      break;
    }
    case 'fertile': town = needTown(); if (!town) break; town.fertileUntil = Y + 30; sHist(town, 'The gods blessed its families with children.'); msg = `Babies are on the way all over ${sTok(town)}.`; break;
    case 'heal': {
      town = needTown(); if (!town) break; let n = 0;
      for (const i of residents(town)) { if (p.health[i] < .9) n++; p.health[i] = 1; }
      town.plagueY = -1e9; town.quarantine = -1e9; sHist(town, 'The gods healed its sick.'); msg = `The sick of ${sTok(town)} rose from their beds (${n} healed).`; break;
    }
    case 'prophet': {
      town = needTown(); if (!town) break; const pol = S.pols[town.polity]; let best = -1;
      for (const i of residents(town)) if (Y - p.born[i] >= 20 && Y - p.born[i] < 45) { best = i; if (R() < .3) break; }
      if (best < 0) return no('Nobody there is the right age to become a prophet.');
      preach(best); makeNotable(best, F_PROPHET); p.job[best] = Jb.PRIEST; addEv(p.uid[best], Ev.PROPHET); pol.faith = Y + 150; if (!town.camp) placeBuilding(town, Bd.TEMPLE, pol.era);
      msg = `A prophet, ${pLinkSlot(best)}, arose in ${sTok(town)}.`; break;
    }
    case 'inspire': {
      town = needTown(); if (!town) break; const pol = S.pols[town.polity];
      const avail: number[] = []; TECHS.forEach((t, k) => { if (t.c && !pol.techs.has(t.id) && t.r.every(r => pol.techs.has(r))) avail.push(k); });
      if (!avail.length) return no(`${cTokCap(pol)} already know everything they can.`);
      const k = pol.tgt ? Math.max(0, TECHS.findIndex(t => t.id === pol.tgt)) : pick(avail);
      const ti = avail.includes(k) ? k : pick(avail); pol.tgt = null; pol.inspire = Math.max(pol.inspire, Y + 10);
      learn(pol, ti, null); msg = `A flash of inspiration in ${sTok(town)}: ${cTok(pol)} worked out ${TECHS[ti].n.toLowerCase()}.`; break;
    }
    case 'war': {
      town = needTown(); if (!town) break; const def = S.pols[town.polity];
      let att: Polity | null = null, bd = Infinity;
      for (const o of S.pols) if (o.alive && o.id !== def.id) for (const t of o.list) { const d = (t.x - town.x) ** 2 + (t.y - town.y) ** 2; if (d < bd) { bd = d; att = o; } }
      if (!att) return no('There is nobody else on Earth for them to fight.');
      const r = getRel(att.id, def.id); r.r = -100; r.met = true; att.contacts.add(def.id); def.contacts.add(att.id); att.fury = Y + 30;
      if (!r.war) { declare(r, att, def); r.att = att.id; }
      msg = `Rage filled ${cTok(att)}. They marched on ${cTok(def)}.`; break;
    }
    case 'peace': {
      town = needTown(); if (!town) break; const pol = S.pols[town.polity]; let n = 0;
      for (const o of [...pol.wars]) { const r = getRel(pol.id, o), B = S.pols[o]; r.war = false; pol.wars.delete(o); B.wars.delete(pol.id); r.truce = Y + 40; r.r = Math.max(r.r, 25); n++; }
      if (!n) return no(`${cTokCap(pol)} aren't at war with anyone.`);
      msg = `The gods brought peace: ${cTok(pol)} laid down their arms in ${n} war${n > 1 ? 's' : ''}.`; break;
    }
    case 'exodus': {
      if (!landOk(tile) || S.biome[tile] === Bi.MOUNT || S.river[tile] || S.bT[tile]) return no('They can’t settle right there. Try open land.');
      if (nearSett(x, y, 4)) return no('Too close to another town.');
      let src: Settlement | null = null, bd = 1e9; for (const t of settsNear(x, y, 60)) if (t.pop >= 20) { const d = (t.x - x) ** 2 + (t.y - y) ** 2; if (d < bd) { bd = d; src = t; } }
      if (!src) return no('No town nearby can spare people.');
      const from = src as Settlement, pol = S.pols[from.polity], t = newSett(pol, from.culture, x, y); S.nAlive++;
      const res = residents(from).sort(() => R() - .5); const n = Math.max(6, Math.round(from.pop * .25)); let leader = -1, moved = 0;
      for (const i of res) { if (moved >= n) break; moveTo(i, t); moved++; if (leader < 0 && Y - p.born[i] >= 20) leader = i; addEv(p.uid[i], Ev.MOVED, t.id); }
      if (leader >= 0) { makeNotable(leader); addEv(p.uid[leader], Ev.EXODUS, t.id); t.founder = p.uid[leader]; sHist(t, `Founded on the gods' command by ${fullName(leader)}.`); }
      S.travellers.push({ path: lineTiles(from.tile, tile), kind: 'settlers', col: pol.col }); S.needOwn = true;
      msg = `On the gods' command, ${leader >= 0 ? pLinkSlot(leader) + ' led ' : ''}${moved} people from ${sTok(from)} to found ${sTok(t)}.`; break;
    }
    case 'harvest': town = needTown(); if (!town) break; town.blessUntil = Y + 30; sHist(town, 'The gods blessed its harvests.'); msg = `The gods blessed the harvests of ${sTok(town)}.`; break;
    case 'gold': town = needTown(); if (!town) break; town.stock[Gd.GOLD] += 40 + town.pop * .2; for (const i of residents(town)) p.wealth[i] += 30 + R() * 60; sHist(town, 'Gold rained from the sky.'); msg = `Gold rained on ${sTok(town)}.`; break;
    case 'blight': {
      town = needTown(); if (!town) break; town.blightUntil = Y + 15;
      for (const g of [Gd.GRAIN, Gd.MEAT, Gd.FISH, Gd.FORAGE]) town.stock[g] *= .15; town.reserve *= .2;
      sHist(town, 'Blight struck its fields and rot its stores.'); msg = `Blight withered the crops of ${sTok(town)}.`; break;
    }
    case 'fire': {
      town = needTown(); if (!town) break;
      if (!town.blds.some(i => S.bT[i] === Bd.HOUSE)) return no(`${sTok(town)} has no houses to burn yet.`);
      greatFire(town, S.pols[town.polity]); return { ok: true, msg: '' };
    }
    case 'plague': town = needTown(); if (!town) break; plagueHit(town, `the ${pick(PLAGUE_A)} ${pick(PLAGUE_B)}`, true); return { ok: true, msg: '' };
    // ---------- weather ----------
    case 'rain': {
      const r = 10, before = S.droughts.length;
      S.droughts = S.droughts.filter(d => (d.x - x) ** 2 + (d.y - y) ** 2 > (d.r + r) ** 2 * .6);
      const hit = settsNear(x, y, r); for (const s of hit) { s.rainUntil = Y + 10; s.soil = Math.min(1, s.soil + .25); sHist(s, 'Soaking rains came.'); }
      msg = `Rain fell${hit.length ? ' on ' + hit.slice(0, 4).map(sTok).join(', ') + (hit.length > 4 ? ` and ${hit.length - 4} more` : '') : ''}${before > S.droughts.length ? ', ending the drought' : ''}.`; break;
    }
    case 'drought': {
      S.droughts.push({ x, y, r: 14, end: Y + ri(10, 20) });
      const hit = settsNear(x, y, 14); for (const s of hit) sHist(s, 'The rains failed.');
      msg = `The rains failed${hit.length ? ' around ' + hit.slice(0, 4).map(sTok).join(', ') : ''}.`; break;
    }
    case 'flood': {
      const r = 6; let lost = 0, dead = 0;
      inArea(x, y, r, t => { const b = S.bT[t]; if (!b || !(S.radj[t] || S.coast[t] || S.elev[t] < 25)) return; if ((b === Bd.FIELD || b === Bd.PASTURE || b === Bd.HOUSE) && R() < .55) { ruinAt(t, b !== Bd.HOUSE); lost++; } });
      const hit = settsNear(x, y, r + 2);
      for (const s of hit) { const wet = S.radj[s.tile] || S.coast[s.tile] ? .05 : .015; for (const i of residents(s)) if (R() < wet) { die(i, Dc.FLOOD, s.id); dead++; } s.soil = Math.min(1.2, s.soil + .3); s.stock[Gd.GRAIN] *= .5; sHist(s, 'A great flood swept through.'); }
      msg = `A flood swept the land${hit.length ? ' around ' + hit.slice(0, 3).map(sTok).join(', ') : ''}: ${lost} fields and homes washed away, ${dead} drowned.`; break;
    }
    // ---------- land ----------
    case 'forest': {
      let n = 0;
      inArea(x, y, 4, t => { const b = S.biome[t]; if (isWater(b) || b === Bi.ICE || b === Bi.MOUNT || b === Bi.DESERT || S.bT[t]) return; const lat = Math.abs(latOf((t / W) | 0));
        const nb = lat < 18 ? Bi.JUNGLE : lat > 52 ? Bi.TAIGA : Bi.FOREST; if (b !== nb) { setTile(t, nb, S.elev[t]); n++; } });
      if (!n) return no('Nothing will grow there. Try open grass or scrub.');
      for (const s of settsNear(x, y, 8)) s.woodland = 1;
      settle(x, y, 4); msg = `A forest sprang up across ${n} stretches of land.`; break;
    }
    case 'bloom': {
      let n = 0;
      inArea(x, y, 4, t => { const b = S.biome[t]; const nb = b === Bi.DESERT ? Bi.STEPPE : b === Bi.STEPPE || b === Bi.TUNDRA || b === Bi.SAV ? Bi.GRASS : b === Bi.ICE ? Bi.TUNDRA : -1; if (nb >= 0) { setTile(t, nb, S.elev[t]); n++; } });
      if (!n) return no('That land is already green.');
      for (const s of settsNear(x, y, 6)) s.soil = Math.min(1.2, s.soil + .3);
      settle(x, y, 4); msg = `The land turned green across ${n} stretches.`; break;
    }
    case 'raise': {
      let rose = 0, mount = 0;
      inArea(x, y, 3, (t, d) => { const b = S.biome[t], k = 1 - d / 4;
        if (isWater(b)) { setTile(t, Math.abs(latOf((t / W) | 0)) > 60 ? Bi.TUNDRA : Bi.GRASS, 6 + 20 * k); rose++; }
        else { const e = Math.min(255, S.elev[t] + 70 * k); setTile(t, e > 150 ? Bi.MOUNT : b, e); if (e > 150 && b !== Bi.MOUNT) mount++; } });
      settle(x, y, 3); msg = rose ? `New land rose from the sea: ${rose} stretches of it.` : `The ground heaved upward${mount ? ` into new mountains` : ' into hills'}.`; break;
    }
    case 'sink': {
      let n = 0; inArea(x, y, 3, (t, d) => { if (!isWater(S.biome[t])) { setTile(t, d < 1.5 ? Bi.DEEP : Bi.SHAL, 0); n++; } });
      if (!n) return no('That’s already sea.');
      settle(x, y, 3); msg = `${n} stretches of land sank beneath the sea.`; break;
    }
    // ---------- disasters ----------
    case 'meteor': {
      let wrecked = 0, dead = 0;
      inArea(x, y, 3, (t, d) => { if (S.bT[t] && S.bT[t] !== Bd.RUIN) { ruinAt(t, d < 1.5); wrecked++; } });
      for (const s of settsNear(x, y, 6)) { const d = Math.hypot(s.x - x, s.y - y), q = d < 2 ? .85 : d < 4 ? .35 : .1; for (const i of residents(s)) if (R() < q) { die(i, Dc.METEOR, s.id); dead++; } sHist(s, 'A rock fell from the sky.'); }
      inArea(x, y, 1, t => { if (!isWater(S.biome[t])) setTile(t, Bi.LAKE, 0); });
      inArea(x, y, 3, (t, d) => { if (d > 1.3 && !isWater(S.biome[t]) && (S.biome[t] === Bi.FOREST || S.biome[t] === Bi.JUNGLE || S.biome[t] === Bi.TAIGA)) setTile(t, Bi.STEPPE, S.elev[t]); });
      settle(x, y, 3); msg = `A meteor struck${dead ? `, killing ${dead},` : ''} and left a crater lake${wrecked ? `. ${wrecked} buildings were flattened` : ''}.`; break;
    }
    case 'quake': {
      if (isWater(S.biome[tile])) return no('That’s water.');
      let n = 0, dead = 0;
      inArea(x, y, 7, t => { if (S.bT[t] && S.bT[t] !== Bd.CENTRE && S.bT[t] !== Bd.RUIN && S.bT[t] !== Bd.FIELD && S.bT[t] !== Bd.PASTURE && R() < .35) { ruinAt(t); n++; } });
      const hit = settsNear(x, y, 9);
      for (const t of hit) { for (const i of residents(t)) if (R() < .08) { die(i, Dc.QUAKE, t.id); dead++; } sHist(t, 'An earthquake shook the town.'); }
      msg = `An earthquake shook the land${hit.length ? ' around ' + hit.slice(0, 4).map(sTok).join(', ') : ''}, toppling ${n} buildings and killing ${dead}.`; break;
    }
    case 'volcano': {
      let n = 0, dead = 0;
      inArea(x, y, 2, (t, d) => { if (isWater(S.biome[t])) return; const e = d < .5 ? 240 : Math.min(255, S.elev[t] + 110 - d * 30); setTile(t, e > 150 ? Bi.MOUNT : S.biome[t], e); });
      inArea(x, y, 4, (t, d) => { if (S.bT[t] && S.bT[t] !== Bd.RUIN && R() < 1 - d / 5) { ruinAt(t, d < 2); n++; } });
      for (const s of settsNear(x, y, 6)) { for (const i of residents(s)) if (R() < .15) { die(i, Dc.VOLCANO, s.id); dead++; } sHist(s, 'A volcano burst out of the ground nearby.'); }
      for (const s of settsNear(x, y, 10)) s.soil = Math.min(1.3, s.soil + .35);
      settle(x, y, 3); msg = `A volcano burst out of the earth, burying ${n} buildings and killing ${dead}. Its ash will make rich soil.`; break;
    }
    default: return no('Unknown power.');
  }
  if (!msg && !town) return no('Click a town for that one.');
  return report({ ok: true, msg });
}
// god acts go in the chronicle of whoever they touched, or the people you follow
function report(r: Result) {
  if (r.ok && r.msg) { const pol = alivePol(S.player) ?? S.pols.find(p => p.alive); if (pol) log(pol, r.msg, 1); }
  return r;
}
void cTokCap;

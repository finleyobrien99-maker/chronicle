// The player's 5-a-day nudges.
import { preach } from './community';
import { W, H, Bd, Dc, Ev, Gd, Jb, isWater, Bi } from '../shared/data';
import { S, F_PRODIGY, F_PROPHET, log, sHist, sTok } from './state';
import { R, ri, pick } from './rng';
import { PLAGUE_A, PLAGUE_B } from './names';
import { addEv, die, makeNotable, pLinkSlot, fullName } from './people';
import { ruinAt, nearSett, settsNear, lineTiles, landOk, placeBuilding } from './tiles';
import { cTok, cTokCap, getRel, declare } from './polity';
import { newSett, plagueHit } from './sim';

export function godAct(id: string, tile: number, uid: number): { ok: boolean; msg: string } {
  const pol = S.pols[S.player]; if (!pol || !pol.alive) return { ok: false, msg: 'Your people are gone.' };
  if (S.gods.left <= 0) return { ok: false, msg: 'No god actions left today.' };
  const sid = tile >= 0 ? S.own[tile] : -1; const s = sid >= 0 && S.setts[sid].alive ? S.setts[sid] : null; const P = S.ppl;
  let msg = '';
  switch (id) {
    case 'harvest': if (!s || s.polity !== S.player) return { ok: false, msg: 'Pick one of your own settlements.' };
      s.blessUntil = S.year + 30; sHist(s, 'The gods blessed its harvests.'); msg = `The gods blessed the harvests of ${sTok(s)}.`; break;
    case 'gold': if (!s || s.polity !== S.player) return { ok: false, msg: 'Pick one of your own settlements.' };
      s.stock[Gd.GOLD] += 40 + s.pop * .2; for (const i of s.res) if (P.alive[i] && P.sett[i] === s.id) P.wealth[i] += 30 + R() * 60; sHist(s, 'Gold rained from the sky.'); msg = `Gold rained on ${sTok(s)}.`; break;
    case 'genius': {
      const sl = P.slot(uid); if (sl < 0 || S.setts[P.sett[sl]].polity !== S.player) return { ok: false, msg: 'Pick one of your own people (zoom right in and click someone).' };
      P.flags[sl] |= F_PRODIGY; makeNotable(sl, F_PRODIGY); P.skill[sl] = 1.6; P.health[sl] = 1; P.traits[sl] |= 256; addEv(P.uid[sl], Ev.PRODIGY);
      pol.prodigy = Math.max(pol.prodigy, S.year + 50); msg = `The gods touched ${pLinkSlot(sl)}. They will be remembered.`; break;
    }
    case 'prophet': {
      const cap = S.setts[pol.capital]; let best = -1;
      for (const i of cap.res) if (P.alive[i] && P.sett[i] === cap.id && S.year - P.born[i] >= 20 && S.year - P.born[i] < 45) { best = i; if (R() < .3) break; }
      if (best < 0) return { ok: false, msg: 'There is no one to become your prophet yet.' };
      preach(best); makeNotable(best, F_PROPHET); P.job[best] = Jb.PRIEST; addEv(P.uid[best], Ev.PROPHET); pol.faith = S.year + 150; if (!cap.camp) placeBuilding(cap, Bd.TEMPLE, pol.era);
      msg = `A prophet, ${pLinkSlot(best)}, arose among ${cTok(pol)}.`; break;
    }
    case 'exodus': {
      const x = tile % W, y = (tile / W) | 0; if (!landOk(tile) || S.biome[tile] === Bi.MOUNT || S.river[tile] || S.bT[tile]) return { ok: false, msg: 'They can’t settle right there. Try open land.' };
      if (nearSett(x, y, 5)) return { ok: false, msg: 'Too close to another settlement.' };
      let src = null as null | typeof S.setts[0], bd = 1e9; for (const t of pol.list) if (t.pop >= 20) { const d = (t.x - x) ** 2 + (t.y - y) ** 2; if (d < bd) { bd = d; src = t; } }
      if (!src) return { ok: false, msg: 'None of your settlements can spare people.' };
      const t = newSett(pol, src.culture, x, y); S.nAlive++;
      const res = src.res.filter(i => P.alive[i] && P.sett[i] === src!.id).sort(() => R() - .5); const n = Math.max(6, Math.round(src.pop * .25)); let leader = -1, moved = 0;
      for (const i of res) { if (moved >= n) break; P.sett[i] = t.id; src.pop--; t.pop++; t.res.push(i); moved++; if (leader < 0 && S.year - P.born[i] >= 20) leader = i; addEv(P.uid[i], Ev.MOVED, t.id); }
      if (leader >= 0) { makeNotable(leader); addEv(P.uid[leader], Ev.EXODUS, t.id); t.founder = P.uid[leader]; sHist(t, `Founded on the gods' command by ${fullName(leader)}.`); }
      S.travellers.push({ path: lineTiles(src.tile, tile), kind: 'settlers', col: pol.col });
      msg = `On the gods' command, ${leader >= 0 ? pLinkSlot(leader) + ' led ' : ''}${moved} people from ${sTok(src)} to found ${sTok(t)}.`; break;
    }
    case 'fury': {
      if (!s || s.polity === S.player) return { ok: false, msg: 'Pick a settlement that belongs to another people.' };
      const o = S.pols[s.polity], r = getRel(S.player, o.id); pol.fury = S.year + 30; r.r = -100; r.met = true; pol.contacts.add(o.id); o.contacts.add(S.player);
      if (!r.war) { declare(r, pol, o); r.att = S.player; } msg = `Divine fury filled the hearts of ${cTok(pol)} against ${cTok(o)}.`; break;
    }
    case 'plague': if (!s) return { ok: false, msg: 'Pick a settlement.' }; plagueHit(s, `the ${pick(PLAGUE_A)} ${pick(PLAGUE_B)}`, true); msg = ''; break;
    case 'quake': {
      if (isWater(S.biome[tile])) return { ok: false, msg: 'That’s water.' };
      const x = tile % W, y = (tile / W) | 0; let n = 0, dead = 0;
      for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H || dx * dx + dy * dy > 49) continue; const j = Y * W + X; if (S.bT[j] && S.bT[j] !== Bd.CENTRE && S.bT[j] !== Bd.RUIN && R() < .6) { ruinAt(j); n++; } }
      const hit = settsNear(x, y, 9);
      for (const t of hit) { for (const i of t.res) if (P.alive[i] && P.sett[i] === t.id && R() < .08) { die(i, Dc.QUAKE, t.id); dead++; } sHist(t, 'An earthquake shook the town.'); }
      msg = `An earthquake shook the land${hit.length ? ' around ' + hit.map(sTok).join(', ') : ''}, toppling ${n} buildings and killing ${dead}.`; break;
    }
    default: return { ok: false, msg: 'Unknown action.' };
  }
  S.gods.left--; if (msg) log(pol, msg, 1); void ri; void cTokCap;
  return { ok: true, msg };
}

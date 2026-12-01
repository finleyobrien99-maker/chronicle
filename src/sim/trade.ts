// Merchants carry goods along roads from where they're cheap to where they're dear.
import { NG, GOODS, Jb, W } from '../shared/data';
import { S, key, log, sTok, type Settlement } from './state';
import { hash, R } from './rng';
import { astar, addWear, settsNear } from './tiles';
import { getRel, cTok } from './polity';

export function makeRoute(s: Settlement, t: Settlement) {
  const k = key(s.id, t.id); S.routeSet.add(k);
  const path = astar(s.y * W + s.x, t.y * W + t.x); if (!path) return;
  S.routes.push({ a: s.id, b: t.id, path }); s.routes++; t.routes++; for (const i of path) addWear(i, 3);
  if (s.polity !== t.polity) {
    getRel(s.polity, t.polity).trade++; s.ftrade++; t.ftrade++;
    if (s.polity === S.player || t.polity === S.player) log(S.pols[s.polity], `Traders opened a road between ${sTok(s)} and ${sTok(t)} of ${cTok(S.pols[t.polity])}.`, 0);
  }
}
export function newRoutes() {
  let made = 0;
  for (const s of S.setts) {
    if (made >= 25) break; const p = S.pols[s.polity];
    if (!s.alive || s.camp || s.routes >= (p.techs.has('currency') ? 4 : 2) || R() < .5) continue;
    const rg = 14 + p.era * 3; let best: Settlement | null = null, bd = 1e9;
    for (const t of settsNear(s.x, s.y, rg)) {
      if (t === s || t.camp) continue; const d = (t.x - s.x) ** 2 + (t.y - s.y) ** 2; if (d >= bd || S.routeSet.has(key(s.id, t.id))) continue;
      if (t.polity !== s.polity && getRel(s.polity, t.polity).war) continue; bd = d; best = t;
    }
    if (best) { makeRoute(s, best); made++; }
  }
}
export function tradeYear(visual: boolean) {
  for (const r of S.routes) {
    const a = S.setts[r.a], b = S.setts[r.b]; if (!a.alive || !b.alive) { r.dead = true; continue; }
    if(S.blockades.has(a.id)||S.blockades.has(b.id)||a.siege>=0 || b.siege>=0 || a.quarantine>S.year || b.quarantine>S.year)continue;
    if (a.polity !== b.polity && getRel(a.polity, b.polity).war) continue;
    const pa = S.pols[a.polity], pb = S.pols[b.polity];
    const speed = (pa.techs.has('wheel') ? 1.5 : 1) * (pa.techs.has('railways') && pb.techs.has('railways') ? 3 : 1) * (pa.techs.has('combustion') ? 2 : 1);
    let cap = (2 + (a.jobSkill[Jb.MERCHANT] + b.jobSkill[Jb.MERCHANT]) * 4) * speed;
    const tc = .12 + r.path.length * .004 / speed; let moved = 0;
    // most profitable goods first
    const opps: [number, number, Settlement, Settlement][] = [];
    for (let g = 0; g < NG; g++) {
      if (a.price[g] * (1 + tc) < b.price[g] && a.stock[g] > .5) opps.push([g, b.price[g] / (a.price[g] * (1 + tc)), a, b]);
      else if (b.price[g] * (1 + tc) < a.price[g] && b.stock[g] > .5) opps.push([g, a.price[g] / (b.price[g] * (1 + tc)), b, a]);
    }
    opps.sort((x, y) => y[1] - x[1]);
    for (const [g, , from, to] of opps) {
      if (cap <= 0) break; const spoil = GOODS[g].food ? GOODS[g].decay * r.path.length * .01 : 0;
      const q = Math.min(from.stock[g] * .25, cap / from.price[g]); if (q <= 0) continue;
      from.stock[g] -= q; to.stock[g] += q * (1 - spoil); cap -= q * from.price[g];
      const profit = q * (to.price[g] * (1 - spoil) - from.price[g] * (1 + tc)); from.tradeProfit += profit / 2; to.tradeProfit += profit / 2; moved += q * from.price[g];
      from.demand[g] += q; to.supply[g] += q;
    }
    if(moved>1 && a.culture!==b.culture && S.year%20===0){
      const ca=S.cults[a.culture],cb=S.cults[b.culture];
      const k=Math.floor(hash(a.id,b.id,S.year)*ca.lexicon.length);
      if(hash(b.id,a.id,S.year)<.06){
        const [speaker,listener]=a.pop>b.pop?[ca,cb]:[cb,ca];
        listener.lexicon[k]=speaker.lexicon[k];
      }
    }
    const traffic = .2 + Math.min(3, moved / 25); for (const i of r.path) addWear(i, traffic);
    if (visual && moved > 2 && hash(S.year,r.a,r.b) < .15 && S.travellers.length < 300) S.travellers.push({ path: r.path, kind: 'caravan', col: [245, 232, 200] });
  }
  if (S.routes.some(r => r.dead)) {
    for (const r of S.routes) if (r.dead) { const a = S.setts[r.a], b = S.setts[r.b]; a.routes--; b.routes--; if (a.polity !== b.polity) { a.ftrade--; b.ftrade--; } }
    S.routes = S.routes.filter(r => !r.dead);
  }
}

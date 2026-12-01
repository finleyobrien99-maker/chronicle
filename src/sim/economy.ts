// The economy: every settlement has a market with stocks and prices. Workers produce goods,
// households consume them, prices move with supply and demand, and people pick the jobs
// that pay best. Buildings appear because the people working there need them.
import { findSponsor } from './institutions';
import { Gd, GOODS, NG, FOODS, Jb, NJ, JOBS, Bd, BLD_COST, R_COP, R_TIN, R_IRON, R_COAL, R_GOLD, W } from '../shared/data';
import { S, sHist, type Settlement, type Polity } from './state';
import { R, clamp } from './rng';
import { placeBuilding, buildWalls, claimR, wearLine, isCore } from './tiles';

const has = (p: Polity, t: string) => p.techs.has(t);
export function drought(s: Settlement) { for (const d of S.droughts) if ((s.x - d.x) ** 2 + (s.y - d.y) ** 2 < d.r * d.r) return .65; return 1; }
export function farmRate(T: Set<string>) {
  let f = 3.2; const add: Record<string, number> = { wheel: .35, iron: .45, feudalism: .45, engineering: .45, science: .7, steam: 1.1, industry: 3.5, combustion: 14, electricity: 7, computers: 4.6 };
  for (const k in add) if (T.has(k)) f += add[k]; return f;
}
export function initMarket(s: Settlement) { for (let g = 0; g < NG; g++) s.price[g] = GOODS[g].base; s.stock[Gd.FORAGE] = s.pop * .5; }

const SERVICE_MULT: number[] = []; SERVICE_MULT[Jb.SOLDIER] = 1.25; SERVICE_MULT[Jb.PRIEST] = 1.1; SERVICE_MULT[Jb.SCHOLAR] = 1.6; SERVICE_MULT[Jb.NOBLE] = 3; SERVICE_MULT[Jb.DOCTOR] = 2.2;

/** Which jobs a person here could take up at all. */
export function jobOpen(s: Settlement, p: Polity, j: number) {
  const d = JOBS[j]; if (j <= Jb.ELDER) return false; if (d.tech && !p.techs.has(d.tech)) return false;
  if (s.camp) return j === Jb.FORAGER || j === Jb.HUNTER || (j === Jb.FISHER && (s.st.water > 0 || s.st.river > 0)) || j === Jb.TOOLMAKER;
  const st = s.st;
  switch (j) {
    case Jb.FISHER: return st.water + st.river > 0; case Jb.QUARRIER: return st.hills > 0; case Jb.WOODCUTTER: return st.wood > 1;
    case Jb.MINER: return mineableMask(s, p) !== 0; case Jb.HERDER: return st.grass > 2; case Jb.FARMER: return st.fert > 1;
  }
  return true;
}
export function mineableMask(s: Settlement, p: Polity) {
  let m = 0; if (has(p, 'copper')) m |= R_COP | R_GOLD; if (has(p, 'bronze')) m |= R_TIN; if (has(p, 'iron')) m |= R_IRON; if (has(p, 'steam')) m |= R_COAL; return m & s.st.res;
}
const ORE_GOOD: [number, number][] = [[R_COP, Gd.COPPER], [R_TIN, Gd.TIN], [R_IRON, Gd.IRON], [R_COAL, Gd.COAL], [R_GOLD, Gd.GOLD]];

interface Recipe { tech: string | null; ins: [number, number][]; out: number; q: number }
const RECIPES: Record<number, Recipe[]> = {
  [Jb.POTTER]: [{ tech: null, ins: [[Gd.CLAY, 1]], out: Gd.POTTERY, q: 1 }],
  [Jb.WEAVER]: [{ tech: null, ins: [[Gd.FIBRE, 1]], out: Gd.CLOTH, q: .8 }],
  [Jb.TOOLMAKER]: [{ tech: 'industry', ins: [[Gd.STEEL, .15]], out: Gd.TOOLS, q: 2 }, { tech: 'iron', ins: [[Gd.IRON, .25]], out: Gd.TOOLS, q: 1.3 }, { tech: 'bronze', ins: [[Gd.BRONZE, .25]], out: Gd.TOOLS, q: 1.1 }, { tech: null, ins: [[Gd.STONE, .3], [Gd.WOOD, .2]], out: Gd.TOOLS, q: .6 }],
  [Jb.SMELTER]: [{ tech: 'industry', ins: [[Gd.IRON, 1], [Gd.COAL, 1]], out: Gd.STEEL, q: .8 }, { tech: 'bronze', ins: [[Gd.COPPER, .75], [Gd.TIN, .25]], out: Gd.BRONZE, q: 1 }],
  [Jb.SMITH]: [{ tech: 'industry', ins: [[Gd.STEEL, .3]], out: Gd.WEAPONS, q: 1.5 }, { tech: 'iron', ins: [[Gd.IRON, .6]], out: Gd.WEAPONS, q: 1.1 }, { tech: 'bronze', ins: [[Gd.BRONZE, .5]], out: Gd.WEAPONS, q: 1 }],
  [Jb.JEWELLER]: [{ tech: null, ins: [[Gd.GOLD, .3]], out: Gd.JEWELLERY, q: 1 }],
  [Jb.BRICKMAKER]: [{ tech: null, ins: [[Gd.CLAY, 1], [Gd.WOOD, .25]], out: Gd.BRICKS, q: 1.2 }],
  [Jb.FACTORY]: [{ tech: null, ins: [[Gd.STEEL, .3], [Gd.COAL, .3]], out: Gd.MACHINERY, q: .45 }],
};
const RATE: number[] = []; RATE[Jb.POTTER] = 1.5; RATE[Jb.WEAVER] = 1.5; RATE[Jb.TOOLMAKER] = 1; RATE[Jb.SMELTER] = 1.5; RATE[Jb.SMITH] = 1; RATE[Jb.JEWELLER] = .8; RATE[Jb.BRICKMAKER] = 2; RATE[Jb.FACTORY] = 1;
const CRAFT_ORDER = [Jb.SMELTER, Jb.POTTER, Jb.WEAVER, Jb.BRICKMAKER, Jb.TOOLMAKER, Jb.SMITH, Jb.JEWELLER, Jb.FACTORY];

export function economy(s: Settlement, p: Polity) {
  const T = p.techs, st = s.st, pr = s.price, stock = s.stock, prod = s.prod.fill(0), dem = s.demand.fill(0), sup0 = s.supply; for (let g = 0; g < NG; g++) sup0[g] = Math.max(0, stock[g]);
  const E = s.jobSkill, inc = s.jobInc.fill(0), marg = s.jobMarg.fill(0);
  const toolB = 1 + .3 * s.toolsRatio, bless = (s.blessUntil > S.year ? 1.6 : 1) * (s.rainUntil > S.year ? 1.25 : 1) * (s.blightUntil > S.year ? .3 : 1), dr = drought(s);
  s.soil=clamp(s.soil+.002*(1-s.soil)-.0006*Math.min(2,E[Jb.FARMER]/Math.max(1,st.fert)),.62,1);
  s.woodland=clamp(s.woodland+.003*(1-s.woodland)-.001*Math.min(2,E[Jb.WOODCUTTER]/Math.max(1,st.wood)),.35,1);
  const machB = T.has('industry') ? 1 + .5 * clamp(stock[Gd.MACHINERY] / (E[Jb.FARMER] * .05 + 1), 0, 1) : 1;
  const land = (j: number, g: number, rate: number, cap: number, extra?: [number, number]) => {
    if (cap <= 0) return; const e = E[j], out = (s.siege>=0 ? .22 : 1) * rate * cap * (1 - Math.exp(-e / cap)); prod[g] += out; stock[g] += out;
    let v = pr[g]; if (extra) { prod[extra[0]] += out * extra[1]; stock[extra[0]] += out * extra[1]; v += pr[extra[0]] * extra[1]; }
    inc[j] = e > 0 ? out * v / e : 0; marg[j] = rate * Math.exp(-e / cap) * v;
  };
  land(Jb.FORAGER, Gd.FORAGE, 3 * toolB * bless * dr, st.forage);
  land(Jb.HUNTER, Gd.MEAT, 2.8 * toolB * (T.has('herding') ? .85 : 1) * dr, st.game * .6);
  land(Jb.FISHER, Gd.FISH, (T.has('fishing') ? 3.4 : 1.8) * (T.has('sailing') ? 1.4 : 1) * (T.has('navigation') ? 1.3 : 1) * toolB, st.water * .6 + st.river * .3);
  if (T.has('agriculture') && !s.camp) land(Jb.FARMER, Gd.GRAIN, farmRate(T) * toolB * bless * dr * machB * s.soil, st.fert);
  if (T.has('herding')) land(Jb.HERDER, Gd.MEAT, 2.2 * toolB * bless * dr, st.grass * .8, [Gd.FIBRE, .5]);
  if (!s.camp) {
    land(Jb.WOODCUTTER, Gd.WOOD, 2 * toolB, st.wood*s.woodland);
    if (T.has('masonry')) land(Jb.QUARRIER, Gd.STONE, 1.6 * toolB, st.hills * .8);
    if (T.has('pottery')) land(Jb.CLAYDIGGER, Gd.CLAY, 2 * toolB, st.river * 1.2 + st.fr * .4 + 2);
    const mm = mineableMask(s, p);
    if (mm) {
      const e = E[Jb.MINER]; let tot = 0, totV = 0, best = 0; const caps: [number, number][] = [];
      for (const [bit, g] of ORE_GOOD) if (mm & bit) { let c = 0; for (const i of st.mineTiles) if (S.res[i] & bit) c++; caps.push([g, c * 2]); }
      const wsum = caps.reduce((a, [g, c]) => a + pr[g] * c, 0) || 1;
      for (const [g, c] of caps) { const share = e * pr[g] * c / wsum, out = 1.2 * toolB * c * (1 - Math.exp(-share / c)); prod[g] += out; stock[g] += out; tot += out; totV += out * pr[g]; best = Math.max(best, 1.2 * toolB * Math.exp(-share / c) * pr[g]); }
      inc[Jb.MINER] = e > 0 ? totV / e : 0; marg[Jb.MINER] = best; void tot;
    }
  }
  // crafts turn inputs into goods
  for (const j of CRAFT_ORDER) {
    if (!JOBS[j].tech || T.has(JOBS[j].tech!)) {
      const rs = RECIPES[j].filter(r => !r.tech || T.has(r.tech)); if (!rs.length) continue;
      // pick the recipe that pays best given what's in the market
      let rc = rs[0], bv = -1e9;
      for (const r of rs) { let f = 1; for (const [g, q] of r.ins) f = Math.min(f, stock[g] / (q * Math.max(E[j], 1) * RATE[j] + 1e-6)); const v = (r.q * pr[r.out] - r.ins.reduce((a, [g, q]) => a + q * pr[g], 0)) * Math.min(1, f + .05); if (v > bv) { bv = v; rc = r; } }
      const e = E[j], want = RATE[j] * toolB * e; let f = 1;
      for (const [g, q] of rc.ins) { dem[g] += want * q; f = Math.min(f, stock[g] / (want * q + 1e-6)); }
      f = clamp(f, 0, 1); for (const [g, q] of rc.ins) stock[g] -= want * q * f;
      const out = want * f * rc.q; prod[rc.out] += out; stock[rc.out] += out;
      const unitV = rc.q * pr[rc.out] - rc.ins.reduce((a, [g, q]) => a + q * pr[g], 0);
      inc[j] = e > 0 ? out / rc.q * unitV / e : 0;
      const avail = rc.ins.reduce((m, [g, q]) => Math.min(m, stock[g] / (q * RATE[j] + 1e-6)), 9); // could one more worker get inputs?
      marg[j] = Math.max(0, unitV * RATE[j] * toolB * clamp(avail, 0, 1));
    }
  }
  // ---------- consumption ----------
  const pop = Math.max(1, s.pop), need = s.adults + (s.pop - s.adults) * .5;
  s.foodNeed = need;
  let fs = 0; for (const g of FOODS) fs += Math.max(0, stock[g]);
  const eat = Math.min(fs, need); s.foodRatio = need > 0 ? eat / need : 1;
  for (const g of FOODS) { const sh = fs > 0 ? Math.max(0, stock[g]) / fs : .25; dem[g] += need * sh + need * .25 * (fs <= 0 ? 1 : 0); stock[g] -= eat * sh; }
  const basket = (g: number, q: number) => { if (q <= 0) return 1; dem[g] += q; const c = Math.min(Math.max(0, stock[g]), q); stock[g] -= c; return c / q; };
  if (!s.camp) {
    if (T.has('pottery')) basket(Gd.POTTERY, pop * .05);
    if (T.has('weaving')) basket(Gd.CLOTH, pop * .1);
    basket(Gd.WOOD, pop * (s.y < 170 || s.y > 640 ? .15 : .06)); // firewood, more in cold places
    if (T.has('currency')) basket(Gd.JEWELLERY, Math.max(0, s.wealth) * .0004);
    if (s.jobN[Jb.SOLDIER]) basket(Gd.WEAPONS, E[Jb.SOLDIER] * .12);
    if (T.has('industry')) basket(Gd.MACHINERY, E[Jb.FARMER] * .05 + E[Jb.FACTORY] * .02);
  }
  let toolUsers = 0; for (let j = Jb.FORAGER; j <= Jb.FACTORY; j++) toolUsers += E[j];
  s.toolsRatio = basket(Gd.TOOLS, toolUsers * .05);
  // ---------- services paid out of taxes ----------
  let landInc = 0, landE = 0; for (let j = Jb.FORAGER; j <= Jb.FACTORY; j++) { landInc += inc[j] * E[j]; landE += E[j]; }
  const avg = landE > 0 ? landInc / landE : 1; s.avgInc = avg;
  if (!s.camp) {
    const war = p.wars.size > 0;
    const want: number[] = []; want[Jb.SOLDIER] = pop * (war ? .07 : .025); want[Jb.PRIEST] = pop * .012 * (p.faith > S.year ? 1.5 : 1);
    want[Jb.SCHOLAR] = T.has('writing') ? pop * .006 * (1 + p.era * .3) : 0; want[Jb.NOBLE] = T.has('bronze') ? pop * .008 : 0; want[Jb.DOCTOR] = T.has('medicine') ? pop * .006 : 0;
    const funds = p.treasury > 0 ? 1 : .3;
    for (const j of [Jb.SOLDIER, Jb.PRIEST, Jb.SCHOLAR, Jb.NOBLE, Jb.DOCTOR]) {
      if (!jobOpen(s, p, j)) continue; const wage = avg * SERVICE_MULT[j] * funds;
      inc[j] = wage; marg[j] = s.jobN[j] < want[j] ? wage : wage * .2;
      p.wageBill += wage * E[j];
    }
  }
  // ---------- prices follow supply and demand ----------
  let fi = 0, fb = 0;
  for (let g = 0; g < NG; g++) {
    const sup = sup0[g] + prod[g] + 1e-3, d = dem[g] + 1e-3;
    // prices drift towards where supply and demand would settle, rather than lurching year to year
    const target = dem[g] < 1e-3 && prod[g] < 1e-3 ? GOODS[g].base : GOODS[g].base * clamp(Math.pow(d / sup, GOODS[g].food ? 1.4 : 1), .12, GOODS[g].food ? 6 : 10);
    pr[g] += (target - pr[g]) * .3;
    let dec = GOODS[g].decay; if (GOODS[g].food) { if (s.cnt[Bd.GRANARY]) dec *= .4; if (T.has('pottery')) dec *= .8; fi += pr[g]; fb += GOODS[g].base; }
    stock[g] = Math.max(0, stock[g]) * (1 - dec);
    if (GOODS[g].food && stock[g] > pop * 3) stock[g] = pop * 3;
  }
  s.foodPrice = fi / fb;
  // ---------- builders and construction ----------
  s.labour += E[Jb.BUILDER] * 2 * toolB + (s.camp || !T.has('agriculture') ? pop * .08 : pop * .01);
  const budgetIn = s.taxIn * .4; s.budget += budgetIn;
  build(s, p);
  const builderPay = Math.min(s.budget * .3, E[Jb.BUILDER] * avg * 1.1);
  inc[Jb.BUILDER] = E[Jb.BUILDER] > 0 ? builderPay / E[Jb.BUILDER] : 0; s.budget -= builderPay;
  marg[Jb.BUILDER] = s.queueLen > 0 && !s.camp && T.has('agriculture') && E[Jb.BUILDER] < 2 + s.queueLen * 1.5 + pop * .01 ? avg * 1.05 : avg * .2;
  inc[Jb.MERCHANT] = E[Jb.MERCHANT] > 0 ? s.tradeProfit / E[Jb.MERCHANT] : 0;
  marg[Jb.MERCHANT] = s.routes > 0 ? Math.max(avg * .4, s.tradeProfit / (E[Jb.MERCHANT] + 1)) : 0; s.tradeProfit = 0;
}

// ---------- what this town wants built, given who works here ----------
const HOUSEHOLDS_PER = [1, 1, 1.4, 1.8, 2.5, 2.8, 3.5, 7, 22, 28];
const pw = (a: number, b: number) => a <= 0 ? 0 : Math.ceil(Math.pow(a, b));
export function wantedBlds(s: Settlement, p: Polity) {
  const w = new Int16Array(32), N = s.jobN, e = p.era;
  w[Bd.HOUSE] = Math.max(1, pw(s.households / HOUSEHOLDS_PER[e], .82));
  if (s.camp) return w;
  w[Bd.FIELD] = pw(s.prod[Gd.GRAIN] / 4, .78);
  w[Bd.PASTURE] = pw(N[Jb.HERDER] / 3, .8);
  w[Bd.KILN] = pw((N[Jb.POTTER] + N[Jb.BRICKMAKER] + N[Jb.CLAYDIGGER] * .5) / 4, .85);
  w[Bd.LOOM] = pw(N[Jb.WEAVER] / 4, .85); w[Bd.FORGE] = pw((N[Jb.SMELTER] + N[Jb.SMITH]) / 3, .85); w[Bd.WORKSHOP] = pw((N[Jb.TOOLMAKER] + N[Jb.JEWELLER]) / 4, .85);
  w[Bd.MINE] = pw(N[Jb.MINER] / 3, .85); w[Bd.QUARRY] = pw(N[Jb.QUARRIER] / 3, .85); w[Bd.LUMBER] = pw(N[Jb.WOODCUTTER] / 4, .8);
  w[Bd.DOCK] = pw(N[Jb.FISHER] / 6, .75); w[Bd.MARKET] = pw(N[Jb.MERCHANT] / 5, .8); w[Bd.BARRACKS] = pw(N[Jb.SOLDIER] / 15, .8);
  w[Bd.TEMPLE] = pw(N[Jb.PRIEST] / 4, .8) + (p.faith > S.year && s.id === p.capital ? 1 : 0); w[Bd.LIBRARY] = pw(N[Jb.SCHOLAR] / 6, .8); w[Bd.FACTORY] = pw(N[Jb.FACTORY] / 15, .85);
  w[Bd.HOSPITAL] = pw(N[Jb.DOCTOR] / 8, .8); if (p.capital === s.id && p.techs.has('bronze') && s.pop > 150) w[Bd.PALACE] = 1;
  if (p.techs.has('agriculture') && s.pop > 60) w[Bd.WELL] = pw(s.pop / 350, .9);
  if (p.techs.has('pottery') && s.pop > 120) w[Bd.GRANARY] = pw(s.pop / 800, .5);
  if (p.techs.has('railways') && s.pop > 1500) w[Bd.STATION] = 1; if (p.techs.has('electricity') && s.pop > 4000) w[Bd.POWER] = 1; if (p.techs.has('science') && s.pop > 5000) w[Bd.UNI] = 1;
  return w;
}
const ORDER = [Bd.HOUSE, Bd.FIELD, Bd.PALACE, Bd.TEMPLE, Bd.GRANARY, Bd.WELL, Bd.PASTURE, Bd.MARKET, Bd.DOCK, Bd.KILN, Bd.LOOM, Bd.FORGE, Bd.WORKSHOP, Bd.MINE, Bd.QUARRY, Bd.LUMBER, Bd.BARRACKS, Bd.LIBRARY, Bd.FACTORY, Bd.STATION, Bd.HOSPITAL, Bd.UNI, Bd.POWER];
const FREE = new Set<number>([Bd.FIELD, Bd.PASTURE, Bd.LUMBER]);
function build(s: Settlement, p: Polity) {
  const w = wantedBlds(s, p); let q = 0, budget = 1 + Math.floor(Math.log10(s.pop + 1)) * 2;
  const ores = mineableMask(s, p);
  for (const t of ORDER) {
    while (s.cnt[t] < w[t]) {
      q++; if (budget <= 0) break;
      const [wd, stn, brk, lab] = BLD_COST[t]; const useBrick = p.techs.has('masonry') && s.stock[Gd.BRICKS] >= brk;
      if (s.labour < lab) break;
      if (!FREE.has(t) && !s.camp && (s.stock[Gd.WOOD] < wd * .5 || (stn > 0 && s.stock[Gd.STONE] + s.stock[Gd.BRICKS] < stn * .5))) { s.demand[Gd.WOOD] += wd; s.demand[Gd.STONE] += stn; if (brk) s.demand[Gd.BRICKS] += brk; break; }
      if (t === Bd.MINE) { let ok = false; for (const [bit] of ORE_GOOD) if ((ores & bit) && placeBuilding(s, t, p.era, bit)) { ok = true; break; } if (!ok) break; }
      else if (!placeBuilding(s, t, p.era)) break;
      findSponsor(s, t, s.blds[s.blds.length - 1]);
      s.labour -= lab; if (!s.camp && !FREE.has(t)) { s.stock[Gd.WOOD] = Math.max(0, s.stock[Gd.WOOD] - wd); const fromStone = Math.min(s.stock[Gd.STONE], stn); s.stock[Gd.STONE] -= fromStone; s.stock[Gd.BRICKS] = Math.max(0, s.stock[Gd.BRICKS] - (stn - fromStone) - (useBrick ? brk : 0)); s.demand[Gd.WOOD] += wd; s.demand[Gd.STONE] += stn; }
      budget--; if (p.reign) p.reign.built++; q--;
      if (t === Bd.PALACE && s.pop > 400) sHist(s, 'A palace was raised for the ruler.');
      if (t === Bd.TEMPLE && s.cnt[Bd.TEMPLE] === 1 && s.pop > 300) sHist(s, 'The first temple was built.');
    }
  }
  s.queueLen = q;
  s.labour = Math.min(s.labour, 40 + s.pop * .2);
  // too many homes for the people left: some fall into ruin
  if (s.cnt[Bd.HOUSE] > w[Bd.HOUSE] * 1.35 + 2) { const hs = s.blds.filter(i => S.bT[i] === Bd.HOUSE); if (hs.length) ruinAtExport(hs[Math.floor(R() * hs.length)]); }
  if (s.cnt[Bd.FIELD] > w[Bd.FIELD] * 1.5 + 3) { const fs = s.blds.filter(i => S.bT[i] === Bd.FIELD); if (fs.length) ruinAtExport(fs[Math.floor(R() * fs.length)]); }
  s.coreR = 1 + Math.sqrt(s.nCore) * .6;
  if (!s.walls && p.techs.has('masonry') && s.pop > 400 && (S.year - s.raided < 60 || p.wars.size > 0) && s.stock[Gd.STONE] > 30) { s.stock[Gd.STONE] -= 30; buildWalls(s, p.era); sHist(s, 'Stone walls were raised around the town.'); }
  // old buildings slowly rebuilt in the newer style
  if (s.blds.length && R() < .35) { const i = s.blds[Math.floor(R() * s.blds.length)]; if (S.bE[i] < p.era) { S.bE[i] = p.era; markDirtyExport(i); } }
  // daily footsteps keep the streets worn
  if (s.nCore > 2 && R() < .5) { const i = s.blds[Math.floor(R() * s.blds.length)]; if (isCore(S.bT[i])) wearLine(i, s.y * W + s.x, .6 + s.pop / 3000); }
  void claimR;
}
import { ruinAt as ruinAtExport, markDirty as markDirtyExport } from './tiles';

import { Bd, Dc, Ev, Gd, T_CRUEL } from '../shared/data';
import { S, log, sHist, sTok, type Settlement } from './state';
import { R, pick } from './rng';
import { die, pLink } from './people';
import { ruinAt, settsNear } from './tiles';
import { handOver } from './treaties';
import { settleBattle, type Report } from './battle';
import { moveTo } from './sim';
import type { Army } from './war';
export type SiegeEnd = 'assault' | 'starvation' | 'relief' | 'peace' | 'withdrawal';
export interface Siege {
  id: number;
  war: number;
  town: number;
  army: number;
  start: number;
  end: number | null;
  outcome: SiegeEnd | null;
  hungerDeaths: number;
  diseaseDeaths: number;
  food: number;
}
export function evacuate(town: Settlement, share: number) {
  const p = S.ppl;
  const refuge = settsNear(town.x, town.y, 65)
    .filter(
      (t) => t !== town && t.alive && t.siege < 0 && (t.culture === town.culture || t.polity === town.polity),
    )
    .sort(
      (a, b) =>
        Number(b.culture === town.culture) - Number(a.culture === town.culture) ||
        Math.hypot(a.x - town.x, a.y - town.y) - Math.hypot(b.x - town.x, b.y - town.y),
    )[0];
  if (!refuge) return 0;
  const residents = town.res.filter((i) => p.alive[i] && !p.army[i] && p.sett[i] === town.id);
  const families = new Set<number>();
  const heads = residents.filter((i) => S.year - p.born[i] >= 18);
  for (const i of heads) {
    if (families.size >= Math.max(1, Math.round(heads.length * share))) break;
    if (R() < 0.45) families.add(p.family[i]);
  }
  let count = 0;
  for (const i of residents) {
    if (
      !families.has(p.family[i]) &&
      ![p.spouse[i], p.father[i], p.mother[i]].some((uid) => {
        const j = p.slot(uid);
        return j >= 0 && families.has(p.family[j]);
      })
    )
      continue;
    moveTo(i, refuge);
    addFlight(p.uid[i], town, refuge);
    count++;
  }
  if (count) {
    S.warStats.refugees += count;
    const msg = `${count} refugees fled ${sTok(town)} for ${sTok(refuge)}.`;
    sHist(town, msg);
    sHist(refuge, msg);
    log(S.pols[town.polity], msg, 1);
  }
  return count;
}
import { addEv } from './people';
function addFlight(uid: number, from: Settlement, to: Settlement) {
  addEv(uid, Ev.WARFLIGHT, from.id, to.id);
}
export function takeTown(a: Army, t: Settlement, report?: Report) {
  const w = S.wars[S.rels.get(a.war)!.current],
    p = S.ppl,
    c = p.slot(a.commander);
  const sack = w.aim === 'raid' || (c >= 0 && !!(p.traits[c] & T_CRUEL));
  t.raided = S.year;
  if (sack) {
    const buildings = t.blds.filter((i) => S.bT[i] !== Bd.CENTRE && S.bT[i] !== Bd.WALL);
    for (let k = 0; k < 3 && buildings.length; k++) {
      const i = Math.floor(R() * buildings.length);
      ruinAt(buildings.splice(i, 1)[0]);
    }
    const cash = Math.max(0, t.budget) * 0.3;
    t.budget -= cash;
    a.loot += cash;
    for (const good of [Gd.GRAIN, Gd.MEAT]) {
      const stolen = t.stock[good] * 0.25;
      t.stock[good] -= stolen;
      a.supply += stolen;
    }
    evacuate(t, 0.08);
    sHist(t, `The town was sacked by ${pLink(a.commander)}'s army.`);
  }
  if (w.aim !== 'raid' && w.aim !== 'tribute' && (w.attacker === a.polity || t.formerOwner === a.polity)) {
    handOver(t, S.pols[a.polity]);
    S.warStats.conquests++;
    (w.attacker === a.polity ? w.a : w.b).towns++;
    log(
      S.pols[a.polity],
      `${pLink(a.commander)} took ${sTok(t)}. ${sack ? 'The town was sacked.' : 'The buildings were spared.'}`,
      2,
    );
    if (report) report.aftermath = `${sTok(t)} changed hands${sack ? ' after a sack' : ' intact'}.`;
  } else if (report)
    report.aftermath = sack
      ? 'The army took supplies and left ruins.'
      : 'The army withdrew after its victory.';
}
export function beginSiege(a: Army, t: Settlement) {
  if (t.siege >= 0) return false;
  const s: Siege = {
    id: S.sieges.length,
    war: S.rels.get(a.war)!.current,
    town: t.id,
    army: a.id,
    start: S.year,
    end: null,
    outcome: null,
    hungerDeaths: 0,
    diseaseDeaths: 0,
    food: t.foodRatio,
  };
  S.sieges.push(s);
  const ids = S.siegeIndex.get(s.war) ?? [];
  ids.push(s.id);
  S.siegeIndex.set(s.war, ids);
  S.warStats.sieges++;
  t.siege = s.id;
  a.siege = s.id;
  a.status = 'besieging';
  const msg = `${pLink(a.commander)} laid siege to ${sTok(t)}.`;
  sHist(t, msg);
  log(S.pols[a.polity], msg, 1);
  evacuate(t, 0.025);
  return true;
}
export function endSiege(a: Army, outcome: SiegeEnd) {
  const s = S.sieges[a.siege];
  if (!s || s.end !== null) return;
  s.end = S.year;
  s.outcome = outcome;
  S.setts[s.town].siege = -1;
  a.siege = -1;
  if (outcome === 'assault' || outcome === 'starvation') S.warStats.fallen++;
  else {
    S.warStats.lifted++;
    if (outcome === 'relief') S.warStats.relieved++;
  }
  const msg = `The siege of ${sTok(S.setts[s.town])} ended after ${S.year - s.start} years: ${outcome}.`;
  sHist(S.setts[s.town], msg);
  log(S.pols[a.polity], msg, 1);
}
export function siegeYear(a: Army) {
  const siege = S.sieges[a.siege],
    town = S.setts[a.goal],
    p = S.ppl,
    years = S.year - siege.start;
  siege.food = town.foodRatio;
  if (!town.alive || a.soldiers.length < 2 || a.morale < 0.09) {
    endSiege(a, 'withdrawal');
    return true;
  }
  if (years > 1 && town.foodRatio < 0.8) {
    for (const i of town.res)
      if (p.alive[i] && p.sett[i] === town.id && !p.army[i] && R() < (1 - town.foodRatio) * 0.024) {
        die(i, Dc.HUNGER);
        siege.hungerDeaths++;
      }
  }
  if (years > 1 && R() < 0.16) {
    const uid = pick(a.soldiers),
      slot = p.slot(uid);
    if (slot >= 0) {
      die(slot, Dc.FEVER, town.id);
      siege.diseaseDeaths++;
    }
    const i = pick(town.res);
    if (i !== undefined && p.alive[i] && p.sett[i] === town.id) {
      die(i, Dc.FEVER);
      siege.diseaseDeaths++;
    }
  }
  if (years < 3) return false;
  if (town.foodRatio < 0.72 && a.soldiers.length >= Math.max(2, town.adults * 0.035)) {
    takeTown(a, town);
    endSiege(a, 'starvation');
    return true;
  }
  const tech = S.pols[a.polity].techs;
  if (
    R() <
      0.1 +
        (tech.has('masonry') ? 0.08 : 0) +
        (tech.has('engineering') ? 0.1 : 0) +
        (tech.has('gunpowder') ? 0.25 : 0) ||
    years >= 10
  ) {
    const report = settleBattle(a, undefined, town, 1.4);
    if (report.winner === a.polity) {
      takeTown(a, town, report);
      endSiege(a, 'assault');
    } else endSiege(a, 'withdrawal');
    return true;
  }
  return false;
}

import { beginSiege, endSiege, siegeYear, takeTown } from './siege';
import { settleBattle, freeCaptives } from './battle';
import { isWater, Bd, B_MOVE, Dc, Ev, Gd, Jb, R_HORSE, W } from '../shared/data';
import { S, F_GENERAL, F_VETERAN, key, log, sHist, sTok, type Polity, type Settlement } from './state';
import { R, clamp } from './rng';
import { addEv, die, makeNotable, pLink, titles } from './people';
import { moveTo } from './sim';
import { astar, lvl } from './tiles';

export interface Army {
  id: number;
  polity: number;
  commander: number;
  soldiers: number[];
  home: number;
  x: number;
  y: number;
  path: number[];
  step: number;
  goal: number;
  supply: number;
  morale: number;
  strength: number;
  status: 'mustering' | 'marching' | 'besieging' | 'fighting' | 'returning' | 'disbanded';
  campaign: number;
  ships: boolean;
  relief: boolean;
  siege: number;
  opponent: number;
  foughtYear: number;
  war: number;
  raised: number;
  veterans: boolean;
  loot: number;
  equipment: number;
}

function drawFood(s: Settlement, amount: number) {
  let drawn = 0;
  for (const good of [Gd.GRAIN, Gd.MEAT]) {
    const q = Math.min(Math.max(0, s.stock[good]), amount - drawn);
    s.stock[good] -= q;
    drawn += q;
  }
  return drawn;
}
export function muster(pol: Polity, enemy: Polity) {
  const war = key(pol.id, enemy.id),
    p = S.ppl;
  const record = S.wars[S.rels.get(war)?.current ?? -1];
  if (!record) return;
  const relief = pol.list.find((t) => t.siege >= 0 && S.sieges[t.siege]?.war === record?.id);
  // A town under siege can call a second force from its neighbours while the field army is away.
  if (S.armies.some(a => a.campaign===record.id && a.polity===pol.id && a.status!=='disbanded' && (!relief || a.relief))) return;
  let home: Settlement | undefined,
    target: Settlement | undefined,
    closest = Infinity;
  for (const s of pol.list) {
    if (!s.alive || s.siege >= 0 || s.polity !== pol.id || s.adults < 4) continue;
    for (const t of relief ? [relief] : enemy.list) {
      if (!t.alive || (!relief && t.polity !== enemy.id)) continue;
      let distance = (s.x - t.x) ** 2 + (s.y - t.y) ** 2;
      if (record?.attacker === pol.id && t.id === record.target && record.aim !== 'raid') distance *= 0.25;
      if (distance < closest) {
        home = s;
        target = t;
        closest = distance;
      }
    }
  }
  if (!home || !target || closest > 120 ** 2) return;
  const naval =
    pol.techs.has('sailing') && (pol.techs.has('navigation') || (home.cnt[Bd.DOCK] > 0 && closest < 45 ** 2));
  const path =
    astar(home.tile, target.tile, 6000) ?? (naval ? astar(home.tile, target.tile, 12000, true) : null);
  if (!path || path.length < 2) return;
  const districts =
    pol.era < 2
      ? [home]
      : pol.list.filter(
          (t) =>
            t.alive && t.polity === pol.id && t.siege < 0 && Math.hypot(t.x - home!.x, t.y - home!.y) < 30,
        );
  const adults = districts.reduce((n, t) => n + t.adults, 0);
  const quota = Math.min(
    pol.era === 0 ? 28 : 80 * (pol.era + 1) ** 2,
    Math.max(
      3,
      Math.floor(
        adults *
          (pol.gov === 'empire' ? 0.18 : pol.gov === 'band' ? 0.1 : 0.14) *
          (0.6 + pol.legitimacy * 0.5) *
          (1 + Math.min(0.6, pol.wars.size * 0.12)),
      ),
    ),
  );
  const ready: number[] = [],
    levies: number[] = [];
  for (const district of districts)
    for (const i of district.res) {
      const age = S.year - p.born[i];
      if (
        !p.alive[i] ||
        p.sett[i] !== district.id ||
        p.army[i] ||
        p.uid[i] === pol.ruler ||
        age < 18 ||
        age > 55 ||
        p.health[i] < 0.45
      )
        continue;
      if (p.job[i] === Jb.SOLDIER && district.cnt[Bd.BARRACKS]) ready.push(i);
      else if (p.sex[i] === 1 || pol.era >= 6 || pol.culture % 3 === 0) levies.push(i);
    }
  const slots = [...new Set([...ready, ...levies])].slice(0, quota);
  if (slots.length < 2) return;
  const id = S.nextArmy++,
    commander = slots.reduce((best, i) =>
      p.skill[i] + p.renown[i] * 0.015 + (p.job[i] === Jb.SOLDIER ? 1 : 0) >
      p.skill[best] + p.renown[best] * 0.015 + (p.job[best] === Jb.SOLDIER ? 1 : 0)
        ? i
        : best,
    );
  const soldiers = slots.map((i) => p.uid[i]);
  for (const i of slots) {
    p.army[i] = id;
    addEv(p.uid[i], Ev.LEVIED, p.sett[i], record.id);
  }
  makeNotable(commander, F_GENERAL);
  titles.set(p.uid[commander], 'General');
  const weapons = Math.min(home.stock[Gd.WEAPONS], slots.length);
  home.stock[Gd.WEAPONS] -= weapons;
  const supply = drawFood(home, slots.length * 2.5);
  home.price[Gd.GRAIN] *= 1 + Math.min(0.12, (supply / Math.max(1, home.pop)) * 0.2);
  const a: Army = {
    id,
    polity: pol.id,
    commander: p.uid[commander],
    soldiers,
    home: home.id,
    x: home.x,
    y: home.y,
    path,
    step: 0,
    goal: target.id,
    supply,
    morale: 0.85,
    strength: slots.length,
    status: 'mustering',
    ships: !!path.some((i) => isWater(S.biome[i])),
    relief: !!relief,
    siege: -1,
    opponent: 0,
    foughtYear: -1000000,
    war,
    campaign: record.id,
    raised: S.year,
    veterans: false,
    loot: 0,
    equipment: weapons / slots.length,
  };
  S.armies.push(a);
  S.warStats.raised++;
  S.warStats.enlisted += soldiers.length;
  S.warStats.largest = Math.max(S.warStats.largest, soldiers.length);
  log(
    pol,
    `${pLink(a.commander)} mustered ${soldiers.length} people in ${sTok(home)} for a march to ${sTok(target)}.`,
    pol.id === S.player ? 1 : 0,
  );
  return a;
}
function returnHome(a: Army) {
  if (a.siege >= 0) endSiege(a, S.rels.get(a.war)?.war ? 'withdrawal' : 'peace');
  a.opponent = 0;
  const origin = S.setts[a.home],
    home =
      origin.alive && origin.polity === a.polity
        ? origin
        : S.pols[a.polity].list.find((s) => s.alive && s.polity === a.polity);
  if (!home) {
    disband(a);
    return;
  }
  const tile = Math.round(a.y) * W + Math.round(a.x);
  const path =
    home.tile === a.path[0] && a.path[a.step] === tile
      ? a.path.slice(0, a.step + 1).reverse()
      : astar(tile, home.tile, 6000, a.ships);
  if (!path?.length) {
    disband(a);
    return;
  }
  a.path = path;
  a.step = 0;
  a.home = home.id;
  a.status = 'returning';
}
export function disband(a: Army) {
  if (a.siege >= 0) endSiege(a, 'withdrawal');
  const p = S.ppl,
    home = S.setts[a.home];
  for (const uid of a.soldiers) {
    const i = p.slot(uid);
    if (i < 0 || p.army[i] !== a.id) continue;
    p.army[i] = 0;
    p.wealth[i] += a.loot / Math.max(1, a.soldiers.length);
    const birthTown = S.setts[p.sett[i]];
    if (home.alive && (!birthTown.alive || birthTown.polity !== a.polity)) moveTo(i, home);
    p.flags[i] |= F_VETERAN;
    if (a.veterans) p.renown[i] = Math.min(255, p.renown[i] + 2);
    addEv(uid, Ev.RETURNED, p.sett[i]);
  }
  if (home.alive) home.stock[Gd.GRAIN] += a.supply;
  a.supply = 0;
  a.soldiers = [];
  a.strength = 0;
  a.status = 'disbanded';
}
function feed(a: Army) {
  const p = S.ppl,
    s = S.setts[a.home],
    n = a.soldiers.length,
    tile = Math.round(a.y) * W + Math.round(a.x);
  const near = Math.hypot(a.x - s.x, a.y - s.y);
  if (s.alive && s.polity === a.polity && near <= (lvl(tile) ? 24 : 9))
    a.supply += drawFood(s, Math.max(0, n * 2.5 - a.supply));
  const t = S.setts[a.goal];
  if (t.siege < 0 && t.alive && t.polity !== a.polity && Math.hypot(t.x - a.x, t.y - a.y) < 3)
    a.supply += drawFood(t, n * 0.45);
  const foraged = Math.min(n * 0.55, S.fert[tile] * 2),
    need = n * 0.65;
  const ration = clamp((a.supply + foraged) / Math.max(1, need), 0, 1);
  a.supply = Math.max(0, a.supply - Math.max(0, need - foraged));
  a.morale = clamp(a.morale + (ration - 0.76) * 0.19, 0.03, 1);
  if (ration < 0.55) {
    a.soldiers = a.soldiers.filter((uid) => {
      const i = p.slot(uid);
      if (i < 0) return false;
      if (R() < 0.018 * (1 - ration)) {
        die(i, Dc.FEVER, t.id);
        return false;
      }
      if (R() < 0.045 * (1 - ration)) {
        p.army[i] = 0;
        addEv(uid, Ev.DESERTED, a.home);
        return false;
      }
      return true;
    });
  }
  return ration;
}
function march(a: Army, ration: number, opponents: Army[]) {
  const pol = S.pols[a.polity],
    home = S.setts[a.home];
  let distance =
    (pol.techs.has('combustion')
      ? 20
      : pol.techs.has('railways')
        ? 15
        : pol.techs.has('herding') && home.st.res & R_HORSE
          ? 8
          : 5) *
    (0.55 + 0.45 * ration);
  while (a.step + 1 < a.path.length) {
    const tile = a.path[a.step + 1],
      cost = Math.max(
        0.28,
        (a.ships && isWater(S.biome[tile]) ? 0.8 : B_MOVE[S.biome[tile]]) / (1 + lvl(tile) * 0.6),
      );
    if (distance < cost && distance < 1) break;
    distance -= cost;
    a.step++;
    a.x = tile % W;
    a.y = Math.floor(tile / W);
    if (a.status === 'marching') {
      const b = opponents.find(
        (b) =>
          b.polity !== a.polity &&
          (b.status === 'marching' || b.status === 'besieging') &&
          b.foughtYear !== S.year &&
          Math.hypot(b.x - a.x, b.y - a.y) <= (a.ships && b.ships && isWater(S.biome[tile]) ? 2.5 : 1.5),
      );
      if (b) {
        a.opponent = b.id;
        b.opponent = a.id;
        a.status = b.status = 'fighting';
        break;
      }
    }
    if (distance <= 0) break;
  }
}
export function armyYear() {
  const p = S.ppl;
  freeCaptives();
  const fronts = new Map<number, Army[]>();
  for (const a of S.armies) {
    const forces = fronts.get(a.war) ?? [];
    forces.push(a);
    fronts.set(a.war, forces);
  }
  for (const a of S.armies) {
    if (a.status === 'disbanded') continue;
    a.soldiers = a.soldiers.filter((uid) => {
      const i = p.slot(uid);
      return i >= 0 && p.army[i] === a.id;
    });
    if (!a.soldiers.length) {
      disband(a);
      continue;
    }
    if (!a.soldiers.includes(a.commander)) a.commander = a.soldiers[0];
    if (
      a.status !== 'returning' &&
      (!S.rels.get(a.war)?.war ||
        S.rels.get(a.war)?.current !== a.campaign ||
        !S.setts[a.goal].alive ||
        (a.relief ? S.setts[a.goal].siege < 0 : S.setts[a.goal].polity === a.polity))
    )
      returnHome(a);
    if (!a.soldiers.length) continue;
    const ration = feed(a);
    a.strength = a.soldiers.length * (0.5 + a.morale) * (1 + a.equipment * 0.3) * (0.65 + 0.35 * ration);
    if (a.status === 'mustering') {
      a.status = 'marching';
      continue;
    }
    if (a.foughtYear === S.year) continue;
    if (a.status === 'besieging') {
      if (siegeYear(a)) returnHome(a);
      continue;
    }
    const front = fronts.get(a.war)!;
    if (a.status === 'fighting') {
      const b = a.opponent
        ? front.find((b) => b.id === a.opponent && b.status === 'fighting' && b.opponent === a.id)
        : undefined;
      if (a.opponent && !b) {
        a.opponent = 0;
        a.status = 'marching';
        continue;
      }
      const t = b
        ? S.setts[a.goal] &&
          Math.hypot(a.x - S.setts[a.goal].x, a.y - S.setts[a.goal].y) <
            Math.hypot(a.x - S.setts[a.home].x, a.y - S.setts[a.home].y)
          ? S.setts[a.goal]
          : S.setts[a.home]
        : S.setts[a.goal];
      const report = settleBattle(a, b, t);
      a.opponent = 0;
      if (b) {
        b.opponent = 0;
        if (b.siege >= 0 && report.winner !== b.polity) endSiege(b, 'relief');
        if (report.winner === b.polity) b.status = b.siege >= 0 ? 'besieging' : 'marching';
        else returnHome(b);
      }
      if (a.siege >= 0 && report.winner !== a.polity) endSiege(a, 'relief');
      if (!b && report.winner === a.polity) takeTown(a, t, report);
      if (b && report.winner === a.polity) a.status = a.siege >= 0 ? 'besieging' : 'marching';
      else returnHome(a);
      continue;
    }
    march(a, ration, front);
    if (!a.opponent && a.step === a.path.length - 1) {
      if (a.status === 'returning') disband(a);
      else if (a.relief) returnHome(a);
      else {
        const t = S.setts[a.goal];
        if (t.walls || t.cnt[Bd.WALL]) {
          if (beginSiege(a, t)) muster(S.pols[t.polity], S.pols[a.polity]);
          else returnHome(a);
        } else a.status = 'fighting';
      }
    }
  }
  S.armies = S.armies.filter((a) => a.status !== 'disbanded');
  S.blockades.clear();
  for (const a of S.armies) {
    const town = S.setts[a.goal];
    if (
      a.ships &&
      town.polity !== a.polity &&
      a.status !== 'returning' &&
      Math.hypot(a.x - town.x, a.y - town.y) <= 6
    )
      S.blockades.add(town.id);
  }
}

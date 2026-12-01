import { isWater, Bi, Dc, Ev, Jb, T_BRAVE, T_CAUTIOUS, W } from '../shared/data';
import { S, F_VETERAN, log, sHist, sTok, type Settlement } from './state';
import { R, clamp } from './rng';
import { addEv, die, pLink, epithets } from './people';
import { nearSett } from './tiles';
import { cTok, mil } from './polity';
import type { Army } from './war';
export type Result = 'narrow victory' | 'decisive victory' | 'stalemate' | 'rout';
export interface Line {
  polity: number;
  commander: number;
  size: number;
  dead: number[];
  remembered: string[];
  wounded: number;
  captured: number[];
  power: number;
  tech: number;
}
export interface Report {
  id: number;
  war: number;
  year: number;
  tile: number;
  name: string;
  place: number;
  a: Line;
  b: Line;
  winner: number;
  result: Result;
  aftermath: string;
  hill: boolean;
}
export interface Captive {
  uid: number;
  captor: number;
  home: number;
  war: number;
  year: number;
}
interface Force {
  polity: number;
  commander: number;
  soldiers: number[];
  morale: number;
  equipment: number;
  supply: number;
}
export function battlePower(
  n: number,
  skill: number,
  equipment: number,
  tech: number,
  morale: number,
  command: number,
  terrain: number,
  ration: number,
) {
  return (
    n *
    (0.6 + skill * 0.5) *
    (0.8 + equipment * 0.6) *
    tech *
    (0.55 + morale * 0.55) *
    command *
    terrain *
    (0.72 + 0.28 * ration)
  );
}
function line(f: Force, terrain: number) {
  const p = S.ppl;
  let skill = 0;
  for (const uid of f.soldiers) {
    const i = p.slot(uid);
    if (i >= 0) skill += (p.job[i] === Jb.SOLDIER ? p.skill[i] : p.skill[i] * 0.45) * p.health[i];
  }
  const c = p.slot(f.commander),
    command =
      c < 0
        ? 1
        : 1 +
          Math.min(0.25, p.skill[c] * 0.09 + p.renown[c] * 0.001) +
          (p.traits[c] & (T_BRAVE | T_CAUTIOUS) ? 0.04 : 0);
  const tech = mil(S.pols[f.polity].techs),
    size = f.soldiers.length;
  const power = battlePower(
    size,
    skill / Math.max(1, size),
    f.equipment,
    tech,
    f.morale,
    command,
    terrain,
    clamp(f.supply / Math.max(1, size), 0, 1),
  );
  return {
    polity: f.polity,
    commander: f.commander,
    size,
    dead: [],
    remembered: [],
    wounded: 0,
    captured: [],
    tech,
    power,
  } as Line;
}
function losses(f: Force, l: Line, chance: number, enemy: number, r: Report) {
  const p = S.ppl;
  for (const uid of [...f.soldiers]) {
    const i = p.slot(uid);
    if (i < 0) continue;
    addEv(uid, Ev.BATTLE, r.place, r.id);
    p.flags[i] |= F_VETERAN;
    const roll = R();
    if (roll < chance) {
      l.dead.push(uid);
      if (l.remembered.length < 20) l.remembered.push(pLink(uid));
      die(i, Dc.BATTLE, r.place);
      if (uid === f.commander)
        log(S.pols[f.polity], `${pLink(uid)} fell while leading the army at ${r.name}.`, 1);
    } else if (roll < chance * 2.4) {
      l.wounded++;
      p.health[i] = Math.max(0.15, p.health[i] - 0.2 - R() * 0.26);
      addEv(uid, Ev.WOUNDED, r.place, r.id);
    } else if (roll < chance * 2.9 && r.winner === enemy) {
      l.captured.push(uid);
      S.captives.set(uid, { uid, captor: enemy, home: p.sett[i], war: r.war, year: S.year });
      p.army[i] = -1;
      addEv(uid, Ev.PRISONER, r.place, r.id);
    }
  }
}
export function settleBattle(a: Army, b: Army | undefined, t: Settlement, fort = 1) {
  if (b) t = nearSett(Math.round(a.x), Math.round(a.y), 100) ?? t;
  const pol = S.pols[t.polity],
    p = S.ppl;
  const guards = b
    ? []
    : t.res.filter(
        (i) =>
          p.alive[i] &&
          !p.army[i] &&
          p.sett[i] === t.id &&
          S.year - p.born[i] >= 16 &&
          S.year - p.born[i] < 60,
      );
  const guardLimit = Math.max(2, Math.min(guards.length, Math.ceil(t.adults * 0.12 + t.jobN[Jb.SOLDIER])));
  const roster = guards
    .filter((i) => p.job[i] === Jb.SOLDIER)
    .concat(guards.filter((i) => p.job[i] !== Jb.SOLDIER))
    .slice(0, guardLimit)
    .map((i) => p.uid[i]);
  const d: Force = b ?? {
    polity: t.polity,
    commander: roster.includes(pol.ruler) ? pol.ruler : (roster[0] ?? 0),
    soldiers: roster,
    morale: 0.75,
    equipment: Math.min(1, t.stock[15] / Math.max(1, roster.length)),
    supply: t.foodRatio * roster.length,
  };
  const tile = Math.round(a.y) * W + Math.round(a.x),
    hill = S.elev[tile] > 80 || S.biome[tile] === Bi.MOUNT;
  const w = S.wars[S.rels.get(a.war)!.current];
  const left = line(
      a,
      (S.river[tile] ? 0.84 : 1) *
        (S.biome[tile] === Bi.FOREST && S.pols[a.polity].techs.has('herding') ? 0.93 : 1),
    ),
    right = line(d, (hill ? 1.7 : 1) * fort);
  const ratio = (left.power * (0.9 + R() * 0.2)) / Math.max(0.01, right.power * (0.9 + R() * 0.2)),
    edge = Math.max(ratio, 1 / Math.max(0.001, ratio));
  const result: Result =
    edge < 1.1 ? 'stalemate' : edge < 1.5 ? 'narrow victory' : edge < 2.4 ? 'decisive victory' : 'rout';
  const winner = result === 'stalemate' ? -1 : ratio > 1 ? a.polity : d.polity;
  const report: Report = {
    id: S.battles.length,
    war: w.id,
    year: S.year,
    tile,
    name: isWater(S.biome[tile]) ? `the Sea Battle off ${t.name}` : `the Battle of ${t.name}`,
    place: t.id,
    a: left,
    b: right,
    winner,
    result,
    aftermath: b
      ? winner < 0
        ? 'Both forces withdrew.'
        : `${cTok(S.pols[winner])} held the field and continued its campaign.`
      : 'The defenders held their town and the attacking army withdrew.',
    hill,
  };
  const chance = (polity: number) =>
    winner === -1 ? 0.048 : winner === polity ? 0.035 : result === 'rout' ? 0.18 : 0.115;
  losses(a, left, chance(a.polity), d.polity, report);
  losses(d, right, chance(d.polity), a.polity, report);
  for (const army of b ? [a, b] : [a]) {
    army.soldiers = army.soldiers.filter((uid) => {
      const i = p.slot(uid);
      return i >= 0 && p.army[i] === army.id;
    });
    if (result === 'rout' && winner !== army.polity)
      army.soldiers = army.soldiers.filter((uid) => {
        if (R() > 0.07) return true;
        const slot = p.slot(uid);
        if (slot >= 0) {
          p.army[slot] = 0;
          addEv(uid, Ev.DESERTED, army.home);
        }
        return false;
      });
    army.veterans = true;
    army.foughtYear = S.year;
    army.morale = clamp(
      army.morale + (winner === army.polity ? 0.12 : result === 'rout' ? -0.34 : -0.16),
      0.03,
      1,
    );
    const c = p.slot(army.commander);
    if (c >= 0 && winner === army.polity) {
      p.renown[c] = Math.min(255, p.renown[c] + (result === 'decisive victory' ? 12 : 5));
      if (result === 'decisive victory' && left.size + right.size >= 30)
        epithets.set(army.commander, 'the Lionheart');
    }
    if (c >= 0 && result === 'rout' && winner !== army.polity) epithets.set(army.commander, 'the Unlucky');
  }
  for (const side of [left, right]) {
    const s = side.polity === w.attacker ? w.a : w.b;
    s.losses += side.dead.length + side.captured.length;
    if (winner === side.polity) s.wins++;
  }
  if (left.dead.length + right.dead.length >= 4 && S.year - t.memorial > 20) {
    t.memorial = S.year;
    sHist(
      t,
      `The townspeople raised a memorial to the fallen at ${report.name}, including ${left.remembered[0] ?? right.remembered[0]}.`,
    );
  }
  S.battles.push(report);
  const ids = S.battleIndex.get(w.id) ?? [];
  ids.push(report.id);
  S.battleIndex.set(w.id, ids);
  S.warStats.battles++;
  S.warStats.deaths += left.dead.length + right.dead.length;
  const text = `${report.name.replace(/^the/, 'The')} ended in ${result === 'stalemate' ? 'a stalemate' : `a ${result} for ${cTok(S.pols[winner])}`}. ${left.dead.length + right.dead.length} died.`;
  log(S.pols[a.polity], text, left.size + right.size >= 100 ? 2 : 1);
  sHist(t, text);
  return report;
}
export function freeCaptives() {
  for (const [uid, c] of S.captives) {
    const slot = S.ppl.slot(uid);
    if (slot < 0) {
      S.captives.delete(uid);
      continue;
    }
    const w = S.wars[c.war],
      loser = S.pols[c.captor === w.attacker ? w.defender : w.attacker],
      held = S.pols[c.captor];
    const ransom = S.year > c.year + 1 && loser.treasury >= 3 && R() < 0.12;
    if (w.end === null && !ransom && S.year - c.year < 12) continue;
    if (ransom) {
      loser.treasury -= 3;
      held.treasury += 3;
    }
    S.ppl.army[slot] = 0;
    S.ppl.flags[slot] |= F_VETERAN;
    addEv(uid, ransom ? Ev.RANSOMED : Ev.EXCHANGED, c.home);
    S.captives.delete(uid);
  }
}

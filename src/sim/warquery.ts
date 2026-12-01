import { W, isWater } from '../shared/data';
import { S, sTok } from './state';
import { cTok } from './polity';
import { pLink } from './people';
import { score } from './treaties';
import type { WarMap } from '../shared/war';
export function warMap(): WarMap {
  const battles: WarMap['battles'] = [];
  for (let i = S.battles.length - 1; i >= 0 && S.year - S.battles[i].year <= 6; i--) {
    const b = S.battles[i];
    battles.push({ id: b.id, tile: b.tile, year: b.year });
  }
  return {
    armies: S.armies.map((a) => ({
      id: a.id,
      polity: a.polity,
      size: a.soldiers.length,
      status: a.status,
      x: a.x,
      y: a.siege >= 0 ? a.y + Math.ceil(S.setts[a.goal].coreR) + 2 : a.y,
      goal: a.goal,
      naval: isWater(S.biome[Math.round(a.y) * W + Math.round(a.x)]),
      path: a.status==='marching' || a.status==='returning' ? a.path.slice(a.step, a.step + 24) : [],
      siege: a.siege,
    })),
    battles,
    sieges: S.armies
      .filter((a) => a.siege >= 0)
      .map((a) => ({
        id: a.siege,
        army: a.id,
        radius: Math.ceil(S.setts[a.goal].coreR) + 2,
        tile: S.setts[a.goal].tile,
      })),
  };
}
export function armyInfo(id: number) {
  const a = S.armies.find((a) => a.id === id);
  if (!a) return null;
  const w = S.wars[a.campaign];
  return {
    id,
    size: a.soldiers.length,
    polity: cTok(S.pols[a.polity]),
    commander: pLink(a.commander),
    home: sTok(S.setts[a.home]),
    goal: sTok(S.setts[a.goal]),
    supply: a.supply,
    morale: a.morale,
    status: a.status,
    reason: w.reason,
    aim: w.aim,
    people: a.soldiers.map(pLink),
  };
}
export function battleInfo(id: number) {
  const b = S.battles[id];
  if (!b) return null;
  const side = (s: typeof b.a) => ({
    ...s,
    polity: cTok(S.pols[s.polity]),
    commander: s.commander ? pLink(s.commander) : 'Local defenders',
  });
  return { ...b, a: side(b.a), b: side(b.b) };
}
export function warInfo(polity: number) {
  const wars: (import('./treaties').WarRecord & {
    att: string;
    def: string;
    balance: number;
    place: string;
    armies: { id: number; n: number; status: string }[];
    battles: { id: number; name: string }[];
    sieges: { town: string; outcome: string }[];
  })[] = [];
  for (let i = S.wars.length - 1; i >= 0; i--) {
    const w = S.wars[i];
    if (polity >= 0 && w.attacker !== polity && w.defender !== polity) continue;
    if (wars.length >= 18 && w.end !== null) continue;
    wars.push({
      ...w,
      att: cTok(S.pols[w.attacker]),
      def: cTok(S.pols[w.defender]),
      balance: score(w),
      place: S.setts[w.target] ? sTok(S.setts[w.target]) : '',
      armies:
        w.end === null
          ? S.armies
              .filter((a) => a.campaign === w.id)
              .map((a) => ({ id: a.id, n: a.soldiers.length, status: a.status }))
          : [],
      battles: (S.battleIndex.get(w.id) ?? [])
        .slice(-12)
        .reverse()
        .map((id) => ({ id, name: S.battles[id].name })),
      sieges: (S.siegeIndex.get(w.id) ?? []).slice(-8).map((id) => {
        const s = S.sieges[id];
        return { town: sTok(S.setts[s.town]), outcome: s.outcome ?? 'under siege' };
      }),
    });
  }
  return wars;
}

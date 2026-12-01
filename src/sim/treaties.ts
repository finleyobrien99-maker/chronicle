import { Ev, Gd, T_AMBITIOUS, T_CRUEL } from '../shared/data';
import { S, key, log, sHist, sTok, type Polity, type Settlement } from './state';
import { cTok, cTokCap, getRel } from './polity';
import { pLink, addEv } from './people';
import { R, pick, ri } from './rng';
import { marry, moveTo } from './sim';

export type Aim = 'raid' | 'take a town' | 'tribute' | 'annexation';
export type Terms = 'white peace' | 'tribute' | 'land' | 'hostage' | 'marriage';
export interface SideScore {
  wins: number;
  towns: number;
  losses: number;
}
export interface WarRecord {
  id: number;
  pair: number;
  attacker: number;
  defender: number;
  start: number;
  end: number | null;
  reason: string;
  aim: Aim;
  target: number;
  a: SideScore;
  b: SideScore;
  terms: Terms | null;
}
export interface Treaty {
  id: number;
  war: number;
  winner: number;
  loser: number;
  term: Terms;
  start: number;
  end: number;
  status: 'in force' | 'honoured' | 'broken';
  person: number;
  home: number;
  amount: number;
  paid: number;
}
export function explainWar(att: Polity, def: Polity) {
  const p = S.ppl,
    slot = p.slot(att.ruler),
    rel = getRel(att.id, def.id),
    cap = S.setts[att.capital],
    other = S.setts[def.capital];
  if (slot >= 0 && p.rival[slot] === def.ruler && p.grudge[slot] > 30) return 'a grudge between the rulers';
  const reasons = ['border pressure'];
  if (slot >= 0 && p.traits[slot] & (T_AMBITIOUS | T_CRUEL)) reasons.push("the ruler's ambition");
  if (rel.warsFought && S.year - rel.truce < 80) reasons.push('revenge for an old war');
  if (cap?.foodRatio < 0.93) reasons.push('hunger at home');
  if (cap?.majority && other?.majority && cap.majority !== other.majority)
    reasons.push('a dispute over belief');
  if (def.list.some((s) => s.formerOwner === att.id)) reasons.push('a claim to lost land');
  return pick(reasons);
}
export function openWar(att: Polity, def: Polity, reason: string) {
  const rel = getRel(att.id, def.id);
  if (rel.war && S.wars[rel.current]?.end === null) return S.wars[rel.current];
  for (const treaty of S.activeTreaties)
    if (key(treaty.winner, treaty.loser) === key(att.id, def.id)) breakTreaty(treaty, att);
  const aim: Aim =
    reason === 'hunger at home' || att.era === 0
      ? 'raid'
      : reason === 'a claim to lost land'
        ? 'take a town'
        : reason === 'civil war'
          ? 'annexation'
          : pick(['take a town', 'take a town', 'raid', 'tribute', 'annexation'] as const);
  const candidates = def.list.filter((s) => s.alive && s.polity === def.id);
  const home = S.setts[att.capital];
  const preferred =
    aim === 'annexation' ? S.setts[def.capital] : candidates.find((s) => s.formerOwner === att.id);
  const target =
    preferred ??
    candidates.reduce<Settlement | undefined>(
      (best, t) =>
        !best ||
        (home && Math.hypot(home.x - t.x, home.y - t.y) < Math.hypot(home.x - best.x, home.y - best.y))
          ? t
          : best,
      undefined,
    );
  const score = () => ({ wins: 0, towns: 0, losses: 0 });
  const w: WarRecord = {
    id: S.wars.length,
    pair: key(att.id, def.id),
    attacker: att.id,
    defender: def.id,
    start: S.year,
    end: null,
    reason,
    aim,
    target: target?.id ?? def.capital,
    a: score(),
    b: score(),
    terms: null,
  };
  S.wars.push(w);
  rel.current = w.id;
  rel.reason = reason;
  log(
    att,
    `${cTokCap(att)} went to war with ${cTok(def)} over ${reason}. Their aim was ${aim}${target ? ' at ' + sTok(target) : ''}.`,
    1,
  );
  return w;
}
export function score(w: WarRecord) {
  return (
    w.a.wins -
    w.b.wins +
    3 * (w.a.towns - w.b.towns) +
    (w.b.losses - w.a.losses) / Math.max(8, (w.a.losses + w.b.losses) * 0.2)
  );
}
export function handOver(s: Settlement, to: Polity) {
  const old = S.pols[s.polity];
  if (old.id === to.id) return;
  s.formerOwner = old.id;s.occupiedSince=S.year;s.grievance=Math.min(1,s.grievance+(s.culture===to.culture?.09:.28));
  s.polity = to.id;
  old.list = old.list.filter((t) => t.id !== s.id);
  if (!to.list.some((t) => t.id === s.id)) to.list.push(s);
  if (old.capital === s.id) old.capital = old.list[0]?.id ?? -1;
  S.needOwn = true;
  S.ownDirty = true;
  old.reign.lost++;
  to.reign.conq++;
  sHist(s, `Came under the rule of ${cTok(to)}.`);
}
function breakTreaty(t: Treaty, breaker: Polity) {
  if (t.status !== 'in force') return;
  t.status = 'broken';
  breaker.legitimacy = Math.max(0.05, breaker.legitimacy - 0.12);
  const rel = getRel(t.winner, t.loser);
  rel.r = Math.max(-100, rel.r - 24);
  log(breaker, `${cTokCap(breaker)} broke the ${t.term} agreement.`, 1);
}
function dynastyMembers(pol: Polity, min: number, max: number) {
  const c = S.setts[pol.capital],
    p = S.ppl;
  return (
    c?.res.filter(
      (i) =>
        p.alive[i] &&
        !p.army[i] &&
        p.sett[i] === c.id &&
        p.family[i] === pol.dynasty &&
        p.uid[i] !== pol.ruler &&
        S.year - p.born[i] >= min &&
        S.year - p.born[i] <= max,
    ) ?? []
  );
}
export function makePeace(a: Polity, b: Polity, requested?: Terms) {
  const r = getRel(a.id, b.id),
    w = S.wars[r.current];
  if (!r.war || !w || w.end !== null) return;
  const balance = score(w),
    winner = S.pols[balance >= 0 ? w.attacker : w.defender],
    loser = winner === a ? b : a;
  let term: Terms =
    requested ??
    (Math.abs(balance) < 1.2
      ? 'white peace'
      : w.aim === 'tribute'
        ? 'tribute'
        : pick(['land', 'tribute', 'hostage', 'marriage'] as const));
  const t: Treaty = {
    id: S.treaties.length,
    war: w.id,
    winner: winner.id,
    loser: loser.id,
    term,
    start: S.year,
    end: S.year + ri(5, 16),
    status: 'in force',
    person: 0,
    home: -1,
    amount: 0,
    paid: 0,
  };
  let detail = '';
  if (!winner.alive || !loser.alive) term = 'white peace';
  if (term === 'land') {
    const town = S.setts[w.target];
    if (
      town?.alive &&
      town.polity === loser.id &&
      loser.list.length > 1 &&
      (w.a.towns + w.b.towns > 0 || Math.abs(balance) >= 3)
    ) {
      handOver(town, winner);
      detail = ' ' + sTok(town) + ' changed hands.';
    } else if (town?.polity === winner.id) detail = ' ' + sTok(town) + ' stayed with the victor.';
    else term = 'tribute';
  }
  if (term === 'hostage') {
    const i = dynastyMembers(loser, 5, 16)[0],
      cap = S.setts[winner.capital];
    if (i !== undefined && cap?.alive) {
      t.person = S.ppl.uid[i];
      t.home = S.ppl.sett[i];
      moveTo(i, cap);
      addEv(t.person, Ev.MOVED, cap.id);
      detail = ' ' + pLink(t.person) + ' went to live at the other court.';
    } else term = 'tribute';
  }
  if (term === 'marriage') {
    const p = S.ppl,
      first = dynastyMembers(winner, 18, 50).filter((i) => p.spouseSl[i] < 0),
      second = dynastyMembers(loser, 18, 50).filter((i) => p.spouseSl[i] < 0);
    const i = first.find((i) => second.some((j) => p.sex[j] !== p.sex[i] && p.family[j] !== p.family[i]));
    const j =
      i !== undefined ? second.find((j) => p.sex[j] !== p.sex[i] && p.family[j] !== p.family[i]) : undefined;
    if (i !== undefined && j !== undefined) {
      marry(i, j);
      moveTo(j, S.setts[p.sett[i]]);
      detail = ' ' + pLink(p.uid[i]) + ' married ' + pLink(p.uid[j]) + '.';
    } else term = 'white peace';
  }
  if (term === 'tribute') t.amount = Math.max(1, Math.min(40, loser.pop * 0.002));
  r.war = false;
  a.wars.delete(b.id);
  b.wars.delete(a.id);
  r.truce = t.end;
  r.r = -Math.min(32, r.warsFought * 2);
  t.term = term;
  w.end = S.year;
  w.terms = term;
  S.treaties.push(t);
  S.activeTreaties.push(t);
  log(
    winner,
    `${cTokCap(winner)} and ${cTok(loser)} agreed to ${term} after ${S.year - w.start} years.${detail}`,
    1,
  );
}
export function treatyYear() {
  for (const t of S.activeTreaties) {
    if (t.status !== 'in force') continue;
    const winner = S.pols[t.winner],
      loser = S.pols[t.loser];
    if (S.year > t.end || !winner.alive || !loser.alive) {
      t.status = 'honoured';
      if (t.term === 'hostage') {
        const i = S.ppl.slot(t.person),
          home = S.setts[t.home];
        if (i >= 0 && home?.alive) {
          moveTo(i, home);
          addEv(t.person, Ev.RETURNED, home.id);
        }
      }
      continue;
    }
    if (t.term !== 'tribute' || S.year === t.start) continue;
    const cap = S.setts[loser.capital],
      to = S.setts[winner.capital];
    const coin = Math.min(t.amount, Math.max(0, loser.treasury)),
      grain = Math.min(t.amount - coin, cap?.stock[Gd.GRAIN] ?? 0);
    if (!cap || !to || coin + grain < t.amount - 0.001) {
      breakTreaty(t, loser);
      continue;
    }
    loser.treasury -= coin;
    winner.treasury += coin;
    cap.stock[Gd.GRAIN] -= grain;
    to.stock[Gd.GRAIN] += grain;
    t.paid += coin + grain;
  }
  S.activeTreaties = S.activeTreaties.filter((t) => t.status === 'in force');
}

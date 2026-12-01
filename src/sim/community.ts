import { Bd, Ev, Gd, Jb, T_PIOUS } from '../shared/data';
import { S, sHist, sTok, log, type Settlement } from './state';
import { addEv, pLink } from './people';
import { hash } from './rng';

export function preach(slot: number, parent = 0) {
  const p = S.ppl,
    s = S.setts[p.sett[slot]],
    uid = p.uid[slot];
  const id = S.beliefs.length;
  const norm = parent
    ? S.beliefs[parent].norm === 'hospitality'
      ? 'kinship'
      : 'hospitality'
    : 'hospitality';
  S.beliefs.push({ name: `${S.names[p.name[slot]]}'s teaching`, founder: uid, parent, norm, year: S.year });
  p.belief[slot] = id;
  sHist(
    s,
    `${pLink(uid)} taught that ${norm === 'hospitality' ? 'strangers should share the harvest' : 'families should provide for their kin'}.`,
  );
  if (parent) log(S.pols[s.polity], `${pLink(uid)} broke with ${S.beliefs[parent].name} in ${sTok(s)}.`, 1);
}
export function communityYear(s: Settlement) {
  const p = S.ppl,
    residents = s.res;
  if (!residents.length) return;
  // A bounded set of face-to-face contacts each year. Slots are checked before use.
  if (S.beliefs.length > 1)
    for (let k = 0; k < Math.min(12, residents.length); k++) {
      const local = (salt: number) =>
        residents[Math.floor(hash(s.id, S.year, k * 7 + salt) * residents.length)];
      const source = local(1),
        target = local(2),
        id = p.belief[source];
      if (
        !id ||
        !p.alive[source] ||
        p.sett[source] !== s.id ||
        !p.alive[target] ||
        p.sett[target] !== s.id ||
        p.belief[target] === id
      )
        continue;
      if (
        hash(p.uid[target], S.year, k) >
        (p.job[source] === Jb.PRIEST ? 0.85 : p.traits[target] & T_PIOUS ? 0.6 : 0.25)
      )
        continue;
      p.belief[target] = id;
      addEv(p.uid[target], Ev.CONVERTED, p.uid[source], id);
      if (p.job[target] === Jb.PRIEST && p.hunger[target] > 1 && hash(id, p.uid[target], S.year) < 0.025)
        preach(target, id);
    }
  if (S.beliefs.length > 1 && (S.year + s.id) % 5 === 0) {
    const votes = new Map<number, number>();
    let largest = 0;
    s.majority = 0;
    for (const i of residents)
      if (p.alive[i] && p.sett[i] === s.id) {
        const id = p.belief[i],
          n = (votes.get(id) ?? 0) + 1;
        votes.set(id, n);
        if (n > largest) {
          largest = n;
          s.majority = id;
        }
      }
  }
  const tax = S.pols[s.polity].tax;
  s.grievance = Math.max(
    0,
    Math.min(
      1,
      s.grievance * 0.94 +
        (1 - s.foodRatio) * 0.25 +
        Math.max(0, tax - 0.06) * 0.12 +
        (S.year - s.raided < 5 ? 0.018 : 0),
    ),
  );
  const old = p.slot(s.speaker);
  if (s.grievance > 0.22 && (old < 0 || p.sett[old] !== s.id)) {
    const candidates = residents.filter(
      (i) =>
        p.alive[i] && p.sett[i] === s.id && S.year - p.born[i] >= 18 && p.uid[i] !== S.pols[s.polity].ruler,
    );
    const voice = candidates.find((i) => p.hunger[i] || p.flags[i] & 64) ?? candidates[0];
    if (voice !== undefined) {
      s.speaker = p.uid[voice];
      sHist(s, `${pLink(s.speaker)} began speaking for discontented households.`);
    }
  }
  if (s.grievance < 0.1) s.speaker = 0;
  if (s.camp || !s.cnt[Bd.GRANARY]) return;
  const localAdult = (i: number) => i >= 0 && p.alive[i] && p.sett[i] === s.id && S.year - p.born[i] >= 18;
  s.council = s.council.filter((uid) => localAdult(p.slot(uid)));
  if (s.council.length < 3) {
    for (const i of residents) {
      if (localAdult(i) && !s.council.includes(p.uid[i])) s.council.push(p.uid[i]);
      if (s.council.length === 3) break;
    }
  }
  if (!s.council.length) return;
  const speaker = p.slot(s.council[0]),
    faith = S.beliefs[p.belief[speaker]];
  const cap = s.cnt[Bd.GRANARY] * 30;
  const price = Math.max(0.01, s.price[Gd.GRAIN]);
  // Council purchases from local surplus; reserves stay separate from merchant stocks.
  const buy = Math.max(
    0,
    Math.min(cap - s.reserve, s.stock[Gd.GRAIN] - s.foodNeed * 0.25, (s.budget * 0.15) / price),
  );
  s.reserve += buy;
  s.stock[Gd.GRAIN] -= buy;
  s.budget -= buy * price;
  const releaseAt = faith?.norm === 'hospitality' ? 0.98 : 0.9;
  s.relief = 0;
  if (s.foodRatio < releaseAt && s.reserve > 0) {
    s.relief = Math.min(s.reserve, (1 - s.foodRatio) * s.foodNeed);
    s.foodRatio = Math.min(1, s.foodRatio + s.relief / Math.max(1, s.foodNeed));
    s.reserve -= s.relief;
    if (S.year - s.lastRelief > 8) {
      sHist(
        s,
        `${pLink(s.council[0])} opened the granary. The council released ${s.relief.toFixed(1)} grain.`,
      );
      s.lastRelief = S.year;
    }
  }
  s.reserve *= 0.98;
}

import { Dc, Ev } from '../shared/data';
import { S, log, sHist, sTok, type Settlement } from './state';
import { R } from './rng';
import { addEv, pLink } from './people';
import { handOver } from './treaties';
import { newPolity, setRuler, cTok } from './polity';

export function warBereavement(slot: number, cause: number) {
  const p = S.ppl;
  if (cause !== Dc.BATTLE && !(p.army[slot] && (cause === Dc.FEVER || cause === Dc.WOUND))) return;
  const spouse = p.spouseSl[slot];
  if (spouse >= 0) p.marryAfter[spouse] = S.year + 3;
  const s = S.setts[p.sett[slot]],
    uid = p.uid[slot];
  if (!s) return;
  for (const child of s.res) {
    if (
      !p.alive[child] ||
      p.sett[child] !== s.id ||
      S.year - p.born[child] >= 15 ||
      (p.mother[child] !== uid && p.father[child] !== uid)
    )
      continue;
    const other = p.mother[child] === uid ? p.father[child] : p.mother[child];
    if (p.slot(other) >= 0) continue;
    const eligible = (i: number) =>
      i !== slot && p.alive[i] && p.sett[i] === s.id && !p.army[i] && S.year - p.born[i] >= 18;
    const guardian =
      s.res.find((i) => eligible(i) && p.family[i] === p.family[child]) ?? s.res.find(eligible);
    if (guardian !== undefined) {
      p.guardian[child] = p.uid[guardian];
      addEv(p.uid[child], Ev.FOSTERED, p.uid[guardian]);
    }
  }
}
export function occupationYear(s: Settlement) {
  if (s.formerOwner < 0 || s.occupiedSince === 0) return;
  const years = S.year - s.occupiedSince,
    local = S.ppl.slot(s.speaker),
    old = S.pols[s.formerOwner],
    holder = S.pols[s.polity];
  if (years > 45) {
    s.occupiedSince = 0;
    return;
  }
  if (s.culture !== holder.culture) s.grievance = Math.min(1, s.grievance + 0.022);
  if (
    years < 3 ||
    s.grievance < 0.35 ||
    local < 0 ||
    S.ppl.sett[local] !== s.id ||
    R() > Math.min(0.09, s.grievance * 0.075)
  )
    return;
  const restore = old?.alive && old.id !== holder.id;
  const liberated = restore ? old : newPolity(holder, s.culture);
  const text = `${pLink(s.speaker)} led ${sTok(s)} in revolt against ${cTok(holder)}. ${restore ? 'The town rejoined' : 'The town founded'} ${cTok(liberated)}.`;
  handOver(s, liberated);
  if (!restore) {
    liberated.capital = s.id;
    setRuler(liberated, local, 'rebel');
  }
  s.occupiedSince = 0;
  s.grievance *= 0.4;
  s.lastRevolt = S.year;
  S.warStats.revolts++;
  sHist(s, text);
  log(liberated, text, 2);
}

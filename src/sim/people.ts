// Individual people: birth, names, families, life events, death, and life stories.
import { warBereavement } from './aftermath';
import { Ev, Dc, DEATH_CAUSES, JOBS, Jb, TRAITS, traitList, TECHS, BLD_NAME } from '../shared/data';
import { S, F_NOTABLE, pTok, sTok, nameId, type Settlement, type FamousRec } from './state';
import { R, ri, pick } from './rng';
import { personName, word } from './names';

const P = () => S.ppl;

export function fullName(slot: number) { const p = P(); return `${S.names[p.name[slot]]} ${S.families[p.family[slot]] ?? ''}`.trim(); }
export const epithets = new Map<number, string>();
export function nameOfUid(uid: number): string {
  const ep = epithets.get(uid); if (ep) return `${baseName(uid)} ${ep}`; return baseName(uid);
}
function baseName(uid: number): string {
  const p = P(), sl = p.slot(uid); if (sl >= 0) return fullName(sl);
  const f = S.famous.get(uid); if (f) return `${S.names[f.name]} ${S.families[f.family] ?? ''}`.trim();
  const d = S.dead.idx.get(uid); if (d !== undefined && S.dead.uid[d] === uid) return `${S.names[S.dead.name[d]]} ${S.families[S.dead.family[d]] ?? ''}`.trim();
  return 'someone lost to history';
}
export const pLink = (uid: number) => uid > 0 ? pTok(uid, nameOfUid(uid)) : 'unknown';
export const pLinkSlot = (slot: number) => pTok(P().uid[slot], nameOfUid(P().uid[slot]));

export function addEv(uid: number, type: number, a = 0, b = 0) {
  const e = S.ev, k = e.head; e.uid[k] = uid; e.year[k] = S.year; e.type[k] = type; e.a[k] = a; e.b[k] = b;
  const sl = P().slot(uid); e.prev[k] = sl >= 0 ? P().lastEv[sl] : -1; if (sl >= 0) P().lastEv[sl] = k;
  e.head = (k + 1) % e.cap; if (e.size < e.cap) e.size++;
  const nl = S.notableEv.get(uid); if (nl) nl.push([S.year, type, a, b]);
}
/** Mark someone as notable: their life story is then kept forever. */
export function makeNotable(slot: number, flag = 0) {
  const p = P(); p.flags[slot] |= F_NOTABLE | flag; const uid = p.uid[slot];
  if (S.notableEv.has(uid)) return;
  S.notableEv.set(uid, chain(uid, p.lastEv[slot]));
}

/** Walk one person's events back through the ring buffer (stops where history was overwritten). */
function chain(uid: number, k: number) {
  const e = S.ev, out: [number, number, number, number][] = []; let y = 1e9, g = 0;
  while (k >= 0 && g++ < 400 && e.uid[k] === uid && e.year[k] <= y) { out.push([e.year[k], e.type[k], e.a[k], e.b[k]]); y = e.year[k]; k = e.prev[k]; }
  return out.reverse();
}
export function cultureName(c: number, female: boolean) {
  const cu = S.cults[c]; const pool = female ? cu.female : cu.male;
  if (pool.length >= 40 && R() < .8) return pick(pool);
  const id = nameId(personName(cu.lang, female)); if (pool.length < 140) pool.push(id); return id;
}
export function newFamily(c: number) { S.families.push(word(S.cults[c].lang, R() < .5 ? 2 : 1, R() < .7)); return S.families.length - 1; }

export function spawn(s: Settlement, age: number, sex: number, family: number, father = 0, mother = 0) {
  const p = P(), i = p.alloc(), uid = p.nextUid++;
  p.army[i]=0;p.guardian[i]=0;p.marryAfter[i]=-1000000;
  p.immunity[i]=0;
  const caregiver=p.slot(mother || father);
  p.belief[i]=caregiver>=0 ? p.belief[caregiver] : 0;
  p.mentor[i]=0; p.trust[i]=0;
  p.lastHunger[i] = -1000000; p.friend[i] = 0; p.rival[i] = 0; p.grudge[i] = 0; p.patron[i] = 0; p.clients[i] = 0; p.debt[i] = 0; p.creditor[i] = 0; p.renown[i] = 0;
  p.uid[i] = uid; p.uidSlot.set(uid, i); p.sex[i] = sex; p.born[i] = S.year - age; p.sett[i] = s.id; p.father[i] = father; p.mother[i] = mother; p.spouse[i] = 0; p.spouseSl[i] = -1;
  p.job[i] = age < 15 ? Jb.CHILD : age >= 60 ? Jb.ELDER : (s.camp ? (R() < .5 ? Jb.FORAGER : Jb.HUNTER) : Jb.FARMER);
  p.skill[i] = age < 15 ? 0 : .5 + R() * .4; p.wealth[i] = 0; p.health[i] = .9; p.hunger[i] = 0; p.culture[i] = s.culture; p.family[i] = family;
  p.name[i] = cultureName(s.culture, sex === 0); p.flags[i] = 0; p.jobYears[i] = 0; p.income[i] = 0; p.lastEv[i] = -1;
  let t = 0; for (let k = 0; k < 2; k++) if (R() < .45) t |= 1 << ri(0, TRAITS.length - 1); p.traits[i] = t;
  addEv(uid, Ev.BORN, s.id, mother);
  S.born++;
  return i;
}
export function birth(mother: number, father: number) {
  const p = P(), s = S.setts[p.sett[mother]]; const sex = R() < .5 ? 0 : 1;
  const fam = father >= 0 ? p.family[father] : p.family[mother];
  const i = spawn(s, 0, sex, fam, father >= 0 ? p.uid[father] : 0, p.uid[mother]);
  // sometimes named after a grandparent
  if (R() < .18) { const gp = sex ? (father >= 0 ? p.father[father] : 0) : p.mother[mother]; const gs = p.slot(gp); if (gs >= 0) p.name[i] = p.name[gs]; else { const d = S.dead.idx.get(gp); if (d !== undefined && S.dead.uid[d] === gp) p.name[i] = S.dead.name[d]; } }
  if (father >= 0 && (p.traits[father] & 1) && R() < .3) p.traits[i] |= 1;
  addEv(p.uid[mother], Ev.CHILD, p.uid[i]); if (father >= 0) addEv(p.uid[father], Ev.CHILD, p.uid[i]);
  return i;
}

export function die(slot: number, cause: number, place = -1) {
  const p = P(), d = S.dead, uid = p.uid[slot];
  warBereavement(slot,cause);
  if(p.army[slot]){const unit=S.armies.find(a=>a.id===p.army[slot]);if(unit)unit.soldiers=unit.soldiers.filter(member=>member!==uid);p.army[slot]=0;}
  addEv(uid, Ev.DIED, cause, place >= 0 ? place : p.sett[slot]);
  // friends mourn, patrons lose a client, rivals are left with nothing to hate
  const fs = p.slot(p.friend[slot]); if (fs >= 0 && p.friend[fs] === uid) { addEv(p.uid[fs], Ev.MOURNED, uid); p.friend[fs] = 0; p.health[fs] = Math.max(.2, p.health[fs] - .05); }
  const ps = p.slot(p.patron[slot]); if (ps >= 0 && p.clients[ps]) p.clients[ps]--;
  const rs = p.slot(p.rival[slot]); if (rs >= 0 && p.rival[rs] === uid) { p.rival[rs] = 0; p.grudge[rs] = 0; }
  // spouse becomes widowed
  const sp = p.spouseSl[slot]; if (sp >= 0) { addEv(p.uid[sp], Ev.WIDOWED, uid); p.spouseSl[sp] = -1; }
  if (sp >= 0 && p.wealth[slot] > 0) {
    const estate = p.wealth[slot];
    p.wealth[sp] += estate;
    p.wealth[slot] = 0;
    if (estate >= 1) addEv(p.uid[sp], Ev.INHERITED, uid, Math.round(estate));
  }
  if (p.flags[slot] & F_NOTABLE) {
    const f: FamousRec = { uid, name: p.name[slot], family: p.family[slot], sex: p.sex[slot], born: p.born[slot], died: S.year, cause, father: p.father[slot], mother: p.mother[slot], spouse: p.spouse[slot], job: p.job[slot], sett: p.sett[slot], culture: p.culture[slot], traits: p.traits[slot], flags: p.flags[slot], title: titles.get(uid) ?? '' };
    S.famous.set(uid, f);
  }
  const k = d.head; const old = d.uid[k]; if (old && d.idx.get(old) === k) d.idx.delete(old);
  d.uid[k] = uid; d.born[k] = p.born[slot]; d.died[k] = S.year; d.sex[k] = p.sex[slot]; d.father[k] = p.father[slot]; d.mother[k] = p.mother[slot]; d.spouse[k] = p.spouse[slot];
  d.name[k] = p.name[slot]; d.family[k] = p.family[slot]; d.job[k] = p.job[slot]; d.sett[k] = p.sett[slot]; d.cause[k] = cause; d.culture[k] = p.culture[slot]; d.traits[k] = p.traits[slot]; d.flags[k] = p.flags[slot];
  d.lastEv[k] = p.lastEv[slot]; d.idx.set(uid, k); d.head = (k + 1) % d.cap;
  const s = S.setts[p.sett[slot]]; if (s) s.pop--;
  const wasNotable = p.flags[slot] & F_NOTABLE; p.release(slot); S.died++;
  if (wasNotable) onDeath(uid, slot);
}
// hooks other modules register (polity succession etc.)
let deathHook: (uid: number) => void = () => {};
export function setDeathHook(f: (uid: number) => void) { deathHook = f; }
function onDeath(uid: number, _slot: number) { deathHook(uid); }
export const titles = new Map<number, string>();

export function mortality(age: number, med: number) {
  let m = age < 1 ? .15 : age < 5 ? .03 : age < 15 ? .006 : age < 40 ? .01 : age < 55 ? .018 : age < 65 ? .04 : age < 75 ? .08 : age < 85 ? .16 : .32;
  if (age < 40) m *= med; else m *= .5 + med * .5;
  return m;
}
export function deathCause(age: number, hungry: boolean, camp: boolean) {
  if (hungry && R() < .6) return Dc.HUNGER;
  if (age < 5) return Dc.CHILD;
  if (age > 62) return pick([Dc.OLD, Dc.OLD, Dc.SLEEP, Dc.HEART, Dc.WINTER]);
  return pick(camp ? [Dc.FEVER, Dc.HUNT, Dc.HUNT, Dc.FALL, Dc.WINTER, Dc.WOUND] : [Dc.FEVER, Dc.FEVER, Dc.FALL, Dc.WINTER, Dc.WOUND, Dc.HEART]);
}

/** Records for anyone, alive or dead, in one shape. */
export function personRec(uid: number) {
  const p = P(), sl = p.slot(uid);
  if (sl >= 0) return { uid, alive: true, name: p.name[sl], family: p.family[sl], sex: p.sex[sl], born: p.born[sl], died: 0, cause: -1, father: p.father[sl], mother: p.mother[sl], spouse: p.spouse[sl], job: p.job[sl], sett: p.sett[sl], culture: p.culture[sl], traits: p.traits[sl], flags: p.flags[sl], slot: sl };
  const f = S.famous.get(uid); if (f) return { ...f, alive: false, slot: -1 };
  const d = S.dead, k = d.idx.get(uid); if (k !== undefined && d.uid[k] === uid) return { uid, alive: false, name: d.name[k], family: d.family[k], sex: d.sex[k], born: d.born[k], died: d.died[k], cause: d.cause[k], father: d.father[k], mother: d.mother[k], spouse: d.spouse[k], job: d.job[k], sett: d.sett[k], culture: d.culture[k], traits: d.traits[k], flags: d.flags[k], slot: -1 };
  return null;
}
function childrenOf(uid: number) {
  const out: number[] = []; const p = P(), d = S.dead;
  for (let i = 0; i < p.hi; i++) if (p.alive[i] && (p.father[i] === uid || p.mother[i] === uid)) out.push(p.uid[i]);
  for (let k = 0; k < d.cap; k++) if (d.uid[k] && (d.father[k] === uid || d.mother[k] === uid) && d.idx.get(d.uid[k]) === k) out.push(d.uid[k]);
  for (const f of S.famous.values()) if ((f.father === uid || f.mother === uid) && !out.includes(f.uid)) out.push(f.uid);
  return out;
}
const yr = (y: number) => y < 0 ? `${(-y).toLocaleString('en-GB')} BCE` : `${y || 1} CE`;
const sLink = (id: number) => S.setts[id] ? sTok(S.setts[id]) : 'a lost place';
function evText(t: number, a: number, b: number, sex: number): string {
  const they = sex ? 'He' : 'She';
  switch (t) {
    case Ev.BORN: return `Born in ${sLink(a)}${b ? ` to ${pLink(b)}` : ''}.`;
    case Ev.MARRIED: return `Married ${pLink(a)}.`;
    case Ev.CHILD: return `Had a child, ${pLink(a)}.`;
    case Ev.JOB: return `Became ${/^[aeiou]/i.test(JOBS[a].name) ? 'an' : 'a'} ${JOBS[a].name.toLowerCase()}.`;
    case Ev.CONVERTED: return `Took up ${S.beliefs[b].name} after hearing ${pLink(a)}.`;
    case Ev.APPRENTICE: return `Learned the ${JOBS[b].name.toLowerCase()} trade from ${pLink(a)}.`;
    case Ev.MOVED: return `Moved to ${sLink(a)}${['', ' seeking reliable food after going hungry', ' seeking better earnings', ' to live near a parent', ' to settle with a spouse'][b] ?? ''}.`;
    case Ev.FRIEND: return `Became close friends with ${pLink(a)}.`;
    case Ev.RIVAL: return `Fell out with ${pLink(a)}${b === 1 ? ', a rival in the same trade' : b === 2 ? ' over who should lead' : b === 3 ? ' in a bitter quarrel' : ''}.`;
    case Ev.PATRON: return `Found a patron in ${pLink(a)}.`;
    case Ev.CLIENT: return `Took ${pLink(a)} under their wing.`;
    case Ev.MOURNED: return `Mourned their friend ${pLink(a)}.`;
    case Ev.KILLED: return `Killed their rival ${pLink(a)}.`;
    case Ev.FLED: return `Fled the danger in ${sLink(a)} for ${sLink(b)}.`;
    case Ev.RECONCILED: return `Made peace with their old rival ${pLink(a)}.`;
    case Ev.USURPED: return `Seized power from the rightful heir, ${pLink(a)}.`;
    case Ev.GUILDMASTER: return `Became master of the ${S.guilds[a]?.name ?? 'guild'}.`;
    case Ev.BORROWED: return `Borrowed money from ${pLink(a)} to get by.`;
    case Ev.REPAID: return `Paid off their debt to ${pLink(a)}.`;
    case Ev.DEFAULTED: return `Could not repay ${pLink(a)} and lost everything they had.`;
    case Ev.FUNDED: return `Paid for a new ${(BLD_ONE_[a] ?? 'building').toLowerCase()} in ${sLink(b)}.`;
    case Ev.FIRE: return `Lost their home in the great fire of ${sLink(a)}.`;
    case Ev.INHERITED: return `Inherited savings worth about ${b} from ${pLink(a)}.`;
    case Ev.FOUNDED: return `Led settlers to found ${sLink(a)}.`;
    case Ev.RULER: return `Became ${b ? 'ruler' : 'leader'} of ${polLink(a)}.`;
    case Ev.INVENTED: return `Discovered ${TECHS[a].n.toLowerCase()}.`;
    case Ev.FOSTERED: return `Was taken in by ${pLink(a)} after losing both parents.`;
    case Ev.WARFLIGHT: return `Fled the fighting in ${sLink(a)} and settled in ${sLink(b)}.`;
    case Ev.PRISONER: return `Was taken captive at ${sLink(a)}.`;
    case Ev.RANSOMED: return `Was ransomed and returned to ${sLink(a)}.`;
    case Ev.EXCHANGED: return `Was released and returned to ${sLink(a)}.`;
    case Ev.LEVIED: { const w=S.wars[b]; return w ? `Left ${sLink(a)} to serve in the war between ${polLink(w.attacker)} and ${polLink(w.defender)} over ${w.reason}.` : `Left ${sLink(a)} to serve in the army.`; }
    case Ev.RETURNED: return `Returned from service to ${sLink(a)}.`;
    case Ev.DESERTED: return `Left the hungry army and returned to ${sLink(a)}.`;
    case Ev.BATTLE: return `Fought in ${S.battles[b]?.name ?? 'a battle'} near ${sLink(a)}.`;
    case Ev.WOUNDED: return `Was wounded in battle.`;
    case Ev.DIED: return `Died ${DEATH_CAUSES[a]}${b >= 0 && S.setts[b] ? ` in ${sLink(b)}` : ''}.`;
    case Ev.MASTER: return `Became a master ${JOBS[a].name.toLowerCase()}.`;
    case Ev.RICH: return `${they} grew rich.`;
    case Ev.WIDOWED: return `Lost their spouse, ${pLink(a)}.`;
    case Ev.PRODIGY: return `Was touched by the gods.`;
    case Ev.EXODUS: return `Answered the gods' call and led an exodus to found ${sLink(a)}.`;
    case Ev.PROPHET: return `Began to preach with the voice of the gods.`;
    case Ev.HEIR: return `Was named heir of ${polLink(a)}.`;
    case Ev.DEPOSED: return `Was overthrown by ${b ? 'rebels' : 'revolution'}.`;
    case Ev.CAPTURED: return `Saw ${sLink(a)} fall to ${polLink(b)}.`;
    case Ev.SURVIVED_PLAGUE: return `Survived the plague in ${sLink(a)}.`;
    case Ev.FAMINE: return `Lived through famine in ${sLink(a)}.`;
    case 99: return `Built a ${BLD_NAME[a]?.toLowerCase()}.`;
  }
  return '';
}
let polLink: (id: number) => string = () => '';
export function setPolLink(f: (id: number) => string) { polLink = f; }

const BLD_ONE_ = ['', 'Town centre', 'Home', 'Field', 'Pasture', 'Granary', 'Temple', 'Workshop', 'Mine', 'Market', 'Harbour', 'Barracks', 'Library', 'Palace', 'Factory', 'Railway station', 'Power station', 'Hospital', 'University', 'Ruin', 'Wall', 'Kiln', 'Weaving shed', 'Forge', 'Quarry', 'Lumber camp', 'Well', 'Guildhall'];
let bondsOf: (sl: number) => any = () => null, needsOf: (sl: number) => any = () => null;
export function setBondQueries(b: (sl: number) => any, n: (sl: number) => any) { bondsOf = b; needsOf = n; }
export function lifeStory(uid: number) {
  const rec = personRec(uid); if (!rec) return null;
  let evs: [number, number, number, number][] | undefined = S.notableEv.get(uid);
  if (!evs) { const sl0 = P().slot(uid); const di = S.dead.idx.get(uid); evs = chain(uid, sl0 >= 0 ? P().lastEv[sl0] : di !== undefined && S.dead.uid[di] === uid ? S.dead.lastEv[di] : -1); }
  const kids = childrenOf(uid);
  const sib: number[] = []; if (rec.mother) for (const c of childrenOf(rec.mother)) if (c !== uid) sib.push(c);
  const gp: number[] = []; for (const par of [rec.father, rec.mother]) { const pr = par ? personRec(par) : null; if (pr) { if (pr.father) gp.push(pr.father); if (pr.mother) gp.push(pr.mother); } }
  const p = P(); const sl = rec.slot;
  return {
    uid, name: nameOfUid(uid), first: S.names[rec.name], family: S.families[rec.family] ?? '', sex: rec.sex, born: rec.born, died: rec.died, alive: rec.alive,
    age: (rec.alive ? S.year : rec.died) - rec.born, cause: rec.cause >= 0 ? DEATH_CAUSES[rec.cause] : '', job: JOBS[rec.job].name, jobId: rec.job,
    skill: sl >= 0 ? p.skill[sl] : 0, wealth: sl >= 0 ? p.wealth[sl] : 0, health: sl >= 0 ? p.health[sl] : 0, income: sl >= 0 ? p.income[sl] : 0, hunger: sl >= 0 ? p.hunger[sl] : 0,
    belief: sl>=0 ? S.beliefs[p.belief[sl]] : null,
    guardian:sl>=0 && p.guardian[sl]?pLink(p.guardian[sl]):'',
    mentor: sl >= 0 && p.mentor[sl] ? pLink(p.mentor[sl]) : '', trust: sl >= 0 ? p.trust[sl] : 0,
    bonds: sl >= 0 ? bondsOf(sl) : null, needs: sl >= 0 ? needsOf(sl) : null,
    lastHunger: sl >= 0 && p.lastHunger[sl] > -1000000 ? p.lastHunger[sl] : null,
    traits: traitList(rec.traits), notable: !!(rec.flags & F_NOTABLE), flags: rec.flags, title: titles.get(uid) ?? '',
    sett: S.setts[rec.sett] ? sTok(S.setts[rec.sett]) : '', settId: rec.sett, polity: S.setts[rec.sett] ? polLink(S.setts[rec.sett].polity) : '', culture: S.cults[rec.culture]?.name ?? '',
    father: rec.father ? pLink(rec.father) : '', mother: rec.mother ? pLink(rec.mother) : '', spouse: rec.spouse ? pLink(rec.spouse) : '',
    spouseAlive: rec.spouse ? p.slot(rec.spouse) >= 0 : false,
    children: kids.map(pLink), siblings: sib.slice(0, 16).map(pLink), grandparents: gp.map(pLink),
    service: evs.filter(([,t]) => [Ev.LEVIED,Ev.BATTLE,Ev.WOUNDED,Ev.PRISONER,Ev.RANSOMED,Ev.EXCHANGED,Ev.DESERTED,Ev.RETURNED].includes(t)).map(([y,t,a,b]) => ({year:yr(y),text:evText(t,a,b,rec.sex),report:[Ev.BATTLE,Ev.WOUNDED,Ev.PRISONER].includes(t)?b:-1})),
    story: evs.map(([y, t, a, b]) => [yr(y), evText(t, a, b, rec.sex)] as [string, string]).filter(e => e[1]),
  };
}

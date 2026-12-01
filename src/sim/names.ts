// Languages: each culture gets its own sound-set, so names from one people sound alike,
// and daughter cultures drift away from their parents.
import { R, ri, pick } from './rng';

const CONS = 'ptkbdgmnlrszvfhjwy'.split('');
const CLUST = ['th', 'sh', 'ch', 'kh', 'gr', 'br', 'tr', 'dr', 'st', 'sk', 'nd', 'rn', 'ld', 'mb'];
const VOW = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'o', 'ai', 'ou', 'ae', 'y', 'ia', 'u', 'ei', 'aa'];
const ENDS = ['', '', 'n', 'r', 's', 'th', 'k', 'l', 'm', 'sh', 'x', 'd', 'a', 'os', 'un', 'ar', 'en', 'is', 'ok', 'ia'];

export interface Lang { c: string[]; v: string[]; e: string[]; fe: string[]; me: string[] }
export function newLang(): Lang {
  const pickN = (a: string[], n: number) => { const c = a.slice(), o: string[] = []; while (o.length < n && c.length) o.push(c.splice(Math.floor(R() * c.length), 1)[0]); return o; };
  const c = pickN(CONS, ri(5, 9)); if (R() < .6) c.push(...pickN(CLUST, ri(1, 3)));
  return { c, v: pickN(VOW, ri(3, 5)), e: pickN(ENDS, 4), fe: pickN(['a', 'ia', 'e', 'is', 'ys', 'ah', 'ine', 'ea'], 2), me: pickN(['os', 'ar', 'us', 'an', 'ek', 'or', 'im', 'ad'], 2) };
}
export function mutateLang(L: Lang): Lang {
  const n: Lang = { c: L.c.slice(), v: L.v.slice(), e: L.e.slice(), fe: L.fe.slice(), me: L.me.slice() };
  n.c[Math.floor(R() * n.c.length)] = pick(CONS); n.v[Math.floor(R() * n.v.length)] = pick(VOW); n.e[0] = pick(ENDS);
  if (R() < .5) n.fe[0] = pick(['a', 'ia', 'e', 'is', 'ys', 'ah', 'ine', 'ea']); if (R() < .5) n.me[0] = pick(['os', 'ar', 'us', 'an', 'ek', 'or', 'im', 'ad']);
  return n;
}
const cap = (w: string) => w[0].toUpperCase() + w.slice(1);
function clean(w: string, max: number) { w = w.replace(/(.)\1\1+/g, '$1$1'); if (w.length > max) w = w.slice(0, max); return w; }
export function word(L: Lang, n: number, end = true) {
  let w = ''; for (let i = 0; i < n; i++) w += pick(L.c) + pick(L.v) + (R() < .2 ? pick(L.c) : '');
  if (end) w += pick(L.e); return cap(clean(w, 11));
}
export const meanings=['water','grain','home','kin','road','earth'];
export function intelligibility(a:string[],b:string[]){
  return a.reduce((count,word,i)=>count+Number(word===b[i]),0)/Math.max(1,a.length);
}
export function personName(L: Lang, female: boolean) {
  let w = ''; const n = R() < .55 ? 1 : 2; for (let i = 0; i < n; i++) w += pick(L.c) + pick(L.v);
  w += R() < .6 ? pick(female ? L.fe : L.me) : (R() < .5 ? pick(L.c) : '');
  return cap(clean(w, 9));
}
export const PLAGUE_A = ['Grey', 'Red', 'Black', 'Sweating', 'Weeping', 'Pale', 'Spotted', 'Shaking', 'Bloody', 'Yellow'];
export const PLAGUE_B = ['Death', 'Fever', 'Cough', 'Pox', 'Flux', 'Sickness', 'Rot', 'Chill'];

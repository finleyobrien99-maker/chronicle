// All mutable simulation state lives here, in one place, inside the Web Worker.
import { N, NG, NJ, NB } from '../shared/data';
import type { Lang } from './names';

// ---------- people: structure-of-arrays so 100k+ individuals stay fast ----------
export class People {
  cap = 0; hi = 0; count = 0; nextUid = 1;
  free: number[] = [];
  uidSlot = new Map<number, number>();
  guardian!:Int32Array;marryAfter!:Int32Array;
  army!:Int32Array;
  immunity!:Int32Array;
  belief!: Uint32Array;
  mentor!: Int32Array;
  trust!: Uint8Array;
  lastHunger!: Int32Array;
  // relationships: one close friend, one rival (with a grudge), one patron; patrons count their clients
  friend!: Int32Array; rival!: Int32Array; grudge!: Uint8Array; patron!: Int32Array; clients!: Uint8Array;
  // money owed, and to whom
  debt!: Float32Array; creditor!: Int32Array;
  // public standing won by paying for things and running guilds
  renown!: Uint8Array;
  uid!: Int32Array; sex!: Uint8Array; born!: Int16Array; sett!: Int32Array; father!: Int32Array; mother!: Int32Array; spouse!: Int32Array;
  job!: Uint8Array; skill!: Float32Array; wealth!: Float32Array; health!: Float32Array; hunger!: Uint8Array; culture!: Int16Array;
  name!: Int32Array; family!: Int32Array; traits!: Uint16Array; flags!: Uint8Array; jobYears!: Uint8Array; alive!: Uint8Array; income!: Float32Array; lastEv!: Int32Array; spouseSl!: Int32Array;
  constructor(cap: number) { this.grow(cap); }
  grow(cap: number) {
    const f = <T extends { set(a: ArrayLike<number>): void }>(C: new (n: number) => T, old?: T) => { const a = new C(cap); if (old) a.set(old as unknown as ArrayLike<number>); return a; };
    this.uid = f(Int32Array, this.uid); this.sex = f(Uint8Array, this.sex); this.born = f(Int16Array, this.born); this.sett = f(Int32Array, this.sett);
    this.father = f(Int32Array, this.father); this.mother = f(Int32Array, this.mother); this.spouse = f(Int32Array, this.spouse); this.job = f(Uint8Array, this.job);
    this.skill = f(Float32Array, this.skill); this.wealth = f(Float32Array, this.wealth); this.health = f(Float32Array, this.health); this.hunger = f(Uint8Array, this.hunger);
    this.culture = f(Int16Array, this.culture); this.name = f(Int32Array, this.name); this.family = f(Int32Array, this.family); this.traits = f(Uint16Array, this.traits);
    this.flags = f(Uint8Array, this.flags); this.jobYears = f(Uint8Array, this.jobYears); this.alive = f(Uint8Array, this.alive); this.income = f(Float32Array, this.income); this.lastEv = f(Int32Array, this.lastEv); this.spouseSl = f(Int32Array, this.spouseSl);
    this.guardian=f(Int32Array,this.guardian);this.marryAfter=f(Int32Array,this.marryAfter);
    this.army=f(Int32Array,this.army);
    this.immunity=f(Int32Array,this.immunity);
    this.belief = f(Uint32Array,this.belief);
    this.mentor = f(Int32Array,this.mentor); this.trust = f(Uint8Array,this.trust);
    this.lastHunger = f(Int32Array, this.lastHunger);
    this.friend = f(Int32Array, this.friend); this.rival = f(Int32Array, this.rival); this.grudge = f(Uint8Array, this.grudge); this.patron = f(Int32Array, this.patron); this.clients = f(Uint8Array, this.clients);
    this.debt = f(Float32Array, this.debt); this.creditor = f(Int32Array, this.creditor); this.renown = f(Uint8Array, this.renown);
    this.cap = cap;
  }
  alloc(): number { let i = this.free.pop(); if (i === undefined) { if (this.hi >= this.cap) this.grow(this.cap * 2); i = this.hi++; } this.alive[i] = 1; this.count++; return i; }
  release(i: number) { this.alive[i] = 0; this.uidSlot.delete(this.uid[i]); this.free.push(i); this.count--; }
  slot(uid: number) { return uid > 0 ? (this.uidSlot.get(uid) ?? -1) : -1; }
}
export const F_NOTABLE = 1, F_PRODIGY = 2, F_GENERAL = 4, F_FOUNDER = 8, F_INVENTOR = 16, F_PROPHET = 32, F_VETERAN = 64;

// The recently dead, kept so family trees still work (oldest are forgotten: "lost to history").
export class Dead {
  cap: number; head = 0; idx = new Map<number, number>();
  uid: Int32Array; born: Int16Array; died: Int16Array; sex: Uint8Array; father: Int32Array; mother: Int32Array; spouse: Int32Array;
  name: Int32Array; family: Int32Array; job: Uint8Array; sett: Int32Array; cause: Uint8Array; culture: Int16Array; traits: Uint16Array; flags: Uint8Array; lastEv: Int32Array;
  constructor(cap: number) {
    this.lastEv = new Int32Array(cap).fill(-1);
    this.cap = cap; this.uid = new Int32Array(cap); this.born = new Int16Array(cap); this.died = new Int16Array(cap); this.sex = new Uint8Array(cap);
    this.father = new Int32Array(cap); this.mother = new Int32Array(cap); this.spouse = new Int32Array(cap); this.name = new Int32Array(cap); this.family = new Int32Array(cap);
    this.job = new Uint8Array(cap); this.sett = new Int32Array(cap); this.cause = new Uint8Array(cap); this.culture = new Int16Array(cap); this.traits = new Uint16Array(cap); this.flags = new Uint8Array(cap);
  }
}

// Life events, kept in a big ring buffer. Notable people get theirs copied somewhere permanent.
export class Events {
  cap: number; head = 0; size = 0;
  uid: Int32Array; year: Int16Array; type: Uint8Array; a: Int32Array; b: Int32Array; prev: Int32Array;
  constructor(cap: number) { this.cap = cap; this.prev = new Int32Array(cap).fill(-1); this.uid = new Int32Array(cap); this.year = new Int16Array(cap); this.type = new Uint8Array(cap); this.a = new Int32Array(cap); this.b = new Int32Array(cap); }
}
export interface FamousRec { uid: number; name: number; family: number; sex: number; born: number; died: number; cause: number; father: number; mother: number; spouse: number; job: number; sett: number; culture: number; traits: number; flags: number; title: string }

// ---------- places ----------
export interface TerrStats { n: number; fert: number; fr: number; forage: number; game: number; wood: number; water: number; river: number; hills: number; grass: number; forest: number; res: number; mineTiles: number[] }
export interface Settlement {
  id: number; name: string; polity: number; culture: number; x: number; y: number; tile: number; founded: number; founder: number; alive: boolean; camp: boolean;
  pop: number; adults: number; households: number; blds: number[]; cnt: Int16Array; nCore: number; coreR: number; st: TerrStats;
  stock: Float32Array; price: Float32Array; supply: Float32Array; demand: Float32Array; prod: Float32Array;
  jobN: Int32Array; jobSkill: Float32Array; jobInc: Float32Array; jobMarg: Float32Array;
  foodRatio: number; wealth: number; budget: number; labour: number; hist: [number, string][]; routes: number; ftrade: number;
  soil:number; woodland:number; grievance:number; speaker:number; quarantine:number;
  guilds: number[]; lastFire: number; debtors: number; owed: number;
  occupiedSince:number; lastRevolt:number; memorial:number;
  siege:number; formerOwner:number; majority:number;
  council: number[]; reserve:number; relief:number; lastRelief:number;
  raided: number; walls: boolean; plagueY: number; plagueName: string; blessUntil: number; fertileUntil: number; blightUntil: number; rainUntil: number; lastFam: number; toolsRatio: number;
  avgInc: number; foodPrice: number; taxIn: number; queueLen: number; tradeProfit: number; res: number[]; foodNeed: number; moved: number;
}
export interface Polity {
  claim:string; legitimacy:number; challenger:number;
  id: number; base: string; culture: number; col: [number, number, number]; techs: Set<string>; era: number; ruler: number; capital: number; alive: boolean;
  founded: number; faith: number; inspire: number; fury: number; rep: boolean; gov: string; parent: number; reign: { start: number; conq: number; lost: number; disc: number; found: number; built: number };
  rp: number; tgt: string | null; nS: number; pop: number; list: Settlement[]; contacts: Set<number>; wars: Set<number>; treasury: number; tax: number; agg: any; dynasty: number; lastElect: number;
  wageBill: number; taxTotal: number; soldiers: number; prodigy: number;
}
export interface Guild { id: number; sett: number; job: number; name: string; master: number; founded: number; purse: number; alive: boolean; hall: number; closed: boolean }
export interface Culture { id: number; lang: Lang; name: string; lexicon:string[]; parent: number; male: number[]; female: number[]; founded: number }
export interface Rel { current:number; reason:string; pact:boolean; truce:number; warsFought:number; r: number; war: boolean; weary: number; since: number; border: number; trade: number; att: number; gen: number; met: boolean }
export interface Route { a: number; b: number; path: number[]; dead?: boolean }
export interface Traveller { path: number[]; kind: 'caravan' | 'settlers' | 'army'; col: [number, number, number] }
export interface LogEntry { y: number; p: number; t: string; imp: number }

export const S = {
  battleIndex:new Map<number,number[]>(),siegeIndex:new Map<number,number[]>(),
  blockades:new Set<number>(),
  sieges:[] as import('./siege').Siege[],
  battles:[] as import('./battle').Report[],captives:new Map<number,import('./battle').Captive>(),
  warStats:{raised:0,enlisted:0,largest:0,sieges:0,fallen:0,lifted:0,relieved:0,conquests:0,revolts:0,refugees:0,deaths:0,battles:0},
  wars:[] as import('./treaties').WarRecord[],treaties:[] as import('./treaties').Treaty[],activeTreaties:[] as import('./treaties').Treaty[],
  armies:[] as import('./war').Army[], nextArmy:1,
  history: [] as import('../shared/history').HistoricalFrame[],
  seed: 1, year: 0, player: -1,
  // days into the current year (the fraction is the time of day, UTC); the simulation itself steps once a year
  day: 79 + 8 / 24,
  // terrain (filled from the Earth map)
  biome: new Uint8Array(N), elev: new Uint8Array(N), river: new Uint8Array(N), res: new Uint8Array(N), fert: new Float32Array(N), radj: new Uint8Array(N), coast: new Uint8Array(N),
  // dynamic map layers
  own: new Int32Array(N).fill(-1), bestD: new Float32Array(N), bT: new Uint8Array(N), bS: new Int32Array(N).fill(-1), bE: new Uint8Array(N), wear: new Float32Array(N),
  ppl: new People(1 << 16), dead: new Dead(1 << 19), ev: new Events(1 << 21),
  beliefs: [{name:'',founder:0,parent:0,norm:'',year:0}],
  guilds: [] as Guild[], sponsor: new Int32Array(N), builtYear: new Int16Array(N),
  famous: new Map<number, FamousRec>(), notableEv: new Map<number, [number, number, number, number][]>(),
  names: [] as string[], nameIdx: new Map<string, number>(), families: [] as string[],
  setts: [] as Settlement[], pols: [] as Polity[], cults: [] as Culture[], rels: new Map<number, Rel>(), routes: [] as Route[], routeSet: new Set<number>(),
  logs: [] as LogEntry[], logSeq: 0, travellers: [] as Traveller[], ruins: [] as { i: number; y: number }[], droughts: [] as { x: number; y: number; r: number; end: number }[],
  pendPlague: [] as { s: number; y: number; name: string }[], discovered: new Set<string>(),
  needOwn: false, ownDirty: true, builtDirty: [] as number[], nAlive: 0,
  gods: { left: 5, day: 0 },
  // tiles a god has reshaped (saved, so the maps can be repainted after loading) and ones still to send
  terraEdited: new Uint8Array(N), terraDirty: [] as number[], born: 0, died: 0,
};
export type SimState = typeof S;

export const mkStats = (): TerrStats => ({ n: 0, fert: 0, fr: 0, forage: 0, game: 0, wood: 0, water: 0, river: 0, hills: 0, grass: 0, forest: 0, res: 0, mineTiles: [] });
export function newMarket(s: Partial<Settlement>) {
  s.stock = new Float32Array(NG); s.price = new Float32Array(NG); s.supply = new Float32Array(NG); s.demand = new Float32Array(NG); s.prod = new Float32Array(NG);
  s.jobN = new Int32Array(NJ); s.jobSkill = new Float32Array(NJ); s.jobInc = new Float32Array(NJ); s.jobMarg = new Float32Array(NJ); s.cnt = new Int16Array(NB);
}

// ---------- text tokens the UI turns into links ----------
export const pTok = (uid: number, name: string) => `[[p:${uid}:${name}]]`;
export const sTok = (s: Settlement) => `[[s:${s.id}:${s.name}]]`;
export const key = (a: number, b: number) => a < b ? a * 4096 + b : b * 4096 + a;
export function log(p: Polity | null, t: string, imp: number) {
  S.logs.push({ y: S.year, p: p ? p.id : -1, t, imp }); S.logSeq++;
  if (S.logs.length > 5000) S.logs.splice(0, 1000);
}
export function sHist(s: Settlement, t: string) { s.hist.push([S.year, t]); if (s.hist.length > 40) s.hist.shift(); }
export function nameId(n: string) { let i = S.nameIdx.get(n); if (i === undefined) { i = S.names.length; S.names.push(n); S.nameIdx.set(n, i); } return i; }

// What the main thread knows about the world (a mirror of the worker's state, updated every frame).
import { N } from './shared/data';

export interface Walker { uid: number; home: number; work: number; job: number; age: number; sex: number; off: number; jx: number; jy: number; kx: number; ky: number; sx: number; sy: number }
export interface SettView { id: number; x: number; y: number; pop: number; p: number; camp: boolean; name: string; culture:number; belief:number; plague:number }
export interface PolView { id: number; name: string; col: [number, number, number]; alive: boolean; era: number; pop: number; nS: number; capital: number }
export interface Trav { path: number[]; p: number; dir: number; sp: number; kind: string; col: [number, number, number]; wait: number }
export interface LogEntry { y: number; p: number; t: string; imp: number; d?: number }

export const G = {
  earth: { biome: new Uint8Array(N), elev: new Uint8Array(N), river: new Uint8Array(N), res: new Uint8Array(N) },
  own: new Int16Array(N).fill(-1), bT: new Uint8Array(N), bE: new Uint8Array(N), lvl: new Uint8Array(N), bVer: 0,
  droughts: [] as {x:number;y:number;r:number;end:number}[],
  war:{armies:[],sieges:[],battles:[]} as import('./shared/war').WarMap,
  setts: new Map<number, SettView>(), settSorted: [] as SettView[], pols: [] as PolView[], polCol: [] as [number, number, number][],
  // the calendar: days into the year (fraction = time of day, UTC), simulated days per real second, and when we heard
  day: 79 + 8 / 24, dps: 0, dayAt: 0, night: false,
  player: 0, year: -10000, people: 0, born: 0, died: 0, selS: -1, selP: 0, selB: -1, trav: [] as Trav[], logs: [] as LogEntry[],
  bookmarks: new Map<number, string>(),
  me: null as any, yps: 25, started: false,
};

/** The calendar right now, carried forward smoothly between updates from the simulation. */
export function nowDay() {
  const d = G.dps > 0 ? G.day + ((performance.now() - G.dayAt) / 1000) * G.dps : G.day;
  return Math.min(d, 365 - 1e-6);
}

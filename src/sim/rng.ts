// Seeded randomness so a world can be replayed from its seed.
let s = 1;
export function seedRng(seed: number) { s = (seed | 0) || 1; }
export const rngState = () => s;
export function restoreRng(value: number) { s = value | 0; }
export function R(): number { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
export const ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1));
export const pick = <T>(a: ArrayLike<T>): T => a[Math.floor(R() * a.length)];
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export function hash(x: number, y: number, z = 0) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
export function gauss() { return (R() + R() + R() + R() - 2) / 1.15; }

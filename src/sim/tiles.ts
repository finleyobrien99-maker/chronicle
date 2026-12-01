// The map as the simulation sees it: territory, buildings, roads, pathfinding.
import { W, H, N, Bi, Bd, B_FERT, B_FORAGE, B_GAME, B_WOOD, B_MOVE, isWater, OUTER, R_HORSE } from '../shared/data';
import { S, mkStats, type Settlement } from './state';
import { R, clamp } from './rng';

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
export const N4 = [1, -1, W, -W];
const dirtyFlag = new Uint8Array(N);
export function markDirty(i: number) { if (!dirtyFlag[i]) { dirtyFlag[i] = 1; S.builtDirty.push(i); } }
export function takeDirty() { const d = S.builtDirty; S.builtDirty = []; for (const i of d) dirtyFlag[i] = 0; return d; }

/** Fill derived terrain arrays once the Earth map is loaded. */
export function deriveTerrain() { for (let i = 0; i < N; i++) deriveTile(i); }
/** Rivers nearby, coast and farming fertility for one tile (also after a god reshapes it). */
export function deriveTile(i: number) {
  const b = S.biome[i]; if (isWater(b)) { S.radj[i] = 0; S.coast[i] = 0; S.fert[i] = 0; return; } const x = i % W, y = (i / W) | 0;
  let ra = S.river[i] > 0, co = false;
  for (let d = 0; d < 8; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (S.river[j]) ra = true; if (isWater(S.biome[j])) co = true; }
  S.radj[i] = ra ? 1 : 0; S.coast[i] = co ? 1 : 0;
  let f = B_FERT[b]; if (ra) f += b === Bi.DESERT ? 1.3 : .55; if (S.elev[i] > 45) f *= .7; if (b === Bi.MOUNT || b === Bi.ICE) f = 0;
  S.fert[i] = clamp(f, 0, 1.6);
}
export const landOk = (i: number) => { const b = S.biome[i]; return !isWater(b) && b !== Bi.ICE; };

export function lvl(i: number) { const w = S.wear[i]; return w < 6 ? 0 : w < 30 ? 1 : w < 150 ? 2 : w < 600 ? 3 : 4; }
export function addWear(i: number, a: number) { if (isWater(S.biome[i])) return; const o = lvl(i); S.wear[i] = Math.min(1500, S.wear[i] + a); if (lvl(i) !== o && !S.bT[i]) markDirty(i); }
export function lineTiles(a: number, b: number) {
  const out: number[] = []; let x0 = a % W, y0 = (a / W) | 0; const x1 = b % W, y1 = (b / W) | 0, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy, g = 0;
  while (g++ < 400) { out.push(y0 * W + x0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  return out;
}
export function wearLine(a: number, b: number, amt: number) { for (const i of lineTiles(a, b)) addWear(i, amt); }

export const isCore = (t: number) => !OUTER.has(t);
export function setB(i: number, t: number, s: Settlement, era: number) {
  if (S.bT[i]) ruinAt(i, true);
  S.bT[i] = t; S.bS[i] = s.id; S.bE[i] = era; S.sponsor[i] = 0; S.builtYear[i] = S.year; s.blds.push(i); s.cnt[t]++; if (isCore(t)) s.nCore++; markDirty(i);
}
export function ruinAt(i: number, clear = false) {
  const sid = S.bS[i], t = S.bT[i];
  if (sid >= 0) { const s = S.setts[sid], k = s.blds.indexOf(i); if (k >= 0) { s.blds[k] = s.blds[s.blds.length - 1]; s.blds.pop(); } s.cnt[t]--; if (isCore(t)) s.nCore--; }
  S.bS[i] = -1;
  if (clear || t === Bd.FIELD || t === Bd.PASTURE || t === Bd.RUIN || t === Bd.LUMBER) S.bT[i] = 0; else { S.bT[i] = Bd.RUIN; S.ruins.push({ i, y: S.year }); }
  markDirty(i);
}
export const buildable = (i: number, s: Settlement, mine = false) => {
  const b = S.biome[i]; return landOk(i) && (mine || b !== Bi.MOUNT) && !S.bT[i] && !S.river[i] && (S.own[i] === s.id || S.own[i] === -1);
};
export function claimR(s: Settlement) { return s.camp ? 5 : clamp(3.5 + Math.sqrt(s.pop) * .2, 4, 12); }

// ---------- spatial lookup for settlements ----------
const CELL = 32, GW = Math.ceil(W / CELL), GH = Math.ceil(H / CELL);
let grid: number[][] = [];
export function rebuildGrid() { grid = Array.from({ length: GW * GH }, () => []); for (const s of S.setts) if (s.alive) grid[((s.y / CELL) | 0) * GW + ((s.x / CELL) | 0)].push(s.id); }
export function gridAdd(s: Settlement) { if (!grid.length) rebuildGrid(); else grid[((s.y / CELL) | 0) * GW + ((s.x / CELL) | 0)].push(s.id); }
export function nearSett(x: number, y: number, d: number, except = -1): Settlement | null {
  if (!grid.length) rebuildGrid();
  const c0 = Math.max(0, ((x - d) / CELL) | 0), c1 = Math.min(GW - 1, ((x + d) / CELL) | 0), r0 = Math.max(0, ((y - d) / CELL) | 0), r1 = Math.min(GH - 1, ((y + d) / CELL) | 0);
  let best: Settlement | null = null, bd = d * d;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (const id of grid[r * GW + c]) { const s = S.setts[id]; if (!s.alive || s.id === except) continue; const q = (s.x - x) ** 2 + (s.y - y) ** 2; if (q < bd) { bd = q; best = s; } }
  return best;
}
export function settsNear(x: number, y: number, d: number): Settlement[] {
  if (!grid.length) rebuildGrid(); const out: Settlement[] = [];
  const c0 = Math.max(0, ((x - d) / CELL) | 0), c1 = Math.min(GW - 1, ((x + d) / CELL) | 0), r0 = Math.max(0, ((y - d) / CELL) | 0), r1 = Math.min(GH - 1, ((y + d) / CELL) | 0);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (const id of grid[r * GW + c]) { const s = S.setts[id]; if (s.alive && (s.x - x) ** 2 + (s.y - y) ** 2 < d * d) out.push(s); }
  return out;
}

export function recomputeOwn() {
  S.own.fill(-1); S.bestD.fill(9);
  for (const s of S.setts) {
    if (!s.alive) continue; const r = claimR(s), rr = Math.ceil(r);
    for (let dy = -rr; dy <= rr; dy++) {
      const y = s.y + dy; if (y < 0 || y >= H) continue;
      for (let dx = -rr; dx <= rr; dx++) {
        const x = s.x + dx; if (x < 0 || x >= W) continue; const i = y * W + x; if (S.biome[i] === Bi.DEEP) continue;
        const d = Math.sqrt(dx * dx + dy * dy) / r; if (d < 1 && d < S.bestD[i]) { S.bestD[i] = d; S.own[i] = s.id; }
      }
    }
  }
  for (const s of S.setts) if (s.alive) s.st = mkStats();
  for (const s of S.setts) {
    if (!s.alive) continue; const r = Math.ceil(claimR(s)), st = s.st;
    for (let dy = -r; dy <= r; dy++) {
      const y = s.y + dy; if (y < 0 || y >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = s.x + dx; if (x < 0 || x >= W) continue; const i = y * W + x; if (S.own[i] !== s.id) continue;
        const b = S.biome[i];
        if (isWater(b)) { st.water += b === Bi.LAKE ? 1.4 : 1; continue; }
        st.n++; st.fert += S.fert[i]; if (S.radj[i]) st.fr += S.fert[i]; if (S.river[i]) st.river += S.river[i];
        st.forage += B_FORAGE[b] * (S.radj[i] ? 1.25 : 1); st.game += B_GAME[b] * (S.res[i] & R_HORSE ? 1.3 : 1); st.wood += B_WOOD[b];
        if (S.elev[i] > 45 || b === Bi.MOUNT) st.hills++;
        if (b === Bi.GRASS || b === Bi.STEPPE || b === Bi.SAV) st.grass++; if (b === Bi.FOREST || b === Bi.TAIGA || b === Bi.JUNGLE) st.forest++;
        if (S.res[i]) { st.res |= S.res[i]; st.mineTiles.push(i); }
      }
    }
  }
  S.needOwn = false; S.ownDirty = true;
}

export function siteScore(x: number, y: number, agri: boolean) {
  let sc = 0;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = Y * W + X, b = S.biome[i];
    if (isWater(b)) { sc += b === Bi.DEEP ? .1 : .5; continue; }
    sc += agri ? S.fert[i] * 2.5 : B_FORAGE[b] + B_GAME[b] * .6; if (S.river[i]) sc += .7; if (S.res[i]) sc += .3; if (b === Bi.MOUNT || b === Bi.ICE) sc -= .6; if (S.own[i] >= 0) sc -= .5;
  }
  return sc;
}
export function findSite(x0: number, y0: number, mn: number, mx: number, agri: boolean, spacing: number) {
  let best: { x: number; y: number } | null = null, bs = -1e9;
  for (let k = 0; k < 28; k++) {
    const a = R() * 6.283, r = mn + R() * (mx - mn), x = Math.round(x0 + Math.cos(a) * r), y = Math.round(y0 + Math.sin(a) * r);
    if (x < 3 || y < 3 || x >= W - 3 || y >= H - 3) continue; const i = y * W + x, b = S.biome[i];
    if (!landOk(i) || b === Bi.MOUNT || S.river[i] || S.bT[i]) continue; if (nearSett(x, y, spacing)) continue;
    const sc = siteScore(x, y, agri) + R(); if (sc > bs) { bs = sc; best = { x, y }; }
  }
  return best;
}

// ---------- A* over land, preferring existing roads ----------
const gS = new Float32Array(N), came = new Int32Array(N), stp = new Int32Array(N), cls = new Int32Array(N); let stampN = 0;
export function astar(a: number, b: number, limit = 40000, sea = false): number[] | null {
  stampN++; const hf: number[] = [], hi: number[] = [];
  const push = (f: number, i: number) => { hf.push(f); hi.push(i); let k = hf.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [hf[p], hf[k]] = [hf[k], hf[p]];[hi[p], hi[k]] = [hi[k], hi[p]]; k = p; } };
  const pop = () => { const r = hi[0], lf = hf.pop()!, li = hi.pop()!; if (hf.length) { hf[0] = lf; hi[0] = li; let k = 0; for (; ;) { const l = 2 * k + 1, r2 = l + 1; let m = k; if (l < hf.length && hf[l] < hf[m]) m = l; if (r2 < hf.length && hf[r2] < hf[m]) m = r2; if (m === k) break;[hf[m], hf[k]] = [hf[k], hf[m]];[hi[m], hi[k]] = [hi[k], hi[m]]; k = m; } } return r; };
  const bx = b % W, by = (b / W) | 0; const h = (i: number) => { const dx = Math.abs(i % W - bx), dy = Math.abs(((i / W) | 0) - by); return (dx + dy - .6 * Math.min(dx, dy)) * .4; };
  stp[a] = stampN; gS[a] = 0; came[a] = -1; push(h(a), a); let n = 0;
  while (hf.length && n++ < limit) {
    const cur = pop(); if (cur === b) { const p: number[] = []; let q = b; while (q >= 0) { p.push(q); q = came[q]; } return p.reverse(); }
    if (cls[cur] === stampN) continue; cls[cur] = stampN; const cx = cur % W, cy = (cur / W) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; const bj = S.biome[j];
      if ((!sea && isWater(bj)) || cls[j] === stampN) continue;
      let c = (sea && isWater(bj) ? .95 : B_MOVE[bj]) * (S.wear[j] > 30 ? .35 : S.wear[j] > 6 ? .65 : 1) + (S.river[j] ? .6 : 0) + (S.bT[j] && j !== b && S.bT[j] !== Bd.FIELD ? 2 : 0); if (d > 3) c *= 1.414;
      const g = gS[cur] + c; if (stp[j] !== stampN || g < gS[j]) { stp[j] = stampN; gS[j] = g; came[j] = cur; push(g + h(j), j); }
    }
  }
  return null;
}

/** Find a spot for a building of type t near settlement s, choosing like a real town would grow. */
export function placeBuilding(s: Settlement, t: number, era: number, ore = 0): boolean {
  const cr = s.coreR, R2 = claimR(s); let bi = -1, bs = -1e9;
  if (t === Bd.MINE) {
    for (const i of s.st.mineTiles) { if ((S.res[i] & ore) && !S.bT[i] && S.own[i] === s.id && !S.river[i]) { const sc = -Math.hypot(i % W - s.x, ((i / W) | 0) - s.y) + R() * 2; if (sc > bs) { bs = sc; bi = i; } } }
  } else for (let k = 0; k < 36; k++) {
    let r: number; const a = R() * 6.283;
    if (t === Bd.FIELD || t === Bd.PASTURE || t === Bd.LUMBER || t === Bd.QUARRY) r = cr * .7 + R() * (R2 - cr * .7);
    else if (t === Bd.DOCK) r = R() * (cr + 5); else r = Math.sqrt(R()) * (cr + 1.5);
    const x = Math.round(s.x + Math.cos(a) * r), y = Math.round(s.y + Math.sin(a) * r);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const i = y * W + x; if (!buildable(i, s, t === Bd.QUARRY)) continue;
    const d = Math.hypot(x - s.x, y - s.y), b = S.biome[i]; let sc: number;
    if (t === Bd.FIELD) { if (S.fert[i] < .4) continue; sc = S.fert[i] * 2 - d * .25 + R(); }
    else if (t === Bd.PASTURE) { if (!(b === Bi.GRASS || b === Bi.SAV || b === Bi.STEPPE || b === Bi.TUNDRA)) continue; sc = -d * .2 + R(); }
    else if (t === Bd.LUMBER) { if (B_WOOD[b] < .5) continue; sc = -d * .2 + R(); }
    else if (t === Bd.QUARRY) { if (S.elev[i] < 40 && b !== Bi.MOUNT) continue; sc = -d * .2 + R(); }
    else if (t === Bd.DOCK) { let wt = false; for (const o of N4) if (isWater(S.biome[i + o])) wt = true; if (!wt) continue; sc = -d + R(); }
    else { let nb = 0, nr = 0; for (const o of N4) { const j = i + o; if (S.bT[j] && isCore(S.bT[j])) nb++; if (S.river[j] || isWater(S.biome[j])) nr++; } sc = -d * .9 + R() * 1.4 + nb * .5 + (S.wear[i] > 4 ? 1.3 : 0) + nr * .35 - (S.elev[i] > 45 ? .6 : 0); }
    if (sc > bs) { bs = sc; bi = i; }
  }
  if (bi < 0) return false;
  setB(bi, t, s, era); const ctr = s.y * W + s.x;
  if (isCore(t) || t === Bd.DOCK) wearLine(bi, ctr, 3); else if (t === Bd.MINE || t === Bd.QUARRY) wearLine(bi, ctr, 2);
  return true;
}
export function buildWalls(s: Settlement, era: number) {
  const rr = Math.ceil(s.coreR) + 1, steps = Math.ceil(rr * 9);
  for (let k = 0; k < steps; k++) {
    const a = k / steps * 6.283, x = Math.round(s.x + Math.cos(a) * rr), y = Math.round(s.y + Math.sin(a) * rr); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
    const i = y * W + x; if (landOk(i) && !S.bT[i] && !S.river[i] && S.biome[i] !== Bi.MOUNT) setB(i, Bd.WALL, s, era);
  }
  s.walls = true;
}
export function decayMap() {
  for (let i = 0; i < N; i++) { if (S.wear[i] > 0) { const o = lvl(i); S.wear[i] *= .96; if (S.wear[i] < 1) S.wear[i] = 0; if (lvl(i) !== o && !S.bT[i]) markDirty(i); } }
  S.ruins = S.ruins.filter(r => { if (S.bT[r.i] !== Bd.RUIN) return false; if (S.year - r.y > 60 && R() < .25) { S.bT[r.i] = 0; markDirty(r.i); return false; } return true; });
}
export { DX, DY };

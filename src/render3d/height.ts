// The shape of the land for the 3D view: a smooth height field built from the elevation data,
// lakes held at the level of their lowest shore, shore distances for sea colour, and river lines.
import { Matrix4, Vector3, DataTexture, RGBAFormat, RedFormat, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { W, H, N, Bi, isWater } from '../shared/data';
import { earth } from './adapter';
import { normalAt } from './camera';

export const TILE = (Math.PI * 2) / W;
const LAND0 = 0.00035, RELIEF = 0.0125;
export const dispH = new Float32Array(N); // height of the surface at each tile centre (water: its water level)
const land = new Float32Array(N), elevF = new Float32Array(N);
let ready = false;

// natural ground colours for the 3D view (the flat map keeps its brighter palette)
export const GROUND: [number, number, number][] = [
  [20, 52, 70], [30, 84, 96], [40, 96, 112], [236, 241, 247], [132, 134, 106], [54, 78, 52], [66, 100, 50],
  [118, 146, 72], [160, 150, 98], [212, 184, 134], [174, 156, 88], [42, 88, 40], [116, 108, 96]];

export function initHeights() {
  if (ready) return;
  ready = true;
  const b = earth.biome, e = earth.elev;
  for (let i = 0; i < N; i++) {
    const wet = isWater(b[i]);
    land[i] = wet ? 0 : 1;
    elevF[i] = e[i] / 255;
    dispH[i] = wet ? 0 : LAND0 + elevF[i] * RELIEF;
  }
  // lakes sit just under their lowest shore instead of dropping to sea level
  const seen = new Uint8Array(N), stack: number[] = [];
  for (let i = 0; i < N; i++) {
    if (b[i] !== Bi.LAKE || seen[i]) continue;
    const comp: number[] = [];
    let lo = Infinity;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const t = stack.pop()!; comp.push(t);
      const x = t % W, y = (t / W) | 0;
      for (const [dx, dy] of D4) {
        const ny = y + dy; if (ny < 0 || ny >= H) continue;
        const n = ny * W + ((x + dx + W) % W);
        if (b[n] === Bi.LAKE) { if (!seen[n]) { seen[n] = 1; stack.push(n); } }
        else if (!isWater(b[n])) lo = Math.min(lo, dispH[n]);
        else lo = 0; // a lake touching the sea is part of the sea
      }
    }
    const level = lo === Infinity ? 0 : Math.max(0, lo - 0.00015);
    for (const t of comp) dispH[t] = level;
  }
}
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const tileOf = (x: number, y: number) => Math.max(0, Math.min(H - 1, y)) * W + (((x % W) + W) % W);
/** A god reshaped these tiles: refresh the height field around them. */
export function updateHeights(tiles: number[]) {
  const b = earth.biome, e = earth.elev, touched = new Set<number>();
  for (const t of tiles) { const x = t % W, y = (t / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) touched.add(tileOf(x + dx, y + dy)); }
  for (const i of touched) { const wet = isWater(b[i]); land[i] = wet ? 0 : 1; elevF[i] = e[i] / 255; if (!wet) dispH[i] = LAND0 + elevF[i] * RELIEF; }
  for (const i of touched) {
    if (!isWater(b[i])) continue;
    if (b[i] !== Bi.LAKE) { dispH[i] = 0; continue; }
    // a new crater lake sits a little under its lowest shore
    const x = i % W, y = (i / W) | 0; let lo = Infinity;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const n = tileOf(x + dx, y + dy); if (!isWater(b[n])) lo = Math.min(lo, dispH[n]); else if (b[n] !== Bi.LAKE) lo = 0; }
    dispH[i] = lo === Infinity ? 0 : Math.max(0, lo - .00015);
  }
}

// distance from water to land (for sea colour) and the river lines, drawn once
export function surfaceTextures() {
  initHeights();
  const b = earth.biome;
  const dist = new Uint8Array(N).fill(255), q = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let i = 0; i < N; i++) if (!isWater(b[i])) { dist[i] = 0; q[qt++] = i; }
  while (qh < qt) {
    const t = q[qh++], x = t % W, y = (t / W) | 0, d = dist[t] + 1;
    if (d > 40) continue;
    for (const [dx, dy] of D4) {
      const ny = y + dy; if (ny < 0 || ny >= H) continue;
      const n = ny * W + ((x + dx + W) % W);
      if (dist[n] > d) { dist[n] = d; q[qt++] = n; }
    }
  }
  // R water, G sea depth (shore distance), B elevation, A permanent ice
  const info = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const wet = isWater(b[i]);
    info[i * 4] = wet ? 255 : 0;
    info[i * 4 + 1] = wet ? Math.min(255, (b[i] === Bi.LAKE ? Math.min(dist[i], 3) : dist[i]) * 12) : 0;
    info[i * 4 + 2] = earth.elev[i];
    info[i * 4 + 3] = b[i] === Bi.ICE ? 255 : 0;
  }
  const infoTex = new DataTexture(info, W, H, RGBAFormat);
  infoTex.magFilter = LinearFilter; infoTex.minFilter = LinearMipmapLinearFilter; infoTex.generateMipmaps = true; infoTex.needsUpdate = true;
  // rivers: lines between neighbouring river tiles on a canvas at twice the tile resolution
  const RS = 2, cv = new OffscreenCanvas(W * RS, H * RS), ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W * RS, H * RS);
  ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const riv = earth.river;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!riv[i] || isWater(b[i])) continue;
    ctx.lineWidth = .55 + riv[i] * .3;
    let linked = false;
    for (const [dx, dy, diag] of [[1, 0, 0], [0, 1, 0], [1, 1, 1], [-1, 1, 1]] as const) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (!riv[n] && !isWater(b[n])) continue;
      // skip a diagonal when an orthogonal step already joins the two
      if (diag && (riv[y * W + nx] || riv[ny * W + x])) continue;
      ctx.beginPath(); ctx.moveTo((x + .5) * RS, (y + .5) * RS); ctx.lineTo((nx + .5) * RS, (ny + .5) * RS); ctx.stroke(); linked = true;
    }
    if (!linked) { ctx.beginPath(); ctx.arc((x + .5) * RS, (y + .5) * RS, ctx.lineWidth / 2, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); }
  }
  const img = ctx.getImageData(0, 0, W * RS, H * RS).data, rdata = new Uint8Array(W * RS * H * RS);
  for (let i = 0; i < rdata.length; i++) rdata[i] = img[i * 4];
  const riverTex = new DataTexture(rdata, W * RS, H * RS, RedFormat);
  riverTex.magFilter = LinearFilter; riverTex.minFilter = LinearMipmapLinearFilter; riverTex.generateMipmaps = true; riverTex.needsUpdate = true;
  return { infoTex, riverTex };
}
export function groundTexture() {
  const px = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { px.set(GROUND[earth.biome[i]], i * 4); px[i * 4 + 3] = 255; }
  const tex = new DataTexture(px, W, H, RGBAFormat);
  tex.colorSpace = SRGBColorSpace; tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}

// cheap value noise in tile units (periods divide the map width so the dateline has no seam)
function hash2(x: number, y: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, period: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
  const a = hash2(x0, yi), b = hash2(x1, yi), c = hash2(x0, yi + 1), d = hash2(x1, yi + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function fbm2(x: number, y: number) {
  return .55 * vnoise(x * .5, y * .5, W / 2) + .3 * vnoise(x, y, W) + .15 * vnoise(x * 2, y * 2, W * 2);
}
export function hash01(a: number, b: number) { return hash2(a | 0, b | 0); }

// height above the sea at any point (tile units; tile i's centre is at i + .5)
export function heightAt(x: number, y: number) {
  const fx = x - .5, fy = Math.min(H - 1.0001, Math.max(0, y - .5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const xa = ((x0 % W) + W) % W, xb = (xa + 1) % W, r0 = y0 * W, r1 = Math.min(H - 1, y0 + 1) * W;
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
  const base = dispH[r0 + xa] * w00 + dispH[r0 + xb] * w10 + dispH[r1 + xa] * w01 + dispH[r1 + xb] * w11;
  const l = land[r0 + xa] * w00 + land[r0 + xb] * w10 + land[r1 + xa] * w01 + land[r1 + xb] * w11;
  if (l <= 0) return base;
  const e = elevF[r0 + xa] * w00 + elevF[r0 + xb] * w10 + elevF[r1 + xa] * w01 + elevF[r1 + xb] * w11;
  // rolling hills on the plains, crags in the mountains
  return base + l * l * (fbm2(x * 1.1, y * 1.1) - .5) * (.00022 + e * e * .006);
}
export function isLand(x: number, y: number) {
  const t = Math.max(0, Math.min(H - 1, Math.floor(y))) * W + (((Math.floor(x) % W) + W) % W);
  return !isWater(earth.biome[t]);
}
export function surfacePoint(x: number, y: number, out: Vector3, lift = 0) {
  return normalAt(x, y, out).multiplyScalar(1 + Math.max(0, heightAt(x, y)) + lift);
}
// a model's frame at a point: +y up, +x east, +z south; one unit = one tile
const _u = new Vector3(), _e = new Vector3(), _s = new Vector3(), _p = new Vector3(), _Y = new Vector3(0, 1, 0);
const _r = new Matrix4();
export function frameAt(x: number, y: number, out: Matrix4, scale: number, rot = 0, lift = 0, sy = 1) {
  normalAt(x, y, _u);
  _e.crossVectors(_Y, _u).normalize();
  _s.crossVectors(_e, _u); // east x up = south
  _p.copy(_u).multiplyScalar(1 + Math.max(0, heightAt(x, y)) + lift);
  const lat = Math.asin(_u.y), k = TILE * scale * Math.sqrt(Math.max(.25, Math.cos(lat)));
  out.makeBasis(_e.multiplyScalar(k), _u.multiplyScalar(k * sy), _s.multiplyScalar(k)).setPosition(_p);
  if (rot) out.multiply(_r.makeRotationY(rot));
  return out;
}

// The planet's surface: a quadtree of patches over a smooth height field, shaded by one material
// that paints biomes, rock, snow, beaches, rivers, sea, crop fields, yards and roads.
import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3, Color, DataTexture,
  RGBAFormat, NearestFilter, Texture,
} from 'three';
import { Bd, H, W } from '../shared/data';
import { normalAt } from './camera';
import { earth, conditions, ownership, polityColours } from './adapter';
import { GROUND, TILE, groundTexture, heightAt, surfaceTextures, updateHeights } from './height';
import { Bi, isWater } from '../shared/data';

const divisions = 16, MAXDEPTH = 5, LU = 512;
export const uniforms = {
  uColor: { value: null as Texture | null },
  uInfo: { value: null as Texture | null },
  uRiver: { value: null as Texture | null },
  uLU: { value: null as Texture | null },
  uLUo: { value: [-9999, -9999] as number[] },
  uTime: { value: 0 },
  uRim: { value: 1 },
  uLow: { value: 0 },
  uSky: { value: new Color(0x7fa6c9) },
  uHaze: { value: new Color(0x9ec3e6) },
};
let basePixels: Uint8Array;
const luData = new Uint8Array(LU * LU * 4);
const material = new MeshStandardMaterial({ roughness: .92, metalness: 0 });

const GLSL_COMMON = /* glsl */ `
uniform sampler2D uColor, uInfo, uRiver, uLU; uniform vec2 uLUo; uniform float uTime, uRim, uLow; uniform vec3 uSky, uHaze;
varying vec3 vWorld; varying vec2 vTile; varying float vSlope;
float gWater = 0.0, gRough = 0.92, gWave = 0.0;
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p, float px, int oct){ float a = 0.5, s = 0.0, t = 0.0;
  for (int i = 0; i < 4; i++){ if (i >= oct) break; s += a * mix(vn(p), 0.5, smoothstep(0.3, 0.7, px)); t += a; p = p * 2.03 + 3.1; px *= 2.03; a *= 0.5; }
  return s / t; }
float segD(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
bool built(vec4 n){ float t = floor(n.r * 255.0 + 0.5); return t > 0.5 && t != ${Bd.FIELD}.0 && t != ${Bd.PASTURE}.0 && t != ${Bd.WALL}.0; }
bool linksRoad(vec4 n){ float t = floor(n.r * 255.0 + 0.5); return n.g > 0.0 || (t > 0.5 && t != ${Bd.FIELD}.0 && t != ${Bd.PASTURE}.0 && t != ${Bd.WALL}.0 && t != ${Bd.RUIN}.0); }
`;
const GLSL_SURFACE = /* glsl */ `
  vec3 P = vWorld / ${TILE.toFixed(8)};
  float pix = length(fwidth(P));
  vec2 inv = vec2(1.0 / ${W}.0, 1.0 / ${H}.0);
  float n1 = fbm(P * 1.7, pix * 1.7, uLow > 0.5 ? 2 : 3), n2 = uLow > 0.5 ? vn(P * 8.0) : fbm(P * 8.0, pix * 8.0, 2);
  vec2 warp = (vec2(vn(P * 0.8), vn(P * 0.8 + 19.7)) - 0.5) * 0.9 + (vec2(vn(P * 0.13 + 5.3), vn(P * 0.13 + 41.1)) - 0.5) * 3.2;
  vec2 t = vTile + warp;
  vec4 info = texture2D(uInfo, t * inv);
  vec3 col = texture2D(uColor, t * inv).rgb;
  col *= 0.8 + 0.4 * n1;
  col *= 0.88 + 0.24 * n2;
  float elev = info.b;
  // bare rock on steep ground and high mountains
  float rock = smoothstep(0.1, 0.26, vSlope + (n1 - 0.5) * 0.1) * (1.0 - info.r);
  col = mix(col, vec3(0.2, 0.18, 0.16) * (0.75 + 0.5 * n2), rock * 0.8);
  // snow: ice sheets, and peaks above a snowline that drops toward the poles
  float lat = abs(normalize(vWorld).y);
  float line = mix(0.72, 0.32, smoothstep(0.55, 0.92, lat));
  float snow = max(info.a * smoothstep(0.3, 0.6, n1 + 0.25), smoothstep(line, line + 0.07, elev + (n1 - 0.5) * 0.12) * (1.0 - rock * 0.5));
  col = mix(col, vec3(0.86, 0.9, 0.95) * (0.92 + 0.08 * n2), snow);
  // the shoreline: a band of sand, then water
  float wm = info.r + (n1 - 0.5) * 0.12;
  float aa = max(fwidth(wm), 0.01);
  float water = smoothstep(0.5 - aa, 0.5 + aa, wm);
  float beach = smoothstep(0.26, 0.4, wm) * (1.0 - snow) * step(info.g, 0.9);
  col = mix(col, vec3(0.62, 0.53, 0.36) * (0.9 + 0.2 * n2), beach * 0.85);
  float rv = texture2D(uRiver, t * inv).r;
  float rvn = rv + (n2 - 0.5) * 0.12, raa = max(fwidth(rvn), 0.02);
  float river = mix(smoothstep(0.5 - raa, 0.5 + raa, rvn), rv * 0.8, clamp(pix * 1.2 - 0.2, 0.0, 1.0)) * (1.0 - snow);
  // farmland, yards and roads near the camera
  vec2 lp = vec2(mod(vTile.x - uLUo.x + ${W * 4}.0, ${W}.0), vTile.y - uLUo.y);
  if (water < 0.5 && lp.x < ${LU}.0 && lp.y >= 0.0 && lp.y < ${LU}.0 && pix < 0.6) {
    vec2 cell = floor(lp), f = lp - cell;
    vec4 lu = texture2D(uLU, (cell + 0.5) / ${LU}.0);
    float type = floor(lu.r * 255.0 + 0.5), road = floor(lu.g * 255.0 + 0.5), era = floor(lu.b * 255.0 + 0.5);
    float hs = h13(vec3(cell + uLUo, 7.0)), hs2 = h13(vec3(cell + uLUo, 13.0));
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float fade = 1.0 - smoothstep(0.25, 0.6, pix);
    vec3 lc = col; float lm = 0.0;
    if (type == ${Bd.FIELD}.0) {
      vec2 g = hs > 0.5 ? f : f.yx;
      float rows = 0.5 + 0.5 * sin(g.x * 6.2831 * 9.0 + hs * 6.0);
      vec3 crop = hs2 < 0.4 ? vec3(0.46, 0.36, 0.12) : hs2 < 0.75 ? vec3(0.25, 0.34, 0.1) : vec3(0.36, 0.29, 0.14);
      lc = mix(vec3(0.32, 0.22, 0.13), crop, 0.55 + 0.45 * mix(0.5, rows, fade)) * (0.9 + 0.2 * n2);
      lc = mix(vec3(0.18, 0.27, 0.12), lc, smoothstep(0.02, 0.06, edge));
      lm = 1.0;
    } else if (type == ${Bd.PASTURE}.0) {
      lc = mix(col, vec3(0.34, 0.5, 0.2) * (0.9 + 0.25 * n2), 0.75);
      lc = mix(vec3(0.36, 0.27, 0.17), lc, smoothstep(0.012, 0.03, abs(edge - 0.05)));
      lm = 1.0;
    } else if (type > 0.5 && type != ${Bd.WALL}.0) {
      vec3 g = era < 3.5 ? vec3(0.25, 0.19, 0.13) : era < 6.5 ? vec3(0.25, 0.23, 0.2) : vec3(0.19, 0.19, 0.2);
      float m = 0.12 + 0.06 * hs;
      vec2 lo = vec2(built(texture2D(uLU, (cell + vec2(-1, 0) + 0.5) / ${LU}.0)) ? -0.2 : m, built(texture2D(uLU, (cell + vec2(0, -1) + 0.5) / ${LU}.0)) ? -0.2 : m);
      vec2 hi = vec2(built(texture2D(uLU, (cell + vec2(1, 0) + 0.5) / ${LU}.0)) ? 1.2 : 1.0 - m, built(texture2D(uLU, (cell + vec2(0, 1) + 0.5) / ${LU}.0)) ? 1.2 : 1.0 - m);
      vec2 c = (lo + hi) * 0.5, hb = (hi - lo) * 0.5 - 0.1;
      float d = length(max(abs(f - c) - hb, 0.0)) - 0.1 + (n1 - 0.5) * 0.08;
      lc = g * (0.8 + 0.35 * n2);
      // early villages are trampled grass and bare earth; later towns are paved over
      float worn = era < 2.5 ? 0.42 + 0.4 * smoothstep(0.35, 0.65, n1) : era < 4.5 ? 0.65 + 0.25 * n1 : 0.92;
      lm = (1.0 - smoothstep(-0.03, 0.03, d)) * worn;
    }
    col = mix(col, lc, lm);
    if (road > 0.5) {
      float w = road < 1.5 ? 0.06 : road < 2.5 ? 0.08 : road < 3.5 ? 0.1 : 0.13;
      float dm = length(f - 0.5) - w * 0.4;
      for (int k = 0; k < 8; k++) {
        vec2 o = k == 0 ? vec2(1,0) : k == 1 ? vec2(-1,0) : k == 2 ? vec2(0,1) : k == 3 ? vec2(0,-1) : k == 4 ? vec2(1,1) : k == 5 ? vec2(-1,1) : k == 6 ? vec2(1,-1) : vec2(-1,-1);
        vec4 nb = texture2D(uLU, (cell + o + 0.5) / ${LU}.0);
        if (!linksRoad(nb)) continue;
        if (k > 3 && (linksRoad(texture2D(uLU, (cell + vec2(o.x, 0.0) + 0.5) / ${LU}.0)) || linksRoad(texture2D(uLU, (cell + vec2(0.0, o.y) + 0.5) / ${LU}.0)))) continue;
        dm = min(dm, segD(f, vec2(0.5), vec2(0.5) + o * 0.5));
      }
      vec3 rc = road < 1.5 ? vec3(0.27, 0.2, 0.12) : road < 2.5 ? vec3(0.3, 0.24, 0.16) : road < 3.5 ? vec3(0.24, 0.23, 0.21) : vec3(0.05, 0.05, 0.06);
      float ra = max(fwidth(dm), 0.004);
      col = mix(col, rc * (0.9 + 0.2 * n2), 1.0 - smoothstep(w * 0.5 - ra, w * 0.5 + ra, dm));
    }
  }
  // water: shallow turquoise near shore, deep blue offshore, foam on the beach line
  float sea = smoothstep(0.0, 0.5, info.g);
  vec3 wcol = mix(vec3(0.05, 0.24, 0.27), vec3(0.008, 0.045, 0.1), sea);
  float foam = smoothstep(0.5, 0.56, wm) * (1.0 - smoothstep(0.56, 0.68, wm)) * (0.6 + 0.4 * sin(uTime * 1.3 + n2 * 9.0)) * (1.0 - smoothstep(0.3, 1.0, pix));
  wcol += foam * 0.22;
  float pack = smoothstep(0.945, 0.975, normalize(vWorld).y + (n1 - 0.5) * 0.03);
  wcol = mix(wcol, vec3(0.72, 0.78, 0.84) * (0.9 + 0.12 * n2), pack * water);
  float wet = max(water, river);
  wcol = mix(wcol, vec3(0.04, 0.17, 0.21), river * (1.0 - water));
  col = mix(col, wcol, wet);
  gWater = wet * (1.0 - pack); gRough = mix(0.93, mix(0.14, 0.62, smoothstep(0.02, 0.3, pix)), smoothstep(0.6, 1.0, gWater)); gWave = 1.0 - smoothstep(0.02, 0.12, pix);
  diffuseColor.rgb = col;
`;
function makeMaterial() {
  const { infoTex, riverTex } = surfaceTextures();
  const colour = groundTexture();
  basePixels = (colour.image.data as Uint8Array).slice();
  uniforms.uColor.value = colour; uniforms.uInfo.value = infoTex; uniforms.uRiver.value = riverTex;
  const lu = new DataTexture(luData, LU, LU, RGBAFormat);
  lu.magFilter = NearestFilter; lu.minFilter = NearestFilter; lu.generateMipmaps = false; lu.needsUpdate = true;
  uniforms.uLU.value = lu;
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aTile; varying vec3 vWorld; varying vec2 vTile; varying float vSlope;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = transformed; vTile = aTile; vSlope = 1.0 - dot(normalize(objectNormal), normalize(transformed));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_COMMON)
      .replace('#include <map_fragment>', GLSL_SURFACE)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (gWater * gWave > 0.01 && uLow < 0.5) {
    vec3 q = P * 5.0 + vec3(uTime * 0.12, uTime * 0.05, uTime * 0.09);
    vec3 gr = vec3(vn(q + vec3(.15,0,0)) - vn(q - vec3(.15,0,0)), vn(q + vec3(0,.15,0)) - vn(q - vec3(0,.15,0)), vn(q + vec3(0,0,.15)) - vn(q - vec3(0,0,.15)));
    vec3 up = normalize(vWorld); gr -= up * dot(gr, up);
    vec3 nw = normalize((viewMatrix * vec4(normalize(up - gr * 0.35), 0.0)).xyz);
    normal = normalize(mix(normal, nw, gWater * gWave));
  }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directSpecular *= mix(1.0, mix(0.6, 0.06, smoothstep(0.02, 0.3, pix)), gWater);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float fres = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 5.0);
  totalEmissiveRadiance += gWater * uSky * (0.05 + 0.6 * fres);`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  { vec3 V = normalize(cameraPosition - vWorld); float rim = 1.0 - max(dot(normalize(vWorld), V), 0.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, pow(rim, 2.2) * uRim); }`);
  };
}
// The land-use window: building, road and era for 512x512 tiles around the camera.
export function updateLandUse(cx: number, cy: number, bT: Uint8Array, lvl: Uint8Array, bE: Uint8Array) {
  const ox = Math.round(cx - LU / 2), oy = Math.max(0, Math.min(H - LU, Math.round(cy - LU / 2)));
  for (let y = 0; y < LU; y++) {
    const ty = oy + y;
    for (let x = 0; x < LU; x++) {
      const t = ty * W + ((((ox + x) % W) + W) % W), o = (y * LU + x) * 4;
      luData[o] = bT[t]; luData[o + 1] = lvl[t]; luData[o + 2] = bE[t];
    }
  }
  uniforms.uLUo.value = [((ox % W) + W) % W, oy];
  (uniforms.uLU.value as DataTexture).needsUpdate = true;
}

const _n = new Vector3(), _e = new Vector3(), _s = new Vector3(), _a = new Vector3(), _b = new Vector3(), _Y = new Vector3(0, 1, 0);
function vertexAt(tx: number, ty: number, d: number, pos: number[], nor: number[], drop = 0) {
  normalAt(tx, ty, _n);
  const h = Math.max(0, heightAt(tx, ty));
  pos.push(_n.x * (1 + h - drop), _n.y * (1 + h - drop), _n.z * (1 + h - drop));
  // normal from the slope of the height field
  const hx = (Math.max(0, heightAt(tx + d, ty)) - Math.max(0, heightAt(tx - d, ty))) / (2 * d);
  const hy = (Math.max(0, heightAt(tx, ty + d)) - Math.max(0, heightAt(tx, ty - d))) / (2 * d);
  _e.crossVectors(_Y, _n).normalize(); _s.crossVectors(_e, _n);
  const lat = Math.asin(_n.y);
  _a.copy(_e).multiplyScalar(TILE * Math.cos(lat)).addScaledVector(_n, hx);
  _b.copy(_s).multiplyScalar(TILE).addScaledVector(_n, hy);
  _a.cross(_b).normalize();
  if (_a.dot(_n) < 0) _a.negate();
  nor.push(_a.x, _a.y, _a.z);
}
function patch(x: number, y: number, width: number, height: number, depth: number) {
  const divisions = depth <= 1 ? 32 : 16;
  const pos: number[] = [], nor: number[] = [], tile: number[] = [], indices: number[] = [];
  const d = Math.max(.3, width / divisions * .5), R = divisions + 1;
  for (let j = 0; j <= divisions; j++)
    for (let i = 0; i <= divisions; i++) {
      const tx = x + (width * i) / divisions, ty = y + (height * j) / divisions;
      vertexAt(tx, ty, d, pos, nor);
      tile.push(tx, ty);
      if (i && j) {
        const c = j * R + i, a = c - R - 1;
        indices.push(a, c - 1, a + 1, a + 1, c - 1, c);
      }
    }
  // skirts hang below the edges so neighbouring patches of different detail never show a crack
  const edge: number[] = [];
  for (let i = 0; i <= divisions; i++) edge.push(i);
  for (let j = 1; j <= divisions; j++) edge.push(j * R + divisions);
  for (let i = divisions - 1; i >= 0; i--) edge.push(divisions * R + i);
  for (let j = divisions - 1; j >= 0; j--) edge.push(j * R);
  const base = pos.length / 3;
  for (const v of edge) {
    const k = v * 3, s = 1 - .0025;
    pos.push(pos[k] * s, pos[k + 1] * s, pos[k + 2] * s); nor.push(nor[k], nor[k + 1], nor[k + 2]);
    tile.push(tile[v * 2], tile[v * 2 + 1]);
  }
  for (let k = 0; k < edge.length - 1; k++) {
    const a = edge[k], b = edge[k + 1], c = base + k, e = base + k + 1;
    indices.push(a, c, b, b, c, e, a, b, c, b, e, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  geometry.setAttribute('aTile', new Float32BufferAttribute(tile, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
export class Terrain {
  group = new Group();
  constructor() {
    if (!uniforms.uColor.value) makeMaterial();
  }
  private owners?: Int16Array;
  private showTerritory = false;
  private climateKey = '';
  overlay(enabled: boolean, shocks: boolean, historicOwners?: Int16Array) {
    const droughts = shocks ? conditions().droughts : [];
    const key = droughts.map((d) => d.x + ',' + d.y + ',' + d.r).join('/');
    const owners = historicOwners ?? ownership();
    if (key === this.climateKey && enabled === this.showTerritory && (!enabled || owners === this.owners)) return;
    this.climateKey = key; this.owners = owners; this.showTerritory = enabled;
    const texture = uniforms.uColor.value as DataTexture, data = texture.image.data as Uint8Array;
    data.set(basePixels);
    if (enabled) {
      const colours = polityColours();
      for (let i = 0; i < owners.length; i++) {
        const c = colours[owners[i]];
        if (!c) continue;
        const a = owners[i] !== owners[i + 1] || owners[i] !== owners[i + W] ? 0.8 : 0.42;
        for (let j = 0; j < 3; j++) data[i * 4 + j] = basePixels[i * 4 + j] * (1 - a) + c[j] * a;
      }
    }
    for (const dry of droughts) {
      for (let y = Math.max(0, dry.y - dry.r); y < Math.min(H, dry.y + dry.r); y++)
        for (let x = Math.max(0, dry.x - dry.r); x < Math.min(W, dry.x + dry.r); x++) {
          const tile = y * W + x, dist = Math.hypot(x - dry.x, y - dry.y);
          if (dist >= dry.r || earth.biome[tile] <= 2) continue;
          const fade = 0.7 * Math.min(1, (dry.r - dist) / 5);
          for (let j = 0; j < 3; j++) data[tile * 4 + j] = data[tile * 4 + j] * (1 - fade) + [214, 168, 98][j] * fade;
        }
    }
    texture.needsUpdate = true;
  }
  private meshes = new Map<string, Mesh>();
  /** A god reshaped land: new colours, water and heights, and rebuild the ground there. */
  terrainChanged(tiles: number[]) {
    if (!tiles.length) return;
    updateHeights(tiles);
    const colour = uniforms.uColor.value as DataTexture, cd = colour.image.data as Uint8Array;
    const info = uniforms.uInfo.value as DataTexture, id = info.image.data as Uint8Array, b = earth.biome;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (const t of tiles) {
      const c = GROUND[b[t]]; for (let k = 0; k < 3; k++) { basePixels[t * 4 + k] = c[k]; cd[t * 4 + k] = c[k]; }
      const x = t % W, y = (t / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (x1 - x0 > W / 2) { x0 = 0; x1 = W - 1; }
    // water, sea depth, elevation and ice around the change
    const R = 8;
    for (let y = Math.max(0, y0 - R); y <= Math.min(H - 1, y1 + R); y++) for (let x = x0 - R; x <= x1 + R; x++) {
      const i = y * W + (((x % W) + W) % W), wet = isWater(b[i]);
      id[i * 4] = wet ? 255 : 0; id[i * 4 + 2] = earth.elev[i]; id[i * 4 + 3] = b[i] === Bi.ICE ? 255 : 0;
      if (!wet) { id[i * 4 + 1] = 0; continue; }
      let d = 20;
      for (let dy = -6; dy <= 6 && d > 1; dy++) for (let dx = -6; dx <= 6; dx++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; if (!isWater(b[yy * W + (((x + dx) % W) + W) % W])) d = Math.min(d, Math.max(1, Math.round(Math.hypot(dx, dy)))); }
      id[i * 4 + 1] = Math.min(255, (b[i] === Bi.LAKE ? Math.min(d, 3) : d) * 12);
    }
    colour.needsUpdate = true; info.needsUpdate = true;
    // throw away ground patches that overlap the change; they rebuild on the next update
    for (const [key, mesh] of this.meshes) {
      const [px, py, depth] = key.split('/').map(Number), pw = W / 8 / 2 ** depth, ph = H / 4 / 2 ** depth;
      if (px > x1 + 2 || px + pw < x0 - 2 || py > y1 + 2 || py + ph < y0 - 2) continue;
      this.group.remove(mesh); mesh.geometry.dispose(); this.meshes.delete(key);
    }
  }
  update(eye: Vector3) {
    const visible = new Set<string>();
    const centre = new Vector3();
    const visit = (x: number, y: number, w: number, h: number, depth: number) => {
      normalAt(x + w / 2, y + h / 2, centre);
      const span = (w * Math.PI * 2) / W;
      if (depth < MAXDEPTH && centre.distanceTo(eye) < span * 1.6) {
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) visit(x + (i * w) / 2, y + (j * h) / 2, w / 2, h / 2, depth + 1);
        return;
      }
      // skip patches on the far side of the planet
      if (centre.dot(eye) / eye.length() < -.5) return;
      const key = x + '/' + y + '/' + depth;
      visible.add(key);
      if (!this.meshes.has(key)) {
        const mesh = patch(x, y, w, h, depth);
        this.meshes.set(key, mesh);
        this.group.add(mesh);
      }
    };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) visit((i * W) / 8, (j * H) / 4, W / 8, H / 4, 0);
    for (const [key, mesh] of this.meshes)
      if (!visible.has(key)) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
        this.meshes.delete(key);
      }
  }
}
export { GROUND };

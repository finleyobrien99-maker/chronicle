// Low-poly models for every kind of building, tree and traveller, built from simple parts with
// colours baked in. One unit is one map tile; +y is up.
import {
  BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Float32BufferAttribute,
  IcosahedronGeometry, SphereGeometry, Color, LatheGeometry, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bd } from '../shared/data';

const C = {
  thatch: 0xc19a52, thatchD: 0x9c7a3c, mud: 0xa8825c, timber: 0xd8c49c, beam: 0x5e4029, plaster: 0xe6dcc4, brick: 0xa2563c,
  brickD: 0x7e3f2c, tile: 0xa5452f, tileD: 0x8a3826, slate: 0x4e5662, stone: 0xb9b1a0, stoneD: 0x86806f, wood: 0x7a5233,
  woodD: 0x553823, gold: 0xd9b04a, white: 0xeeeae0, concrete: 0xb6b8ba, glass: 0x5d7d96, dark: 0x2e2c2a, red: 0xb5413a,
  blue: 0x3f6ea6, yellow: 0xd8b44a, green: 0x4f7d3a, rope: 0xcbb68a, sand: 0xc9b083, water: 0x3a7290, iron: 0x55585c,
  leaf: 0x4a7a35, pine: 0x2c5236, jungle: 0x2d6a2c, acacia: 0x6e8a3a, bark: 0x5b4130, rock: 0x8a857c, wool: 0xe8e4da,
};
type G = BufferGeometry;
class Kit {
  parts: G[] = [];
  private c = new Color();
  add(g: G, col: number, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    let geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    if (rx) geo.rotateX(rx); if (rz) geo.rotateZ(rz); if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    this.c.setHex(col);
    const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = this.c.r; arr[i * 3 + 1] = this.c.g; arr[i * 3 + 2] = this.c.b; }
    geo.setAttribute('color', new Float32BufferAttribute(arr, 3));
    this.parts.push(geo);
    return this;
  }
  box(w: number, h: number, d: number, col: number, x = 0, y = 0, z = 0, ry = 0) { return this.add(new BoxGeometry(w, h, d).translate(0, h / 2, 0), col, x, y, z, ry); }
  cyl(rt: number, rb: number, h: number, seg: number, col: number, x = 0, y = 0, z = 0) { return this.add(new CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0), col, x, y, z); }
  cone(r: number, h: number, seg: number, col: number, x = 0, y = 0, z = 0, ry = 0) { return this.add(new ConeGeometry(r, h, seg).translate(0, h / 2, 0), col, x, y, z, ry); }
  // a pitched roof: ridge along x
  gable(w: number, d: number, h: number, col: number, x = 0, y = 0, z = 0, ry = 0) {
    const hw = w / 2, hd = d / 2;
    const v = [
      -hw, 0, -hd, hw, 0, -hd, hw, h, 0, -hw, 0, -hd, hw, h, 0, -hw, h, 0, // north slope
      -hw, 0, hd, -hw, h, 0, hw, h, 0, -hw, 0, hd, hw, h, 0, hw, 0, hd, // south slope
      -hw, 0, -hd, -hw, h, 0, -hw, 0, hd, hw, 0, -hd, hw, 0, hd, hw, h, 0, // gable ends
      -hw, 0, -hd, -hw, 0, hd, hw, 0, hd, -hw, 0, -hd, hw, 0, hd, hw, 0, -hd, // underside
    ];
    // flip every triangle so the faces point outwards
    for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) { const t = v[i + 3 + k]; v[i + 3 + k] = v[i + 6 + k]; v[i + 6 + k] = t; }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    return this.add(g, col, x, y, z, ry);
  }
  pyramid(w: number, h: number, col: number, x = 0, y = 0, z = 0) { return this.add(new ConeGeometry(w * .7071, h, 4).rotateY(Math.PI / 4).translate(0, h / 2, 0), col, x, y, z); }
  ball(r: number, col: number, x = 0, y = 0, z = 0, detail = 0) { return this.add(new IcosahedronGeometry(r, detail), col, x, y, z); }
  dome(r: number, col: number, x = 0, y = 0, z = 0) { return this.add(new SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), col, x, y, z); }
  rock(r: number, col: number, x = 0, y = 0, z = 0, sy = .6) { return this.add(new DodecahedronGeometry(r, 0).scale(1, sy, 1), col, x, y, z); }
  build() {
    const g = mergeGeometries(this.parts, false)!;
    g.computeBoundingSphere();
    return g;
  }
}
function rnd(seed: number) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

// ---------- houses: a cluster per tile, styled by the age they were built in ----------
function hut(k: Kit, x: number, z: number, s: number, r: () => number) {
  k.cyl(.11 * s, .12 * s, .1 * s, 7, C.mud, x, 0, z).cone(.16 * s, .15 * s, 7, r() < .5 ? C.thatch : C.thatchD, x, .095 * s, z);
}
function cottage(k: Kit, x: number, z: number, ry: number, s: number, r: () => number, stone: boolean) {
  const w = .22 * s, d = .15 * s, h = .11 * s, c = Math.cos(ry), sn = Math.sin(ry);
  k.box(w, h, d, stone ? C.stone : r() < .5 ? C.timber : C.mud, x, 0, z, ry);
  k.gable(w * 1.12, d * 1.2, .09 * s, stone ? (r() < .5 ? C.tile : C.slate) : r() < .6 ? C.thatch : C.tile, x, h, z, ry);
  if (r() < .5) k.box(.025 * s, .06 * s, .025 * s, C.stoneD, x + c * w * .3, h + .03 * s, z - sn * w * .3);
}
function townhouse(k: Kit, x: number, z: number, ry: number, s: number, r: () => number, brick: boolean) {
  const w = .2 * s, d = .17 * s, h = (.2 + r() * .08) * s;
  k.box(w, h, d, brick ? (r() < .5 ? C.brick : C.brickD) : r() < .5 ? C.plaster : C.timber, x, 0, z, ry);
  k.gable(w * 1.05, d * 1.12, .08 * s, brick ? C.slate : r() < .7 ? C.tile : C.tileD, x, h, z, ry);
  k.box(.022 * s, .07 * s, .022 * s, C.brickD, x + .05 * s, h + .02 * s, z);
}
function block(k: Kit, x: number, z: number, s: number, r: () => number) {
  const w = .24 * s, h = (.32 + r() * .4) * s, col = r() < .5 ? C.concrete : r() < .5 ? C.brick : C.plaster;
  k.box(w, h, w, col, x, 0, z);
  for (let y = .06; y < h / s - .03; y += .07) k.box(w * 1.01, .022 * s, w * 1.01, C.glass, x, y * s, z);
  k.box(w * .4, .04 * s, w * .4, C.iron, x, h, z);
}
const houseCache = new Map<string, G>();
export function houseModel(era: number, variant: number) {
  const key = era + ':' + variant;
  let g = houseCache.get(key);
  if (g) return g;
  const k = new Kit(), r = rnd(variant * 31 + era * 7 + 3);
  const spots = (n: number, spread: number) => { const out: [number, number][] = []; for (let i = 0; i < n * 6 && out.length < n; i++) { const x = (r() - .5) * spread, z = (r() - .5) * spread; if (out.every(([a, b]) => Math.hypot(a - x, b - z) > .23)) out.push([x, z]); } return out; };
  if (era <= 1) for (const [x, z] of spots(4 + (variant % 2), .62)) hut(k, x, z, .9 + r() * .3, r);
  else if (era <= 3) for (const [x, z] of spots(3 + (variant % 2), .6)) cottage(k, x, z, Math.floor(r() * 4) * Math.PI / 2 + (r() - .5) * .3, 1, r, era === 3);
  else if (era <= 6) { for (const z of [-.2, .2]) for (const x of [-.22, 0, .22]) if (r() < .85) townhouse(k, x, z, 0, 1, r, era >= 6); }
  else if (era === 7) { for (const z of [-.2, .2]) { k.box(.72, .26, .17, r() < .5 ? C.brick : C.brickD, 0, 0, z); k.gable(.74, .19, .07, C.slate, 0, .26, z); for (let x = -.3; x <= .31; x += .15) k.box(.02, .07, .02, C.brickD, x, .3, z); } }
  else for (const [x, z] of [[-.18, -.18], [.18, .18], [.18, -.18], [-.18, .18]].slice(0, 2 + (variant % 3))) block(k, x, z, 1, r);
  g = k.build(); houseCache.set(key, g); return g;
}

// ---------- everything else ----------
const cache = new Map<string, G>();
export function buildingModel(type: number, era: number, variant: number): G {
  if (type === Bd.HOUSE) return houseModel(era, variant % 3);
  const style = era <= 1 ? 0 : era <= 4 ? 1 : era <= 6 ? 2 : 3;
  const key = type + ':' + style + ':' + (variant % 2);
  let g = cache.get(key);
  if (g) return g;
  const k = new Kit(), r = rnd(type * 13 + style * 5 + variant);
  switch (type) {
    case Bd.CENTRE:
      if (style === 0) { k.cyl(.26, .28, .08, 9, C.sand); k.cyl(.17, .19, .14, 9, C.mud, 0, .05).cone(.25, .24, 9, C.thatch, 0, .18); k.cyl(.012, .012, .5, 4, C.beam, .22, 0, .1).box(.1, .06, .005, C.red, .27, .42, .1); }
      else if (style <= 2) { k.box(.7, .02, .7, C.stone); k.box(.34, .2, .24, style === 1 ? C.timber : C.stone, 0, .02).gable(.38, .28, .14, style === 1 ? C.thatch : C.tile, 0, .22); k.box(.07, .32, .07, C.stone, .14, .02, .16).pyramid(.1, .1, C.tile, .14, .34, .16); k.cyl(.06, .07, .05, 8, C.stoneD, -.2, .02, .2); }
      else { k.box(.75, .02, .75, C.stoneD); k.box(.42, .3, .28, C.stone, 0, .02).box(.44, .03, .3, C.white, 0, .32); k.box(.08, .5, .08, C.stone, 0, .02, -.18).pyramid(.12, .14, C.slate, 0, .52, -.18); }
      break;
    case Bd.GRANARY:
      k.cyl(.17, .19, .2, 10, style >= 2 ? C.stone : C.mud).cone(.23, .17, 10, C.thatch, 0, .2);
      k.cyl(.12, .13, .15, 10, style >= 2 ? C.stone : C.mud, .23, 0, .2).cone(.16, .12, 10, C.thatchD, .23, .15, .2);
      break;
    case Bd.TEMPLE:
      if (style <= 1) { k.box(.62, .1, .62, C.mud).box(.46, .1, .46, C.mud, 0, .1).box(.3, .1, .3, C.sand, 0, .2).box(.14, .1, .14, C.white, 0, .3).box(.08, .03, .3, C.stoneD, 0, 0, .35); }
      else { k.box(.6, .05, .4, C.stone).box(.56, .03, .36, C.white, 0, .05); for (let x = -.24; x <= .25; x += .08) for (const z of [-.15, .15]) k.cyl(.018, .02, .2, 6, C.white, x, .08, z); k.box(.58, .03, .38, C.white, 0, .28).gable(.6, .4, .09, style >= 3 ? C.slate : C.tile, 0, .31); }
      break;
    case Bd.PALACE:
      k.box(.86, .04, .86, C.stoneD).box(.5, .26, .4, C.stone, 0, .04).gable(.52, .42, .12, style >= 2 ? C.slate : C.tile, 0, .3);
      for (const [x, z] of [[-.33, -.33], [.33, -.33], [-.33, .33], [.33, .33]]) k.cyl(.07, .08, .38, 8, C.stone, x, .04, z).cone(.1, .14, 8, style >= 2 ? C.slate : C.tile, x, .42, z);
      k.box(.04, .2, .7, C.stoneD, -.33, .04).box(.04, .2, .7, C.stoneD, .33, .04).box(.7, .2, .04, C.stoneD, 0, .04, -.33).box(.25, .2, .04, C.stoneD, -.22, .04, .33).box(.25, .2, .04, C.stoneD, .22, .04, .33);
      k.cyl(.008, .008, .2, 4, C.beam, 0, .42).box(.1, .06, .005, C.gold, .05, .55);
      break;
    case Bd.WORKSHOP: case Bd.LOOM:
      k.box(.42, .14, .26, style >= 2 ? C.brick : C.timber).gable(.46, .3, .1, style >= 2 ? C.slate : C.thatch, 0, .14).box(.04, .12, .04, C.stoneD, .14, .16, .05);
      k.box(.18, .06, .12, C.wood, -.14, 0, .25).cyl(.035, .035, .08, 7, C.woodD, .2, 0, .26);
      break;
    case Bd.KILN:
      k.dome(.17, C.brickD, -.08, 0, 0).cyl(.035, .05, .26, 7, C.brick, .1, 0, 0).box(.2, .06, .14, C.wood, -.1, 0, .25);
      break;
    case Bd.FORGE:
      k.box(.36, .13, .28, C.stone).gable(.4, .32, .09, C.slate, 0, .13).box(.07, .22, .07, C.stoneD, .12, .1, -.05).box(.12, .07, .08, C.iron, -.12, 0, .22);
      break;
    case Bd.MINE: case Bd.QUARRY:
      k.rock(.3, C.rock, 0, 0, 0, .55).rock(.2, C.stoneD, .22, 0, -.15, .7).box(.12, .1, .06, C.dark, -.05, 0, .26);
      k.box(.02, .14, .02, C.wood, -.11, 0, .29).box(.02, .14, .02, C.wood, .01, 0, .29).box(.15, .02, .03, C.wood, -.05, .13, .29);
      if (type === Bd.QUARRY) k.box(.3, .04, .2, C.stone, .1, 0, .2).box(.12, .06, .1, C.white, -.25, 0, -.2);
      else k.box(.1, .04, .18, C.iron, .2, 0, .25);
      break;
    case Bd.MARKET:
      k.box(.74, .015, .74, C.stone);
      for (const [x, z, col] of [[-.2, -.2, C.red], [.2, -.2, C.yellow], [-.2, .2, C.blue], [.2, .2, C.red], [0, 0, C.yellow]] as const) {
        k.box(.16, .05, .12, C.wood, x, 0, z);
        for (const [a, b] of [[-.07, -.05], [.07, -.05], [-.07, .05], [.07, .05]]) k.box(.012, .13, .012, C.woodD, x + a, 0, z + b);
        k.gable(.2, .16, .04, col, x, .13, z);
      }
      break;
    case Bd.DOCK:
      k.box(.16, .025, .9, C.wood, 0, .01, .1).box(.7, .025, .14, C.wood, 0, .01, .5);
      for (let z = -.3; z <= .55; z += .17) k.cyl(.018, .018, .06, 5, C.woodD, .09, -.03, z).cyl(.018, .018, .06, 5, C.woodD, -.09, -.03, z);
      k.box(.1, .05, .26, C.woodD, .22, 0, .1).cyl(.008, .008, .24, 4, C.beam, .22, .04, .1).box(.005, .14, .1, C.white, .23, .1, .1);
      k.box(.2, .1, .16, C.timber, -.24, 0, -.25).gable(.22, .18, .07, C.tile, -.24, .1, -.25);
      break;
    case Bd.BARRACKS:
      k.box(.56, .12, .2, style >= 2 ? C.stone : C.timber, 0, 0, -.18).gable(.6, .24, .08, style >= 2 ? C.slate : C.thatch, 0, .12, -.18);
      k.box(.7, .08, .03, C.woodD, 0, 0, .34).box(.03, .08, .5, C.woodD, -.34, 0, .1).box(.03, .08, .5, C.woodD, .34, 0, .1);
      k.cyl(.007, .007, .32, 4, C.beam, .25, 0, .2).box(.09, .05, .005, C.red, .3, .26, .2);
      break;
    case Bd.LIBRARY:
      k.box(.56, .04, .44, C.stone).box(.46, .22, .32, C.white, 0, .04).dome(.14, C.slate, 0, .26);
      for (let x = -.18; x <= .19; x += .09) k.cyl(.016, .016, .2, 6, C.white, x, .04, .2);
      break;
    case Bd.HOSPITAL:
      k.box(.6, .26, .36, C.white).box(.2, .32, .2, C.white, .2, 0, .14).box(.16, .012, .04, C.red, 0, .26).box(.04, .012, .16, C.red, 0, .26);
      break;
    case Bd.UNI:
      for (const [x, z, w, d] of [[0, -.26, .64, .14], [-.26, .06, .14, .5], [.26, .06, .14, .5]] as const) k.box(w, .2, d, C.stone, x, 0, z).gable(w, d + .03, .07, C.slate, x, .2, z, w < d ? Math.PI / 2 : 0);
      k.box(.12, .44, .12, C.stone, 0, 0, -.26).pyramid(.15, .16, C.slate, 0, .44, -.26).box(.5, .01, .3, C.green, 0, 0, .1);
      break;
    case Bd.FACTORY:
      k.box(.62, .16, .44, C.brick);
      for (let x = -.22; x <= .23; x += .15) k.gable(.15, .46, .07, C.slate, x, .16, 0, Math.PI / 2);
      k.cyl(.04, .05, .62, 8, C.brickD, .24, 0, -.24).cyl(.035, .045, .5, 8, C.brickD, .12, 0, -.26).box(.16, .08, .16, C.iron, -.3, 0, .3);
      break;
    case Bd.STATION:
      k.box(.8, .1, .18, C.brick, 0, 0, -.15).gable(.84, .22, .06, C.slate, 0, .1, -.15).box(.9, .03, .12, C.stoneD, 0, 0, .1);
      k.box(.9, .012, .02, C.iron, 0, .03, .22).box(.9, .012, .02, C.iron, 0, .03, .3).box(.3, .1, .09, C.red, .1, .03, .26);
      break;
    case Bd.POWER: {
      const prof: Vector2[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push(new Vector2(.15 - .06 * Math.sin(t * Math.PI) + .02 * t, t * .5)); }
      k.add(new LatheGeometry(prof, 12), C.concrete, -.18, 0, -.1).add(new LatheGeometry(prof, 12), C.concrete, .2, 0, .14);
      k.box(.22, .18, .2, C.brick, .2, 0, -.24).cyl(.03, .035, .55, 8, C.brickD, .27, 0, -.28);
      break;
    }
    case Bd.RUIN:
      k.box(.3, .1, .05, C.stoneD, -.05, 0, -.2).box(.05, .16, .26, C.stoneD, -.22, 0, 0).box(.12, .06, .05, C.stone, .2, 0, .15).rock(.06, C.stone, .1, 0, -.05).cyl(.03, .03, .2, 6, C.stone, .22, 0, -.2);
      break;
    case Bd.WALL:
      k.cyl(.12, .13, .3, 8, C.stone).cyl(.14, .14, .04, 8, C.stoneD, 0, .3);
      break;
    case Bd.LUMBER:
      for (let i = 0; i < 4; i++) k.add(new CylinderGeometry(.035, .035, .4, 7), C.bark, -.1, .035 + (i % 2) * .06, -.15 + (i >> 1) * .07 + (i % 2) * .035, 0, 0, Math.PI / 2);
      k.box(.22, .1, .16, C.wood, .18, 0, .16).gable(.24, .18, .07, C.thatch, .18, .1, .16).cyl(.06, .07, .05, 7, C.wood, -.2, 0, .22);
      break;
    case Bd.WELL:
      k.cyl(.11, .12, .07, 10, C.stone).cyl(.085, .085, .072, 10, C.water, 0, .001);
      k.box(.02, .17, .02, C.wood, -.09).box(.02, .17, .02, C.wood, .09).gable(.24, .14, .06, C.thatch, 0, .17);
      break;
    case Bd.GUILDHALL:
      k.box(.5, .1, .3, C.stone).box(.5, .16, .3, C.timber, 0, .1);
      for (let x = -.22; x <= .23; x += .11) k.box(.015, .16, .305, C.beam, x, .1);
      k.gable(.54, .34, .18, C.tile, 0, .26).cyl(.007, .007, .2, 4, C.beam, .2, .4, 0).box(.08, .05, .005, C.gold, .24, .54, 0);
      break;
    default:
      k.box(.4, .16, .3, C.timber).gable(.44, .34, .1, C.tile, 0, .16);
  }
  g = k.build(); cache.set(key, g); return g;
}
// a straight run of wall from one tower to the next, along +x from 0 to 1
let wallSeg: G | null = null;
export function wallSegment() {
  if (wallSeg) return wallSeg;
  const k = new Kit();
  k.box(1, .2, .07, C.stone, .5).box(1, .03, .09, C.stoneD, .5, .2);
  for (let x = .08; x < 1; x += .14) k.box(.05, .04, .09, C.stoneD, x, .23);
  return wallSeg = k.build();
}

// ---------- trees and rocks ----------
export const enum Tr { PINE, BROAD, JUNGLE, ACACIA, BUSH, ROCK, PALM }
const treeCache: G[] = [];
export function treeModel(t: Tr) {
  if (treeCache[t]) return treeCache[t];
  const k = new Kit();
  switch (t) {
    case Tr.PINE: k.cyl(.012, .016, .06, 5, C.bark).cone(.065, .12, 6, C.pine, 0, .04).cone(.05, .1, 6, C.pine, 0, .1).cone(.032, .08, 6, C.pine, 0, .16); break;
    case Tr.BROAD: k.cyl(.012, .016, .08, 5, C.bark).ball(.065, C.leaf, 0, .12).ball(.045, C.leaf, .035, .1, .02); break;
    case Tr.JUNGLE: k.cyl(.014, .018, .14, 5, C.bark).ball(.075, C.jungle, 0, .18).ball(.055, C.jungle, -.04, .15, .03); break;
    case Tr.ACACIA: k.cyl(.009, .012, .1, 5, C.bark).add(new CylinderGeometry(.09, .06, .035, 7), C.acacia, 0, .115); break;
    case Tr.BUSH: k.ball(.04, C.acacia, 0, .02); break;
    case Tr.ROCK: k.rock(.06, C.rock, 0, 0, 0, .7); break;
    case Tr.PALM: k.cyl(.009, .013, .17, 5, C.bark).cone(.075, .04, 6, C.jungle, 0, .16); break;
  }
  return treeCache[t] = k.build();
}

// ---------- people, animals and travellers ----------
export function personModel(part: 'body' | 'head' | 'all') {
  const k = new Kit();
  if (part !== 'head') k.box(.022, .045, .016, 0x4a3c30, 0, 0).box(.032, .045, .02, 0xffffff, 0, .045).box(.04, .012, .022, 0xffffff, 0, .078);
  if (part !== 'body') k.ball(.016, 0xd9a47c, 0, .104, 0, 1);
  return k.build();
}
export function sheepModel() {
  const k = new Kit();
  k.box(.05, .03, .03, C.wool, 0, .015).box(.016, .02, .02, C.dark, .03, .028).box(.008, .016, .008, C.dark, -.016, 0, .01).box(.008, .016, .008, C.dark, .016, 0, -.01);
  return k.build();
}
export function cartModel() {
  const k = new Kit();
  k.box(.12, .04, .07, C.wood, 0, .025).add(new CylinderGeometry(.024, .024, .012, 8), C.woodD, -.03, .024, .045, 0, Math.PI / 2).add(new CylinderGeometry(.024, .024, .012, 8), C.woodD, -.03, .024, -.045, 0, Math.PI / 2);
  k.gable(.1, .08, .04, C.white, 0, .065).box(.05, .05, .03, C.bark, .1, 0);
  return k.build();
}
export function campaignStandard() {
  const kit = new Kit();
  kit.cyl(.006,.007,.22,5,C.woodD,0,.02);
  kit.box(.12,.073,.007,0xffffff,.06,.20);
  kit.box(.085,.014,.008,C.white,.043,.158);
  return kit.build();
}
export function tentModel() {
  return new Kit().gable(.28,.22,.18,C.white,0,0).build();
}
export function boatModel() {
  const k = new Kit();
  k.box(.2, .04, .07, C.wood, 0, 0).box(.06, .04, .05, C.wood, .11, 0).cyl(.005, .005, .2, 4, C.beam, 0, .04).box(.005, .13, .11, C.white, .005, .08);
  return k.build();
}
export function bannerModel() {
  const k = new Kit();
  for (const [x, z] of [[0, 0], [-.05, .04], [.05, .04], [-.05, -.04], [.05, -.04], [0, .08]]) k.box(.022, .07, .016, 0xffffff, x, 0, z).ball(.012, 0xe0b090, x, .08, z);
  k.cyl(.004, .004, .2, 4, C.beam, .08, 0, 0).box(.006, .05, .07, 0xffffff, .08, .14, .035);
  return k.build();
}

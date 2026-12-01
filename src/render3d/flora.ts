// Trees, scrub and boulders scattered over the land near the camera, thinned out where people
// have built, farmed or cut roads.
import { Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { Bi, H, W } from '../shared/data';
import { earth, world } from './adapter';
import { frameAt, hash01, isLand } from './height';
import { Tr, treeModel } from './models';

// per biome: [kind, trees per tile]
const MIX: [Tr, number][][] = [];
MIX[Bi.TAIGA] = [[Tr.PINE, 8], [Tr.ROCK, .15]];
MIX[Bi.FOREST] = [[Tr.BROAD, 6.5], [Tr.PINE, 1.5]];
MIX[Bi.JUNGLE] = [[Tr.JUNGLE, 9], [Tr.PALM, .8]];
MIX[Bi.SAV] = [[Tr.ACACIA, 1.6], [Tr.BUSH, 2]];
MIX[Bi.GRASS] = [[Tr.BROAD, .7], [Tr.BUSH, 1.2]];
MIX[Bi.STEPPE] = [[Tr.BUSH, 1.3], [Tr.ROCK, .1]];
MIX[Bi.DESERT] = [[Tr.ROCK, .35], [Tr.BUSH, .25]];
MIX[Bi.TUNDRA] = [[Tr.BUSH, .8], [Tr.ROCK, .5]];
MIX[Bi.MOUNT] = [[Tr.PINE, 2.2], [Tr.ROCK, 2]];
const CAP: number[] = [36000, 30000, 30000, 9000, 16000, 12000, 5000];
const TINT: number[][] = [[.8, 1.15], [.8, 1.2], [.85, 1.15], [.85, 1.2], [.8, 1.2], [.85, 1.1], [.85, 1.15]];

export class Flora {
  meshes: InstancedMesh[] = [];
  density = 1;
  private key = '';
  private m = new Matrix4();
  private c = new Color();
  constructor(parent: { add: (...o: InstancedMesh[]) => unknown }) {
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: .9, flatShading: true });
    for (let k = 0; k <= Tr.PALM; k++) {
      const mesh = new InstancedMesh(treeModel(k), mat, CAP[k]);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.setColorAt(0, this.c.setRGB(1, 1, 1));
      this.meshes.push(mesh);
    }
    parent.add(...this.meshes);
  }
  hide() { for (const m of this.meshes) m.count = 0; this.key = ''; }
  reset() { this.key = ''; }
  update(cx: number, cy: number, distance: number, version: number) {
    if (distance > .1) { this.hide(); return; }
    const R = Math.round(Math.max(12, Math.min(38, distance / .0031 * 1.7)));
    const key = [Math.round(cx / 3), Math.round(cy / 3), R, version, this.density].join('/');
    if (key === this.key) return;
    this.key = key;
    for (const m of this.meshes) m.count = 0;
    const bT = world.buildings, lvl = world.roads, b = earth.biome, x0 = Math.round(cx), y0 = Math.round(cy);
    for (let dy = -R; dy <= R; dy++) {
      const ty = y0 + dy; if (ty < 0 || ty >= H) continue;
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > R * R) continue;
        const tx = ((x0 + dx) % W + W) % W, t = ty * W + tx, mix = MIX[b[t]];
        if (!mix || bT[t] || lvl[t]) continue;
        // clearings around farms and towns
        let near = 0;
        for (const [ox, oy] of NB8) { const n = Math.min(H - 1, Math.max(0, ty + oy)) * W + ((tx + ox + W) % W); if (bT[n]) near++; }
        const thin = near ? Math.max(.1, .55 - near * .1) : 1;
        const river = earth.river[t] ? .55 : 1;
        for (const [kind, per] of mix) {
          const n = Math.floor(per * thin * river * this.density + hash01(t, kind * 7 + 1));
          const mesh = this.meshes[kind];
          for (let i = 0; i < n && mesh.count < CAP[kind]; i++) {
            const px = tx + .06 + .88 * hash01(t, kind * 97 + i * 2), py = ty + .06 + .88 * hash01(t + 1, kind * 97 + i * 2 + 1);
            if (!isLand(px, py)) continue;
            const s = .75 + hash01(t, i * 13 + kind) * .6;
            frameAt(px, py, this.m, s, hash01(t, i * 5 + kind * 3) * 6.283, -.00002);
            mesh.setMatrixAt(mesh.count, this.m);
            const [lo, hi] = TINT[kind], v = lo + (hi - lo) * hash01(t, i * 3 + 11);
            mesh.setColorAt(mesh.count++, this.c.setRGB(v * (.95 + .1 * hash01(t, i)), v, v * .95));
          }
        }
      }
    }
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
const NB8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];


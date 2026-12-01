import {
  Color,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  Scene,
  Matrix4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { W, JOBS } from '../shared/data';
import { frameAt } from './height';
import { walkerAt, localHour, type Spot } from '../shared/time';
import { G, nowDay } from '../state';
import { personModel } from './models';
const spot: Spot = { x: 0, y: 0, state: 0, dx: 0, dy: 0 };

const limit = 1600;
export type WalkerQuery = (x: number, y: number, extent: number) => Promise<number[]>;
export class LocalPeople {
  mesh = new InstancedMesh(personModel('body'), new MeshStandardMaterial({ vertexColors: true, roughness: .8, flatShading: true }), limit);
  heads = new InstancedMesh(personModel('head'), new MeshStandardMaterial({ vertexColors: true, roughness: .7 }), limit);
  private ids = new InstancedMesh(personModel('all'), new MeshBasicMaterial({ toneMapped: false }), limit);
  private picking = new Scene();
  private depth = new MeshBasicMaterial({ colorWrite: false });
  private target = new WebGLRenderTarget(1, 1);
  private pixels = new Uint8Array(4);
  private uids: number[] = [];
  private rows: number[] = [];
  private pending = false;
  private lastQuery = -Infinity;
  private m = new Matrix4();
  private color = new Color();
  constructor(private query: WalkerQuery) {
    this.mesh.count = this.ids.count = 0;
    this.mesh.frustumCulled = this.ids.frustumCulled = false;
    this.mesh.castShadow = true;
    this.ids.instanceMatrix = this.mesh.instanceMatrix;
    this.heads.instanceMatrix = this.mesh.instanceMatrix;
    this.heads.frustumCulled = false; this.heads.castShadow = true;
    for (let i = 0; i < limit; i++) { const s = .55 + ((i * 7919) % 100) / 220; this.heads.setColorAt(i, new Color(s * 1.1, s * .95, s * .85)); }
    this.picking.add(this.ids);
    for (let i = 0; i < limit; i++) {
      const id = i + 1;
      this.ids.setColorAt(i, new Color((id & 255) / 255, (id >> 8) / 255, 0));
    }
  }
  update(now: number, x: number, y: number, distance: number) {
    if (distance > 0.095) {
      this.mesh.count = this.ids.count = this.heads.count = 0;
      return;
    }
    if (!this.pending && now - this.lastQuery > 850) {
      this.pending = true;
      this.lastQuery = now;
      this.query(x, y, 30)
        .then((rows) => {
          this.rows = rows;
        })
        .finally(() => {
          this.pending = false;
        });
    }
    const seen = new Set<number>(), day = nowDay(), blur = G.dps > 2;
    for (let k = 0; k < this.rows.length && seen.size < limit; k += 6) {
      const uid = this.rows[k],
        home = this.rows[k + 1],
        work = this.rows[k + 2],
        job = this.rows[k + 3];
      if (seen.has(uid) || home < 0 || work < 0) continue;
      // everyone keeps their own daily round by the local sun: asleep at night, walking to work, home again
      const at = walkerAt(uid, home, work, blur ? 12 : localHour(day, home % W), this.rows[k + 4] < 15, spot);
      if (!at.state) continue;
      const px = at.x, py = at.y;
      if (Math.abs(px - x) > 38 || Math.abs(py - y) > 38) continue;
      const heading = at.state === 2 ? Math.atan2(at.dx, at.dy) : (uid % 628) / 100;
      const bob = at.state === 2 ? Math.abs(Math.sin(now * 0.012 + uid)) * 0.000012 : 0;
      frameAt(px, py, this.m, 1, heading, bob);
      const idx = seen.size;
      seen.add(uid);
      this.uids[idx] = uid;
      this.mesh.setMatrixAt(idx, this.m);
      this.mesh.setColorAt(idx, this.color.set(JOBS[job].col));
    }
    this.mesh.count = this.ids.count = this.heads.count = seen.size;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  pick(renderer: WebGLRenderer, camera: PerspectiveCamera, e: PointerEvent, world: Scene) {
    if (!this.ids.count) return 0;
    const canvas = renderer.domElement,
      rect = canvas.getBoundingClientRect();
    const sx = Math.floor(((e.clientX - rect.left) * canvas.width) / rect.width);
    const sy = Math.floor(((e.clientY - rect.top) * canvas.height) / rect.height);
    const clear = renderer.getClearColor(new Color()),
      tone = renderer.toneMapping;
    const override = world.overrideMaterial,
      autoClear = renderer.autoClear;
    try {
      camera.setViewOffset(canvas.width, canvas.height, sx, sy, 1, 1);
      renderer.setRenderTarget(this.target);
      renderer.toneMapping = NoToneMapping;
      renderer.setClearColor(0);
      world.overrideMaterial = this.depth;
      this.mesh.visible = false; this.heads.visible = false;
      renderer.render(world, camera);
      renderer.autoClear = false;
      renderer.render(this.picking, camera);
      renderer.readRenderTargetPixels(this.target, 0, 0, 1, 1, this.pixels);
    } finally {
      this.mesh.visible = true; this.heads.visible = true;
      world.overrideMaterial = override;
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(null);
      renderer.setClearColor(clear);
      renderer.toneMapping = tone;
      camera.clearViewOffset();
    }
    const index = this.pixels[0] + (this.pixels[1] << 8) - 1;
    return index >= 0 && index < this.ids.count ? this.uids[index] : 0;
  }
}

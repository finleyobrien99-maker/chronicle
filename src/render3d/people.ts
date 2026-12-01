import {
  SphereGeometry, CylinderGeometry,
  Color,
  InstancedMesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NoToneMapping,
  Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { W, JOBS } from '../shared/data';
import { normalAt } from './camera';
import { radius, tileAt } from './adapter';

const limit = 1600;
export type WalkerQuery = (x: number, y: number, extent: number) => Promise<number[]>;
export class LocalPeople {
  private geometry = mergeGeometries([new CylinderGeometry(.12,.19,.6,6).translate(0,-.1,0),new SphereGeometry(.135,8,5).translate(0,.32,0)]);
  mesh = new InstancedMesh(this.geometry, new MeshLambertMaterial(), limit);
  private ids = new InstancedMesh(this.geometry, new MeshBasicMaterial({ toneMapped: false }), limit);
  private picking = new Scene();
  private depth = new MeshBasicMaterial({ colorWrite: false });
  private target = new WebGLRenderTarget(1, 1);
  private pixels = new Uint8Array(4);
  private uids: number[] = [];
  private rows: number[] = [];
  private pending = false;
  private lastQuery = -Infinity;
  private dummy = new Object3D();
  private normal = new Vector3();
  private up = new Vector3(0, 1, 0);
  private color = new Color();
  constructor(private query: WalkerQuery) {
    this.mesh.count = this.ids.count = 0;
    this.mesh.frustumCulled = this.ids.frustumCulled = false;
    this.ids.instanceMatrix = this.mesh.instanceMatrix;
    this.picking.add(this.ids);
    for (let i = 0; i < limit; i++) {
      const id = i + 1;
      this.ids.setColorAt(i, new Color((id & 255) / 255, (id >> 8) / 255, 0));
    }
  }
  update(now: number, x: number, y: number, distance: number) {
    if (distance > 0.095) {
      this.mesh.count = this.ids.count = 0;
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
    const d = this.dummy;
    const seen = new Set<number>();
    for (let k = 0; k < this.rows.length && seen.size < limit; k += 6) {
      const uid = this.rows[k],
        home = this.rows[k + 1],
        work = this.rows[k + 2],
        job = this.rows[k + 3];
      if (seen.has(uid) || home < 0 || work < 0) continue;
      const t = 0.5 - 0.5 * Math.cos(now * 0.00065 + uid);
      const px = (home % W) * (1 - t) + (work % W) * t + 0.25 + ((uid * 13) % 11) / 20;
      const py = Math.floor(home / W) * (1 - t) + Math.floor(work / W) * t + 0.25 + ((uid * 7) % 11) / 20;
      if (Math.abs(px - x) > 38 || Math.abs(py - y) > 38) continue;
      normalAt(px, py, this.normal);
      d.position.copy(this.normal).multiplyScalar(radius(tileAt(px, py)) + 0.00065);
      d.quaternion.setFromUnitVectors(this.up, this.normal);
      d.scale.setScalar(0.0011);
      d.updateMatrix();
      const idx = seen.size;
      seen.add(uid);
      this.uids[idx] = uid;
      this.mesh.setMatrixAt(idx, d.matrix);
      this.mesh.setColorAt(idx, this.color.set(JOBS[job].col));
    }
    this.mesh.count = this.ids.count = seen.size;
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
      this.mesh.visible = false;
      renderer.render(world, camera);
      renderer.autoClear = false;
      renderer.render(this.picking, camera);
      renderer.readRenderTargetPixels(this.target, 0, 0, 1, 1, this.pixels);
    } finally {
      this.mesh.visible = true;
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

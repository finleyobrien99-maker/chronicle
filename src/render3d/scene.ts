import {
  AmbientLight,
  BoxGeometry,
  Shape, ExtrudeGeometry,
  CylinderGeometry,
  ConeGeometry,
  Color,
  DirectionalLight,
  Group,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  RingGeometry,
  MeshBasicMaterial,
  DoubleSide,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { Bd, BLD_PX, DEG, H, HOUSE_PX, ROAD_PX, LAT_N, W } from '../shared/data';
import { conditions, world, radius, tileAt, tileFromDirection } from './adapter';
import { GlobeCamera, normalAt } from './camera';
import { Terrain } from './terrain';

import { Traffic } from './traffic';
import { LocalPeople, type WalkerQuery } from './people';
const up = new Vector3(0, 1, 0);
function buildingShape(type: number) {
  if(type===Bd.HOUSE || type===Bd.WORKSHOP || type===Bd.BARRACKS){
    const gable=new Shape();
    gable.moveTo(-.5,-.5);gable.lineTo(.5,-.5);gable.lineTo(.5,.14);gable.lineTo(0,.5);gable.lineTo(-.5,.14);gable.closePath();
    return new ExtrudeGeometry(gable,{depth:.9,bevelEnabled:false}).translate(0,0,-.45);
  }
  if (type === Bd.GRANARY || type === Bd.KILN) return new CylinderGeometry(0.34, 0.5, 1, 8);
  if (type === Bd.TEMPLE) return new ConeGeometry(0.66, 1, 4);
  if (type === Bd.PALACE || type === Bd.CENTRE) return new CylinderGeometry(0.39, 0.62, 1, 6);
  if (type === Bd.RUIN) return new CylinderGeometry(0.16, 0.62, 0.4, 5);
  return new BoxGeometry(1, 1, 1);
}
const buildingBudget = 4096;
const settlementBudget = 700;
export class Globe {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private terrain = new Terrain();
  private buildings = new Group();
  private roads = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), 4096);
  private batches = new Map<number, InstancedMesh>();
  private markers = new InstancedMesh(
    new SphereGeometry(1, 8, 5),
    new MeshLambertMaterial(),
    settlementBudget,
  );
  private markerTiles: number[] = [];
  private ray = new Raycaster();
  private dummy = new Object3D();
  borders = false;
  layer = 'places';
  private historicTiles=new Map<number,number>();
  private historicOwners?:Int16Array;
  setHistory(frame?:import('../shared/history').HistoricalFrame){
    this.history=frame;this.historicTiles.clear();this.historicOwners=undefined;
    if(frame){
      for(const entry of frame.structures)this.historicTiles.set(entry>>>11,entry&2047);
      this.historicOwners=new Int16Array(W*H).fill(-1);
      const runs=frame.ownershipRuns;
      for(let k=0;k<runs.length;k+=2)this.historicOwners.fill(runs[k+1],runs[k],runs[k+2]??W*H);
    }
    this.refreshed=-Infinity;
  }
  history?: import('../shared/history').HistoricalFrame;
  private target = new Mesh(
    new RingGeometry(0.0025, 0.0035, 36),
    new MeshBasicMaterial({ color: 0xffdf82, side: DoubleSide, depthTest: false }),
  );
  targetTile(tile: number) {
    this.target.visible = tile >= 0;
    if (tile < 0) return;
    normalAt((tile % W) + 0.5, Math.floor(tile / W) + 0.5, this.target.position);
    this.target.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), this.target.position);
    this.target.position.multiplyScalar(radius(tile) + 0.0005);
  }
  camera = new GlobeCamera();
  private last = 0;
  private refreshed = -Infinity;
  traffic = new Traffic();
  private people: LocalPeople;
  constructor(
    private canvas: HTMLCanvasElement,
    click: (tile: number, uid: number) => void,
    hover: (tile: number) => void,
    query: WalkerQuery,
  ) {
    this.people = new LocalPeople(query);
    this.scene.add(this.people.mesh, this.roads, this.traffic.mesh);
    this.roads.count = 0;
    this.roads.frustumCulled = false;
    this.scene.add(this.target);
    this.target.visible = false;
    this.target.renderOrder = 2;
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setClearColor(0x081b24);
    const light = new DirectionalLight(0xfff6e5, 1.85);
    this.scene.add(this.terrain.group, this.markers, this.buildings, new AmbientLight(0xffffff, 1.2), light);
    this.camera.view.add(light);
    light.position.set(-2, 3, 4);
    this.scene.add(this.camera.view);
    // Unsurveyed polar caps are outside the playable tile band.
    this.scene.add(new Mesh(new SphereGeometry(0.97, 96, 64), new MeshLambertMaterial({ color: 0x243e48 })));
    this.markers.count = 0;
    this.markers.frustumCulled = false;
    let pointer = -1,
      px = 0,
      py = 0,
      travel = 0;
    canvas.onpointerdown = (e) => {
      if (pointer !== -1 || e.button !== 0) return;
      pointer = e.pointerId;
      px = e.clientX;
      py = e.clientY;
      travel = 0;
      canvas.setPointerCapture(pointer);
    };
    canvas.onpointermove = (e) => {
      if (pointer === -1) {
        hover(this.pick(e));
        return;
      }
      if (e.pointerId !== pointer) return;
      const dx = e.clientX - px,
        dy = e.clientY - py;
      travel += Math.hypot(dx, dy);
      this.camera.drag(dx, dy, canvas.clientHeight);
      px = e.clientX;
      py = e.clientY;
    };
    canvas.onpointerup = (e) => {
      if (e.pointerId !== pointer) return;
      pointer = -1;
      if (!this.history && travel < 5) {
        const tile = this.pick(e);
        if (tile >= 0) click(tile, this.people.pick(this.renderer, this.camera.view, e, this.scene));
      }
    };
    canvas.onlostpointercapture = () => {
      pointer = -1;
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      this.camera.zoom(Math.exp(-Math.max(-300, Math.min(300, e.deltaY)) * 0.002));
    };
    canvas.onpointerleave = () => hover(-1);
  }
  private pick(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(
      new Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      ),
      this.camera.view,
    );
    const hits = this.ray.intersectObjects(
      this.markers.visible ? [this.markers, ...this.terrain.group.children] : this.terrain.group.children,
      false,
    );
    if (!hits.length) return -1;
    const hit = hits[0],
      p = hit.point.clone().normalize();
    if (p.dot(this.camera.view.position) < 0.99) return -1;
    return hit.object === this.markers && hit.instanceId !== undefined
      ? this.markerTiles[hit.instanceId]
      : tileFromDirection(p.x, p.y, p.z);
  }
  private syncInstances() {
    const d = this.dummy,
      cam = this.camera;
    this.markerTiles = [];
    const colour = new Color();
    const archived = this.history?.places;
    const places: { x: number; y: number; pop: number; culture: number; belief: number; plague: number }[] =
      [];
    if (archived)
      for (let k = 0; k < archived.length; k += 8)
        places.push({
          x: archived[k + 1],
          y: archived[k + 2],
          pop: archived[k + 3],
          culture: archived[k + 5],
          belief: archived[k + 6],
          plague: archived[k + 7],
        });
    for (const s of archived ? places : world.settlements.values()) {
      if (this.markerTiles.length >= settlementBudget) break;
      const tile = tileAt(s.x, s.y);
      normalAt(s.x + 0.5, s.y + 0.5, d.position).multiplyScalar(radius(tile) + 0.001);
      d.scale.setScalar(
        Math.min(0.009, Math.max(0.0018, cam.distance * 0.009)) * (1 + Math.min(1, Math.log1p(s.pop) / 12)),
      );
      d.updateMatrix();
      this.markers.setMatrixAt(this.markerTiles.length, d.matrix);
      if (this.layer === 'culture' || this.layer === 'belief') {
        const id = this.layer === 'culture' ? s.culture + 1 : s.belief;
        if (id) colour.setHSL((id * 0.618034) % 1, 0.7, 0.5);
        else colour.setHex(0x88958e);
      } else
        colour.setHex(
          this.layer === 'shocks' && (this.history?.year ?? conditions().year) - s.plague <= 3
            ? 0xdf4764
            : 0xffba75,
        );
      this.markers.setColorAt(this.markerTiles.length, colour);
      this.markerTiles.push(tile);
    }
    if (this.markers.instanceColor) this.markers.instanceColor.needsUpdate = true;
    this.markers.count = this.markerTiles.length;
    this.markers.instanceMatrix.needsUpdate = true;
    for (const batch of this.batches.values()) batch.count = 0;
    this.roads.count = 0;
    if (cam.distance < 0.3) {
      const cx = Math.round(((cam.longitude * 180) / Math.PI + 180) / DEG),
        cy = Math.round((LAT_N - (cam.latitude * 180) / Math.PI) / DEG);
      const byType = new Map<number, number[]>();
      let count = 0;
      // Nearest rings take priority when a dense city fills the budget.
      const collect = (x: number, y: number) => {
        if (y < 0 || y >= H || count >= buildingBudget) return;
        const tile = tileAt(x, y),
          entry=this.historicTiles.get(tile)??0,
          type = this.history ? entry>>>4 : world.buildings[tile];
        if (!type) {
          const grade = this.history ? entry&15 : world.roads[tile],
            idx = this.roads.count;
          if (grade && idx < 4096) {
            normalAt(x + 0.5, y + 0.5, d.position);
            d.quaternion.setFromUnitVectors(up, d.position);
            d.position.multiplyScalar(radius(tile) + 0.00013);
            d.scale.set(0.0024, 0.00012, 0.0024);
            d.updateMatrix();
            const c = ROAD_PX[grade]!;
            this.roads.setMatrixAt(idx, d.matrix);
            this.roads.setColorAt(idx, new Color((c[0] << 16) | (c[1] << 8) | c[2]));
            this.roads.count++;
          }
          return;
        }
        const list = byType.get(type) ?? [];
        list.push(tile);
        byType.set(type, list);
        count++;
      };
      for (let r = 0; r <= 96 && count < buildingBudget; r++) {
        for (let x = -r; x <= r; x++) {
          collect(cx + x, cy - r);
          if (r) collect(cx + x, cy + r);
        }
        for (let y = 1 - r; y < r; y++) {
          collect(cx - r, cy + y);
          collect(cx + r, cy + y);
        }
      }
      this.roads.instanceMatrix.needsUpdate = true;
      if (this.roads.instanceColor) this.roads.instanceColor.needsUpdate = true;
      for (const [type, tiles] of byType) {
        let batch = this.batches.get(type);
        if (!batch || batch.instanceMatrix.count < tiles.length) {
          if (batch) {
            this.buildings.remove(batch);
            batch.dispose();
            batch.geometry.dispose();
            (batch.material as MeshLambertMaterial).dispose();
          }
          batch = new InstancedMesh(
            buildingShape(type),
            new MeshLambertMaterial(),
            2 ** Math.ceil(Math.log2(tiles.length)),
          );
          batch.count = 0;
          batch.frustumCulled = false;
          this.batches.set(type, batch);
          this.buildings.add(batch);
        }
        const col = new Color();
        for (const tile of tiles) {
          const grade = this.history ? (this.historicTiles.get(tile)??0)&15 : world.grades[tile],
            c = (type === 2 ? HOUSE_PX[grade] : BLD_PX[type]) ?? [170, 150, 114];
          const h =
            type === Bd.FIELD || type === Bd.PASTURE
              ? 0.0002
              : type === Bd.GRANARY || type === Bd.TEMPLE
                ? 0.002
                : 0.0008 + grade * 0.00017;
          normalAt((tile % W) + 0.5, Math.floor(tile / W) + 0.5, d.position);
          d.quaternion.setFromUnitVectors(up, d.position);
          d.position.multiplyScalar(radius(tile) + h / 2);
          d.scale.set(0.0018, h, 0.0018);
          d.updateMatrix();
          batch.setColorAt(batch.count, col.setHex((c[0] << 16) | (c[1] << 8) | c[2]));
          batch.setMatrixAt(batch.count++, d.matrix);
        }
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      }
    }
  }
  draw(now: number) {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.camera.view.aspect !== w / h) {
      this.camera.view.aspect = w / h;
      this.camera.view.updateProjectionMatrix();
    }
    const ratio = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * ratio) || this.canvas.height !== Math.floor(h * ratio)) {
      this.renderer.setSize(w, h, false);
      this.camera.view.aspect = w / h;
      this.camera.view.updateProjectionMatrix();
    }
    const delta = Math.min(0.1, (now - this.last) / 1000);
    this.traffic.mesh.visible = !this.history;
    this.traffic.update(delta, this.camera.distance);
    this.markers.visible = !!this.history || this.camera.distance >= 0.095;
    this.camera.update(delta);
    this.last = now;
    if (now - this.refreshed > 150) {
      this.terrain.overlay(this.borders, !this.history && this.layer === 'shocks',this.historicOwners);
      this.terrain.update(this.camera.view.position);
      this.syncInstances();
      this.refreshed = now;
    }
    const cx = (((((this.camera.longitude * 180) / Math.PI + 180) / DEG) % W) + W) % W;
    this.people.update(
      now,
      cx,
      (LAT_N - (this.camera.latitude * 180) / Math.PI) / DEG,
      this.history ? 3 : this.camera.distance,
    );
    this.renderer.render(this.scene, this.camera.view);
  }
}

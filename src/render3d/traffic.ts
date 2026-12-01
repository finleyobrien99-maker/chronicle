// Caravans, settlers and armies on the move: carts on land, boats at sea, banners for armies.
import { Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { W } from '../shared/data';
import { frameAt, isLand } from './height';
import { bannerModel, boatModel, cartModel } from './models';
import { TRAVEL_TILES_PER_DAY } from '../shared/time';
import { G } from '../state';

interface Journey {
  path: number[];
  kind: string;
  col: number[];
}
const budget = 256;
export class Traffic {
  private carts = new InstancedMesh(cartModel(), new MeshStandardMaterial({ vertexColors: true, roughness: .85, flatShading: true }), budget);
  private boats = new InstancedMesh(boatModel(), new MeshStandardMaterial({ vertexColors: true, roughness: .8, flatShading: true }), budget);
  private armies = new InstancedMesh(bannerModel(), new MeshStandardMaterial({ vertexColors: true, roughness: .8, flatShading: true }), budget);
  meshes = [this.carts, this.boats, this.armies];
  private journeys: { trip: Journey; at: number; wait: number }[] = [];
  private m = new Matrix4();
  private colour = new Color();
  set visible(v: boolean) { for (const m of this.meshes) m.visible = v; }
  constructor() {
    for (const m of this.meshes) { m.count = 0; m.frustumCulled = false; m.castShadow = true; m.setColorAt(0, this.colour.setRGB(1, 1, 1)); }
  }
  accept(journeys: Journey[]) {
    // when watching slowly, the year's journeys set out on different days
    const slow = G.dps > 0 && G.dps <= 31;
    for (const trip of journeys) if (trip.path.length > 1) this.journeys.push({ trip, at: 0, wait: slow ? Math.random() * (365 - G.day) : 0 });
    if (this.journeys.length > budget) this.journeys.splice(0, this.journeys.length - budget);
  }
  update(seconds: number, distance: number, dps: number) {
    for (const m of this.meshes) m.count = 0;
    const scale = Math.max(1, Math.min(14, distance / .018));
    for (const move of this.journeys) {
      const { trip } = move;
      // real travel speeds (tiles a day), but never so fast that a journey is over before you can see it
      const days = seconds * dps;
      if (move.wait > 0) { move.wait -= days; continue; }
      move.at += Math.min(days * (TRAVEL_TILES_PER_DAY[trip.kind] ?? 1), seconds * trip.path.length / 1.5);
      const k = Math.floor(move.at);
      if (k >= trip.path.length - 1) continue;
      const a = trip.path[k], b = trip.path[k + 1], t = move.at - k;
      let ax = a % W, bx = b % W;
      if (bx - ax > W / 2) bx -= W; else if (ax - bx > W / 2) bx += W;
      const ay = Math.floor(a / W), by = Math.floor(b / W);
      const x = ax + (bx - ax) * t + .5, y = ay + (by - ay) * t + .5;
      const heading = Math.atan2(bx - ax, by - ay) - Math.PI / 2;
      const mesh = trip.kind === 'army' ? this.armies : isLand(x, y) ? this.carts : this.boats;
      frameAt(x, y, this.m, scale * (trip.kind === 'army' ? 1.3 : 1), heading, 0);
      mesh.setMatrixAt(mesh.count, this.m);
      const [r, g, bcol] = trip.col;
      mesh.setColorAt(mesh.count++, trip.kind === 'army' ? this.colour.setRGB(r / 255, g / 255, bcol / 255) : this.colour.setRGB(1, 1, 1));
    }
    this.journeys = this.journeys.filter((m) => m.at < m.trip.path.length - 1);
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}

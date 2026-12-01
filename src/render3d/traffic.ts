import { Color, InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry } from 'three';
import { W } from '../shared/data';
import { normalAt } from './camera';
import { radius } from './adapter';

interface Journey {
  path: number[];
  kind: string;
  col: number[];
}
const budget = 256;
export class Traffic {
  mesh = new InstancedMesh(new SphereGeometry(1, 5, 4), new MeshBasicMaterial(), budget);
  private journeys: { trip: Journey; at: number }[] = [];
  private dummy = new Object3D();
  private colour = new Color();
  constructor() {
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }
  accept(journeys: Journey[]) {
    for (const trip of journeys) if (trip.path.length > 1) this.journeys.push({ trip, at: 0 });
    if (this.journeys.length > budget) this.journeys.splice(0, this.journeys.length - budget);
  }
  update(seconds: number, distance: number) {
    this.mesh.count = 0;
    for (const move of this.journeys) {
      const { trip } = move;
      move.at += seconds * (trip.kind === 'army' ? 9 : 4);
      const k = Math.floor(move.at);
      if (k >= trip.path.length - 1) continue;
      const a = trip.path[k],
        b = trip.path[k + 1],
        t = move.at - k;
      normalAt(
        (a % W) * (1 - t) + (b % W) * t + 0.5,
        Math.floor(a / W) * (1 - t) + Math.floor(b / W) * t + 0.5,
        this.dummy.position,
      );
      this.dummy.position.multiplyScalar(radius(a) * (1 - t) + radius(b) * t + 0.0008);
      this.dummy.scale.setScalar(
        Math.max(0.00045, Math.min(0.004, distance * 0.004)) * (trip.kind === 'army' ? 1.5 : 1),
      );
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(this.mesh.count, this.dummy.matrix);
      const [r, g, bcol] = trip.col;
      this.mesh.setColorAt(this.mesh.count++, this.colour.setHex((r << 16) | (g << 8) | bcol));
    }
    this.journeys = this.journeys.filter((m) => m.at < m.trip.path.length - 1);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

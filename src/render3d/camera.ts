import { PerspectiveCamera, Vector3 } from 'three';
import { W, DEG, LAT_N } from '../shared/data';
import { coordinates, tileAt, radius } from './adapter';

export class GlobeCamera {
  view = new PerspectiveCamera(41, 1, 0.00015, 12);
  longitude = 0.5;
  latitude = 0.42;
  distance = 2.2;
  goal = 2.2;
  private surface=new Vector3();
  private south=new Vector3();
  focus(x: number, y: number, distance = 0.105) {
    [this.longitude, this.latitude] = coordinates(x + 0.5, y + 0.5);
    this.goal = distance;
  }
  zoom(factor: number) {
    this.goal = Math.max(0.021, Math.min(3.1, this.goal / factor));
  }
  drag(dx: number, dy: number, height: number) {
    const scale = this.distance / Math.max(1, height);
    this.longitude -= (dx * scale) / Math.max(0.18, Math.cos(this.latitude));
    this.latitude = Math.max(-1.48, Math.min(1.48, this.latitude + dy * scale));
  }
  update(delta: number) {
    this.distance += (this.goal - this.distance) * (1 - Math.exp(-delta * 9));
    const c = Math.cos(this.latitude);
    const sl=Math.sin(this.latitude),lon=this.longitude;
    this.surface.set(Math.sin(lon)*c,sl,Math.cos(lon)*c);
    this.south.set(Math.sin(lon)*sl,-c,Math.cos(lon)*sl);
    const tile=tileAt(W/2+lon*180/Math.PI/DEG,(LAT_N-this.latitude*180/Math.PI)/DEG);
    const tilt=Math.max(0,1-this.distance/.32)*.95;
    this.surface.multiplyScalar(radius(tile));
    this.view.position.copy(this.surface).multiplyScalar(1+Math.cos(tilt)*this.distance)
      .addScaledVector(this.south,Math.sin(tilt)*this.distance);
    this.view.lookAt(this.surface);
    this.view.updateMatrixWorld();
  }
}
export function normalAt(x: number, y: number, out = new Vector3()) {
  const [lon, lat] = coordinates(x, y);
  return out.set(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat));
}

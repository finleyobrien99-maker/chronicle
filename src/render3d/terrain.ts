import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  Vector3,
  Color,
  DataTexture,
  RGBAFormat,
  SRGBColorSpace,
  LinearFilter,
  LinearMipmapLinearFilter,
} from 'three';
import { BIOME_COL, H, W } from '../shared/data';
import { normalAt } from './camera';
import { earth, radius, tileAt, conditions, ownership, polityColours } from './adapter';

const palette = BIOME_COL.map(([r, g, b]) => new Color((r << 16) | (g << 8) | b));
const river = new Color(0x447f9e);
const divisions = 16;
let basePixels: Uint8Array;
const material = new MeshLambertMaterial({ vertexColors: true });
function makeSurface() {
  const pixels = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const c = earth.river[i] ? [62, 126, 160] : BIOME_COL[earth.biome[i]];
    pixels.set(c, i * 4);
    pixels[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(pixels, W, H, RGBAFormat);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  basePixels = pixels.slice();
  material.map = texture;
}
function patch(x: number, y: number, width: number, height: number) {
  const uv: number[] = [],
    pos: number[] = [],
    colours: number[] = [],
    indices: number[] = [];
  const point = new Vector3();
  for (let j = 0; j <= divisions; j++)
    for (let i = 0; i <= divisions; i++) {
      const tx = x + (width * i) / divisions,
        ty = y + (height * j) / divisions;
      const tile = tileAt(tx, ty);
      normalAt(tx, ty, point).multiplyScalar(radius(tile));
      pos.push(point.x, point.y, point.z);
      const col = earth.river[tile] ? river : palette[earth.biome[tile]];
      colours.push(0.88 + 0.12 * col.r, 0.88 + 0.12 * col.g, 0.88 + 0.12 * col.b);
      uv.push(tx / W, ty / H);
      if (i && j) {
        const d = j * (divisions + 1) + i,
          a = d - divisions - 2;
        indices.push(a, d - 1, a + 1, a + 1, d - 1, d);
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}
export class Terrain {
  group = new Group();
  constructor() {
    if (!material.map) makeSurface();
  }
  private owners?: Int16Array;
  private showTerritory = false;
  private climateKey = '';
  overlay(enabled: boolean, shocks: boolean, historicOwners?:Int16Array) {
    const droughts = shocks ? conditions().droughts : [];
    const key = droughts.map((d) => d.x + ',' + d.y + ',' + d.r).join('/');
    const owners = historicOwners??ownership();
    if (key === this.climateKey && enabled === this.showTerritory && (!enabled || owners === this.owners))
      return;
    this.climateKey = key;
    this.owners = owners;
    this.showTerritory = enabled;
    const texture = material.map as DataTexture,
      data = texture.image.data as Uint8Array;
    data.set(basePixels);
    if (enabled) {
      const colours = polityColours();
      for (let i = 0; i < owners.length; i++) {
        const c = colours[owners[i]];
        if (!c) continue;
        const a = owners[i] !== owners[i + 1] || owners[i] !== owners[i + W] ? 0.85 : 0.48;
        for (let j = 0; j < 3; j++) data[i * 4 + j] = basePixels[i * 4 + j] * (1 - a) + c[j] * a;
      }
    }
    for (const dry of droughts) {
      for (let y = Math.max(0, dry.y - dry.r); y < Math.min(H, dry.y + dry.r); y++)
        for (let x = Math.max(0, dry.x - dry.r); x < Math.min(W, dry.x + dry.r); x++) {
          const tile = y * W + x,
            dist = Math.hypot(x - dry.x, y - dry.y);
          if (dist >= dry.r || earth.biome[tile] <= 2) continue;
          const fade = 0.7 * Math.min(1, (dry.r - dist) / 5);
          for (let j = 0; j < 3; j++)
            data[tile * 4 + j] = data[tile * 4 + j] * (1 - fade) + [218, 170, 98][j] * fade;
        }
    }
    texture.needsUpdate = true;
  }
  private meshes = new Map<string, Mesh>();
  update(eye: Vector3) {
    const visible = new Set<string>();
    const centre = new Vector3();
    const visit = (x: number, y: number, w: number, h: number, depth: number) => {
      normalAt(x + w / 2, y + h / 2, centre);
      const span = (w * Math.PI * 2) / W;
      if (depth < 4 && centre.distanceTo(eye) < span * 1.55) {
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 2; i++) visit(x + (i * w) / 2, y + (j * h) / 2, w / 2, h / 2, depth + 1);
        return;
      }
      const key = [x, y, depth].join('/');
      visible.add(key);
      if (!this.meshes.has(key)) {
        const mesh = patch(x, y, w, h);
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

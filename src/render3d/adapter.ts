import { G } from '../state';
import { W, H, DEG, LAT_N, isWater } from '../shared/data';

// Renderers consume the main-thread mirror. Tile coordinates stay in simulation units.
export const earth = G.earth;
export function tileAt(x: number, y: number) {
  return Math.max(0, Math.min(H - 1, Math.floor(y))) * W + (((Math.floor(x) % W) + W) % W);
}
export function radius(tile: number) {
  return 1 + (isWater(earth.biome[tile]) ? 0 : (earth.elev[tile] / 255) * 0.014);
}
export function coordinates(x: number, y: number) {
  return [((x * DEG - 180) * Math.PI) / 180, ((LAT_N - y * DEG) * Math.PI) / 180];
}
export function tileFromDirection(x: number, y: number, z: number) {
  const row = (LAT_N - (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI) / DEG;
  return row < 0 || row >= H ? -1 : tileAt(((Math.atan2(x, z) * 180) / Math.PI + 180) / DEG, row);
}
export const conditions = () => ({ droughts: G.droughts, year: G.year });
export function ownership() {
  return G.own;
}
export function polityColours() {
  return G.polCol;
}
export const world = { buildings: G.bT, grades: G.bE, roads: G.lvl, settlements: G.setts };

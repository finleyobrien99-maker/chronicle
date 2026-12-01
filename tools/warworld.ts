import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { N } from '../src/shared/data';
import { S } from '../src/sim/state';
import { classicStart } from './seed';
export function seedWarWorld(seed: number, band = 100) {
  const png = PNG.sync.read(readFileSync(new URL('../public/earth/earth.png', import.meta.url)));
  for (let i = 0; i < N; i++) {
    const r = png.data[i * 4];
    S.biome[i] = r & 15;
    S.river[i] = (r >> 4) & 3;
    S.elev[i] = png.data[i * 4 + 1];
    S.res[i] = png.data[i * 4 + 2];
  }
  classicStart(seed, band);
}

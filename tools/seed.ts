// Test worlds: an empty Earth with a small band dropped at each historic homeland (the old default start).
import { W, H, ORIGINS, lonlatToTile } from '../src/shared/data';
import { S } from '../src/sim/state';
import { startWorld } from '../src/sim/sim';
import { godAct } from '../src/sim/god';
import { landOk, recomputeOwn } from '../src/sim/tiles';
export function classicStart(seed: number, band = 25) {
  startWorld(seed);
  for (const [, lon, lat] of ORIGINS) {
    const t0 = lonlatToTile(lon, lat), x0 = t0 % W, y0 = (t0 / W) | 0; let t = -1;
    for (let r = 0; r < 10 && t < 0; r++) for (let dy = -r; dy <= r && t < 0; dy++) for (let dx = -r; dx <= r; dx++) { const y = y0 + dy; if (y < 0 || y >= H) continue; const i = y * W + ((x0 + dx + W) % W); if (landOk(i)) { t = i; break; } }
    if (t >= 0) godAct('spawn', t, 0, band);
  }
  recomputeOwn(); S.player = 0;
}

// Dense, repeatable campaign stress world. Construction and spawning are outside the timed interval.
import assert from 'node:assert/strict';
import { Bi, Gd, W } from '../src/shared/data';
import { S } from '../src/sim/state';
import { startWorld, tick } from '../src/sim/sim';
import { godAct } from '../src/sim/god';
import { startWar } from '../src/sim/polity';
import { armyYear } from '../src/sim/war';

S.biome.fill(Bi.GRASS);
startWorld(321);
for (let pair = 0; pair < 100; pair++) {
  const x = 60 + (pair % 10) * 150,
    y = 35 + Math.floor(pair / 10) * 60;
  for (const dx of [0, 12 + (pair % 32)]) {
    const tile = y * W + x + dx;
    godAct('spawn', tile, 0, 100);
    godAct('spawn', tile, 0, 650);
  }
}
tick(false);
for (const s of S.setts) s.stock[Gd.GRAIN] = 30000;
for (let i = 0; i < 200; i += 2) startWar(S.pols[i], S.pols[i + 1]);
assert.ok(S.armies.length >= 200);
const initial = S.armies.length,
  times: number[] = [];
for (let k = 0; k < 18; k++) {
  S.year++;
  const start = performance.now();
  armyYear();
  times.push(performance.now() - start);
}
console.log(
  JSON.stringify({
    people: S.ppl.count,
    armies: initial,
    battles: S.battles.length,
    meanMs: +(times.reduce((a, b) => a + b) / times.length).toFixed(2),
    peakMs: +Math.max(...times).toFixed(2),
    yearlyMs: times.map((n) => +n.toFixed(2)),
  }),
);

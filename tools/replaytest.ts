import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { N } from '../src/shared/data';
import { S } from '../src/sim/state';
import { tick } from '../src/sim/sim';
import { classicStart } from './seed';
import { checkpoint, restore } from '../src/sim/checkpoint';
import { rngState } from '../src/sim/rng';

const png = PNG.sync.read(readFileSync(new URL('../public/earth/earth.png', import.meta.url)));
for (let i = 0; i < N; i++) {
  S.biome[i] = png.data[i * 4] & 15;
  S.river[i] = (png.data[i * 4] >> 4) & 3;
  S.elev[i] = png.data[i * 4 + 1];
  S.res[i] = png.data[i * 4 + 2];
}
classicStart(12345);
const before = Number(process.argv[2] ?? 320);
for (let i = 0; i < before; i++) tick(false);
const saved = structuredClone(checkpoint(new Map([[1, 'Founder']])));
function advance(visual: boolean) {
  for (let year = 0; year < 80; year++) tick(visual);
  return {
    rng: rngState(),
    year: S.year,
    born: S.born,
    died: S.died,
    logs: S.logs.slice(),
    wealth: S.ppl.wealth.slice(0, S.ppl.hi),
    jobs: S.ppl.job.slice(0, S.ppl.hi),
    mentors: S.ppl.mentor.slice(0, S.ppl.hi),
    trust: S.ppl.trust.slice(0, S.ppl.hi),
    service: S.ppl.army.slice(0, S.ppl.hi),
    campaigns: structuredClone({armies:S.armies,wars:S.wars,sieges:S.sieges,battles:S.battles,treaties:S.treaties,captives:S.captives,blockades:S.blockades}),
  };
}
assert.throws(()=>restore({...saved,version:saved.version-1}),/Unsupported save version/);
const expected = advance(false);
assert.ok(expected.mentors.some((uid) => uid > 0));
assert.equal(restore(saved).get(1), 'Founder');
assert.deepEqual(advance(true), expected);
console.log(
  `80 years replayed identically after restoring a ${before}-year checkpoint and enabling visual traffic.`,
);

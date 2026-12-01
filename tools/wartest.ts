import { seedWarWorld } from './warworld';
import { S } from '../src/sim/state';
import { tick } from '../src/sim/sim';
import { ERAS } from '../src/shared/data';
const seed = Number(process.argv[2] ?? 12345),
  years = Number(process.argv[3] ?? 4000);
seedWarWorld(seed);
const counts = (items: string[]) =>
  Object.fromEntries([...new Set(items)].map((k) => [k, items.filter((s) => s === k).length]));
let start = performance.now(),
  share = 0,
  samples = 0;
for (let y = 1; y <= years; y++) {
  tick(false);
  if (y % 10 === 0) {
    const alive = S.pols.filter((p) => p.alive);
    share += alive.filter((p) => p.wars.size).length / Math.max(1, alive.length);
    samples++;
  }
  if (y % 250 === 0 || y === years) {
    const alive = S.pols.filter((p) => p.alive),
      st = S.warStats;
    console.log(
      JSON.stringify({
        seed,
        year: S.year,
        population: S.ppl.count,
        peoples: alive.length,
        eras: counts(alive.map((p) => ERAS[p.era])),
        msPerYear: +((performance.now() - start) / (y % 250 || 250)).toFixed(2),
        wars: S.wars.length,
        ended: S.wars.filter((w) => w.end !== null).length,
        reasons: counts(S.wars.map((w) => w.reason)),
        terms: counts(S.treaties.map((t) => t.term)),
        treaties: counts(S.treaties.map((t) => t.status)),
        ...st,
        meanArmy: +(st.enlisted / Math.max(1, st.raised)).toFixed(1),
        shareAtWar: +(share / Math.max(1, samples)).toFixed(3),
      }),
    );
    console.log(
      S.logs
        .filter((l) => /war|peace|mustered|siege|battle|refuge/i.test(l.t))
        .slice(-3)
        .map((l) => l.t.replace(/\[\[\w:-?\d+:([^\]]+)\]\]/g, '$1'))
        .join('\n'),
    );
    start = performance.now();
    share = 0;
    samples = 0;
  }
}

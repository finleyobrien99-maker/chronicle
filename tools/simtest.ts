// Runs the simulation headlessly for balancing: `npm run simtest -- 3000` (years)
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { N, ERAS, JOBS, NJ, GOODS } from '../src/shared/data';
import { S } from '../src/sim/state';
import { tick } from '../src/sim/sim';
import { classicStart } from './seed';

const png = PNG.sync.read(readFileSync(new URL('../public/earth/earth.png', import.meta.url)));
for (let i = 0; i < N; i++) { const r = png.data[i * 4]; S.biome[i] = r & 15; S.river[i] = (r >> 4) & 3; S.elev[i] = png.data[i * 4 + 1]; S.res[i] = png.data[i * 4 + 2]; }
const years = +(process.argv[2] ?? 2000), every = +(process.argv[3] ?? 250);
classicStart(+(process.argv[4] ?? 12345));
const t0 = Date.now(); let tl = Date.now();
for (let y = 1; y <= years; y++) {
  tick(false);
  if (y % every === 0) {
    const al = S.pols.filter(p => p.alive), eras: Record<string, number> = {}; al.forEach(p => eras[ERAS[p.era]] = (eras[ERAS[p.era]] || 0) + 1);
    const ss = S.setts.filter(s => s.alive); const top = ss.slice().sort((a, b) => b.pop - a.pop).slice(0, 3);
    const jobs = new Array(NJ).fill(0); for (const s of ss) for (let j = 0; j < NJ; j++) jobs[j] += s.jobN[j];
    console.log(`${S.year}  people ${S.ppl.count}  setts ${ss.length} (camps ${ss.filter(s => s.camp).length})  peoples ${al.length}  ${JSON.stringify(eras)}  ${Date.now() - tl}ms/${every}y`);
    console.log('   top', top.map(s => `${s.name}:${s.pop} food ${s.foodRatio.toFixed(2)} blds ${s.blds.length}`).join(' | '));
    console.log('   jobs', JOBS.map((j, k) => jobs[k] ? `${j.name}:${jobs[k]}` : '').filter(Boolean).join(' '));
    const s0 = top[0]; if (s0) console.log('   prices@' + s0.name, GOODS.map((g, k) => s0.stock[k] > .1 || s0.prod[k] > .1 ? `${g.name}:${s0.price[k].toFixed(2)}(${s0.stock[k].toFixed(0)})` : '').filter(Boolean).join(' '));
    tl = Date.now();
  }
}
console.log('total', Date.now() - t0, 'ms; logs', S.logs.length, 'famous', S.famous.size);
console.log(S.logs.slice(-12).map(l => `${l.y} ${l.t.replace(/\[\[\w:\d+:([^\]]*)\]\]/g, '$1')}`).join('\n'));

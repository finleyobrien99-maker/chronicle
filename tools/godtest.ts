// Headless check of the god powers: empty start, drops, every power, a few centuries of play.
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { N, ACTS, lonlatToTile } from '../src/shared/data';
import { S } from '../src/sim/state';
import { tick, startWorld } from '../src/sim/sim';
import { godAct } from '../src/sim/god';
import { recomputeOwn } from '../src/sim/tiles';
const png = PNG.sync.read(readFileSync(new URL('../public/earth/earth.png', import.meta.url)));
for (let i = 0; i < N; i++) { const r = png.data[i * 4]; S.biome[i] = r & 15; S.river[i] = (r >> 4) & 3; S.elev[i] = png.data[i * 4 + 1]; S.res[i] = png.data[i * 4 + 2]; }
startWorld(777);
const strip = (t: string) => t.replace(/\[\[\w:-?\d+:([^\]]*)\]\]/g, '$1');
const act = (id: string, tile: number, uid = 0, size = 100) => { const r = godAct(id, tile, uid, size); if (S.needOwn) recomputeOwn(); console.log(`${id.padEnd(8)} ${r.ok ? 'ok ' : 'NO '} ${strip(r.msg)}`); return r; };
console.log('empty world: people', S.ppl.count, 'setts', S.setts.length, 'player', S.player);
const nile = lonlatToTile(31.2, 26.5), cres = lonlatToTile(38.6, 36.6), china = lonlatToTile(113, 35), sea = lonlatToTile(-30, 40);
act('spawn', sea); act('spawn', nile, 0, 10); act('spawn', cres, 0, 100); act('spawn', china, 0, 1000); act('spawn', cres, 0, 100);
console.log('after drops: people', S.ppl.count, 'setts', S.setts.filter(s => s.alive).length, 'pols', S.pols.length, 'player', S.player);
for (let y = 0; y < 300; y++) tick(false);
console.log('300y later', S.year, 'people', S.ppl.count, 'setts', S.setts.filter(s => s.alive).length, 'pols alive', S.pols.filter(p => p.alive).length);
const town = S.setts.filter(s => s.alive).sort((a, b) => b.pop - a.pop)[0];
const someone = () => { for (const i of town.res) if (S.ppl.alive[i] && S.ppl.sett[i] === town.id && S.year - S.ppl.born[i] > 25) return S.ppl.uid[i]; return 0; };
for (const a of ACTS) {
  if (a.id === 'spawn') continue;
  const tile = a.t === 'person' ? town.tile : a.id === 'raise' ? sea : a.id === 'sink' ? lonlatToTile(-5, 50.4) : a.t === 'sett' ? town.tile : a.id === 'exodus' ? town.tile + 12 : town.tile + 2 * 2048 + 3;
  act(a.id, tile, a.t === 'person' ? someone() : 0);
}
console.log('terrain edits pending:', S.terraDirty.length, 'edited tiles:', S.terraEdited.reduce((a, b) => a + b, 0));
for (let y = 0; y < 200; y++) tick(false);
console.log('200y later', S.year, 'people', S.ppl.count, 'setts', S.setts.filter(s => s.alive).length);

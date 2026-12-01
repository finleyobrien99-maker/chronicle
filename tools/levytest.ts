import assert from 'node:assert/strict';
import { Bi, Gd, W } from '../src/shared/data';
import { S } from '../src/sim/state';
import { startWorld, tick } from '../src/sim/sim';
import { godAct } from '../src/sim/god';
import { startWar } from '../src/sim/polity';
import { checkpoint, restore } from '../src/sim/checkpoint';

S.biome.fill(Bi.GRASS);
startWorld(421);
for (const x of [80, 94]) {
  const tile = 82 * W + x;
  godAct('spawn', tile, 0, 100);
  for (let j=0;j<30;j++) godAct('spawn', tile, 0, 1000);
}
tick(false);
const base=structuredClone(checkpoint(new Map()));
const sizes=[];
for(const era of [0,2,3,6]){
  restore(structuredClone(base));
  const [a,b]=S.pols;
  a.era=b.era=era;
  const town=S.setts[a.capital];
  town.stock[Gd.GRAIN]=60000;
  const before=town.stock[Gd.GRAIN],price=town.price[Gd.GRAIN];
  startWar(a,b);
  const army=S.armies.find(q=>q.polity===a.id)!;
  assert.ok(army);
  assert.ok(town.stock[Gd.GRAIN]<before && town.price[Gd.GRAIN]>price);
  assert.equal(new Set(army.soldiers).size,army.soldiers.length);
  assert.ok(army.soldiers.every(uid=>S.ppl.army[S.ppl.slot(uid)]===army.id));
  sizes.push(army.soldiers.length);
}
assert.ok(sizes[0]<=28 && sizes[1]>=100 && sizes[2]>=1000 && sizes[3]>sizes[2]);
console.log('Stone, Bronze, Iron and later levies from the same population:',sizes);

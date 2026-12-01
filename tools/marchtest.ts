import assert from 'node:assert/strict';
import { seedWarWorld } from './warworld';
import { S } from '../src/sim/state';
import { tick } from '../src/sim/sim';
import { startWar } from '../src/sim/polity';
import { Gd } from '../src/shared/data';
seedWarWorld(823);
for(let k=0;k<160;k++)tick(false);
const towns=S.setts.filter(s=>s.alive && s.adults>=12);
let pair:typeof towns=[];
let best=Infinity;
for(const a of towns)for(const b of towns){
  const d=Math.hypot(a.x-b.x,a.y-b.y);
  if(a.polity!==b.polity && d>=9 && d<best){pair=[a,b];best=d;}
}
assert.equal(pair.length,2);
for(const s of pair)s.stock[Gd.GRAIN]+=160;
startWar(S.pols[pair[0].polity],S.pols[pair[1].polity],'border pressure');
const initial=S.armies.map(a=>({army:a,roster:a.soldiers.slice()}));
assert.ok(initial.length);
const statuses=new Set<string>();
let marched=false;
for(let year=0;year<30;year++){
  const roster=new Set<number>();
  for(const a of S.armies){
    statuses.add(a.status);marched ||= a.x!==S.setts[a.home].x || a.y!==S.setts[a.home].y;
    for(const uid of a.soldiers){
      assert.ok(!roster.has(uid));roster.add(uid);const i=S.ppl.slot(uid);assert.ok(i>=0);assert.equal(S.ppl.army[i],a.id);
    }
  }
  console.log(S.year,S.armies.map(a=>`#${a.id} ${a.status} (${a.x},${a.y}) ${a.soldiers.length} people, ${a.supply.toFixed(1)} food, morale ${a.morale.toFixed(2)}`).join(' | ')||'Armies home');
  tick(false);
}
assert.ok(marched);
assert.ok(statuses.has('fighting'));
assert.ok(initial.some(({army})=>army.status==='disbanded'));
console.log('March, arrival, fighting, return and roster uniqueness verified.');

import assert from 'node:assert/strict';
import { tick } from '../src/sim/sim';
import { S } from '../src/sim/state';
import { seedWarWorld } from './warworld';
import { battlePower } from '../src/sim/battle';
seedWarWorld(823);
for(let i=0;i<320;i++)tick(false);
assert.ok(S.battles.length>3);
for(const b of S.battles){
  assert.ok(b.a.size>0);assert.ok(b.a.dead.length<=b.a.size && b.b.dead.length<=b.b.size);
  assert.equal(new Set([...b.a.dead,...b.b.dead]).size,b.a.dead.length+b.b.dead.length);
  for(const uid of [...b.a.dead,...b.b.dead])assert.equal(S.ppl.slot(uid),-1);
  assert.ok(b.name.length>10 && S.wars[b.war]);
}
const power=(tech:number,hill:number,equipment=1)=>battlePower(20,1,equipment,tech,.8,1,hill,1);
assert.ok(power(2,1)>power(1,1));assert.ok(power(1,1.35)>power(1,1));assert.ok(power(1,1,1)>power(1,1,0));
console.log(S.battles.length,'actual battles verified, including',S.warStats.deaths,'named deaths.');

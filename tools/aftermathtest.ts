import assert from 'node:assert/strict';
import { seedWarWorld } from './warworld';
import { tick } from '../src/sim/sim';
import { spawn,die } from '../src/sim/people';
import { S } from '../src/sim/state';
import { Dc } from '../src/shared/data';
import { handOver } from '../src/sim/treaties';
import { occupationYear } from '../src/sim/aftermath';
seedWarWorld(823);tick(false);
const [old,invader]=S.pols,t=S.setts[old.capital],p=S.ppl;
const before={culture:t.culture,teaching:t.majority};
const parent=spawn(t,30,1,0),widow=spawn(t,28,0,0),kin=spawn(t,42,1,0),child=spawn(t,8,0,0,p.uid[parent],0);
t.res.push(parent,widow,kin,child);p.spouseSl[parent]=widow;p.spouseSl[widow]=parent;p.spouse[parent]=p.uid[widow];p.spouse[widow]=p.uid[parent];
die(parent,Dc.BATTLE,t.id);assert.ok(p.marryAfter[widow]>S.year);assert.ok(p.slot(p.guardian[child])>=0);
handOver(t,invader);assert.equal(t.culture,before.culture);assert.equal(t.majority,before.teaching);const raised=t.grievance;
t.speaker=p.uid[kin];t.grievance=1;
for(let n=0;n<40 && t.polity===invader.id;n++){S.year++;occupationYear(t);}
assert.ok(t.grievance!==raised);assert.equal(t.polity,old.id);assert.equal(t.lastRevolt,S.year);
handOver(t,invader);t.speaker=0;t.grievance=.1;
for(let i=0;i<46;i++){S.year++;occupationYear(t);}
assert.equal(t.polity,invader.id);
console.log('Kin fostered an orphan, a bereaved spouse postponed remarriage, and two occupations ended differently.');

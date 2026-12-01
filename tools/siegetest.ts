import assert from 'node:assert/strict';
import { seedWarWorld } from './warworld';
import { S } from '../src/sim/state';
import { tick } from '../src/sim/sim';
import { startWar,makePeace } from '../src/sim/polity';
import { armyYear,muster } from '../src/sim/war';
import { beginSiege,siegeYear } from '../src/sim/siege';
import { checkpoint,restore } from '../src/sim/checkpoint';
import { economy } from '../src/sim/economy';
import { Gd } from '../src/shared/data';
seedWarWorld(823);for(let k=0;k<80;k++)tick(false);
let army=S.armies.find(a=>a.soldiers.length>=4);
if(!army){
  const towns=S.setts.filter(t=>t.alive && t.adults>12);
  for(const t of towns){const u=towns.find(s=>s.polity!==t.polity && Math.hypot(s.x-t.x,s.y-t.y)<30);
    if(u)startWar(S.pols[t.polity],S.pols[u.polity]);army=S.armies.find(a=>a.soldiers.length>=4);if(army)break;}
}
assert.ok(army);const id=army.id,saved=structuredClone(checkpoint(new Map()));
function fixture(){
  restore(structuredClone(saved));const a=S.armies.find(a=>a.id===id)!;
  const t=S.setts[a.goal];t.walls=true;a.x=t.x;a.y=t.y;a.step=a.path.length-1;a.morale=1;a.supply=10000;a.opponent=0;
  assert.ok(beginSiege(a,t));return {a,t,s:S.sieges[a.siege]};
}
{
  const {a,t,s}=fixture();
  for(let k=0;k<2;k++){S.year++;t.foodRatio=.2;assert.equal(siegeYear(a),false);}
  t.stock.fill(0);t.jobSkill.fill(0);economy(t,S.pols[t.polity]);assert.ok(t.foodRatio<.72);
  S.year++;assert.ok(siegeYear(a));assert.equal(s.outcome,'starvation');assert.equal(t.siege,-1);
}
{
  const {a,t,s}=fixture();const p=S.pols[a.polity];p.techs.add('gunpowder');
  t.res=[];t.adults=0;t.foodRatio=1;
  for(let k=0;k<11 && s.end===null;k++){S.year++;siegeYear(a);}
  assert.equal(s.outcome,'assault');assert.ok(s.end!-s.start>=3);
}
{
  const {a,t,s}=fixture();makePeace(S.pols[a.polity],S.pols[t.polity],'white peace');armyYear();
  assert.equal(s.outcome,'peace');assert.equal(t.siege,-1);
}
{
  const {a,t,s}=fixture();const b=S.armies.find(b=>b.war===a.war && b.polity!==a.polity)!;assert.ok(b);
  a.soldiers=a.soldiers.slice(0,1);a.morale=.05;a.equipment=0;
  S.pols[b.polity].techs.add('gunpowder');b.morale=1;b.equipment=1;
  a.status=b.status='fighting';a.opponent=b.id;b.opponent=a.id;b.x=t.x;b.y=t.y;
  armyYear();assert.equal(s.outcome,'relief');assert.equal(t.siege,-1);
}
{
  const {a,t}=fixture(), defender=S.pols[t.polity],attacker=S.pols[a.polity];
  const garrison=defender.list.find(s=>s!==t && s.alive && s.adults>=4);
  const donor=garrison??S.setts.filter(s=>s.alive && s!==t && s.adults>=8 && s.polity!==attacker.id).sort((p,q)=>Math.hypot(p.x-t.x,p.y-t.y)-Math.hypot(q.x-t.x,q.y-t.y))[0];
  assert.ok(donor);
  donor.polity=defender.id;defender.list=[t,donor];
  const existing=S.armies.filter(b=>b.polity===defender.id && b.campaign===a.campaign);
  assert.ok(existing.length);
  const relief=muster(defender,attacker);
  assert.ok(relief?.relief);assert.equal(relief.goal,t.id);assert.equal(relief.home,donor.id);
  assert.equal(muster(defender,attacker),undefined);
  for(const other of existing)assert.ok(other.soldiers.every(uid=>!relief.soldiers.includes(uid)));
}
console.log('Sieges held for multiple years. Starvation, assault, peace and a relieving army all ended the siege.');

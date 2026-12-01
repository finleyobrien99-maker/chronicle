import { warMap } from './warquery';
import { lvl } from './tiles';
import { S } from './state';
export function recordHistory() {
  const towns = S.setts.filter((s) => s.alive);
  const places = new Int32Array(towns.length * 8);
  for (let k = 0; k < towns.length; k++) {
    const s = towns[k];
    places.set([s.id, s.x, s.y, s.pop, s.polity, s.culture, s.majority, s.plagueY], k * 8);
  }
  const structures:number[]=[], ownershipRuns:number[]=[];
  let lastOwner=-1;
  for(let i=0;i<S.own.length;i++){
    const owner=S.own[i]<0?-1:S.setts[S.own[i]].polity;
    if(owner!==lastOwner){ownershipRuns.push(i,owner);lastOwner=owner;}
    const type=S.bT[i],road=lvl(i);
    if(type || road)structures.push((i*2048)+(type<<4)+(type ? S.bE[i] : road));
  }
  const since=S.history.at(-1)?.year ?? S.year-1;
  const battles:{id:number;year:number;name:string}[]=[],sieges:{town:number;year:number;name:string}[]=[];
  for(let i=S.battles.length-1;i>=0 && S.battles[i].year>since;i--){
    const b=S.battles[i];battles.push({id:b.id,year:b.year,name:b.name});
  }
  for(let i=S.sieges.length-1;i>=0 && S.sieges[i].start>since;i--){
    const s=S.sieges[i];sieges.push({town:s.town,year:s.start,name:S.setts[s.town].name});
  }
  S.history.push({war:warMap(),conflicts:{battles,sieges},year:S.year,places,population:S.ppl.count,structures:Uint32Array.from(structures),ownershipRuns:Int32Array.from(ownershipRuns)});
}

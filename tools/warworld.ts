import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { N, ORIGINS, lonlatToTile } from '../src/shared/data';
import { S } from '../src/sim/state';
import { startWorld } from '../src/sim/sim';
import { godAct } from '../src/sim/god';
export function seedWarWorld(seed:number){
  const png=PNG.sync.read(readFileSync(new URL('../public/earth/earth.png',import.meta.url)));
  for(let i=0;i<N;i++){const r=png.data[i*4];S.biome[i]=r&15;S.river[i]=(r>>4)&3;S.elev[i]=png.data[i*4+1];S.res[i]=png.data[i*4+2];}
  startWorld(seed,0);
  if(!S.pols.length){
    const drop=godAct as (id:string,tile:number,uid:number,size:number)=>{ok:boolean;msg:string};
    for(const [,lon,lat] of ORIGINS){const result=drop('spawn',lonlatToTile(lon,lat),0,100);if(!result.ok)throw Error(result.msg);}
  }
}

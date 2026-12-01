// The simulation runs here, off the main thread, so the map stays smooth however busy history gets.
import { warMap,armyInfo,battleInfo,warInfo } from './warquery';
import { recomputeOwn } from './tiles';
import { N } from '../shared/data';
import { S } from './state';
import { tick, startWorld } from './sim';
import { takeDirty, lvl } from './tiles';
import { civName } from './polity';
import { godAct } from './god';
import { settInfo, polityInfo, notablePeople, person, walkers, buildingInfo, playerView } from './query';

import { restore, worldSlot } from './checkpoint';

// dps: simulated days per real second (from real time up to as fast as it goes)
let dps = 0, acc = 0, last = performance.now(), lastFrame = 0, lastOwnSent = 0, logSent = 0, travSent = 0, ready = false, paused = false;
const post = (m: any, t?: Transferable[]) => (self as unknown as Worker).postMessage(m, t ?? []);

function frame(force = false) {
  const now = performance.now(); if (!force && now - lastFrame < 120) return; lastFrame = now;
  const setts: any[] = []; for (const s of S.setts) if (s.alive) setts.push([s.id, s.x, s.y, s.pop, s.polity, s.camp ? 1 : 0, s.name,s.culture,s.majority,s.plagueY]);
  const pols = S.pols.map(p => ({ id: p.id, name: civName(p), col: p.col, alive: p.alive, era: p.era, pop: p.pop, nS: p.nS, capital: p.capital }));
  const d = takeDirty(); const di = new Int32Array(d), dt = new Uint8Array(d.length), de = new Uint8Array(d.length), dl = new Uint8Array(d.length);
  for (let k = 0; k < d.length; k++) { const i = d[k]; dt[k] = S.bT[i]; de[k] = S.bE[i]; dl[k] = lvl(i); }
  let own: Int16Array | null = null;
  if (S.ownDirty && (force || now - lastOwnSent > 400)) { own = new Int16Array(N); for (let i = 0; i < N; i++) { const o = S.own[i]; own[i] = o < 0 ? -1 : S.setts[o].polity; } S.ownDirty = false; lastOwnSent = now; }
  const newLogs = S.logs.slice(Math.max(0, S.logs.length - (S.logSeq - logSent))); logSent = S.logSeq;
  const trav = S.travellers.slice(travSent); S.travellers.length = 0; travSent = 0;
  let people = 0; people = S.ppl.count;
  // land a god reshaped: [tile, biome, elevation, river] for each
  const td = S.terraDirty; S.terraDirty = []; const terra = new Int32Array(td.length * 4);
  td.forEach((i, k) => { terra[k * 4] = i; terra[k * 4 + 1] = S.biome[i]; terra[k * 4 + 2] = S.elev[i]; terra[k * 4 + 3] = S.river[i]; });
  post({ type: 'frame', war:warMap(),year: S.year, player: S.player, people, born: S.born, died: S.died, setts, pols, droughts:S.droughts, di, dt, de, dl, own, terra, logs: newLogs, trav, day: S.day, dps: paused ? 0 : dps, me: playerView() },
    [di.buffer, dt.buffer, de.buffer, dl.buffer, terra.buffer, ...(own ? [own.buffer] : [])]);
}
function loop() {
  if (!ready) return; const now = performance.now(); const dt = Math.min(.25, (now - last) / 1000); last = now;
  if (!paused && dps > 0) {
    // the calendar runs smoothly; the world itself is worked out once a year, at New Year
    S.day += dt * dps; const start = performance.now(), visual = dps <= 30 * 365;
    while (S.day >= 365 && performance.now() - start < 40) { S.day -= 365; tick(visual); }
    if (S.day > 365 * 3) S.day = 365 * 3; // can't keep up: let the backlog go
  }
  frame(); setTimeout(loop, 8);
}
self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  switch (m.type) {
    case 'slot': {
      const reply=(data:unknown)=>post({type:'reply',qid:m.qid,data});
      if ((m.action==='load' && ready) || (m.action==='save' && !ready)) { reply({ok:false}); break; }
      worldSlot(m.action,m.bookmarks).then(result=>{
        if (m.action==='load') {
          const bookmarks=restore(result);
          paused=true;ready=true;frame(true);last=performance.now();loop();
          reply({ok:true,bookmarks});
        } else reply({ok:true,exists:!!result});
      }).catch(()=>reply({ok:false}));
      break;
    }
    case 'init': {
      S.biome.set(m.biome); S.elev.set(m.elev); S.river.set(m.river); S.res.set(m.res);
      startWorld(m.seed); ready = true; frame(true); last = performance.now(); loop(); break;
    }
    case 'speed': dps = m.dps; paused = m.dps === 0; break;
    case 'god': { const r = godAct(m.id, m.tile, m.uid, m.size); if (S.needOwn) recomputeOwn(); post({ type: 'reply', qid: m.qid, data: r }); frame(true); break; }
    case 'adopt': S.player = m.id; S.ownDirty = true; frame(true); break;
    case 'q': {
      let data: any = null;
      if(m.kind==='army')data=armyInfo(m.id);else if(m.kind==='wars')data=warInfo(m.id);else if(m.kind==='battle')data=battleInfo(m.id);else if (m.kind === 'history') data=S.history.length; else if(m.kind==='past')data=S.history[m.id]; else if (m.kind === 'sett') data = settInfo(m.id); else if (m.kind === 'polity') data = polityInfo(m.id); else if (m.kind === 'notables') data = notablePeople(m.id);
      else if (m.kind === 'person') data = person(m.id); else if (m.kind === 'walkers') data = walkers(m.x0, m.y0, m.x1, m.y1, m.max, m.priority); else if (m.kind === 'building') data = buildingInfo(m.tile);
      post({ type: 'reply', qid: m.qid, data }); break;
    }
  }
};

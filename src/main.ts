import './ui/style.css';
import { W, H, N, ACTS, BIOME_NAME, BLD_NAME, RES_NAMES, JOBS, Bd, type Act } from './shared/data';
import { G, nowDay, type Walker, type LogEntry } from './state';
import { SPEED_DPS, SPEED_LABEL, SPEED_TITLE, DEFAULT_SPEED, TRAVEL_TILES_PER_DAY, clockText, localHour } from './shared/time';
import { MapView } from './render/map';
import { campaignPane } from './ui/warpanes';
import { paneAtlas, atlasResults, paneJournal, panePowers, paneSett, panePerson, paneChron, paneNotables, paneBuilding, startScreen, yearStr, fmt, tok } from './ui/panes';

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T;
const map = new MapView($('#cv'));
const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
let globe: import('./render3d/scene').Globe | undefined;
let globeActive = false;
function flatView() {
  if (aim) endAim();
  closeHistory();$('#history').hidden=true; $('#layers').hidden=true; $('#borders').hidden=true; $('#gfx').hidden=true; globeActive = false; $('#globe').hidden = true; $('#viewMode').textContent = '3D Earth';
}
function focusPlace(x:number, y:number, zoom:number) {
  map.centreOn(x,y,zoom);
  if (globeActive) globe?.camera.focus(x,y);
}
$('#layers').onchange=e=>{
  if(!globe)return;
  globe.layer=(e.target as HTMLSelectElement).value;
  if(globe.layer==='shocks')toast('Gold land marks drought. Red settlements had plague in the last three years.');
  if(globe.layer==='belief')toast('Colours group settlements by their most common teaching. Grey marks no recorded teaching.');
  if(globe.layer==='culture')toast('Settlements of the same culture share a colour.');
};
let historyRevision=0;
function closeHistory(){
  historyRevision++; if(globe)globe.setHistory(undefined);
  $('#timeline').hidden=true; $<HTMLButtonElement>('#borders').disabled=false;
}
async function scrub(){
  if(!globe)return;
  const rev=++historyRevision;
  const f=await ask({kind:'past',id:Number($<HTMLInputElement>('#historicalFrame').value)});
  if(!f || rev!==historyRevision || !globeActive)return;
  const events=$<HTMLSelectElement>('#historicalWar');
  const battles=f.conflicts.battles, sieges=f.conflicts.sieges;
  events.replaceChildren(new Option(`${battles.length} battles · ${sieges.length} sieges since last snapshot`,''));
  for(const b of battles)events.add(new Option(yearStr(b.year)+' · '+b.name,'battle/'+b.id));
  for(const s of sieges)events.add(new Option(yearStr(s.year)+' · Siege of '+s.name,'town/'+s.town));
  events.hidden=!battles.length && !sieges.length;
  globe.setHistory(f); $('#historicalYear').textContent=yearStr(f.year)+' · '+fmt(f.population)+' people';
}
$('#history').onclick=async()=>{
  if(!$('#timeline').hidden){closeHistory();return;}
  endAim();setSpeed(0);
  const count=await ask({kind:'history'});
  if(!globeActive || !count)return;
  const slider=$<HTMLInputElement>('#historicalFrame');
  slider.max=String(count-1); slider.value=slider.max;
  $('#timeline').hidden=false; scrub();
};
$('#historicalWar').onchange=e=>{
  const [kind,id]=(e.target as HTMLSelectElement).value.split('/');
  if(kind==='battle'){campaignViewId=Number(id);setTab('battle');}
  if(kind==='town')openSett(Number(id),false);
};
$('#historicalFrame').oninput=scrub;
$('#live').onclick=closeHistory;
function gfxLabel() { $('#gfx').textContent = `Graphics: ${globe?.quality ?? 'high'}`; }
$('#gfx').onclick = () => { if (!globe) return; const q = globe.quality === 'high' ? 'low' : 'high'; globe.setQuality(q, true); try { localStorage.setItem('chronicle.gfx', q); } catch {} gfxLabel(); };
$('#borders').onclick=()=>{if(globe){globe.borders=!globe.borders;$('#borders').setAttribute('aria-pressed',String(globe.borders));}};
$('#viewMode').onclick = async () => {
  if (globeActive) { flatView(); return; }
  const button = $<HTMLButtonElement>('#viewMode');
  button.disabled = true;
  try {
    if (!globe) {
      const { Globe } = await import('./render3d/scene');
      globe = new Globe($('#globe'), (tile,uid) => map.onClick(tile,uid), tile => map.onHover(tile),
        (x,y,r) => ask({kind:'walkers',x0:x-r,x1:x+r,y0:y-r,y1:y+r,max:1600,priority:[G.selP,...G.bookmarks.keys()]}));
      let saved: string | null = null; try { saved = localStorage.getItem('chronicle.gfx'); } catch {}
      if (saved === 'low' || saved === 'high') globe.setQuality(saved, true);
      globe.onArmy=id=>map.onArmy(id);
      globe.onSlow = () => { gfxLabel(); toast('Switched to lighter graphics to keep things smooth. Use the Graphics button to change it back.'); };
      gfxLabel();
    }
    globeActive = true; $('#history').hidden=false; $('#layers').hidden=false; $('#borders').hidden=false; $('#gfx').hidden=false; $('#globe').hidden = false; button.textContent = 'Flat map';
  } catch { toast('3D Earth requires WebGL 2. You can keep playing on the flat map.'); }
  finally { button.disabled = false; }
};
let qid = 0; const waiting = new Map<number, (d: any) => void>();
const ask = (m: any) => new Promise<any>(res => { const id = ++qid; waiting.set(id, res); worker.postMessage({ ...m, type: m.type ?? 'q', qid: id }); });

// ---------- loading the Earth ----------
async function loadEarth() {
  const blob = await (await fetch('./earth/earth.png')).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } as ImageBitmapOptions);
  const c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(bmp, 0, 0); const d = x.getImageData(0, 0, W, H).data;
  for (let i = 0; i < N; i++) { const r = d[i * 4]; G.earth.biome[i] = r & 15; G.earth.river[i] = (r >> 4) & 3; G.earth.elev[i] = d[i * 4 + 1]; G.earth.res[i] = d[i * 4 + 2]; }
  map.buildBase();
}

// ---------- frames from the simulation ----------
worker.onmessage = e => {
  const m = e.data;
  if (m.type === 'reply') { const f = waiting.get(m.qid); waiting.delete(m.qid); f?.(m.data); return; }
  if (m.type !== 'frame') return;
  G.war=m.war;
  G.year = m.year; G.player = m.player; G.people = m.people; G.born = m.born; G.died = m.died; G.me = m.me;
  const newYear = m.year !== G.year;
  G.year = m.year; G.day = m.day; G.dps = m.dps; G.dayAt = performance.now();
  G.pols = []; for (const p of m.pols) { G.pols[p.id] = p; G.polCol[p.id] = p.col; }
  G.droughts=m.droughts;
  G.setts.clear(); for (const [id, x, y, pop, p, camp, name,culture,belief,plague] of m.setts) G.setts.set(id, { id, x, y, pop, p, camp: !!camp, name,culture,belief,plague });
  G.settSorted = [...G.setts.values()].sort((a, b) => b.pop - a.pop);
  for (let k = 0; k < m.di.length; k++) { const i = m.di[k]; G.bT[i] = m.dt[k]; G.bE[i] = m.de[k]; G.lvl[i] = m.dl[k]; map.setPix(i); }
  if (m.di.length) G.bVer++;
  // land a god reshaped
  if (m.terra?.length) {
    const t = m.terra as Int32Array, tiles: number[] = [];
    for (let k = 0; k < t.length; k += 4) { const i = t[k]; G.earth.biome[i] = t[k + 1]; G.earth.elev[i] = t[k + 2]; G.earth.river[i] = t[k + 3]; tiles.push(i); }
    map.terrainChanged(tiles); globe?.terrainChanged(tiles);
  }
  if (m.own) { G.own = m.own; map.terrDirty = true; }
  if(globeActive)globe?.traffic.accept(m.trav);
  // at slow speeds the year's journeys set out on different days rather than all at New Year
  const slow = G.dps > 0 && G.dps <= 31;
  for (const t of m.trav) { const back = t.kind === 'caravan' && Math.random() < .5; G.trav.push({ path: t.path, p: back ? t.path.length - 1 : 0, dir: back ? -1 : 1, sp: TRAVEL_TILES_PER_DAY[t.kind] ?? 1, kind: t.kind, col: t.col, wait: slow ? Math.random() * (365 - G.day) : 0 }); }
  if (G.trav.length > 400) G.trav.splice(0, G.trav.length - 400);
  if (m.logs.length) {
    // news of the year's events reaches you through the year when you're watching slowly
    if (newYear && slow) { releaseNews(true); for (const l of m.logs as LogEntry[]) pendingNews.push({ l, at: G.day + Math.random() * (365 - G.day) }); pendingNews.sort((a, b) => a.at - b.at); }
    else for (const l of m.logs as LogEntry[]) publish(l, slow ? G.day : undefined);
  }
  if (!slow) releaseNews(true); else releaseNews();
  glideArmies();
  showClock();
  $('#wstat').textContent = `${G.pols.filter(p => p?.alive).length} peoples · ${fmt(G.people)} people alive`;
};

// ---------- the calendar ----------
const pendingNews: { l: LogEntry; at: number }[] = [];
function publish(l: LogEntry, day?: number) {
  if (day !== undefined) l.d = day;
  G.logs.push(l); if (G.logs.length > 4000) G.logs.splice(0, 1000);
  if (l.p === G.player && l.imp >= 1 && G.started) toast(l.t);
  chronDirty = true;
}
function releaseNews(all = false) {
  const d = nowDay();
  while (pendingNews.length && (all || pendingNews[0].at <= d)) { const n = pendingNews.shift()!; publish(n.l, all && n.at > d ? undefined : n.at); }
}
function viewColumn() { return globeActive && globe ? globe.focusTile()[0] : map.cam.x + map.cw / 2 / map.cam.z; }
function showClock() { const d = nowDay(); $('#yr').textContent = clockText(G.year, d, G.dps, localHour(d, viewColumn())); }
// armies are moved once a year; at slow speeds they march smoothly between those positions
const armyGlide = new Map<number, { fx: number; fy: number; tx: number; ty: number; at: number }>();
const yearDay = () => G.year * 365 + nowDay();
function glideArmies() {
  const now = yearDay(), fast = G.dps > 1000, seen = new Set<number>();
  for (const a of G.war?.armies ?? []) {
    seen.add(a.id);
    let g = armyGlide.get(a.id);
    if (!g) { g = { fx: a.x, fy: a.y, tx: a.x, ty: a.y, at: now }; armyGlide.set(a.id, g); }
    else if (g.tx !== a.x || g.ty !== a.y) { const t = Math.min(1, (now - g.at) / 300); g.fx += (g.tx - g.fx) * t; g.fy += (g.ty - g.fy) * t; g.tx = a.x; g.ty = a.y; g.at = now; }
    const t = fast ? 1 : Math.min(1, Math.max(0, (now - g.at) / 300));
    a.x = g.fx + (g.tx - g.fx) * t; a.y = g.fy + (g.ty - g.fy) * t;
  }
  for (const id of armyGlide.keys()) if (!seen.has(id)) armyGlide.delete(id);
}

// ---------- sidebar ----------
let tab = 'you', filter = 'all', chronDirty = true, paneData: any = null, lastPane = 0, notablesFor = -1, notablesData: any = null;
let revision = 0, lastHTML = '', atlasQuery = '', atlasMine = false, atlasPage = 0, lastResults = '';
function refreshAtlas() {
  const results = atlasResults(atlasQuery, atlasMine, atlasPage);
  atlasPage = results.page;
  if (results.html !== lastResults) {
    $('#atlasResults').innerHTML = results.html;
    lastResults = results.html;
  }
  document.querySelectorAll<HTMLElement>('[data-scope]').forEach(b => {
    const active = (b.dataset.scope === 'mine') === atlasMine;
    b.classList.toggle('on', active);
    b.setAttribute('aria-pressed', String(active));
  });
}
let campaignViewId = -1;
async function refresh(force = false) {
  const now = performance.now(); if (!force && now - lastPane < 700) return; lastPane = now;
  const P = $('#pane'); const request = ++revision; let html = '';
  if (tab === 'atlas') {
    if (!$('#atlasSearch')) {
      P.innerHTML = paneAtlas();
      $<HTMLInputElement>('#atlasSearch').value = atlasQuery;
      lastResults = '';
    }
    refreshAtlas();
    return;
  }
  if (tab === 'you') html = panePowers(G.me, aim?.id ?? '', spawnSize);
  else if (tab === 'wars' || tab === 'army' || tab === 'battle') html = campaignPane(tab, await ask({kind:tab,id:campaignViewId}));
  else if (tab === 'inspect') { if (G.selS >= 0) paneData = await ask({ kind: 'sett', id: G.selS }); html = paneSett(G.selS >= 0 ? paneData : null); }
  else if (tab === 'journal') html = paneJournal();
  else if (tab === 'person') { const d = G.selP ? await ask({ kind: 'person', id: G.selP }) : null; html = d ? panePerson(d) : `<button class="back" data-view="journal">← Bookmarked lives</button><h2>Lost to history</h2><p>This person's records have faded.</p>${G.bookmarks.has(G.selP) ? `<button data-bookmark="${G.selP}">Remove bookmark</button>` : ''}`; }
  else if (tab === 'building') html = paneBuilding(G.selB >= 0 ? await ask({ kind: 'building', tile: G.selB }) : null);
  else if (tab === 'chron') { if (!chronDirty && !force) return; html = paneChron(filter); chronDirty = false; }
  else if (tab === 'notables') { const id = notablesFor >= 0 ? notablesFor : G.player; const [pol, list] = await Promise.all([ask({ kind: 'polity', id }), ask({ kind: 'notables', id })]); notablesData = list; html = paneNotables(pol, notablesData); }
  if (request === revision && html !== lastHTML) { P.innerHTML = html; lastHTML = html; }
}
function setTab(t: string) { tab = t; lastHTML = ''; if (t !== 'building' && !aim) globe?.targetTile(-1); const active = t === 'inspect' || t === 'building' ? 'atlas' : t === 'person' ? 'journal' : t; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.tab === active)); $('#pane').scrollTop = 0; chronDirty = true; refresh(true); }
$('#pane').addEventListener('input', e => {
  const input = e.target as HTMLInputElement;
  if (input.id === 'atlasSearch') { atlasQuery = input.value; atlasPage = 0; refreshAtlas(); }
});
$('#tabs').onclick = e => { const b = (e.target as HTMLElement).closest('[data-tab]') as HTMLElement | null; if (b) setTab(b.dataset.tab!); };
function openPerson(uid: number) { G.selP = uid; setTab('person'); }
function openBuilding(tile: number) { G.selB = tile; setTab('building'); if (globeActive) globe?.targetTile(tile); }
function openSett(id: number, fly = true) { G.selS = id; const s = G.setts.get(id); if (s && fly) focusPlace(s.x, s.y, Math.max(map.cam.z, 7)); setTab('inspect'); }
function linkClick(e: Event) {
  const el = (e.target as HTMLElement).closest('[data-p],[data-s],[data-c],[data-pc]') as HTMLElement | null; if (!el) return false;
  if (el.dataset.p) openPerson(+el.dataset.p); else if (el.dataset.s) openSett(+el.dataset.s); else if (el.dataset.c || el.dataset.pc) { notablesFor = +(el.dataset.c ?? el.dataset.pc!); setTab('notables'); }
  return true;
}
$('#pane').addEventListener('click', e => {
  if (linkClick(e)) return; const t = e.target as HTMLElement;
  const b = t.closest<HTMLElement>('button');
  if(b?.dataset.locateArmy !== undefined){const a=G.war.armies.find(a=>a.id===Number(b.dataset.locateArmy)); if(a){focusPlace(a.x,a.y,14);if(globeActive)globe?.camera.focus(a.x,a.y,.024);}return;}
  for (const kind of ['wars','army','battle']) if (b?.dataset[kind] !== undefined) { campaignViewId=Number(b.dataset[kind]); setTab(kind); return; }
  if (b?.dataset.view) { setTab(b.dataset.view); return; }
  if (b?.dataset.scope) { atlasMine = b.dataset.scope === 'mine'; atlasPage = 0; refreshAtlas(); return; }
  if (b?.dataset.page) { atlasPage = Math.max(0, atlasPage + Number(b.dataset.page)); refreshAtlas(); return; }
  if (b?.dataset.bookmark) {
    const uid = Number(b.dataset.bookmark);
    if (G.bookmarks.has(uid)) G.bookmarks.delete(uid);
    else if (b.dataset.name) G.bookmarks.set(uid, b.dataset.name);
    refresh(true); return;
  }
  const a = t.closest('[data-act]') as HTMLElement | null; if (a) return startAct(a.dataset.act!);
  const f = t.closest('[data-f]') as HTMLElement | null; if (f) { filter = f.dataset.f!; chronDirty = true; refresh(true); return; }
  if (t.id === 'adopt') { worker.postMessage({ type: 'adopt', id: +t.dataset.polity! }); toast('You now watch over this people.'); setTimeout(() => setTab('you'), 200); return; }
  const pa = t.closest<HTMLElement>('[data-pact]'); if (pa) { doAct(pa.dataset.pact!, -1, +pa.dataset.u!); return; }
  const sz = t.closest<HTMLElement>('[data-size]'); if (sz) { setSize(+sz.dataset.size!); return; }
});
$('#pane').addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter' && linkClick(e)) e.preventDefault(); });

// ---------- god powers: pick a tool, then click the world as often as you like ----------
let aim: Act | null = null, spawnSize = 100, firstDrop = true;
function aimText() {
  if (!aim) return '';
  const what = aim.t === 'person' ? 'zoom right in and click a person' : aim.t === 'sett' ? 'click a town' : aim.t === 'tile' ? 'click anywhere' : 'click on land';
  return `${aim.icon} ${aim.n}: ${what}`;
}
function startAct(id: string) {
  closeHistory();
  const a = ACTS.find(x => x.id === id)!;
  if (aim?.id === id) { endAim(); return; }
  aim = a; $('#aimTxt').textContent = aimText();
  $('#aimSizes').hidden = a.id !== 'spawn';
  $('#aim').hidden = false; $('#cv').classList.add('aim'); $('#globe').classList.add('aim');
  map.aimR = a.r ?? 0; if (globe) globe.aimR = a.r ?? 0;
  if (a.t === 'person') toast('Zoom right in until you can see people walking about, then click one.');
  refresh(true);
}
function endAim() { globe?.targetTile(-1); if (globe) globe.aimR = 0; map.aimR = 0; aim = null; $('#aim').hidden = true; $('#cv').classList.remove('aim'); $('#globe').classList.remove('aim'); refresh(true); }
async function doAct(id: string, tile: number, uid: number) {
  const r = await ask({ type: 'god', id, tile, uid, size: spawnSize });
  if (r.msg) toast(r.msg); else if (!r.ok) toast('Nothing happened.');
  if (!r.ok) return;
  if (['quake', 'meteor', 'volcano'].includes(id)) { map.shakeT = performance.now(); globe?.shake(); }
  if (id === 'spawn' && firstDrop) {
    firstDrop = false;
    if (!speed) { setSpeed(DEFAULT_SPEED); setTimeout(() => toast('Time is running at a year a second. Use the speed buttons to slow right down to real life, or speed through the ages.'), 4600); }
  }
  if (id === 'hero' && uid) openPerson(uid); else refresh(true);
}
$('#aimX').onclick = endAim;
function setSize(n: number) { spawnSize = n; document.querySelectorAll<HTMLElement>('#aimSizes button').forEach(x => x.classList.toggle('on', +x.dataset.size! === n)); refresh(true); }
$('#aimSizes').onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-size]'); if (b) setSize(+b.dataset.size!); };

// ---------- map interaction ----------
map.onClick = (tile, uid) => {
  if (aim) { if (aim.t === 'person') { if (uid) doAct(aim.id, tile, uid); else toast('Zoom right in and click on a person.'); } else doAct(aim.id, tile, uid); return; }
  if (uid) { openPerson(uid); return; }
  // zoomed in on a building: open it (the town centre stands for the whole town)
  const bt = G.bT[tile], near = globeActive ? (globe?.camera.distance ?? 9) < .14 : map.cam.z >= 6;
  if (bt && near && bt !== Bd.CENTRE) { openBuilding(tile); return; }
  const o = G.own[tile]; let best = -1, bd = (18 / map.cam.z) ** 2; const x = tile % W, y = (tile / W) | 0;
  for (const s of G.setts.values()) { const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < bd || (o >= 0 && s.p === o && d < 260 && d < bd * 4)) { bd = d; best = s.id; } }
  if (best >= 0) openSett(best, false);
};
map.onArmy = id => { if(aim)return false; campaignViewId=id;setTab('army');return true; };
map.onHover = tile => {
  if (aim && globeActive) globe?.targetTile(tile);
  const h = $('#hover'); if (tile < 0) { h.textContent = ''; return; } const b = G.earth.biome[tile];
  const parts = [BIOME_NAME[b]]; if (G.earth.river[tile]) parts.push('river'); const r = RES_NAMES.filter(([bit]) => G.earth.res[tile] & bit).map(([, n]) => n); if (r.length) parts.push(r.join(', '));
  if (G.bT[tile]) parts.push(BLD_NAME[G.bT[tile]].toLowerCase()); const p = G.own[tile] >= 0 ? G.pols[G.own[tile]] : null;
  h.textContent = parts.join(' · ') + (p ? ` · land of ${p.name}` : '');
};
map.onWalkersWanted = async (x0, y0, x1, y1) => {
  const d: number[] = await ask({ kind: 'walkers', x0, y0, x1, y1, max: 1600 }); const ws: Walker[] = [];
  const r = () => (Math.random() - .5) * .7;
  for (let k = 0; k < d.length; k += 6) ws.push({ uid: d[k], home: d[k + 1], work: d[k + 2], job: d[k + 3], age: d[k + 4], sex: d[k + 5], off: Math.random() * .3, jx: r(), jy: r(), kx: r(), ky: r(), sx: -99, sy: -99 });
  if (map.cam.z >= 9) map.walkers = ws;
};

// ---------- top bar ----------
let speed = 0, resumeSpeed = DEFAULT_SPEED;
$('#speed').innerHTML = SPEED_LABEL.map((n, i) => `<button data-sp="${i}" title="${SPEED_TITLE[i]}">${n}</button>`).join('');
$('#speed').onclick = e => { const b = (e.target as HTMLElement).closest('[data-sp]') as HTMLElement | null; if (b) setSpeed(+b.dataset.sp!); };
function setSpeed(i: number) { if(i && globe?.history)closeHistory(); speed = i; if (i) resumeSpeed = i; G.day = nowDay(); G.dayAt = performance.now(); G.dps = SPEED_DPS[i]; if (i) G.night = SPEED_DPS[i] <= 1.01; worker.postMessage({ type: 'speed', dps: SPEED_DPS[i] }); document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +(b as HTMLElement).dataset.sp! === i)); }
$('#zin').onclick = () => globeActive ? globe?.camera.zoom(1.6) : map.zoomAt(1.6, map.cw / 2, map.ch / 2); $('#zout').onclick = () => globeActive ? globe?.camera.zoom(1 / 1.6) : map.zoomAt(1 / 1.6, map.cw / 2, map.ch / 2);
$('#home').onclick = () => { const s = G.setts.get(G.pols[G.player]?.capital ?? -1); if (s) focusPlace(s.x, s.y, Math.max(map.cam.z, 8)); };
$('#saveWorld').onclick = async () => {
  const button=$<HTMLButtonElement>('#saveWorld'); button.disabled=true;
  try {
    const result=await ask({type:'slot',action:'save',bookmarks:G.bookmarks});
    toast(result.ok?'World saved in this browser.':'Could not save. Check available browser storage.');
  } finally { button.disabled=false; }
};
$('#newWorld').onclick = () => { if (!G.started || confirm('Leave this world? Progress since your last save will be lost.')) location.reload(); };
addEventListener('keydown', e => { if (e.key === 'Escape') endAim(); if (/^[1-8]$/.test(e.key) && e.target === document.body && G.started) setSpeed(+e.key); if (e.key === ' ' && e.target === document.body) { e.preventDefault(); setSpeed(speed ? 0 : resumeSpeed); } });
let toastT = 0; function toast(t: string) { const el = $('#toast'); el.innerHTML = tok(t); el.classList.add('show'); clearTimeout(toastT); toastT = window.setTimeout(() => el.classList.remove('show'), 4500); }
$('#toast').addEventListener('click', linkClick);

// ---------- start ----------
function frame(now: number) { if (globeActive) globe?.draw(now); else map.draw(now); if (G.started && G.dps > 0 && G.dps < 1) showClock(); if (G.started && tab !== 'chron') refresh(); else if (G.started && chronDirty) refresh(); requestAnimationFrame(frame); }
async function boot() {
  await loadEarth(); requestAnimationFrame(frame);
  const o = $('#intro'); o.innerHTML = startScreen(); o.hidden = false; $('#wstat').textContent = 'An empty Earth';
  if (map.cw > 900) map.cam.x -= 230 / map.cam.z; // keep the Americas out from under the start panel
  const slotStatus=ask({type:'slot',action:'status'});
  o.onclick = async e => {
    if ((e.target as HTMLElement).id==='resume') {
      o.inert=true;
      const result=await ask({type:'slot',action:'load'});
      if (!result.ok) { o.inert=false; toast('Could not open the saved world.'); return; }
      G.bookmarks=result.bookmarks; G.started=true; o.hidden=true;
      $('#saveWorld').hidden=false; $('#viewMode').hidden=false; setSpeed(0);
      const capital=G.setts.get(G.pols[G.player]?.capital ?? -1);
      if(capital) focusPlace(capital.x,capital.y,9);
      setTab('you'); return;
    }
    if (!(e.target as HTMLElement).closest('#begin')) return; o.hidden = true;
    // an empty Earth: people only appear where you drop them
    worker.postMessage({ type: 'init', seed: (Math.random() * 1e9) | 0, biome: G.earth.biome, elev: G.earth.elev, river: G.earth.river, res: G.earth.res });
    G.started = true; $('#saveWorld').hidden = false; $('#viewMode').hidden = false; setSpeed(0);
    setTab('you'); startAct('spawn');
    toast('The Earth is empty. Pick how many people, then click on land to drop them.');
  };
  const status=await slotStatus;
  if(status.exists && !o.hidden)o.insertAdjacentHTML('afterbegin','<button id="resume" class="go">Resume saved world</button>');
}
boot();
void JOBS;
// handle for screenshot tests: ?debug in the URL
if (location.search.includes('debug')) (window as any).__chron = { G, map, setSpeed, get globe() { return globe; } };

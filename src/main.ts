import './ui/style.css';
import { W, H, N, ACTS, BIOME_NAME, BLD_NAME, RES_NAMES, JOBS } from './shared/data';
import { G, type Walker } from './state';
import { MapView } from './render/map';
import { paneYou, paneSett, panePerson, paneChron, paneNotables, startScreen, yearStr, fmt, tok } from './ui/panes';

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T;
const map = new MapView($('#cv'));
const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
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
  G.year = m.year; G.player = m.player; G.people = m.people; G.born = m.born; G.died = m.died; G.gods = m.gods; G.me = m.me; G.yps = m.yps;
  G.pols = []; for (const p of m.pols) { G.pols[p.id] = p; G.polCol[p.id] = p.col; }
  G.setts.clear(); for (const [id, x, y, pop, p, camp, name] of m.setts) G.setts.set(id, { id, x, y, pop, p, camp: !!camp, name });
  G.settSorted = [...G.setts.values()].sort((a, b) => b.pop - a.pop);
  for (let k = 0; k < m.di.length; k++) { const i = m.di[k]; G.bT[i] = m.dt[k]; G.bE[i] = m.de[k]; G.lvl[i] = m.dl[k]; map.setPix(i); }
  if (m.own) { G.own = m.own; map.terrDirty = true; }
  for (const t of m.trav) { const back = t.kind === 'caravan' && Math.random() < .5; G.trav.push({ path: t.path, p: back ? t.path.length - 1 : 0, dir: back ? -1 : 1, sp: t.kind === 'army' ? 9 : t.kind === 'settlers' ? 5 : 4, kind: t.kind, col: t.col }); }
  if (G.trav.length > 400) G.trav.splice(0, G.trav.length - 400);
  if (m.logs.length) { G.logs.push(...m.logs); if (G.logs.length > 4000) G.logs.splice(0, 1000); for (const l of m.logs) if (l.p === G.player && l.imp >= 1 && G.started) toast(l.t); chronDirty = true; }
  $('#yr').textContent = yearStr(G.year);
  $('#wstat').textContent = `${G.pols.filter(p => p?.alive).length} peoples · ${fmt(G.people)} people alive`;
};

// ---------- sidebar ----------
let tab = 'you', filter = 'all', chronDirty = true, paneData: any = null, lastPane = 0, notablesFor = -1, notablesData: any = null;
async function refresh(force = false) {
  const now = performance.now(); if (!force && now - lastPane < 700) return; lastPane = now;
  const P = $('#pane'); const top = P.scrollTop; let html = '';
  if (tab === 'you') html = paneYou(G.me);
  else if (tab === 'inspect') { if (G.selS >= 0) paneData = await ask({ kind: 'sett', id: G.selS }); html = paneSett(G.selS >= 0 ? paneData : null); }
  else if (tab === 'person') { const d = G.selP ? await ask({ kind: 'person', id: G.selP }) : null; html = panePerson(d); }
  else if (tab === 'chron') { if (!chronDirty && !force) return; html = paneChron(filter); chronDirty = false; }
  else if (tab === 'notables') { const id = notablesFor >= 0 ? notablesFor : G.player; const [pol, list] = await Promise.all([ask({ kind: 'polity', id }), ask({ kind: 'notables', id })]); notablesData = list; html = paneNotables(pol, notablesData); }
  P.innerHTML = html; P.scrollTop = top;
}
function setTab(t: string) { tab = t; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.tab === t)); $('#pane').scrollTop = 0; chronDirty = true; refresh(true); }
$('#tabs').onclick = e => { const b = (e.target as HTMLElement).closest('[data-tab]') as HTMLElement | null; if (b) setTab(b.dataset.tab!); };
function openPerson(uid: number) { G.selP = uid; setTab('person'); }
function openSett(id: number, fly = true) { G.selS = id; const s = G.setts.get(id); if (s && fly) map.centreOn(s.x, s.y, Math.max(map.cam.z, 7)); setTab('inspect'); }
function linkClick(e: Event) {
  const el = (e.target as HTMLElement).closest('[data-p],[data-s],[data-c],[data-pc]') as HTMLElement | null; if (!el) return false;
  if (el.dataset.p) openPerson(+el.dataset.p); else if (el.dataset.s) openSett(+el.dataset.s); else if (el.dataset.c || el.dataset.pc) { notablesFor = +(el.dataset.c ?? el.dataset.pc!); setTab('notables'); }
  return true;
}
$('#pane').addEventListener('click', e => {
  if (linkClick(e)) return; const t = e.target as HTMLElement;
  const a = t.closest('[data-act]') as HTMLElement | null; if (a) return startAct(a.dataset.act!);
  const f = t.closest('[data-f]') as HTMLElement | null; if (f) { filter = f.dataset.f!; chronDirty = true; refresh(true); return; }
  if (t.id === 'nextDay') { worker.postMessage({ type: 'refill' }); setTimeout(() => refresh(true), 150); return; }
  if (t.id === 'adopt') { worker.postMessage({ type: 'adopt', id: +t.dataset.c! }); toast('You now watch over this people.'); setTimeout(() => setTab('you'), 200); return; }
  if (t.id === 'touch') { doAct('genius', -1, +t.dataset.u!); return; }
});
$('#pane').addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter' && linkClick(e)) e.preventDefault(); });

// ---------- god actions ----------
let aim: (typeof ACTS)[number] | null = null;
function startAct(id: string) {
  const a = ACTS.find(x => x.id === id)!; if (G.gods.left <= 0) return;
  if (a.t === 'none') { doAct(id, -1, 0); return; }
  aim = a; $('#aimTxt').textContent = `${a.n}: ${a.t === 'own' ? 'click one of your settlements' : a.t === 'foreign' ? 'click a foreign settlement' : a.t === 'any' ? 'click any settlement' : a.t === 'person' ? 'zoom in and click one of your people' : 'click a spot on the map'}`;
  $('#aim').hidden = false; $('#cv').classList.add('aim');
  if (a.t === 'person' || a.t === 'own') { const s = G.setts.get(G.pols[G.player]?.capital ?? -1); if (s) map.centreOn(s.x, s.y, Math.max(map.cam.z, a.t === 'person' ? 12 : 7)); }
}
function endAim() { aim = null; $('#aim').hidden = true; $('#cv').classList.remove('aim'); }
async function doAct(id: string, tile: number, uid: number) {
  const r = await ask({ type: 'god', id, tile, uid }); toast(r.msg || (r.ok ? 'Done.' : 'Nothing happened.'));
  if (r.ok) { endAim(); if (id === 'quake') map.shakeT = performance.now(); if (id === 'genius' && uid) openPerson(uid); else refresh(true); }
}
$('#aimX').onclick = endAim;

// ---------- map interaction ----------
map.onClick = (tile, uid) => {
  if (aim) { if (aim.t === 'person') { if (uid) doAct(aim.id, tile, uid); else toast('Zoom right in and click on a person.'); } else doAct(aim.id, tile, uid); return; }
  if (uid) { openPerson(uid); return; }
  const o = G.own[tile]; let best = -1, bd = (18 / map.cam.z) ** 2; const x = tile % W, y = (tile / W) | 0;
  for (const s of G.setts.values()) { const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < bd || (o >= 0 && s.p === o && d < 260 && d < bd * 4)) { bd = d; best = s.id; } }
  if (best >= 0) openSett(best, false);
};
map.onHover = tile => {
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
const SPEEDS = [0, 2, 10, 40, 150];
$('#speed').onclick = e => { const b = (e.target as HTMLElement).closest('[data-sp]') as HTMLElement | null; if (b) setSpeed(+b.dataset.sp!); };
function setSpeed(i: number) { worker.postMessage({ type: 'speed', yps: SPEEDS[i] }); document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +(b as HTMLElement).dataset.sp! === i)); }
$('#zin').onclick = () => map.zoomAt(1.6, map.cw / 2, map.ch / 2); $('#zout').onclick = () => map.zoomAt(1 / 1.6, map.cw / 2, map.ch / 2);
$('#home').onclick = () => { const s = G.setts.get(G.pols[G.player]?.capital ?? -1); if (s) map.centreOn(s.x, s.y, Math.max(map.cam.z, 8)); };
$('#newWorld').onclick = () => location.reload();
addEventListener('keydown', e => { if (e.key === 'Escape') endAim(); if (e.key === ' ' && e.target === document.body) { e.preventDefault(); setSpeed(G.yps ? 0 : 2); } });
let toastT = 0; function toast(t: string) { const el = $('#toast'); el.innerHTML = tok(t); el.classList.add('show'); clearTimeout(toastT); toastT = window.setTimeout(() => el.classList.remove('show'), 4500); }
$('#toast').addEventListener('click', linkClick);

// ---------- start ----------
function frame(now: number) { map.draw(now); if (G.started && tab !== 'chron') refresh(); else if (G.started && chronDirty) refresh(); requestAnimationFrame(frame); }
async function boot() {
  await loadEarth(); requestAnimationFrame(frame);
  const o = $('#intro'); o.innerHTML = startScreen(); o.hidden = false; $('#wstat').textContent = 'Pick a homeland';
  if (map.cw > 900) map.cam.x -= 230 / map.cam.z; // keep the Americas out from under the start panel
  o.onclick = e => {
    const b = (e.target as HTMLElement).closest('[data-o]') as HTMLElement | null; if (!b) return; const origin = +b.dataset.o!; o.hidden = true;
    worker.postMessage({ type: 'init', seed: (Math.random() * 1e9) | 0, origin, biome: G.earth.biome, elev: G.earth.elev, river: G.earth.river, res: G.earth.res });
    G.started = true; setSpeed(2);
    const wait = () => { const s = G.setts.get(G.pols[0]?.capital ?? -1); if (s) { map.centreOn(s.x, s.y, 9); setTab('you'); } else setTimeout(wait, 100); }; wait();
  };
}
boot();
void JOBS;

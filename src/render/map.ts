// Draws the world: real Earth terrain, territories, towns that grow tile by tile, roads, people walking.
import { nowDay } from '../state';
import { walkerAt, localHour, subsolar, type Spot } from '../shared/time';
import { W, H, N, BIOME_COL, Bd, BLD_PX, HOUSE_PX, ROAD_PX, JOBS, isWater, Bi } from '../shared/data';
import { G, type Walker } from '../state';
const spot: Spot = { x: 0, y: 0, state: 0, dx: 0, dy: 0 };

const S2 = 2; // base map pixels per tile
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const hash = (x: number, y: number, z = 0) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const rgb = (a: number[]) => `rgb(${a[0]},${a[1]},${a[2]})`;

export class MapView {
  cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; dpr = 1; cw = 0; ch = 0;
  cam = { x: 0, y: 0, z: 1 };
  base = document.createElement('canvas'); terr = document.createElement('canvas'); built = document.createElement('canvas'); rivers = document.createElement('canvas');
  terrImg = new ImageData(W, H); builtImg = new ImageData(W, H); builtDirty = false; terrDirty = false; lastTerr = 0;
  shakeT = 0; hoverTile = -1; aimR = 0; walkers: Walker[] = []; lastWalkQ = 0;
  onArmy = (_id:number) => false;
  armyHits: {id:number;x:number;y:number}[] = [];
  onClick: (tile: number, uid: number) => void = () => {}; onHover: (tile: number) => void = () => {}; onWalkersWanted: (x0: number, y0: number, x1: number, y1: number) => void = () => {};
  constructor(cv: HTMLCanvasElement) {
    this.cv = cv; this.ctx = cv.getContext('2d')!; this.terr.width = this.built.width = W; this.terr.height = this.built.height = H;
    new ResizeObserver(() => { const first = !this.cw; this.resize(); if (first) this.fit(); }).observe(cv);
    this.input();
  }
  resize() { const r = this.cv.getBoundingClientRect(); this.dpr = devicePixelRatio || 1; this.cw = r.width; this.ch = r.height; this.cv.width = Math.round(r.width * this.dpr); this.cv.height = Math.round(r.height * this.dpr); }
  zMin() { return Math.min(this.cw / W, this.ch / H) * .9; }
  fit() { this.cam.z = Math.max(this.zMin(), Math.min(this.cw / W, this.ch / H)); this.cam.x = (W - this.cw / this.cam.z) / 2; this.cam.y = (H - this.ch / this.cam.z) / 2; }
  centreOn(x: number, y: number, z?: number) { if (z) this.cam.z = z; this.cam.x = x + .5 - this.cw / this.cam.z / 2; this.cam.y = y + .5 - this.ch / this.cam.z / 2; }
  zoomAt(f: number, sx: number, sy: number) { const c = this.cam, wx = c.x + sx / c.z, wy = c.y + sy / c.z; c.z = Math.min(40, Math.max(this.zMin(), c.z * f)); c.x = wx - sx / c.z; c.y = wy - sy / c.z; }

  /** Paint the terrain once: biome colours, hill shading, rivers. */
  buildBase() {
    const b = this.base; b.width = W * S2; b.height = H * S2;
    this.paintBase(0, 0, W - 1, H - 1);
    this.rivers.width = W; this.rivers.height = H; this.paintRivers(0, 0, W - 1, H - 1);
  }
  /** Repaint part of the terrain (tile bounds, inclusive): biome colours, hill shading, tree texture. */
  paintBase(x0: number, y0: number, x1: number, y1: number) {
    const bx = this.base.getContext('2d')!, PW = (x1 - x0 + 1) * S2, img = bx.createImageData(PW, (y1 - y0 + 1) * S2), d = img.data;
    const { biome, elev } = G.earth;
    const e = (x: number, y: number) => { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); const i = y * W + x; return isWater(biome[i]) ? 0 : elev[i] / 255; };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x, bi = biome[i]; let c = BIOME_COL[bi].slice();
      if (bi === Bi.DEEP || bi === Bi.SHAL) { let coast = false; for (let k = 0; k < 4; k++) { const nx = x + DX[k], ny = y + DY[k]; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !isWater(biome[ny * W + nx])) coast = true; } if (coast) c = c.map(v => v + 14); }
      else { const sh = Math.max(.72, Math.min(1.3, 1 + (e(x - 1, y - 1) - e(x + 1, y + 1)) * 5)); c = c.map(v => v * sh); if (elev[i] > 200) c = c.map(v => v * .5 + 120); }
      const tree = bi === Bi.FOREST || bi === Bi.JUNGLE || bi === Bi.TAIGA;
      for (let py = 0; py < S2; py++) for (let px = 0; px < S2; px++) {
        const X = x * S2 + px, Y = y * S2 + py, o = ((Y - y0 * S2) * PW + X - x0 * S2) * 4, n = (hash(X, Y, 7) - .5) * 12; const k = tree && hash(X, Y, 9) < .28 ? .78 : 1;
        let r = c[0] * k + n, g = c[1] * k + n, bb = c[2] * k + n;
        d[o] = r; d[o + 1] = g; d[o + 2] = bb; d[o + 3] = 255;
      }
    }
    bx.putImageData(img, x0 * S2, y0 * S2);
  }
  // rivers get their own layer: pixels when zoomed out, smooth lines when zoomed in
  paintRivers(x0: number, y0: number, x1: number, y1: number) {
    const rx = this.rivers.getContext('2d')!, w = x1 - x0 + 1, ri = rx.createImageData(w, y1 - y0 + 1), river = G.earth.river;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (!river[i]) continue; const o = ((y - y0) * w + x - x0) * 4; ri.data[o] = 62; ri.data[o + 1] = 126; ri.data[o + 2] = 160; ri.data[o + 3] = river[i] > 1 ? 255 : 170; }
    rx.putImageData(ri, x0, y0);
  }
  /** A god reshaped some land: repaint just around it. */
  terrainChanged(tiles: number[]) {
    if (!tiles.length) return;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const t of tiles) { const x = t % W, y = (t / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(W - 1, x1 + 2); y1 = Math.min(H - 1, y1 + 2);
    if (x1 - x0 > W / 2) { x0 = 0; x1 = W - 1; } // wrapped across the dateline
    this.paintBase(x0, y0, x1, y1); this.paintRivers(x0, y0, x1, y1); this.terrDirty = true;
  }
  rebuildTerr() {
    const d = this.terrImg.data, own = G.own, cols = G.polCol;
    for (let i = 0; i < N; i++) {
      const o = i * 4, p = own[i]; if (p < 0) { d[o + 3] = 0; continue; } const c = cols[p] ?? [200, 200, 200], x = i % W;
      let bd = false; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) { if (j < 0 || j >= N) continue; const t = own[j]; if (t !== p && (t >= 0 || !isWater(G.earth.biome[j]))) { bd = true; break; } }
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = bd ? 215 : isWater(G.earth.biome[i]) ? 26 : p === G.player ? 70 : 46;
    }
    this.terr.getContext('2d')!.putImageData(this.terrImg, 0, 0); this.terrDirty = false;
  }
  setPix(i: number) {
    const d = this.builtImg.data, o = i * 4, t = G.bT[i]; let c: number[] | null = null, a = 255;
    if (t) { c = t === Bd.HOUSE ? HOUSE_PX[G.bE[i]] : BLD_PX[t]; } else if (G.lvl[i]) { c = ROAD_PX[G.lvl[i]]!; a = 225; }
    if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = a; } else d[o + 3] = 0; this.builtDirty = true;
  }

  // ---------- drawing ----------
  draw(now: number) {
    const { ctx, cam } = this, z = cam.z; ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (now - this.shakeT < 700) { const k = (1 - (now - this.shakeT) / 700) * 7; ctx.translate((Math.random() - .5) * k, (Math.random() - .5) * k); }
    ctx.fillStyle = '#0d2833'; ctx.fillRect(-10, -10, this.cw + 20, this.ch + 20);
    const ox = -cam.x * z, oy = -cam.y * z;
    ctx.imageSmoothingEnabled = z < S2; ctx.drawImage(this.base, ox, oy, W * z, H * z); ctx.imageSmoothingEnabled = false;
    const vx0 = Math.max(0, Math.floor(cam.x)), vy0 = Math.max(0, Math.floor(cam.y)), vx1 = Math.min(W - 1, Math.ceil(cam.x + this.cw / z)), vy1 = Math.min(H - 1, Math.ceil(cam.y + this.ch / z));
    if (z < 4) ctx.drawImage(this.rivers, ox, oy, W * z, H * z); else this.riverLines(vx0, vy0, vx1, vy1);
    if (this.terrDirty && now - this.lastTerr > 300) { this.rebuildTerr(); this.lastTerr = now; }
    ctx.globalAlpha = z > 8 ? .3 : z > 5 ? .65 : 1; ctx.drawImage(this.terr, ox, oy, W * z, H * z); ctx.globalAlpha = 1;
    const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y)), x1 = Math.min(W - 1, Math.ceil(cam.x + this.cw / z)), y1 = Math.min(H - 1, Math.ceil(cam.y + this.ch / z));
    if (z < 6) { if (this.builtDirty) { this.built.getContext('2d')!.putImageData(this.builtImg, 0, 0); this.builtDirty = false; } ctx.drawImage(this.built, ox, oy, W * z, H * z); }
    else this.sprites(x0, y0, x1, y1);
    if (G.night) this.drawNight(ox, oy, z, now);
    this.drawWalkers(now);
    this.drawTravellers(now);
    this.labels();
    this.drawCampaigns();
    if (this.aimR && this.hoverTile >= 0) { const hx = ox + (this.hoverTile % W + .5) * z, hy = oy + (((this.hoverTile / W) | 0) + .5) * z; ctx.strokeStyle = '#ffdf82'; ctx.fillStyle = 'rgba(255,223,130,.12)'; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.beginPath(); ctx.arc(hx, hy, Math.max(4, this.aimR * z), 0, 7); ctx.fill(); ctx.stroke(); }
    const sel = G.setts.get(G.selS); if (sel) { ctx.strokeStyle = '#e8553f'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(ox + (sel.x + .5) * z, oy + (sel.y + .5) * z, Math.max(12, (sel.camp ? 5 : 3.5 + Math.sqrt(sel.pop) * .2) * z), 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    if (z >= 9 && now - this.lastWalkQ > 1500) { this.lastWalkQ = now; this.onWalkersWanted(x0, y0, x1, y1); }
    if (z < 9 && this.walkers.length) this.walkers = [];
  }
  drawCampaigns() {
    const {ctx,cam}=this;
    const x=(v:number)=>(v+.5-cam.x)*cam.z, y=(v:number)=>(v+.5-cam.y)*cam.z;
    this.armyHits=[];
    ctx.save();
    for(const a of G.war.armies){
      const px=x(a.x),py=y(a.y);
      if(px < -30 || py < -30 || px > this.cw+30 || py > this.ch+30) continue;
      const color=rgb(G.polCol[a.polity]??[225,174,95]);
      ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(px,py);
      for(const tile of a.path) ctx.lineTo(x(tile%W),y(Math.floor(tile/W)));
      ctx.stroke();ctx.setLineDash([]);ctx.lineWidth=2;ctx.strokeStyle='#211b19';ctx.fillStyle=color;
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px,py-19);ctx.lineTo(px+21,py-19);ctx.lineTo(px+17,py-12);ctx.lineTo(px+21,py-6);ctx.lineTo(px,py-6);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.strokeText(String(a.size),px+9,py-9);ctx.fillText(String(a.size),px+9,py-9);
      this.armyHits.push({id:a.id,x:px+9,y:py-12});
    }
    ctx.font='bold 16px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#251916';ctx.lineWidth=3;ctx.fillStyle='#ffda9c';
    for(const b of G.war.battles){const px=x(b.tile%W),py=y(Math.floor(b.tile/W));ctx.strokeText('⚔',px-8,py+10);ctx.fillText('⚔',px-8,py+10);}
    for(const s of G.war.sieges){const px=x(s.tile%W),py=y(Math.floor(s.tile/W));for(let i=0;i<6;i++){const angle=i*Math.PI/3,tx=px+Math.max(15,s.radius*cam.z)*Math.cos(angle),ty=py+Math.max(12,s.radius*cam.z)*Math.sin(angle);ctx.beginPath();ctx.moveTo(tx-3,ty+2);ctx.lineTo(tx,ty-4);ctx.lineTo(tx+3,ty+2);ctx.closePath();ctx.fill();ctx.stroke();}}
    ctx.restore();
  }
  riverLines(x0: number, y0: number, x1: number, y1: number) {
    const { ctx, cam } = this, z = cam.z, ox = -cam.x * z, oy = -cam.y * z, { river, biome } = G.earth; const paths = [null, new Path2D(), new Path2D(), new Path2D()];
    for (let y = Math.max(1, y0 - 1); y <= Math.min(H - 2, y1 + 1); y++) for (let x = Math.max(1, x0 - 1); x <= Math.min(W - 2, x1 + 1); x++) {
      const i = y * W + x, l = river[i]; if (!l) continue; const px = ox + (x + .5) * z, py = oy + (y + .5) * z, p = paths[l]!; let linked = false;
      for (let d = 0; d < 8; d++) { const j = (y + DY[d]) * W + x + DX[d]; const lj = river[j]; if ((lj && (d === 0 || d === 2 || d === 4 || d === 5) && !(d >= 4 && (river[i + DX[d]] || river[i + DY[d] * W]))) || (!lj && isWater(biome[j]) && d < 4)) { p.moveTo(px, py); p.lineTo(ox + (x + DX[d] + .5) * z, oy + (y + DY[d] + .5) * z); linked = true; } }
      if (!linked) { p.moveTo(px, py); p.lineTo(px + .01, py); }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#3f7fa2';
    for (let l = 1; l <= 3; l++) { ctx.lineWidth = z * (.14 + l * .1); ctx.stroke(paths[l]!); }
  }
  sprites(x0: number, y0: number, x1: number, y1: number) {
    const { ctx, cam } = this, z = cam.z, ox = -cam.x * z, oy = -cam.y * z;
    const paths = [null, new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x, l = G.lvl[i]; if (!l || isWater(G.earth.biome[i])) continue; const px = ox + (x + .5) * z, py = oy + (y + .5) * z, p = paths[l]!;
      p.moveTo(px, py); p.lineTo(px + .01, py);
      for (const d of [0, 2, 4, 6]) { const nx = x + DX[d], ny = y + DY[d]; if (nx >= W || ny >= H || ny < 0) continue; const j = ny * W + nx; const tj = G.bT[j]; if (G.lvl[j] || (tj && tj !== Bd.FIELD && tj !== Bd.PASTURE && tj !== Bd.WALL && tj !== Bd.RUIN)) { p.moveTo(px, py); p.lineTo(ox + (nx + .5) * z, oy + (ny + .5) * z); } }
    }
    ctx.lineCap = 'round'; for (let l = 1; l <= 4; l++) { ctx.strokeStyle = rgb(ROAD_PX[l]!); ctx.lineWidth = z * (l === 1 ? .12 : l === 2 ? .2 : l === 3 ? .26 : .34); ctx.stroke(paths[l]!); }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x, t = G.bT[i]; if (t) drawB(ctx, t, G.bE[i], G.own[i], ox + x * z, oy + y * z, z, i); }
  }
  // the night side of the Earth, when you're watching at a day a second or slower
  private nightCv = document.createElement('canvas'); private nightDay = -1; private nightAt = 0;
  drawNight(ox: number, oy: number, z: number, now: number) {
    const day = nowDay(), NW = W / 8, NH = Math.ceil(H / 8);
    if (Math.abs(day - this.nightDay) > 1 / 720 || now - this.nightAt > 2000) {
      this.nightDay = day; this.nightAt = now;
      const cv = this.nightCv; if (cv.width !== NW) { cv.width = NW; cv.height = NH; }
      const nx = cv.getContext('2d')!, img = nx.createImageData(NW, NH), d = img.data, [slon, slat] = subsolar(day), rad = Math.PI / 180;
      const sd = Math.sin(slat * rad), cd = Math.cos(slat * rad);
      for (let y = 0; y < NH; y++) {
        const lat = (78 - (y + .5) * 8 * 360 / W) * rad, sl = Math.sin(lat), cl = Math.cos(lat);
        for (let x = 0; x < NW; x++) {
          const lon = ((x + .5) * 8 * 360 / W - 180) * rad, e = sl * sd + cl * cd * Math.cos(lon - slon * rad), o = (y * NW + x) * 4;
          d[o] = 6; d[o + 1] = 12; d[o + 2] = 34; d[o + 3] = Math.max(0, Math.min(.66, (.08 - e) * 3.2)) * 255;
        }
      }
      nx.putImageData(img, 0, 0);
    }
    const ctx = this.ctx; ctx.imageSmoothingEnabled = true; ctx.drawImage(this.nightCv, ox, oy, W * z, H * z); ctx.imageSmoothingEnabled = false;
  }
  drawWalkers(now: number) {
    if (!this.walkers.length) return; const { ctx, cam } = this, z = cam.z, ox = -cam.x * z, oy = -cam.y * z;
    // everyone keeps their own daily round by the local sun: asleep at night, walking to work, home again
    const day = nowDay(), blur = G.dps > 2;
    const r = Math.max(2.2, z * .15);
    for (const w of this.walkers) {
      const at = walkerAt(w.uid, w.home, w.work, blur ? 12 : localHour(day, w.home % W), w.age < 15, spot);
      if (!at.state) { w.sx = w.sy = -99; continue; }
      const X = ox + at.x * z, Y = oy + at.y * z; w.sx = X; w.sy = Y;
      if (X < -5 || Y < -5 || X > this.cw + 5 || Y > this.ch + 5) continue;
      const sz = w.age < 15 ? r * .7 : r; ctx.fillStyle = 'rgba(10,20,20,.7)'; ctx.beginPath(); ctx.arc(X, Y + sz * .3, sz * 1.25, 0, 7); ctx.fill();
      ctx.fillStyle = JOBS[w.job].col; ctx.beginPath(); ctx.arc(X, Y, sz, 0, 7); ctx.fill();
      if (w.uid === G.selP) { ctx.strokeStyle = '#e8553f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, sz + 4, 0, 7); ctx.stroke(); }
    }
  }
  drawTravellers(now: number) {
    const { ctx, cam } = this, z = cam.z, ox = -cam.x * z, oy = -cam.y * z; const dt = Math.min(.1, (now - (this as any).lt || 0) / 1000); (this as any).lt = now;
    // real travel speeds (tiles a day), but never so fast that a journey is over before you can see it
    const days = dt * G.dps;
    G.trav = G.trav.filter(t => { if (t.wait > 0) { t.wait -= days; return true; } t.p += t.dir * Math.min(days * t.sp, dt * t.path.length / 1.5); return t.p >= 0 && t.p <= t.path.length - 1; });
    for (const t of G.trav) {
      if (t.wait > 0) continue;
      const k = Math.floor(t.p), a = t.path[k], b = t.path[Math.min(k + 1, t.path.length - 1)], f = t.p - k;
      const X = ox + ((a % W) + ((b % W) - (a % W)) * f + .5) * z, Y = oy + (((a / W) | 0) + (((b / W) | 0) - ((a / W) | 0)) * f + .5) * z; if (X < -5 || Y < -5 || X > this.cw + 5 || Y > this.ch + 5) continue;
      const r = Math.max(1.6, z * (t.kind === 'army' ? .3 : .2)); ctx.fillStyle = '#1a1310'; ctx.beginPath(); ctx.arc(X, Y, r + 1, 0, 7); ctx.fill();
      ctx.fillStyle = t.kind === 'caravan' ? '#f5e8c8' : t.kind === 'army' ? rgb(t.col) : '#ffffff'; ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fill();
    }
  }
  labels() {
    const { ctx, cam } = this, z = cam.z, ox = -cam.x * z, oy = -cam.y * z; const boxes: number[][] = []; let shown = 0;
    const lim = z < 1.5 ? 25 : z < 3 ? 45 : z < 6 ? 70 : 110;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.lineJoin = 'round';
    for (const s of G.settSorted) {
      if (shown >= lim) break; const cap = G.pols[s.p]?.capital === s.id; if (s.camp && z < 4 && !cap) continue;
      const X = ox + (s.x + .5) * z, Y = oy + s.y * z - Math.max(3, z * .6); if (X < -80 || X > this.cw + 80 || Y < -10 || Y > this.ch + 20) continue;
      const fs = Math.round(Math.min(17, Math.max(10, 9.5 + Math.log10(s.pop + 1) * 1.6 + (cap ? 1 : 0))));
      ctx.font = `${cap ? 700 : 500} ${fs}px "Alegreya SC", Georgia, serif`; const tw = ctx.measureText(s.name).width, bx = [X - tw / 2 - 3, Y - fs, tw + 6, fs + 2];
      if (boxes.some(o => bx[0] < o[0] + o[2] && o[0] < bx[0] + bx[2] && bx[1] < o[1] + o[3] && o[1] < bx[1] + bx[3])) continue; boxes.push(bx); shown++;
      ctx.strokeStyle = 'rgba(8,20,24,.85)'; ctx.lineWidth = 3.5; ctx.strokeText(s.name, X, Y); ctx.fillStyle = s.p === G.player ? '#ffe3d6' : '#f2f5f2'; ctx.fillText(s.name, X, Y);
      if (cap) { const c = G.polCol[s.p]; if (c) { ctx.fillStyle = rgb(c); ctx.fillRect(X - tw / 2 - 1, Y + 1, tw + 2, 2); } }
      if (s.p === G.player && cap) { ctx.fillStyle = '#e8553f'; ctx.beginPath(); ctx.moveTo(X - tw / 2 - 12, Y - fs * .75); ctx.lineTo(X - tw / 2 - 5, Y - fs * .75); ctx.lineTo(X - tw / 2 - 8.5, Y - fs * .25); ctx.fill(); }
    }
  }

  // ---------- input ----------
  input() {
    const cv = this.cv, ptrs = new Map<number, { x: number; y: number }>(); let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null, pinch = 0;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); drag = { x: e.offsetX, y: e.offsetY, cx: this.cam.x, cy: this.cam.y, moved: false }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
    cv.addEventListener('pointermove', e => {
      const tx = Math.floor(this.cam.x + e.offsetX / this.cam.z), ty = Math.floor(this.cam.y + e.offsetY / this.cam.z); const t = tx >= 0 && ty >= 0 && tx < W && ty < H ? ty * W + tx : -1; if (t !== this.hoverTile) { this.hoverTile = t; this.onHover(t); }
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) this.zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; if (drag) drag.moved = true; return; }
      if (drag) { const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true; if (drag.moved) { this.cam.x = drag.cx - dx / this.cam.z; this.cam.y = drag.cy - dy / this.cam.z; cv.style.cursor = 'grabbing'; } }
    });
    const up = (e: PointerEvent) => { ptrs.delete(e.pointerId); cv.style.cursor = ''; if (ptrs.size) return; pinch = 0; if (drag && !drag.moved && e.type === 'pointerup') this.click(e.offsetX, e.offsetY); drag = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(Math.exp(-e.deltaY * .0015), e.offsetX, e.offsetY); }, { passive: false });
    cv.addEventListener('pointerleave', () => { this.hoverTile = -1; this.onHover(-1); });
  }
  click(px: number, py: number) {
    let uid = 0, bd = 144; for (const w of this.walkers) { const d = (w.sx - px) ** 2 + (w.sy - py) ** 2; if (d < bd) { bd = d; uid = w.uid; } }
    const flag=this.armyHits.find(a=>Math.abs(a.x-px)<12 && Math.abs(a.y-py)<9);
    if(flag && this.onArmy(flag.id))return;
    const x = Math.floor(this.cam.x + px / this.cam.z), y = Math.floor(this.cam.y + py / this.cam.z); if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.onClick(y * W + x, uid);
  }
}

function drawB(ctx: CanvasRenderingContext2D, t: number, e: number, pol: number, px: number, py: number, z: number, i: number) {
  const m = z * .14, s = z - 2 * m, x = px + m, y = py + m, h = hash(i, 7, 3); const c = pol >= 0 ? G.polCol[pol] : null;
  const box = (col: string, a = x, b = y, w = s, hh = s) => { ctx.fillStyle = col; ctx.fillRect(a, b, w, hh); };
  const roof = (base: number[]) => c ? rgb([base[0] * .65 + c[0] * .35, base[1] * .65 + c[1] * .35, base[2] * .65 + c[2] * .35]) : rgb(base);
  switch (t) {
    case Bd.HOUSE: {
      if (e === 0) { ctx.fillStyle = '#8a5a32'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .42, 0, 7); ctx.fill(); ctx.fillStyle = '#5c3a1f'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .16, 0, 7); ctx.fill(); break; }
      if (e >= 8) { const hh = s * (1.4 + h * 1.4); box('rgba(0,0,0,.25)', x + s * .2, y + s * .25, s * .9, s * .9); box('#9aa4ad', x, y + s - hh, s * .8, hh); box('#c9d1d8', x, y + s - hh, s * .8, s * .18); ctx.fillStyle = '#5e6a75'; for (let k = 1; k < 5; k++) ctx.fillRect(x + s * .1, y + s - hh + hh * k / 5, s * .6, Math.max(1, s * .05)); break; }
      const wall = e <= 2 ? '#c9a46a' : e <= 5 ? '#d8cdb5' : e === 6 ? '#c27a5a' : '#8e3b2e', rf = roof(e <= 2 ? [122, 75, 42] : e <= 5 ? [168, 67, 47] : [74, 58, 54]); const w2 = e >= 7 ? s : s * .82, o = (s - w2) / 2 + (h - .5) * m;
      box('rgba(0,0,0,.22)', x + o + s * .12, y + s * .2, w2, s * .82); box(wall, x + o, y + s * .28, w2, s * .7); ctx.fillStyle = rf; ctx.beginPath(); ctx.moveTo(x + o - s * .06, y + s * .34); ctx.lineTo(x + o + w2 / 2, y); ctx.lineTo(x + o + w2 + s * .06, y + s * .34); ctx.fill(); break;
    }
    case Bd.FIELD: { const cols = e >= 7 ? ['#c9b85a', '#8fb04e'] : ['#d6c46a', '#a3b45a', '#a8875a']; ctx.fillStyle = cols[Math.floor(h * cols.length)]; ctx.fillRect(px + 1, py + 1, z - 2, z - 2); ctx.strokeStyle = 'rgba(60,50,20,.35)'; ctx.lineWidth = Math.max(1, z * .05); ctx.beginPath(); const v = h < .5; for (let k = 1; k < 4; k++) { const q = k / 4 * z; if (v) { ctx.moveTo(px + q, py + 2); ctx.lineTo(px + q, py + z - 2); } else { ctx.moveTo(px + 2, py + q); ctx.lineTo(px + z - 2, py + q); } } ctx.stroke(); break; }
    case Bd.PASTURE: ctx.fillStyle = '#a2c06e'; ctx.fillRect(px + 1, py + 1, z - 2, z - 2); ctx.strokeStyle = '#6b5534'; ctx.lineWidth = 1; ctx.strokeRect(px + 1.5, py + 1.5, z - 3, z - 3); ctx.fillStyle = '#f4f1e6'; ctx.fillRect(px + z * .3, py + z * .4, z * .12, z * .1); ctx.fillRect(px + z * .6, py + z * .6, z * .12, z * .1); break;
    case Bd.CENTRE: if (pol < 0 || (G.pols[pol]?.era ?? 0) === 0) { ctx.fillStyle = '#5c3a1f'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .45, 0, 7); ctx.fill(); ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .3, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .14, 0, 7); ctx.fill(); }
      else { ctx.fillStyle = '#d9cfb8'; ctx.fillRect(px, py, z, z); ctx.fillStyle = '#8c8472'; ctx.beginPath(); ctx.arc(px + z / 2, py + z / 2, z * .18, 0, 7); ctx.fill(); } break;
    case Bd.TEMPLE: if (e < 3) { ctx.fillStyle = '#9a958a'; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; ctx.fillRect(x + s / 2 + Math.cos(a) * s * .38 - s * .07, y + s / 2 + Math.sin(a) * s * .38 - s * .1, s * .14, s * .2); } } else { box('#efe6cf', x, y + s * .3, s, s * .7); ctx.fillStyle = e >= 5 ? '#c9a24a' : '#d7cdb5'; ctx.beginPath(); ctx.moveTo(x - s * .05, y + s * .35); ctx.lineTo(x + s / 2, y); ctx.lineTo(x + s * 1.05, y + s * .35); ctx.fill(); } break;
    case Bd.GRANARY: ctx.fillStyle = '#d7b47a'; ctx.beginPath(); ctx.arc(x + s / 2, y + s * .6, s * .42, 0, 7); ctx.fill(); ctx.fillStyle = '#a8834a'; ctx.beginPath(); ctx.arc(x + s / 2, y + s * .45, s * .3, Math.PI, 0); ctx.fill(); break;
    case Bd.WORKSHOP: box('#8b6a4a', x, y + s * .25, s, s * .75); box('#4a3a2c', x + s * .65, y, s * .18, s * .4); break;
    case Bd.KILN: ctx.fillStyle = '#b8653e'; ctx.beginPath(); ctx.moveTo(x + s * .1, y + s); ctx.lineTo(x + s * .3, y + s * .2); ctx.lineTo(x + s * .7, y + s * .2); ctx.lineTo(x + s * .9, y + s); ctx.fill(); ctx.fillStyle = '#ffb35c'; ctx.fillRect(x + s * .4, y + s * .65, s * .2, s * .3); break;
    case Bd.LOOM: box('#cbbfe0', x, y + s * .25, s, s * .75); ctx.strokeStyle = '#7a6a9a'; ctx.lineWidth = Math.max(1, s * .06); ctx.beginPath(); for (let k = 1; k < 4; k++) { ctx.moveTo(x + k * s / 4, y + s * .3); ctx.lineTo(x + k * s / 4, y + s * .95); } ctx.stroke(); break;
    case Bd.FORGE: box('#4f4844', x, y + s * .2, s, s * .8); ctx.fillStyle = '#ff7a2e'; ctx.beginPath(); ctx.arc(x + s / 2, y + s * .65, s * .2, 0, 7); ctx.fill(); box('#2e2a28', x + s * .7, y - s * .1, s * .16, s * .4); break;
    case Bd.QUARRY: ctx.fillStyle = '#a8a294'; ctx.fillRect(px + 1, py + 1, z - 2, z - 2); ctx.fillStyle = '#7d786c'; ctx.fillRect(px + z * .2, py + z * .3, z * .3, z * .25); ctx.fillRect(px + z * .55, py + z * .55, z * .25, z * .2); break;
    case Bd.LUMBER: ctx.fillStyle = '#7a5a36'; for (let k = 0; k < 3; k++) ctx.fillRect(x + s * .1, y + s * (.3 + k * .22), s * .8, s * .14); break;
    case Bd.MINE: ctx.fillStyle = '#5a534b'; ctx.beginPath(); ctx.moveTo(x, y + s); ctx.lineTo(x + s / 2, y); ctx.lineTo(x + s, y + s); ctx.fill(); box('#1d1a17', x + s * .38, y + s * .55, s * .24, s * .45); break;
    case Bd.MARKET: for (let k = 0; k < 4; k++) box(k % 2 ? '#f3efe6' : '#d6553f', x + k * s / 4, y + s * .15, s / 4, s * .45); box('#8a6a4a', x, y + s * .6, s, s * .35); break;
    case Bd.DOCK: box('#7a5a3a', x, y + s * .35, s, s * .3); box('#5a3f28', x + s * .1, y + s * .2, s * .12, s * .6); box('#5a3f28', x + s * .75, y + s * .2, s * .12, s * .6); break;
    case Bd.BARRACKS: box('#6d3b34'); ctx.fillStyle = '#4a2621'; for (let k = 0; k < 3; k++) ctx.fillRect(x + k * s * .4, y - s * .08, s * .2, s * .16); break;
    case Bd.LIBRARY: box('#5b7a96', x, y + s * .2, s, s * .8); ctx.fillStyle = '#eef2f5'; for (let k = 0; k < 4; k++) ctx.fillRect(x + s * .1 + k * s * .24, y + s * .35, s * .08, s * .55); break;
    case Bd.PALACE: box('rgba(0,0,0,.25)', x + s * .15, y + s * .2, s * 1.1, s * .95); box('#efe3c6', x - m * .5, y + s * .2, s + m, s * .8); ctx.fillStyle = c ? rgb(c) : '#c9a24a'; ctx.beginPath(); ctx.moveTo(x - m, y + s * .28); ctx.lineTo(x + s / 2, y - s * .25); ctx.lineTo(x + s + m, y + s * .28); ctx.fill(); ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x + s / 2, y - s * .25, s * .1, 0, 7); ctx.fill(); break;
    case Bd.FACTORY: box('#5a5a5f', x, y + s * .35, s, s * .65); box('#3b3b40', x + s * .7, y - s * .2, s * .18, s * .6); ctx.fillStyle = 'rgba(200,200,200,.45)'; ctx.beginPath(); ctx.arc(x + s * .8, y - s * .35, s * .18, 0, 7); ctx.fill(); break;
    case Bd.STATION: box('#7d7f86', x - m, y + s * .3, s + 2 * m, s * .45); box('#3e4048', x - m, y + s * .68, s + 2 * m, s * .08); break;
    case Bd.POWER: ctx.fillStyle = '#b9bcc0'; ctx.beginPath(); ctx.moveTo(x + s * .15, y + s); ctx.lineTo(x + s * .25, y); ctx.lineTo(x + s * .75, y); ctx.lineTo(x + s * .85, y + s); ctx.fill(); break;
    case Bd.HOSPITAL: box('#f4f4f2'); box('#d63a2f', x + s * .4, y + s * .15, s * .2, s * .7); box('#d63a2f', x + s * .15, y + s * .4, s * .7, s * .2); break;
    case Bd.UNI: box('#3f5f8a'); box('#e8eef5', x + s * .2, y + s * .2, s * .6, s * .25); break;
    case Bd.RUIN: ctx.fillStyle = '#6b6259'; ctx.fillRect(x + s * .1, y + s * .5, s * .3, s * .3); ctx.fillRect(x + s * .55, y + s * .3, s * .25, s * .45); ctx.fillRect(x + s * .3, y + s * .15, s * .15, s * .2); break;
    case Bd.WELL: ctx.fillStyle = '#9b968c'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .36, 0, 7); ctx.fill(); ctx.fillStyle = '#3f7fa2'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .2, 0, 7); ctx.fill(); break;
    case Bd.GUILDHALL: box('rgba(0,0,0,.22)', x + s * .12, y + s * .2, s, s * .85); box('#e4c478', x - m * .5, y + s * .25, s + m, s * .75); ctx.fillStyle = '#7a3b2e'; ctx.beginPath(); ctx.moveTo(x - m, y + s * .32); ctx.lineTo(x + s / 2, y - s * .1); ctx.lineTo(x + s + m, y + s * .32); ctx.fill(); box('#c0392b', x + s * .45, y - s * .3, s * .08, s * .3); break;
    case Bd.WALL: ctx.fillStyle = e < 3 ? '#7a5a3a' : '#9b968c'; ctx.fillRect(px + z * .1, py + z * .1, z * .8, z * .8); ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1; ctx.strokeRect(px + z * .1, py + z * .1, z * .8, z * .8); break;
  }
}

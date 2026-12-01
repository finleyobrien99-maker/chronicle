import {
  ACESFilmicToneMapping, AmbientLight, BufferGeometry, Color, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, Raycaster,
  RingGeometry, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { Bd, DEG, H, LAT_N, W, isWater } from '../shared/data';
import { G } from '../state';
import { conditions, earth, world, tileAt, tileFromDirection } from './adapter';
import { GlobeCamera, normalAt } from './camera';
import { Terrain, updateLandUse, uniforms } from './terrain';
import { Sky } from './sky';
import { Flora } from './flora';
import { campaignStandard, boatModel, personModel, tentModel, buildingModel, sheepModel, wallSegment } from './models';
import { TILE, frameAt, hash01, heightAt, surfacePoint } from './height';
import { Traffic } from './traffic';
import { subsolar } from '../shared/time';
import { nowDay } from '../state';
import { LocalPeople, type WalkerQuery } from './people';

const buildingBudget = 7000;
const settlementBudget = 700;
const SPACE = new Color(0x02050c), SKY = new Color(0x9fc1df);
const NB4 = [[1, 0], [0, 1], [1, 1], [-1, 1]];

// one instanced batch per model
class Batches {
  private map = new Map<BufferGeometry, { mesh: InstancedMesh; n: number }>();
  private mat = new MeshStandardMaterial({ vertexColors: true, roughness: .82, flatShading: true });
  private c = new Color();
  constructor(private group: Group) {}
  begin() { for (const b of this.map.values()) b.n = 0; }
  push(geo: BufferGeometry, m: Matrix4, tint: number, colour?: Color, army?: number) {
    let b = this.map.get(geo);
    if (!b) { b = { mesh: this.make(geo, 64), n: 0 }; this.map.set(geo, b); }
    if (b.n >= b.mesh.instanceMatrix.count) {
      const bigger = this.make(geo, b.mesh.instanceMatrix.count * 2);
      bigger.instanceMatrix.array.set(b.mesh.instanceMatrix.array);
      bigger.instanceColor!.array.set(b.mesh.instanceColor!.array);
      bigger.userData=b.mesh.userData;
      this.group.remove(b.mesh); b.mesh.dispose(); b.mesh = bigger;
    }
    if(army!==undefined)(b.mesh.userData.armies??=[])[b.n]=army;
    b.mesh.setMatrixAt(b.n, m);
    b.mesh.setColorAt(b.n++, colour ?? this.c.setRGB(tint, tint, tint * .98));
  }
  end() {
    for (const b of this.map.values()) {
      b.mesh.count = b.n;
      b.mesh.boundingSphere = null; // recomputed on the next click test
      b.mesh.instanceMatrix.needsUpdate = true;
      if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
    }
  }
  private make(geo: BufferGeometry, cap: number) {
    const mesh = new InstancedMesh(geo, this.mat, cap);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.setColorAt(0, this.c.setRGB(1, 1, 1));
    this.group.add(mesh);
    return mesh;
  }
}

export class Globe {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private terrain = new Terrain();
  private sky = new Sky();
  private buildings = new Group();
  private batches = new Batches(this.buildings);
  private flora: Flora;
  private forces = new Group();
  private forceBatch = new Batches(this.forces);
  private models = {flag:campaignStandard(),boat:boatModel(),soldier:personModel('all'),tent:tentModel(),scar:new SphereGeometry(1,8,4)};
  private forceTint = new Color();
  private flagPoint = new Vector3();
  onArmy = (_id:number) => false;
  private markers = new InstancedMesh(new SphereGeometry(1, 10, 7), new MeshBasicMaterial({ toneMapped: false }), settlementBudget);
  private markerTiles: number[] = [];
  private ray = new Raycaster();
  private dummy = new Object3D();
  private m = new Matrix4();
  private sun = new DirectionalLight(0xfff0dc, 3.1);
  private hemi = new HemisphereLight(0xcfe2ff, 0x5c4f3c, 1.05);
  private sunDir = new Vector3();
  private fog = new Fog(0x9fc1df, 10, 20);
  private labels: HTMLDivElement;
  private labelPool: HTMLDivElement[] = [];
  borders = false;
  layer = 'places';
  quality: 'high' | 'low' = 'high';
  aimR = 0;
  private shakeT = -1e9;
  private realSun = false;
  daylight = 1;
  shake() { this.shakeT = performance.now(); }
  /** A god reshaped land: repaint and rebuild it, and redo trees and buildings there. */
  terrainChanged(tiles: number[]) { this.terrain.terrainChanged(tiles); this.flora.reset(); this.builtKey = ''; this.refreshed = -Infinity; }
  private qualityLocked = false;
  onSlow?: () => void;
  private frameTimes: number[] = [];
  // lighter graphics: no shadows, fewer trees, simpler ground, fewer pixels
  setQuality(q: 'high' | 'low', lock = false) {
    this.quality = q; if (lock) this.qualityLocked = true;
    const high = q === 'high';
    this.sun.castShadow = high;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.5 : 1));
    this.flora.density = high ? 1 : .45;
    uniforms.uLow.value = high ? 0 : 1;
    this.builtKey = '';
  }
  private historicTiles = new Map<number, number>();
  private historicOwners?: Int16Array;
  setHistory(frame?: import('../shared/history').HistoricalFrame) {
    this.history = frame; this.historicTiles.clear(); this.historicOwners = undefined;
    if (frame) {
      for (const entry of frame.structures) this.historicTiles.set(entry >>> 11, entry & 2047);
      this.historicOwners = new Int16Array(W * H).fill(-1);
      const runs = frame.ownershipRuns;
      for (let k = 0; k < runs.length; k += 2) this.historicOwners.fill(runs[k + 1], runs[k], runs[k + 2] ?? W * H);
    }
    this.refreshed = -Infinity; this.builtKey = '';
  }
  history?: import('../shared/history').HistoricalFrame;
  private target = new Mesh(new RingGeometry(0.0017, 0.00205, 40), new MeshBasicMaterial({ color: 0xffdf82, side: DoubleSide, depthTest: false, toneMapped: false, transparent: true, opacity: .85 }));
  targetTile(tile: number) {
    this.target.visible = tile >= 0;
    if (tile < 0) return;
    surfacePoint((tile % W) + 0.5, Math.floor(tile / W) + 0.5, this.target.position, .0005);
    this.target.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), this.target.position.clone().normalize());
  }
  camera = new GlobeCamera();
  private last = 0;
  private refreshed = -Infinity;
  private builtKey = '';
  traffic = new Traffic();
  private people: LocalPeople;
  constructor(private canvas: HTMLCanvasElement, click: (tile: number, uid: number) => void, hover: (tile: number) => void, query: WalkerQuery) {
    this.people = new LocalPeople(query);
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setClearColor(SPACE);
    this.flora = new Flora(this.scene);
    this.scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.sun, this.sun.target, this.hemi, new AmbientLight(0xffffff, .18));
    this.scene.add(this.sky.stars, this.sky.group, this.terrain.group, this.markers, this.buildings, this.forces, this.people.mesh, this.people.heads, ...this.traffic.meshes, this.target);
    this.target.visible = false;
    this.target.renderOrder = 2;
    this.markers.count = 0;
    this.markers.frustumCulled = false;
    this.labels = document.createElement('div');
    this.labels.className = 'globe-labels';
    canvas.parentElement!.appendChild(this.labels);
    let pointer = -1, px = 0, py = 0, travel = 0;
    canvas.onpointerdown = (e) => {
      if (pointer !== -1 || e.button !== 0) return;
      pointer = e.pointerId; px = e.clientX; py = e.clientY; travel = 0;
      canvas.setPointerCapture(pointer);
    };
    canvas.onpointermove = (e) => {
      if (pointer === -1) { hover(this.pick(e)); return; }
      if (e.pointerId !== pointer) return;
      const dx = e.clientX - px, dy = e.clientY - py;
      travel += Math.hypot(dx, dy);
      this.camera.drag(dx, dy, canvas.clientHeight);
      px = e.clientX; py = e.clientY;
    };
    canvas.onpointerup = (e) => {
      if (e.pointerId !== pointer) return;
      pointer = -1;
      if (!this.history && travel < 5) {
        const rect=canvas.getBoundingClientRect(), view=this.camera.view;
        this.ray.setFromCamera(new Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),view);
        const hit=this.ray.intersectObjects(this.forces.children,false).find(h=>h.instanceId!==undefined && h.object.userData.armies && h.point.dot(view.position)>=h.point.lengthSq());
        if(hit && this.onArmy(hit.object.userData.armies[hit.instanceId!]))return;
        for(const a of G.war.armies){
          surfacePoint(a.x,a.y,this.flagPoint);
          if(this.flagPoint.dot(view.position)<this.flagPoint.lengthSq())continue;
          this.flagPoint.project(view);
          const dx=(this.flagPoint.x+1)*rect.width/2-(e.clientX-rect.left);
          const dy=(1-this.flagPoint.y)*rect.height/2-(e.clientY-rect.top);
          if(Math.hypot(dx,dy)<16 && this.onArmy(a.id))return;
        }
        const tile = this.pick(e, true);
        if (tile >= 0) click(tile, this.people.pick(this.renderer, this.camera.view, e, this.scene));
      }
    };
    canvas.onlostpointercapture = () => { pointer = -1; };
    canvas.onwheel = (e) => {
      e.preventDefault();
      this.camera.zoom(Math.exp(-Math.max(-300, Math.min(300, e.deltaY)) * 0.002));
    };
    canvas.onpointerleave = () => hover(-1);
  }
  set visible(v: boolean) { this.labels.hidden = !v; }
  private pick(e: PointerEvent, deep = false) {
    const rect = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2), this.camera.view);
    const targets = this.markers.visible ? [this.markers, ...this.terrain.group.children] : [...this.terrain.group.children];
    if (deep && this.camera.distance < .3) targets.push(...this.buildings.children.filter(m => (m as InstancedMesh).count > 0));
    const hits = this.ray.intersectObjects(targets, false);
    if (!hits.length) return -1;
    const hit = hits[0], p = hit.point.clone().normalize();
    return hit.object === this.markers && hit.instanceId !== undefined ? this.markerTiles[hit.instanceId] : tileFromDirection(p.x, p.y, p.z);
  }
  private syncCampaigns(distance:number,cx:number,cy:number) {
    const scene=this.history ? this.history.war : G.war;
    const batch=this.forceBatch,models=this.models,m=this.m;
    batch.begin();
    for(const a of scene?.armies??[]){
      const rgb=G.polCol[a.polity]??[215,177,111];
      const tint=this.forceTint.setStyle('rgb('+rgb.join(',')+')');
      const scale=Math.max(1.6,distance*12);
      batch.push(a.naval?models.boat:models.flag,frameAt(a.x,a.y,m,scale),1,tint,a.id);
      if(distance>.23 || Math.hypot(cx-a.x,cy-a.y)>30)continue;
      const count=Math.min(a.naval?8:48,a.size);
      for(let i=0;i<count;i++){
        const x=a.x+((i%6)-Math.min(5,count-1)/2)*.12,y=a.y+(.5+Math.floor(i/6))*.12;
        batch.push(a.naval?models.boat:models.soldier,frameAt(x,y,m,a.naval?.65:1.3),1,tint,a.id);
      }
    }
    for(const s of scene?.sieges??[])for(let i=0;i<12;i++){
      const angle=i*Math.PI/6,r=Math.max(s.radius,distance*1.8);
      if(isWater(G.earth.biome[Math.round(Math.floor(s.tile/W)+r*Math.sin(angle))*W+Math.round(s.tile%W+r*Math.cos(angle))]))continue;
      batch.push(models.tent,frameAt(s.tile%W+r*Math.cos(angle),Math.floor(s.tile/W)+r*Math.sin(angle),m,Math.max(1,distance*5),angle),.95,undefined,s.army);
    }
    for(const b of scene?.battles??[])batch.push(models.scar,frameAt(b.tile%W,Math.floor(b.tile/W),m,.45,0,.000012,.035),1,this.forceTint.setHex(0x543527));
    batch.end();
  }
  focusTile() { return this.focus(); }
  private focus() {
    const cam = this.camera;
    return [((((cam.longitude * 180) / Math.PI + 180) / DEG) % W + W) % W, (LAT_N - (cam.latitude * 180) / Math.PI) / DEG];
  }
  private syncMarkers() {
    const d = this.dummy, cam = this.camera, colour = new Color();
    this.markerTiles = [];
    const archived = this.history?.places;
    const places: { x: number; y: number; pop: number; culture: number; belief: number; plague: number }[] = [];
    if (archived) for (let k = 0; k < archived.length; k += 8) places.push({ x: archived[k + 1], y: archived[k + 2], pop: archived[k + 3], culture: archived[k + 5], belief: archived[k + 6], plague: archived[k + 7] });
    for (const s of archived ? places : world.settlements.values()) {
      if (this.markerTiles.length >= settlementBudget) break;
      surfacePoint(s.x + 0.5, s.y + 0.5, d.position, .0012);
      d.scale.setScalar(Math.min(0.0042, Math.max(0.0011, cam.distance * 0.0026)) * (.55 + Math.min(1, Math.log1p(s.pop) / 9)));
      d.updateMatrix();
      this.markers.setMatrixAt(this.markerTiles.length, d.matrix);
      if (this.layer === 'culture' || this.layer === 'belief') {
        const id = this.layer === 'culture' ? s.culture + 1 : s.belief;
        if (id) colour.setHSL((id * 0.618034) % 1, 0.75, 0.55); else colour.setHex(0x9aa59e);
      } else colour.setHex(this.layer === 'shocks' && (this.history?.year ?? conditions().year) - s.plague <= 3 ? 0xff4d6d : 0xffc27a);
      this.markers.setColorAt(this.markerTiles.length, colour);
      this.markerTiles.push(tileAt(s.x, s.y));
    }
    if (this.markers.instanceColor) this.markers.instanceColor.needsUpdate = true;
    this.markers.count = this.markerTiles.length;
    this.markers.instanceMatrix.needsUpdate = true;
  }
  // buildings, walls and flocks around the camera
  private syncBuildings(cx: number, cy: number) {
    const cam = this.camera, histKey = this.history ? 'h' + this.history.year : 'v' + G.bVer;
    const key = cam.distance < .3 ? [Math.round(cx / 2), Math.round(cy / 2), histKey].join('/') : 'far';
    if (key === this.builtKey) return;
    this.builtKey = key;
    this.batches.begin();
    if (cam.distance < .3) {
      const typeAt = (t: number) => this.history ? (this.historicTiles.get(t) ?? 0) >>> 4 : world.buildings[t];
      const gradeAt = (t: number) => this.history ? (this.historicTiles.get(t) ?? 0) & 15 : world.grades[t];
      let count = 0;
      const sheep = sheepModel(), seg = wallSegment();
      const a = new Vector3(), b = new Vector3(), up = new Vector3(), side = new Vector3();
      const x0 = Math.round(cx), y0 = Math.round(cy);
      // town centres nearby: houses close to the middle belong to the well-off and look it
      const centres: [number, number, number][] = [];
      if (!this.history) for (const s of world.settlements.values()) { let dx = s.x - x0; if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W; if (Math.abs(dx) < 110 && Math.abs(s.y - y0) < 110) centres.push([x0 + dx, s.y, 1.5 + Math.sqrt(s.pop) / 12]); }
      const posh = (x: number, y: number) => { for (const [sx, sy, r] of centres) if ((x - sx) ** 2 + (y - sy) ** 2 < r * r) return true; return false; };
      for (let r = 0; r <= 90 && count < buildingBudget; r++) {
        const ring: [number, number][] = [];
        for (let x = -r; x <= r; x++) { ring.push([x, -r]); if (r) ring.push([x, r]); }
        for (let y = 1 - r; y < r; y++) { ring.push([-r, y]); ring.push([r, y]); }
        for (const [dx, dy] of ring) {
          const ty = y0 + dy; if (ty < 0 || ty >= H) continue;
          const tx = ((x0 + dx) % W + W) % W, t = ty * W + tx, type = typeAt(t);
          if (!type || type === Bd.FIELD) continue;
          count++;
          const hs = hash01(t, 5), tint = .9 + hash01(t, 9) * .18;
          if (type === Bd.PASTURE) {
            for (let i = 0; i < 3; i++) { frameAt(tx + .2 + .6 * hash01(t, i * 2), ty + .2 + .6 * hash01(t, i * 2 + 1), this.m, 1, hash01(t, i) * 6.3); this.batches.push(sheep, this.m, .95 + hash01(t, i + 4) * .1); }
            continue;
          }
          const grade = gradeAt(t);
          if (type === Bd.WALL) {
            frameAt(tx + .5, ty + .5, this.m, 1); this.batches.push(buildingModel(Bd.WALL, grade, 0), this.m, tint);
            for (const [ox, oy] of NB4) {
              const ny = ty + oy, n = ny * W + ((tx + ox + W) % W);
              if (ny >= H || typeAt(n) !== Bd.WALL) continue;
              surfacePoint(tx + .5, ty + .5, a); surfacePoint(tx + .5 + ox, ny + .5, b);
              up.copy(a).add(b).normalize(); b.sub(a); side.crossVectors(up, b).normalize();
              const k = TILE * .9;
              this.m.makeBasis(b, up.clone().multiplyScalar(k), side.multiplyScalar(-k)).setPosition(a);
              this.batches.push(seg, this.m, tint);
            }
            continue;
          }
          let rot = Math.floor(hs * 4) * Math.PI / 2;
          if (type === Bd.DOCK) for (const [ox, oy, r2] of [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]]) {
            const ny = ty + oy; if (ny >= 0 && ny < H && isWater(earth.biome[ny * W + ((tx + ox + W) % W)])) { rot = r2; break; }
          }
          const rich = type === Bd.HOUSE && posh(x0 + dx, ty);
          frameAt(tx + .5, ty + .5, this.m, rich ? 1.08 : 1, rot);
          this.batches.push(buildingModel(type, rich ? Math.min(9, grade + 1) : grade, Math.floor(hash01(t, 3) * 6)), this.m, rich ? tint * 1.05 : tint * .97);
        }
      }
    }
    this.batches.end();
  }
  private placeLabels() {
    const cam = this.camera, list = G.settSorted, rects: number[][] = [];
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, p = new Vector3(), n = new Vector3(), eye = cam.view.position;
    let used = 0;
    const show = !this.history && cam.distance < 1.6;
    if (show) for (const s of list) {
      if (used >= 26 || s.pop < 40) break;
      surfacePoint(s.x + .5, s.y + .5, p, .002);
      n.copy(p).normalize();
      if (n.dot(eye.clone().sub(p).normalize()) < .15) continue;
      p.project(cam.view);
      if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) continue;
      const sx = (p.x * .5 + .5) * w, sy = (-p.y * .5 + .5) * h;
      const big = s.pop > 2000, rw = s.name.length * (big ? 7.5 : 6.5) + 14, rh = 18;
      if (rects.some(([x, y, ww, hh]) => sx - rw / 2 < x + ww && sx + rw / 2 > x && sy - 30 < y + hh && sy - 30 + rh > y)) continue;
      rects.push([sx - rw / 2, sy - 30, rw, rh]);
      let el = this.labelPool[used];
      if (!el) { el = document.createElement('div'); this.labelPool.push(el); this.labels.appendChild(el); }
      el.textContent = s.name;
      el.className = 'glabel' + (big ? ' big' : '') + (s.p === G.player ? ' mine' : '');
      el.style.transform = `translate(${sx.toFixed(1)}px, ${(sy - 30).toFixed(1)}px) translateX(-50%)`;
      el.hidden = false;
      used++;
    }
    for (let i = used; i < this.labelPool.length; i++) this.labelPool[i].hidden = true;
  }
  private light() {
    const cam = this.camera, F = cam.surface, up = F.clone().normalize();
    const right = new Vector3(1, 0, 0).applyQuaternion(cam.view.quaternion);
    const toCam = cam.view.position.clone().sub(F); toCam.addScaledVector(up, -toCam.dot(up));
    if (toCam.lengthSq() > 1e-12) toCam.normalize();
    if (this.realSun) {
      // watching slowly: the real sun, so the day turns and the seasons tilt
      const [lon, lat] = subsolar(nowDay());
      normalAt((lon + 180) / DEG, (LAT_N - lat) / DEG, this.sunDir);
    } else this.sunDir.copy(up).multiplyScalar(.82).addScaledVector(right, -.5).addScaledVector(toCam, .3).normalize();
    // how much daylight there is where you're looking (1 at full day, 0 at night)
    const elev = this.sunDir.dot(up); this.daylight = this.realSun ? Math.min(1, Math.max(0, (elev + .1) / .35)) : 1;
    const dawn = this.realSun ? Math.min(1, Math.max(0, elev / .25)) : 1;
    this.sun.color.setRGB(1, .72 + .23 * dawn, .5 + .36 * dawn);
    this.hemi.intensity = .2 + .85 * this.daylight;
    this.hemi.color.setRGB(.55 + .26 * this.daylight, .62 + .27 * this.daylight, .85 + .15 * this.daylight);
    const D = Math.max(.03, cam.distance * 2.5), S = Math.min(.16, Math.max(.012, cam.distance * 1.25));
    this.sun.position.copy(F).addScaledVector(this.sunDir, D);
    this.sun.target.position.copy(F);
    this.sun.target.updateMatrixWorld();
    const sc = this.sun.shadow.camera;
    sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = D * .3; sc.far = D * 1.7 + .02;
    sc.updateProjectionMatrix();
    this.sun.shadow.normalBias = (2 * S / 2048) * 1.2;
    this.sun.shadow.bias = -.0004;
    this.hemi.position.copy(up);
  }
  draw(now: number) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const cam = this.camera, view = cam.view;
    if (view.aspect !== w / h) { view.aspect = w / h; view.updateProjectionMatrix(); }
    const ratio = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * ratio) || this.canvas.height !== Math.floor(h * ratio)) {
      this.renderer.setSize(w, h, false);
      view.aspect = w / h; view.updateProjectionMatrix();
    }
    const delta = Math.min(0.1, (now - this.last) / 1000);
    // if it's struggling, drop to lighter graphics once (unless the player chose)
    if (!this.qualityLocked && this.quality === 'high' && this.last) {
      if (now - this.last < 500) this.frameTimes.push(now - this.last); // ignore pauses (hidden tab, loading)
      if (this.frameTimes.length > 60) {
        this.frameTimes.shift();
        const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
        if (avg > 45) { this.setQuality('low'); this.qualityLocked = true; this.onSlow?.(); }
      }
    }
    this.last = now;
    cam.update(delta);
    const dist = cam.distance;
    if (now - this.shakeT < 700) { const k = (1 - (now - this.shakeT) / 700) * dist * .012; view.position.x += (Math.random() - .5) * k; view.position.y += (Math.random() - .5) * k; view.position.z += (Math.random() - .5) * k; view.updateMatrixWorld(); }
    view.near = Math.max(.00004, dist * .04); view.far = dist * 40 + 3; view.updateProjectionMatrix();
    // atmosphere: space from orbit, hazy sky near the ground
    const close = Math.min(1, Math.max(0, (.32 - dist) / .26));
    this.renderer.setClearColor(SPACE.clone().lerp(SKY, close * .9));
    (this.sky.stars.material as import("three").PointsMaterial).opacity = 1 - close;
    (this.sky.stars.material as import("three").PointsMaterial).transparent = true;
    this.sky.stars.visible = close < .98;
    if (dist < .45) { this.fog.near = dist * 2.4; this.fog.far = dist * 11; } else { this.fog.near = 1e4; this.fog.far = 2e4; }
    uniforms.uRim.value = Math.min(.85, Math.max(0, (dist - .15) / .8));
    uniforms.uTime.value = now / 1000;
    this.realSun = !this.history && G.night;
    this.light();
    // night: darker sky and haze near the ground, a softer rim from orbit
    if (this.realSun) { this.renderer.setClearColor(SPACE.clone().lerp(SKY.clone().multiplyScalar(.15 + .85 * this.daylight), close * .9)); this.fog.color.setRGB(.62 * (.15 + .85 * this.daylight), .76 * (.15 + .85 * this.daylight), .87 * (.2 + .8 * this.daylight)); uniforms.uRim.value *= .35 + .65 * this.daylight; }
    else this.fog.color.setHex(0x9fc1df);
    this.sky.update(now / 1000, this.sunDir, dist, view.position, view.far);
    this.traffic.visible = !this.history;
    this.traffic.update(delta, dist, G.dps);
    this.markers.visible = !!this.history || dist >= 0.16;
    this.target.scale.setScalar(this.aimR ? this.aimR / .62 : Math.max(1, dist / .035));
    const [cx, cy] = this.focus();
    if (now - this.refreshed > 150) {
      this.terrain.overlay(this.borders, !this.history && this.layer === 'shocks', this.historicOwners);
      this.terrain.update(view.position);
      this.syncMarkers();
      this.syncCampaigns(dist,cx,cy);
      this.syncBuildings(cx, cy);
      this.flora.update(cx, cy, dist, this.history ? -1 - (this.history.year | 0) : G.bVer);
      if (dist < .5 && (now - this.luAt > 600 || this.luKey !== Math.round(cx / 24) + '/' + Math.round(cy / 24) + '/' + G.bVer)) {
        this.luAt = now; this.luKey = Math.round(cx / 24) + '/' + Math.round(cy / 24) + '/' + G.bVer;
        updateLandUse(cx, cy, this.history ? this.histBT() : world.buildings, this.history ? new Uint8Array(W * H) : world.roads, world.grades);
      }
      this.refreshed = now;
    }
    this.placeLabels();
    this.people.update(now, cx, cy, this.history ? 3 : dist);
    this.renderer.render(this.scene, view);
  }
  private luAt = 0;
  private luKey = '';
  private histBT() {
    const out = new Uint8Array(W * H);
    for (const [t, e] of this.historicTiles) out[t] = e >>> 4;
    return out;
  }
}
void heightAt; void normalAt;

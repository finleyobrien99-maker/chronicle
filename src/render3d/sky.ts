// Space around the planet: stars, the glow of the atmosphere, drifting clouds and the polar caps
// beyond the surveyed map.
import {
  AdditiveBlending, BackSide, BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Points,
  PointsMaterial, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { DEG, H, LAT_N } from '../shared/data';

export class Sky {
  group = new Group();
  stars: Points;
  private atmo: Mesh;
  private clouds: Mesh;
  private cloudMat: ShaderMaterial;
  private atmoMat: ShaderMaterial;
  constructor() {
    // stars on a shell that follows the camera
    const pos: number[] = [], col: number[] = [], c = new Color();
    let seed = 7;
    const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
    for (let i = 0; i < 4200; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos.push(r * Math.cos(a), u, r * Math.sin(a));
      const b = .35 + rnd() ** 3 * 1.4, warm = rnd();
      c.setRGB(b * (warm > .7 ? 1 : .82), b * .9, b * (warm < .3 ? 1.1 : .86));
      col.push(c.r, c.g, c.b);
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(pos, 3));
    sg.setAttribute('color', new Float32BufferAttribute(col, 3));
    this.stars = new Points(sg, new PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false, toneMapped: false, fog: false }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -2;
    // the atmosphere: a soft blue rim around the limb
    this.atmoMat = new ShaderMaterial({
      uniforms: { uSun: { value: new Vector3(0, 0, 1) }, uOpacity: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(w.xyz); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uSun; uniform float uOpacity; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){
          float d = abs(dot(vN, vV));
          float glow = pow(clamp(d / 0.36, 0.0, 1.0), 2.4) * (1.0 - smoothstep(0.34, 0.5, d));
          float lit = 0.35 + 0.65 * smoothstep(-0.3, 0.6, dot(vN, uSun));
          gl_FragColor = vec4(vec3(0.33, 0.6, 1.0) * glow * lit * 1.4 * uOpacity, 1.0);
        }`,
      side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.atmo = new Mesh(new SphereGeometry(1.065, 96, 64), this.atmoMat);
    // clouds: noise on a shell, thinning out as the camera comes down
    this.cloudMat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSun: { value: new Vector3(0, 0, 1) }, uOpacity: { value: .8 } },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uSun; varying vec3 vP;
        float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          vec3 n = normalize(vP);
          float lat = n.y;
          float c = cos(uTime * 0.004), s = sin(uTime * 0.004);
          vec3 p = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c) * 5.0;
          vec3 q = p + vec3(vn(p * 1.3), vn(p * 1.3 + 9.1), vn(p * 1.3 + 4.7)) * 1.4;
          float f = 0.0, a = 0.5;
          for (int i = 0; i < 5; i++) { f += a * vn(q); q = q * 2.1 + 1.7; a *= 0.5; }
          // wet tropics and storm tracks in the mid latitudes, dry subtropics
          float band = 0.5 + 0.18 * cos(lat * 9.0) - 0.1 * smoothstep(0.2, 0.45, abs(lat)) * (1.0 - smoothstep(0.45, 0.6, abs(lat)));
          float cover = smoothstep(band, band + 0.22, f);
          float lit = 0.25 + 0.75 * smoothstep(-0.15, 0.5, dot(n, uSun));
          gl_FragColor = vec4(vec3(lit), cover * uOpacity * 0.85);
        }`,
      transparent: true, depthWrite: false,
    });
    this.clouds = new Mesh(new SphereGeometry(1.022, 128, 80), this.cloudMat);
    this.clouds.renderOrder = 3;
    // beyond the map: Arctic pack ice to the north, the Southern Ocean and Antarctica to the south
    const cap = new SphereGeometry(.9985, 192, 96), cc: number[] = [], p = cap.attributes.position, colour = new Color();
    const north = LAT_N, south = LAT_N - H * DEG;
    for (let i = 0; i < p.count; i++) {
      const lat = Math.asin(Math.max(-1, Math.min(1, p.getY(i) / .9985))) * 180 / Math.PI;
      if (lat > north - .5) colour.setRGB(.78, .84, .9);
      else if (lat < -64) colour.setRGB(.86, .9, .95);
      else if (lat < south + .5) colour.setRGB(.008, .045, .1);
      else colour.setRGB(.008, .045, .1);
      cc.push(colour.r, colour.g, colour.b);
    }
    cap.setAttribute('color', new Float32BufferAttribute(cc, 3));
    const caps = new Mesh(cap, new MeshStandardMaterial({ vertexColors: true, roughness: .7 }));
    caps.receiveShadow = false;
    this.group.add(caps, this.atmo, this.clouds);
  }
  update(time: number, sun: Vector3, distance: number, camPos: Vector3, far: number) {
    this.stars.position.copy(camPos);
    this.stars.scale.setScalar(far * .8);
    this.cloudMat.uniforms.uTime.value = time;
    this.cloudMat.uniforms.uSun.value.copy(sun);
    this.cloudMat.uniforms.uOpacity.value = .8 * Math.min(1, Math.max(0, (distance - .12) / .5));
    this.clouds.visible = distance > .12;
    this.atmoMat.uniforms.uSun.value.copy(sun);
    this.atmoMat.uniforms.uOpacity.value = Math.min(1, Math.max(0, (distance - .06) / .3));
    this.atmo.visible = distance > .06;
  }
}

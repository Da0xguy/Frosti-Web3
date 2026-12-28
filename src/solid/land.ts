import * as THREE from 'three';
import type { LevelThemeSpec } from '../types';
import { hash } from '../lib/sceneryKit';

/** Outdoor ground, sky and scenery with real shape, shared by every world. */

export type V3 = [number, number, number];
export const Stuff = { Plain: 0, Snow: 1, Rock: 2, Glow: 3, Ice: 4, Wood: 5, Road: 6 } as const;
export type Stuff = (typeof Stuff)[keyof typeof Stuff];

export const tint = (a: string, b: string, t: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

const NOISE = `float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.28+noise(p*4.3+3.)*.17;}`;

/** Where the light comes from in every world: over the right shoulder. */
export const SUN = new THREE.Vector3(0.46, 0.74, 0.5).normalize();

export function landMaterial(theme: LevelThemeSpec, fogNear: number, fogFar: number, flat = false): THREE.ShaderMaterial {
  const night = Boolean(theme.isNight);
  const lift = (hex: string, k: number) => new THREE.Color(hex).lerp(new THREE.Color('#dfeaf8'), k);
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: flat ? { SPOT: '' } : {},
    uniforms: {
      time: { value: 0 },
      sun: { value: SUN },
      sunHue: { value: lift(theme.sunHex, 0.66).multiplyScalar(night ? 1.12 : 1.45) },
      sky: { value: lift(theme.skyTopHex, 0.55).multiplyScalar(night ? 0.8 : 0.95) },
      fog: { value: new THREE.Color(theme.fogHex).lerp(new THREE.Color(theme.skyBotHex), 0.62) },
      reach: { value: new THREE.Vector2(fogNear, fogFar) },
    },
    vertexShader: `attribute vec3 tone;attribute float kind;
#ifdef SPOT
attribute vec2 spot;
#endif
varying vec3 vTone;varying float vKind;varying vec3 vN;varying vec3 vP;varying vec3 vE;varying float vFar;
void main(){vTone=tone;vKind=kind;vec4 p=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
#endif
#ifdef USE_INSTANCING_COLOR
vTone*=instanceColor;
#endif
vec4 w=modelMatrix*p;vN=mat3(modelMatrix)*n;vE=cameraPosition-w.xyz;
#ifdef SPOT
vP=vec3(spot.x,position.y,spot.y);
#elif defined(USE_INSTANCING)
vP=position;
#else
vP=w.xyz;
#endif
vec4 e=viewMatrix*w;vFar=-e.z;gl_Position=projectionMatrix*e;}`,
    fragmentShader: `uniform float time;uniform vec3 sun;uniform vec3 sunHue;uniform vec3 sky;uniform vec3 fog;uniform vec2 reach;
varying vec3 vTone;varying float vKind;varying vec3 vN;varying vec3 vP;varying vec3 vE;varying float vFar;
${NOISE}
void main(){
 vec3 n=normalize(vN);
#ifndef SPOT
if(!gl_FrontFacing)n=-n;
#endif
vec3 V=normalize(vE);vec3 c=vTone;float gloss=.06;float wrap=.28;
 float far=smoothstep(reach.x,reach.y,vFar);
 if(vKind>2.5&&vKind<3.5){gl_FragColor=vec4(mix(c,fog,far*.7),1.);
  #include <colorspace_fragment>
  return;}
 if(vKind>5.5){float g=noise(vP.xz*.55)*.5+noise(vP.xz*vec2(.13,.03))*.5;c*=.84+.3*g;gloss=.32*smoothstep(.45,.8,noise(vP.xz*vec2(.02,.006)+3.));}
 else if(vKind>4.5){float g=noise(vec2(vP.x*.12+vP.z*.12,vP.y*.035)*3.);c*=.8+.36*g;}
 else if(vKind>3.5){float g=fbm(vP.xz*.02+vP.y*.013);c*=.82+.36*g;gloss=.9;wrap=.4;}
 else if(vKind>1.5){vec2 q=abs(n.z)>.6?vP.xy:abs(n.x)>.6?vP.zy:vP.xz;
  float s=fbm(q*vec2(.011,.028));float l=noise(vec2(q.x*.02,q.y*.09+s*4.));float a=noise(q*.075);
  c*=.62+.42*s+.24*l+.16*a;float cr=smoothstep(.05,.0,abs(fbm(q*.017+9.)-.5));c*=1.-cr*.2;
  // Snow lies where the rock levels out
  c=mix(c,vec3(.8,.89,1.)*.92,smoothstep(.55,.8,n.y+.16*a));}
 else if(vKind>.5){float g=fbm(vP.xz*.013);c*=.9+.16*g;wrap=.42;
  n=normalize(n+vec3(noise(vP.xz*.045)-.5,0.,noise(vP.xz*.045+40.)-.5)*.34);
  float sp=step(.985,hash(floor(vP.xz*.35)))*(.5+.5*sin(time*2.+vP.x));c+=sp*.35*(1.-far);}
 float d=dot(n,sun);float lit=smoothstep(-wrap,1.,d);lit=lit*.8+smoothstep(-.05,.28,d)*.2;
 vec3 H=normalize(sun+V);float spec=pow(max(0.,dot(n,H)),vKind>3.5?60.:30.)*gloss;
 float rim=pow(1.-max(0.,dot(n,V)),3.)*.16*max(0.,n.y*.5+.5);
 vec3 o=c*(sunHue*lit+sky*(.42+.34*n.y)+.07)+sunHue*spec+sky*rim;
 o=min(o,vec3(.62))+max(o-.62,0.)/(1.+max(o-.62,0.)*1.9);
 gl_FragColor=vec4(mix(o,fog,far),1.);
 #include <colorspace_fragment>
}`,
  });
}

/** Collects shapes into one mesh. Up is positive here. */
export class Mass {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private kinds: number[] = [];

  put(geo: THREE.BufferGeometry, color: string, stuff: Stuff, at: V3, turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
    const c = new THREE.Color(color);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      this.pos.push(p[i], p[i + 1], p[i + 2]);
      this.nor.push(n[i], n[i + 1], n[i + 2]);
      this.col.push(c.r, c.g, c.b);
      this.kinds.push(stuff);
    }
    geo.dispose();
    g.dispose();
    return this;
  }
  box(w: number, h: number, d: number, color: string, stuff: Stuff, x: number, y: number, z = 0, turn?: V3): this {
    return this.put(new THREE.BoxGeometry(w, h, d), color, stuff, [x, y + h / 2, z], turn);
  }
  tube(r: number, h: number, color: string, stuff: Stuff, x: number, y: number, z = 0, top = r, n = 12, turn?: V3): this {
    return this.put(new THREE.CylinderGeometry(top, r, h, n), color, stuff, [x, y + h / 2, z], turn);
  }
  ball(rx: number, ry: number, rz: number, color: string, stuff: Stuff, x: number, y: number, z = 0): this {
    return this.put(new THREE.SphereGeometry(1, 16, 11), color, stuff, [x, y, z], undefined, [rx, ry, rz]);
  }
  /** A broken stone; its corners are pushed about so no two look the same. */
  stone(rx: number, ry: number, rz: number, color: string, stuff: Stuff, x: number, y: number, z = 0, seed = 1, detail = 1): this {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 0.8 + hash(Math.round(p.getX(i) * 31 + p.getY(i) * 57 + p.getZ(i) * 83), seed) * 0.36;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return this.put(g, color, stuff, [x, y, z], undefined, [rx, ry, rz]);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('tone', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('kind', new THREE.Float32BufferAttribute(this.kinds, 1));
    return g;
  }
}

/** One standing piece of a world, feet on y = 0 and up to about 330 tall. */
export function scenery(kind: string, th: LevelThemeSpec): THREE.BufferGeometry {
  const m = new Mass();
  const snow = tint(th.groundHex, '#ffffff', 0.45);
  const accent = th.accentHex;
  const rock = tint(tint(th.fogHex, '#7f90a8', 0.55), th.groundHex, 0.12);
  const lamp = '#ffd98a';
  const bark = '#5b3d2a';
  const { Plain, Snow, Rock, Glow, Ice, Wood } = Stuff;
  const pine = (x: number, z: number, h: number, seed = 0) => {
    m.tube(h * 0.035, h * 0.2, bark, Wood, x, 0, z, h * 0.025, 7);
    const green = tint('#1f5a45', '#2f7a58', hash(seed, 3));
    for (let i = 0; i < 5; i++) {
      const r = h * (0.23 - i * 0.041);
      const y = h * (0.12 + i * 0.165);
      const tall = h * 0.27;
      m.put(new THREE.ConeGeometry(r, tall, 9), green, Plain, [x, y + tall / 2, z], [0, i * 0.7 + seed, 0]);
      m.put(new THREE.ConeGeometry(r * 0.86, tall * 0.72, 9), snow, Snow, [x, y + tall * 0.68, z], [0, i * 0.7 + seed + 0.3, 0]);
    }
  };
  switch (kind) {
    case 'pine': pine(0, 0, 270); break;
    case 'pines': pine(-74, -20, 210, 1); pine(6, 14, 285, 2); pine(86, -30, 190, 3); break;
    case 'cabin': case 'cabinBig': {
      m.box(190, 92, 130, '#7a4b2c', Wood, 0, 0);
      for (let i = 0; i < 5; i++) m.put(new THREE.CylinderGeometry(9.6, 9.6, 204, 8), i % 2 ? '#8a5836' : '#6d4327', Wood, [0, 10 + i * 18, 66], [0, 0, Math.PI / 2]);
      const roof = new THREE.CylinderGeometry(126, 126, 156, 3, 1);
      m.put(roof, '#5a3320', Wood, [0, 124, 0], [Math.PI / 2, Math.PI, 0], [0.98, 1, 0.55]);
      for (const s of [-1, 1]) m.put(new THREE.BoxGeometry(142, 13, 172), snow, Snow, [s * 56, 134, 0], [0, 0, s * -0.68]);
      m.box(38, 62, 6, '#42261a', Wood, -40, 0, 74).box(40, 32, 6, lamp, Glow, 34, 34, 74).box(3, 32, 8, '#42261a', Plain, 34, 34, 75).box(40, 3, 8, '#42261a', Plain, 34, 49, 75);
      m.box(26, 66, 26, '#7b7f8c', Rock, 58, 136, -20).box(32, 8, 32, snow, Snow, 58, 200, -20);
      break;
    }
    case 'lamp':
      m.tube(5, 150, '#2b3648', Plain, 0, 0, 0, 3.4).tube(12, 10, '#2b3648', Plain, 0, 0).box(26, 30, 26, lamp, Glow, 0, 148).put(new THREE.ConeGeometry(24, 18, 4), '#2b3648', Plain, [0, 187, 0], [0, Math.PI / 4, 0]).ball(17, 6, 17, snow, Snow, 0, 192);
      break;
    case 'rock': m.stone(96, 124, 70, rock, Rock, -10, 78, 0, 3, 2).stone(62, 74, 52, rock, Rock, 78, 40, 18, 5).stone(44, 38, 40, rock, Rock, -92, 22, 30, 7); break;
    case 'boulder': m.stone(56, 46, 48, rock, Rock, 0, 34, 0, 4).ball(40, 14, 34, snow, Snow, -2, 70); break;
    case 'crystal':
      for (const [x, h, r, z, a] of [[-44, 128, 19, 0, 0.26], [0, 214, 28, -8, 0], [40, 150, 21, 8, -0.24], [18, 86, 15, 34, -0.1]] as const) {
        m.put(new THREE.CylinderGeometry(r * 0.86, r, h * 0.76, 6), tint(accent, '#dff4ff', 0.3), Ice, [x, h * 0.38, z], [0, 0.3, a]);
        m.put(new THREE.ConeGeometry(r * 0.86, h * 0.26, 6), tint(accent, '#ffffff', 0.5), Ice, [x - Math.sin(a) * h * 0.5, h * 0.38 + Math.cos(a) * h * 0.51, z], [0, 0.3, a]);
      }
      m.ball(76, 14, 48, snow, Snow, 0, 2);
      break;
    case 'snowman':
      m.ball(42, 38, 42, snow, Snow, 0, 34).ball(31, 29, 31, snow, Snow, 0, 88).ball(22, 21, 22, snow, Snow, 0, 128);
      m.put(new THREE.ConeGeometry(5, 26, 8), '#f97316', Plain, [2, 128, 32], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) m.ball(3, 3, 3, '#111827', Plain, s * 8, 134, 20).put(new THREE.CylinderGeometry(2, 3, 62, 6), bark, Wood, [s * 50, 98, 0], [0, 0, s * -1.1]);
      m.put(new THREE.TorusGeometry(22, 6, 8, 20), accent, Plain, [0, 109, 0], [Math.PI / 2, 0, 0]).tube(26, 4, '#1b2333', Plain, 0, 144).tube(17, 28, '#1b2333', Plain, 0, 146);
      break;
    case 'igloo':
      m.put(new THREE.SphereGeometry(104, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2), '#dff0fb', Ice, [0, 0, 0]);
      for (let i = 1; i < 4; i++) m.put(new THREE.TorusGeometry(104 * Math.cos(i * 0.36) + 0.6, 2, 5, 30), '#8fb9d8', Plain, [0, 104 * Math.sin(i * 0.36), 0], [Math.PI / 2, 0, 0]);
      m.put(new THREE.CylinderGeometry(42, 42, 70, 18, 1, false, -Math.PI / 2, Math.PI), '#dff0fb', Ice, [0, 0, 112], [-Math.PI / 2, 0, 0]).put(new THREE.CircleGeometry(31, 18, 0, Math.PI), '#ffcf7a', Glow, [0, 0, 148]);
      break;
    case 'windmill':
      m.tube(56, 200, '#b9a68c', Rock, 0, 0, 0, 38, 10).put(new THREE.ConeGeometry(48, 54, 10), '#8a3b2c', Plain, [0, 227, 0]).box(28, 44, 6, '#42261a', Wood, 0, 0, 55).box(18, 22, 4, lamp, Glow, 0, 108, 48);
      for (let i = 0; i < 4; i++) m.put(new THREE.BoxGeometry(18, 122, 3), '#efe6d2', Plain, [Math.sin(i * 1.571 + 0.5) * 66, 200 + Math.cos(i * 1.571 + 0.5) * 66, 62], [0, 0, -(i * 1.571 + 0.5)]);
      m.ball(9, 9, 12, '#42261a', Wood, 0, 200, 58);
      break;
    case 'billboard':
      for (const s of [-1, 1]) m.box(10, 120, 10, '#29344a', Plain, s * 70, 0);
      m.box(220, 110, 14, '#101a30', Plain, 0, 116).box(204, 94, 4, tint(accent, '#0b1228', 0.35), Glow, 0, 124, 9);
      for (let i = 0; i < 4; i++) m.box(120 - i * 22, 9, 3, i % 2 ? '#ffffff' : '#fde047', Glow, -20, 194 - i * 18, 12);
      break;
    case 'neonTower': {
      m.box(116, 300, 90, '#18223c', Plain, 0, 0).box(74, 60, 60, '#1f2b4a', Plain, 0, 300).tube(3, 60, '#5b6b8c', Plain, 0, 360);
      for (let y = 0; y < 11; y++) for (let x = 0; x < 5; x++) if (hash(y * 7 + x, 4) > 0.35) m.box(13, 14, 2, [accent, '#fde68a', '#67e8f9', '#f0abfc'][(y * 3 + x) % 4], Glow, -42 + x * 21, 18 + y * 25, 46);
      for (const s of [-1, 1]) m.box(4, 300, 4, accent, Glow, s * 58, 0, 45);
      break;
    }
    case 'palm':
      for (let i = 0; i < 7; i++) m.tube(8 - i * 0.5, 30, i % 2 ? '#6b5bd0' : '#5546b4', Plain, Math.sin(i * 0.22) * 16, i * 28, 0, 7 - i * 0.5);
      for (let i = 0; i < 8; i++) m.put(new THREE.ConeGeometry(12, 96, 4), i % 2 ? accent : '#34d399', Plain, [16 + Math.cos(i * 0.785) * 44, 196, Math.sin(i * 0.785) * 44], [Math.sin(i * 0.785) * 1.85, 0, -Math.cos(i * 0.785) * 1.85], [1, 1, 0.3]);
      break;
    case 'lavaRock':
      m.stone(84, 116, 70, '#3a2b2c', Rock, 0, 70, 0, 6, 2).stone(52, 60, 44, '#46302e', Rock, 70, 32, 22, 8);
      for (let i = 0; i < 6; i++) m.box(5, 40 + hash(i) * 34, 5, '#ff7a2a', Glow, -44 + i * 18, 12 + hash(i, 2) * 40, 56 - Math.abs(i - 3) * 7, [0, 0, (hash(i, 5) - 0.5) * 1.2]);
      break;
    case 'deadTree':
      m.tube(16, 150, '#4a3b38', Wood, 0, 0, 0, 9, 8);
      for (const [y, l, a, z] of [[90, 110, 0.8, 0.2], [120, 96, -0.9, -0.3], [146, 112, 0.35, 0.4], [146, 100, -0.4, -0.2], [70, 60, -1.1, 0.4]] as const) m.put(new THREE.CylinderGeometry(2, 7, l, 6), '#4a3b38', Wood, [Math.sin(a) * l * 0.5, y + Math.cos(a) * l * 0.5, z * l * 0.4], [z, 0, -a]);
      break;
    case 'obelisk':
      m.box(92, 22, 92, rock, Rock, 0, 0).put(new THREE.CylinderGeometry(24, 40, 230, 4), rock, Rock, [0, 137, 0], [0, Math.PI / 4, 0]).put(new THREE.ConeGeometry(24, 34, 4), snow, Snow, [0, 269, 0], [0, Math.PI / 4, 0]);
      for (let i = 0; i < 4; i++) m.box(20 - i * 2, 5, 3, accent, Glow, 0, 60 + i * 40, 28 - i * 2.4).box(5, 20, 3, accent, Glow, i % 2 ? 7 : -7, 66 + i * 40, 28 - i * 2.4);
      break;
    case 'yetiStatue':
      m.box(120, 34, 100, rock, Rock, 0, 0).ball(50, 62, 42, tint(rock, '#dfe9f5', 0.3), Rock, 0, 96).ball(36, 36, 34, tint(rock, '#dfe9f5', 0.3), Rock, 0, 178);
      for (const s of [-1, 1]) m.ball(17, 44, 18, rock, Rock, s * 54, 96, 6).ball(22, 24, 24, rock, Rock, s * 26, 44, 14).ball(5, 4, 4, accent, Glow, s * 12, 182, 32).put(new THREE.ConeGeometry(8, 26, 7), '#e7edf5', Rock, [s * 22, 214, 0], [0, 0, s * -0.3]);
      m.ball(38, 11, 34, snow, Snow, 0, 212);
      break;
    case 'pylon':
      for (const x of [-1, 1]) for (const z of [-1, 1]) m.put(new THREE.CylinderGeometry(3, 5, 292, 6), '#5d6b82', Plain, [x * 25, 144, z * 22], [z * -0.1, 0, x * 0.12]);
      for (let i = 0; i < 5; i++) m.box(88 - i * 13, 5, 5, '#5d6b82', Plain, 0, 30 + i * 52, 26 - i * 4);
      m.box(170, 7, 7, '#5d6b82', Plain, 0, 236).ball(9, 9, 9, '#fb7185', Glow, 0, 300);
      for (const s of [-1, 1]) m.ball(7, 12, 7, accent, Glow, s * 78, 226);
      break;
    case 'berg': m.stone(116, 150, 80, '#a6d8f2', Ice, 0, 66, 0, 11).stone(70, 88, 60, '#c6e8f8', Ice, 96, 30, 20, 12).stone(54, 60, 50, '#8cc8ea', Ice, -100, 20, 26, 13); break;
    case 'ship':
      m.put(new THREE.CapsuleGeometry(42, 190, 6, 14), '#6b4129', Wood, [0, 34, 0], [0, 0, Math.PI / 2 - 0.09], [1, 1, 1]).box(210, 8, 72, '#8d5a38', Wood, 0, 62);
      for (const [x, h] of [[-50, 220], [44, 250]] as const) m.tube(6, h, '#5b3621', Wood, x, 60, 0, 3.5).box(112, 5, 5, '#5b3621', Wood, x, 60 + h * 0.78).box(96, h * 0.38, 3, '#e9e3d3', Plain, x, 60 + h * 0.36, 5);
      break;
    case 'dish':
      m.tube(28, 96, '#8a97ab', Plain, 0, 0, 0, 13).put(new THREE.SphereGeometry(96, 22, 9, 0, Math.PI * 2, 0, Math.PI * 0.32), '#d5deea', Plain, [0, 160, 34], [-2.0, 0, 0.3]).tube(3, 70, '#8a97ab', Plain, 8, 150, 56, 3, 6, [1.1, 0, 0]).ball(8, 8, 8, accent, Glow, 8, 200, 88);
      break;
    case 'dome':
      m.tube(118, 26, '#7d8aa1', Plain, 0, 0, 0, 114, 26).put(new THREE.SphereGeometry(110, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#bcd3ea', Ice, [0, 24, 0]);
      for (let i = 0; i < 6; i++) m.put(new THREE.TorusGeometry(111, 2.4, 5, 22, Math.PI), '#6d7b94', Plain, [0, 24, 0], [0, (i / 6) * Math.PI, 0]);
      for (let i = 0; i < 9; i++) m.box(14, 10, 4, lamp, Glow, -80 + i * 20, 8, Math.sqrt(117 ** 2 - (-80 + i * 20) ** 2));
      break;
    case 'rocket':
      m.tube(30, 190, '#e6ebf3', Plain, 0, 34, 0, 30, 18).put(new THREE.ConeGeometry(30, 66, 18), accent, Plain, [0, 257, 0]).put(new THREE.ConeGeometry(28, 34, 16), '#4a566c', Plain, [0, 18, 0]).ball(12, 12, 6, '#7dd3fc', Glow, 0, 176, 28).tube(30.6, 14, accent, Plain, 0, 96, 0, 30.6, 18);
      for (let i = 0; i < 4; i++) m.put(new THREE.BoxGeometry(5, 76, 40), accent, Plain, [Math.sin(i * 1.571) * 40, 46, Math.cos(i * 1.571) * 40], [0, i * 1.571, 0]);
      break;
    case 'tower':
      m.tube(62, 236, rock, Rock, 0, 0, 0, 54, 14).tube(70, 26, rock, Rock, 0, 236, 0, 74, 14).put(new THREE.ConeGeometry(76, 92, 14), tint(accent, '#1c1020', 0.55), Plain, [0, 308, 0]);
      for (let i = 0; i < 3; i++) m.box(16, 36, 6, lamp, Glow, -18 + i * 18, 60 + i * 56, 57 - Math.abs(i - 1) * 3);
      m.box(34, 62, 8, accent, Plain, 0, 168, 58);
      break;
    case 'gargoyle':
      m.box(74, 96, 74, rock, Rock, 0, 0).ball(32, 38, 32, rock, Rock, 0, 124).ball(22, 21, 26, rock, Rock, 0, 172, 14);
      for (const s of [-1, 1]) m.put(new THREE.ConeGeometry(26, 92, 4), rock, Rock, [s * 48, 154, -18], [0, 0, s * -0.8], [1, 1, 0.24]).put(new THREE.ConeGeometry(6, 22, 6), rock, Rock, [s * 13, 198, 6], [0, 0, s * -0.4]).ball(4, 3, 3, '#ff6b5e', Glow, s * 9, 176, 38);
      break;
    case 'brazier':
      m.tube(20, 10, '#333c4c', Plain, 0, 0).tube(6, 74, '#333c4c', Plain, 0, 8).tube(16, 26, '#424d61', Plain, 0, 78, 0, 32).put(new THREE.ConeGeometry(24, 58, 9), '#ff9d3a', Glow, [0, 130, 0]).put(new THREE.ConeGeometry(13, 36, 8), '#ffe9a6', Glow, [0, 122, 10]);
      break;
    case 'mushroom':
      for (const [x, h, r, z] of [[0, 142, 72, 0], [74, 76, 40, 24], [-70, 54, 30, 30]] as const) m.tube(r * 0.22, h, '#d8cfe6', Plain, x, 0, z, r * 0.16, 10).put(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), tint(accent, '#7c5cff', 0.35), Plain, [x, h - 6, z], [0, 0, 0], [1, 0.62, 1]).tube(r * 0.96, 3, tint(accent, '#ffffff', 0.4), Glow, x, h - 8, z, r * 0.96, 20);
      break;
    case 'column': m.stone(54, 180, 48, tint(rock, '#7dc4ea', 0.4), Ice, 0, 150, 0, 21, 2).stone(36, 80, 34, rock, Rock, 62, 48, 20, 22).ball(86, 14, 60, snow, Snow, 0, 2); break;
    case 'signs':
      m.box(9, 128, 9, '#6d4a2f', Wood, 0, 0);
      for (const [y, s, c] of [[98, 1, '#a5733f'], [70, -1, '#8f6135'], [42, 1, '#a5733f']] as const) m.box(78, 20, 6, c, Wood, s * 24, y, 7).put(new THREE.ConeGeometry(14, 16, 4), c, Wood, [s * 70, y + 10, 7], [0, 0, s * -Math.PI / 2], [1, 1, 0.3]);
      m.ball(15, 7, 12, snow, Snow, 0, 130);
      break;
    case 'logs':
      for (const [x, y] of [[-32, 17], [0, 17], [32, 17], [-16, 45], [16, 45], [0, 72]] as const) m.put(new THREE.CylinderGeometry(16, 16, 104, 12), bark, Wood, [x, y, 0], [Math.PI / 2, 0, 0]).put(new THREE.CircleGeometry(14, 12), '#d8b07c', Wood, [x, y, 52.6]);
      m.ball(22, 7, 52, snow, Snow, 0, 88);
      break;
    case 'tent':
      m.put(new THREE.ConeGeometry(92, 116, 6), accent, Plain, [0, 58, 0], [0, 0.52, 0]).put(new THREE.ConeGeometry(24, 74, 3), '#15203a', Plain, [0, 36, 66], [-0.55, 0, 0], [1, 1, 0.2]).tube(3, 30, '#6d4a2f', Wood, 0, 108).ball(70, 9, 70, snow, Snow, 0, 0);
      break;
    case 'fence':
      for (let i = 0; i < 5; i++) m.box(10, 52, 10, '#76502f', Wood, -84 + i * 42, 0);
      m.box(194, 8, 5, '#8a5f3a', Wood, 0, 32, 6).box(194, 8, 5, '#8a5f3a', Wood, 0, 13, 6).box(196, 6, 9, snow, Snow, 0, 40, 6);
      break;
    case 'banner':
      m.tube(5, 172, '#566379', Plain, 0, 0).ball(8, 8, 8, '#facc15', Plain, 0, 176).box(50, 84, 3, accent, Plain, 29, 82).box(50, 9, 4, '#fff7dc', Plain, 29, 94);
      break;
    case 'ruin':
      for (const [x, h] of [[-56, 150], [58, 96]] as const) {
        for (let y = 0; y < h - 10; y += 26) m.box(40 + hash(y, x + 60) * 5, 25, 42, rock, Rock, x, y);
        m.box(52, 12, 52, rock, Rock, x, h - 8).ball(24, 8, 24, snow, Snow, x, h + 5);
      }
      m.put(new THREE.TorusGeometry(56, 12, 8, 14, Math.PI * 0.42), rock, Rock, [0, 136, 0], [0, 0, Math.PI * 0.55]).stone(26, 18, 22, rock, Rock, 8, 12, 24, 9);
      break;
    default: m.stone(60, 50, 50, rock, Rock, 0, 36, 0, 2);
  }
  return m.geometry();
}

/** Sky, sun, clouds, stars and the ranges on the horizon, all in one sheet behind everything. */
export class Sky {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;

  constructor(theme: LevelThemeSpec, space = false) {
    const id = theme.id;
    const color = (h: string) => new THREE.Color(h);
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        time: { value: 0 }, line: { value: 0.4 }, pan: { value: 0 }, turn: { value: new THREE.Vector3(1, 0, 0) },
        top: { value: color(space ? tint(theme.skyTopHex, '#030614', 0.72) : theme.skyTopHex) }, bot: { value: color(space ? tint(theme.skyBotHex, '#0a0f2c', 0.5) : theme.skyBotHex) }, fog: { value: color(theme.fogHex).lerp(color(theme.skyBotHex), 0.62) },
        sun: { value: color(theme.sunHex) }, accent: { value: color(theme.accentHex) },
        peak: { value: color(tint(theme.fogHex, theme.groundHex, 0.2)) }, snow: { value: color(tint(theme.groundHex, theme.skyBotHex, 0.25)) },
        dark: { value: theme.isNight || ['aurora_ridge', 'orbital_space', 'neon_arcade', 'monarch_citadel', 'blizzard_night', 'ice_cave_tunnel'].includes(id) || space ? 1 : 0 },
        space: { value: space ? 1 : 0 },
        aurora: { value: id === 'aurora_ridge' || id === 'blizzard_night' ? 1 : id === 'orbital_space' ? 0.35 : 0 },
        cave: { value: id === 'ice_cave_tunnel' && !space ? 1 : 0 },
      },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader: `varying vec2 vUv;uniform float time,line,pan,dark,aurora,cave,space;uniform vec3 turn,top,bot,fog,sun,accent,peak,snow;
${NOISE}
float ridge(float x,float s){float a=0.;float k=1.;for(int i=0;i<5;i++){a+=(1.-abs(noise(vec2(x*k,s+float(i)*9.))*2.-1.))/k;k*=2.05;}return a*.52;}
void main(){vec2 q=vUv-.5;q.x*=1.778;q=mat2(turn.x,turn.y,-turn.y,turn.x)*q;float y=q.y+.5-line;float x=q.x;
 vec3 c=mix(bot,top,smoothstep(0.,.62,y));
 vec2 at=vec2(x-.48-turn.z,y-.33);float d=length(at);
 c+=sun*(exp(-d*7.)*.42+smoothstep(.052,.046,d)*(dark>.5?.8:1.1));
 if(dark>.5){vec2 g=vec2(x+pan*.02,y)*95.;vec2 id=floor(g);float h=hash(id);vec2 o=fract(g)-.5;c+=vec3(.9,.95,1.)*step(.955,h)*smoothstep(.2,.0,length(o))*(.55+.45*sin(time*2.+h*90.))*smoothstep(.02,.25,y);}
 if(space>.5){float nb=fbm(vec2(x*2.+pan*.1,y*2.6));c+=(accent*.5+bot*.6)*smoothstep(.45,.9,nb)*.5;
  vec2 p=vec2(x-.4,y-.44);float r=length(p);float e=.17;
  vec2 g=mat2(.96,-.28,.28,.96)*p;float rr=length(vec2(g.x,g.y*4.2));float ring=smoothstep(.235,.245,rr)*smoothstep(.34,.33,rr)*(.55+.45*sin(rr*260.));
  c+=accent*exp(-max(r-e,0.)*16.)*.3;
  vec3 rc=mix(sun,accent,.35);if(g.y>0.)c=mix(c,rc*.8,ring*.6);
  if(r<e){vec3 n=vec3(p,sqrt(e*e-r*r))/e;float l=smoothstep(-.15,.9,dot(n,normalize(vec3(-.6,.55,.5))));float bd=fbm(vec2(p.x*7.+time*.01,p.y*30.+noise(p*18.)*3.));vec3 pc=mix(accent*.55,mix(snow,accent,.25),bd);c=pc*(l*1.15+.05)+accent*pow(1.-n.z,3.)*.5*l;c=mix(c,c*.45,smoothstep(.02,.0,abs(g.y+.03-g.x*.02))*l);}
  if(g.y<=0.)c=mix(c,rc,ring*.8);}
 else if(aurora>0.){float w=fbm(vec2(x*1.4+time*.03,time*.05));float b=y-.34-w*.24;c+=(accent*.8+vec3(0.,.12,.1))*aurora*exp(-max(b,0.)*7.)*smoothstep(-.05,.04,b)*(.5+.5*noise(vec2(x*26.+w*8.,time*.4)))*.75;}
 else{float cl=smoothstep(.48,.86,fbm(vec2(x*1.6+pan*.05+time*.008,y*5.)));c=mix(c,mix(bot,vec3(1.),.3),cl*.42*smoothstep(0.,.1,y));}
 if(cave>.5){float i=ridge(x*2.+pan*.4,31.);float t=.66-i*.26;c=mix(c,mix(peak*.35,fog,.2),smoothstep(t,t+.006,y));}
 if(space<.5)for(int k=0;k<3;k++){float f=float(k);float s=x*(1.5+f*.9)+pan*(.12+f*.2);float h=ridge(s,f*17.+3.)*(.30-f*.075)-.02+f*-.012;
  if(y<h){float e=ridge(s+.012,f*17.+3.)*(.30-f*.075)-.02+f*-.012;float sl=clamp((h-e)*26.+.5,0.,1.);
   float n=fbm(vec2(s*9.,y*34.));float cap=smoothstep(-.02,.05,y-h*.42+(n-.5)*.09);
   vec3 m=mix(peak*(.35+.75*sl),snow*(.42+.75*sl),cap*.86);c=mix(m,fog,clamp(.62-f*.2+(1.-y/max(h,.01))*.34,0.,1.));}}
 if(y<0.)c=fog;
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  /** `line` is the horizon from the bottom, 0..1; `pan` slides the ranges; `roll` tips the view. */
  set(time: number, line: number, pan: number, roll = 0): void {
    const u = this.mat.uniforms;
    u.time.value = time;
    u.line.value = line;
    u.pan.value = pan;
    (u.turn.value as THREE.Vector3).set(Math.cos(roll), Math.sin(roll), 0);
  }
}

/** Many copies of one shape, placed anew each frame. */
export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private static readonly o = new THREE.Object3D();

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private readonly cap: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  clear(): void {
    this.n = 0;
  }
  put(x: number, y: number, z: number, size: number | V3, yaw = 0, roll = 0, pitch = 0): void {
    if (this.n >= this.cap) return;
    const { o } = Crowd;
    o.position.set(x, y, z);
    o.rotation.set(pitch, yaw, roll);
    if (typeof size === 'number') o.scale.setScalar(size);
    else o.scale.set(...size);
    o.updateMatrix();
    this.mesh.setMatrixAt(this.n++, o.matrix);
  }
  done(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Frees everything below an object. */
export function scrap(o: THREE.Object3D): void {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) mat.dispose();
  });
}

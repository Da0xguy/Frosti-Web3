import * as THREE from 'three';
import type { StationMap } from '../lib/stageMaps';
import { FigureStudio } from './figure';
import { SolidStage } from './stage';

/** Station's rooms, built with real depth behind the line the heroes walk on. */

export interface RoomPlan { id: string; x: number; y: number; w: number; h: number; accent: string; floor: string }
export interface StationLook { accent: string; sky: string }

const BACK = -250;
const FRONT = 24;
const DOOR_BACK = -84;
const HOLE_BACK = -64;
const EYE = 1080;
const LIFT = 70;
const enum Kind { Plain, Wall, Floor, Glow, Screen }

type V3 = [number, number, number];

const vertexShader = `attribute vec4 tint;attribute float kind;attribute vec3 lamp;attribute vec3 hue;
varying vec4 vTint;varying float vKind;varying vec3 vLamp;varying vec3 vHue;varying vec3 vPos;varying vec3 vN;
void main(){vTint=tint;vKind=kind;vLamp=lamp;vHue=hue;vPos=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragmentShader = `uniform float time;uniform vec3 eye;uniform vec3 sky;
varying vec4 vTint;varying float vKind;varying vec3 vLamp;varying vec3 vHue;varying vec3 vPos;varying vec3 vN;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float seam(float v,float step,float w){float d=abs(fract(v/step+.5)-.5)*step;return 1.-smoothstep(w,w+1.3,d);}
void main(){
 vec3 n=normalize(vN);vec3 base=vTint.rgb;vec3 p=vPos;
 if(vKind>2.5){
  vec3 c=base;
  if(vKind>3.5){float row=floor(p.y/5.);float on=step(hash(vec2(row,floor(time*1.5+row*.37))),.62);float len=hash(vec2(row,7.))*.7+.2;
   c=base*(.22+.12*sin(p.y*1.6))+base*on*step(fract((p.x+p.z)*.017+row*.31),len)*smoothstep(.5,.2,abs(fract(p.y/5.)-.5))*1.1;}
  gl_FragColor=vec4(c,vTint.a);
  #include <colorspace_fragment>
  return;}
 float gloss=.18;
 if(vKind>1.5){float s=max(seam(p.x,68.,.7),seam(p.z,56.,.7));float w=noise(p.xz*.03)*.6+noise(p.xz*.16)*.4;base*=(.84+.3*w)*(1.-.5*s);gloss=.75*w+.15;}
 else if(vKind>.5){vec2 q=abs(n.x)>.5?p.zy:p.xy;float s=max(seam(q.x,92.,.9),seam(q.y+20.,78.,.9));vec2 id=floor(q/vec2(92.,78.)+.5);
  base*=(.9+.16*hash(id))*(1.-.55*s)*(.93+.14*noise(q*.05));
  vec2 b=abs(fract(q/vec2(92.,78.)+.5)-.5)*vec2(92.,78.);base*=1.+.35*(1.-smoothstep(1.6,2.6,length(b-vec2(8.))));}
 vec3 L=vLamp-p;float d=length(L);L/=d;
 float fall=1./(1.+d*d/52000.);
 float lit=max(0.,dot(n,L))*.82+.18;
 vec3 V=normalize(eye-p);vec3 H=normalize(L+V);
 float spec=pow(max(0.,dot(n,H)),vKind>1.5?38.:22.)*gloss;
 vec3 warm=vec3(1.,.95,.86);
 // Second light: the room's own colour, low and from the back
 vec3 A=vec3(vLamp.x,vLamp.y-250.,-190.)-p;float ad=length(A);
 vec3 glow=vHue*(max(0.,dot(n,A/ad))*.6+.25)/(1.+ad*ad/22000.);
 vec3 c=base*(warm*lit*fall*2.25+glow*1.5+sky*.16*(n.y*.5+.6)+.04)+warm*spec*fall*.85+vHue*spec*.3;
 // Corners fall into shade
 float back=smoothstep(0.,70.,p.z+250.);float top=smoothstep(0.,60.,vLamp.y+26.-p.y);
 if(vKind>.5)c*=mix(.55,1.,vKind>1.5||abs(n.x)>.5?back:1.)*mix(.62,1.,top);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;

/** Collects every fixed part of the station into one mesh. */
class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private tint: number[] = [];
  private kind: number[] = [];
  private lamp: number[] = [];
  private hue: number[] = [];
  private at: V3 = [0, 0, 0];
  private glow: V3 = [0, 0, 0];

  room(r: RoomPlan): void {
    this.at = [r.x + r.w / 2, -(r.y + 26), -95];
    this.glow = new THREE.Color(r.accent).toArray() as V3;
  }
  put(geo: THREE.BufferGeometry, color: string, kind: Kind, at: V3, turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    this.pos.push(...(g.attributes.position.array as Float32Array));
    this.nor.push(...(g.attributes.normal.array as Float32Array));
    for (let i = 0; i < n; i++) {
      this.tint.push(c.r, c.g, c.b, 1);
      this.kind.push(kind);
      this.lamp.push(...this.at);
      this.hue.push(...this.glow);
    }
    g.dispose();
  }
  /** A block given by its game rectangle and how far back it runs. */
  slab(x: number, y: number, w: number, h: number, z0: number, z1: number, color: string, kind = Kind.Plain): void {
    this.put(new THREE.BoxGeometry(w, h, z1 - z0), color, kind, [x + w / 2, -(y + h / 2), (z0 + z1) / 2]);
  }
  mesh(mat: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    const set = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    set('position', this.pos, 3);
    set('normal', this.nor, 3);
    set('tint', this.tint, 4);
    set('kind', this.kind, 1);
    set('lamp', this.lamp, 3);
    set('hue', this.hue, 3);
    return new THREE.Mesh(g, mat);
  }
}

const STEEL = '#76859c';
const DARK = '#2a3548';
const PALE = '#c9d4e2';

/** What stands in each room. `f` is the floor line, `x` the left wall. */
function furnish(b: Builder, r: RoomPlan): void {
  const f = r.y + r.h;
  const { x } = r;
  const c = r.accent;
  const box = (dx: number, up: number, w: number, h: number, z: number, d: number, color = STEEL, kind = Kind.Plain) => b.slab(x + dx - w / 2, f - up - h, w, h, z - d / 2, z + d / 2, color, kind);
  const tube = (dx: number, up: number, rad: number, h: number, z: number, color = STEEL, kind = Kind.Plain, top = rad) => b.put(new THREE.CylinderGeometry(top, rad, h, 28), color, kind, [x + dx, -(f - up - h / 2), z]);
  const ball = (dx: number, up: number, rad: number, z: number, color: string, kind = Kind.Plain, size: V3 = [1, 1, 1]) => b.put(new THREE.SphereGeometry(rad, 24, 16), color, kind, [x + dx, -(f - up), z], [0, 0, 0], size);
  const ring = (dx: number, up: number, rad: number, t: number, z: number, color = STEEL, kind = Kind.Plain, turn: V3 = [Math.PI / 2, 0, 0]) => b.put(new THREE.TorusGeometry(rad, t, 10, 36), color, kind, [x + dx, -(f - up), z], turn);
  const screen = (dx: number, up: number, w: number, h: number, z: number, color = c) => {
    box(dx, up - 4, w + 8, h + 8, z - 4, 8, DARK);
    box(dx, up, w, h, z + 1, 2, color, Kind.Screen);
  };
  const crate = (dx: number, up: number, s: number, z: number, color: string) => {
    box(dx, up, s, s, z, s, color);
    for (const e of [0.06, 0.86]) box(dx, up + s * e, s + 3, s * 0.08, z, s + 3, DARK);
    box(dx, up + s * 0.4, s * 0.34, s * 0.18, z + s / 2 + 1, 2, PALE);
  };
  const desk = (dx: number, w: number, z: number) => {
    box(dx, 52, w, 7, z, 52, PALE);
    for (const s of [-1, 1]) box(dx + s * (w / 2 - 8), 0, 9, 52, z, 44, DARK);
    box(dx, 60, w * 0.4, 3, z + 8, 14, DARK);
  };
  const plant = (dx: number, z: number) => {
    tube(dx, 0, 13, 24, z, '#8a5a3c', Kind.Plain, 17);
    for (let i = 0; i < 9; i++) b.put(new THREE.ConeGeometry(6, 42, 6), i % 2 ? '#3f9d63' : '#2f7d4d', Kind.Plain, [x + dx + Math.sin(i * 2.4) * 9, -(f - 42), z + Math.cos(i * 2.4) * 9], [Math.cos(i * 2.4) * 0.55, 0, -Math.sin(i * 2.4) * 0.55]);
  };

  switch (r.id) {
    case 'cryo_bay':
      for (let i = 0; i < 3; i++) {
        const dx = 100 + i * 140;
        tube(dx, 0, 46, 20, -185, DARK);
        tube(dx, 20, 37, 150, -185, '#8fd8f5');
        tube(dx, 24, 38.4, 138, -186, '#2f8fbd', Kind.Plain);
        ball(dx, 78, 20, -152, '#d9f4ff', Kind.Plain, [0.8, 2.3, 0.5]);
        for (const up of [24, 96, 168]) ring(dx, up, 40, 4, -185, STEEL);
        tube(dx, 170, 44, 18, -185, STEEL, Kind.Plain, 30);
        ring(dx, 22, 42, 2, -185, c, Kind.Glow);
      }
      screen(478, 110, 72, 50, -240);
      break;
    case 'medbay':
      for (const dx of [130, 330]) {
        box(dx, 0, 16, 34, -165, 40, DARK);
        box(dx, 34, 138, 12, -165, 60, STEEL);
        box(dx, 46, 134, 13, -165, 56, '#eef6fb');
        box(dx - 46, 59, 34, 10, -165, 44, '#bfe9e4');
        box(dx + 20, 58, 84, 5, -165, 58, '#3aa99c');
        screen(dx - 20, 140, 82, 50, -240, '#4ade80');
      }
      box(465, 0, 80, 150, -215, 50, PALE);
      box(465, 84, 46, 14, -188, 4, '#ef4444', Kind.Glow);
      box(465, 68, 14, 46, -188, 4, '#ef4444', Kind.Glow);
      break;
    case 'lab':
      desk(180, 230, -170);
      for (let i = 0; i < 4; i++) {
        tube(100 + i * 44, 59, 11, 26, -170, ['#7c3aed', '#22d3ee', '#4ade80', '#f472b6'][i], Kind.Glow, 6);
        tube(100 + i * 44, 85, 5, 12, -170, PALE);
      }
      screen(180, 150, 190, 66, -240);
      tube(420, 0, 48, 22, -165, DARK);
      ball(420, 78, 38, -165, '#8ec5ff');
      ring(420, 78, 52, 4, -165, STEEL, Kind.Plain, [0.4, 0.3, 0]);
      ring(420, 78, 60, 3, -165, c, Kind.Glow, [1.3, 0.2, 0]);
      break;
    case 'electrical':
      for (let i = 0; i < 4; i++) {
        const dx = 90 + i * 112;
        box(dx, 0, 92, 196, -215, 60, i % 2 ? '#5b647a' : '#4a5268');
        for (let k = 0; k < 5; k++) {
          box(dx, 26 + k * 32, 72, 20, -184, 4, DARK);
          for (let q = 0; q < 4; q++) box(dx - 24 + q * 16, 32 + k * 32, 7, 7, -181, 3, (i * 3 + k + q) % 4 ? '#fbbf24' : '#f87171', Kind.Glow);
        }
        tube(dx, 196, 6, 184, -215, '#b45309');
      }
      break;
    case 'quarters':
      for (const dx of [130, 380]) {
        for (const up of [18, 112]) {
          box(dx, up, 178, 9, -190, 80, STEEL);
          box(dx, up + 9, 172, 14, -190, 74, '#e6ecf5');
          box(dx + 26, up + 12, 116, 15, -190, 78, up > 50 ? '#b4506e' : '#4757b8');
          box(dx - 66, up + 23, 34, 9, -190, 50, '#ffffff');
        }
        for (const s of [-1, 1]) for (const z of [-152, -228]) box(dx + s * 88, 0, 7, 190, z, 7, DARK);
      }
      plant(255, -190);
      box(488, 0, 40, 120, -210, 50, '#5d6a86');
      break;
    case 'cafeteria':
      for (const dx of [140, 390]) {
        tube(dx, 0, 7, 46, -135, DARK);
        tube(dx, 0, 26, 5, -135, DARK);
        tube(dx, 46, 60, 7, -135, PALE);
        for (const s of [-1, 1]) {
          tube(dx + s * 84, 0, 5, 26, -135, DARK);
          tube(dx + s * 84, 26, 20, 8, -135, '#e07a4b');
        }
        tube(dx - 14, 53, 7, 13, -135, '#38bdf8');
        ball(dx + 18, 57, 9, -135, '#f59e0b');
      }
      box(265, 0, 330, 66, -222, 50, '#8a4a35');
      box(265, 66, 340, 8, -218, 60, PALE);
      screen(140, 130, 110, 48, -240, '#fbbf24');
      box(390, 74, 60, 60, -228, 36, DARK);
      box(390, 88, 38, 26, -209, 3, '#fb923c', Kind.Glow);
      break;
    case 'reactor':
      tube(270, 0, 92, 24, -160, DARK, Kind.Plain, 80);
      tube(270, 24, 34, 296, -160, c, Kind.Glow);
      for (let i = 0; i < 6; i++) ring(270, 44 + i * 50, 52 + (i % 2) * 9, 7, -160, i % 2 ? STEEL : DARK);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.6;
        tube(270 + Math.cos(a) * 62, 24, 7, 296, -160 + Math.sin(a) * 62, STEEL);
      }
      for (const s of [-1, 1]) {
        box(270 + s * 200, 0, 92, 74, -195, 56, DARK);
        screen(270 + s * 200, 86, 82, 46, -222);
        box(270 + s * 200, 40, 70, 18, -166, 3, c, Kind.Screen);
      }
      break;
    case 'security':
      for (let i = 0; i < 6; i++) screen(130 + (i % 3) * 124, 140 + Math.floor(i / 3) * 78, 106, 58, -240, i === 4 ? '#f43f5e' : i % 2 ? '#38bdf8' : '#7dd3fc');
      desk(254, 340, -165);
      tube(254, 0, 24, 6, -112, DARK);
      tube(254, 6, 5, 26, -112, STEEL);
      box(254, 32, 44, 9, -112, 42, '#a13a52');
      box(254, 41, 40, 54, -94, 8, '#a13a52');
      box(498, 0, 60, 180, -215, 50, '#5a3a4a');
      break;
    case 'storage':
      crate(90, 0, 88, -180, '#c0733a');
      crate(188, 0, 78, -190, '#8794a8');
      crate(126, 90, 68, -190, '#4f7fb0');
      crate(400, 0, 96, -180, '#5f8a5a');
      crate(488, 0, 66, -170, '#c0733a');
      crate(420, 98, 60, -190, '#c0733a');
      for (const dx of [262, 312]) {
        tube(dx, 0, 23, 64, -170, dx < 300 ? '#d64545' : '#2f7fc4');
        for (const up of [18, 44]) ring(dx, up, 23.4, 2, -170, DARK);
      }
      break;
    case 'comms':
      tube(270, 0, 40, 20, -170, DARK);
      tube(270, 20, 11, 100, -170, STEEL);
      b.put(new THREE.SphereGeometry(82, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.36), PALE, Kind.Plain, [x + 270, -(f - 226), -196], [-2.1, 0, 0.3], [1, 1, 1]);
      b.put(new THREE.SphereGeometry(79, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.36), '#8fa3bd', Kind.Plain, [x + 270, -(f - 226), -192], [-2.1, 0, 0.3], [-1, 1, 1]);
      ball(262, 184, 8, -104, c, Kind.Glow);
      for (const dx of [86, 456]) {
        box(dx, 0, 100, 150, -215, 54, '#4a5a72');
        screen(dx, 92, 78, 42, -184);
        for (let k = 0; k < 3; k++) box(dx, 22 + k * 20, 76, 9, -186, 4, k === 1 ? c : DARK, k === 1 ? Kind.Glow : Kind.Plain);
      }
      break;
    case 'oxygen':
      for (let i = 0; i < 4; i++) {
        const dx = 86 + i * 122;
        tube(dx, 14, 42, 150, -185, i % 2 ? '#7fa7a0' : PALE);
        ball(dx, 164, 42, -185, i % 2 ? '#7fa7a0' : PALE, Kind.Plain, [1, 0.6, 1]);
        ring(dx, 60, 43, 3, -185, c, Kind.Glow);
        ring(dx, 130, 43, 3, -185, DARK);
        tube(dx, 188, 7, 60, -185, STEEL);
        for (const s of [-1, 1]) box(dx + s * 28, 0, 8, 18, -165, 8, DARK);
      }
      b.put(new THREE.CylinderGeometry(9, 9, 440, 16), STEEL, Kind.Plain, [x + 270, -(f - 248), -185], [0, 0, Math.PI / 2]);
      plant(210, -120);
      plant(332, -120);
      break;
    default:
      // The way out: a round hatch with the pod behind it
      ring(365, 118, 104, 17, -236, STEEL, Kind.Plain, [0, 0, 0]);
      ring(365, 118, 86, 4, -224, c, Kind.Glow, [0, 0, 0]);
      b.put(new THREE.CylinderGeometry(84, 84, 10, 40), '#1a3a44', Kind.Plain, [x + 365, -(f - 118), -238], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 6; i++) b.put(new THREE.BoxGeometry(12, 150, 8), STEEL, Kind.Plain, [x + 365, -(f - 118), -230], [0, 0, (i / 6) * Math.PI]);
      ball(365, 118, 22, -226, PALE, Kind.Plain, [1, 1, 0.5]);
      for (const dx of [80, 160]) {
        box(dx, 0, 58, 150, -215, 44, '#3f5a62');
        ball(dx, 112, 20, -190, '#e8eef5');
        box(dx, 104, 26, 14, -172, 6, '#fbbf24', Kind.Glow);
      }
  }
}

/** A cold night outside, for the windows. */
function outside(sky: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const s = g.createLinearGradient(0, 0, 0, 256);
  s.addColorStop(0, '#07142c');
  s.addColorStop(1, `#${new THREE.Color(sky).lerp(new THREE.Color('#5d9bd0'), 0.55).getHexString()}`);
  g.fillStyle = s;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 80; i++) g.fillRect((i * 97) % 512, (i * 53) % 130, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
  g.beginPath();
  g.arc(390, 58, 19, 0, 7);
  g.fill();
  ['#35608f', '#7fa9cf', '#e4f0fb'].forEach((col, k) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, 256);
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, 128 + k * 38 - Math.abs(Math.sin(x * 0.013 * (1 + k * 0.4) + k * 2)) * (74 - k * 25) + Math.sin(x * 0.17) * 4);
    g.lineTo(512, 256);
    g.fill();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class StationView {
  readonly figures: FigureStudio;
  private readonly stage: SolidStage;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader, fragmentShader, uniforms: { time: { value: 0 }, eye: { value: new THREE.Vector3() }, sky: { value: new THREE.Color() } } });
  private fixed: THREE.Group | null = null;
  private map: StationMap | null = null;
  private wing: THREE.Object3D[] = [];
  private lock: THREE.Object3D[] = [];
  private gatedLadder: THREE.Object3D | null = null;
  private sealed: RoomPlan | null = null;
  private readonly bars = new THREE.Group();
  private readonly barMat = new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true });
  private readonly barEdge = new THREE.LineBasicMaterial({ color: '#ffd9de' });
  private spent = 0;
  private frames = 0;

  constructor(private readonly rooms: RoomPlan[], private readonly front: HTMLCanvasElement) {
    this.stage = new SolidStage(front.width, front.height);
    this.stage.canvas.setAttribute('aria-hidden', 'true');
    front.before(this.stage.canvas);
    this.figures = new FigureStudio(this.stage);
    this.scene.add(this.bars);
  }

  get ok(): boolean {
    return this.stage.ok;
  }

  private build(map: StationMap, look: StationLook, deck2: number): void {
    if (this.fixed) this.drop();
    this.map = map;
    this.mat.uniforms.sky.value.set(look.sky).lerp(new THREE.Color('#9cc4ec'), 0.5);
    const group = new THREE.Group();
    const b = new Builder();
    const view = outside(look.sky);
    const beam = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv;varying vec3 vN;void main(){vUv=uv;vN=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 vUv;varying vec3 vN;void main(){float e=pow(abs(normalize(vN).z),2.2);gl_FragColor=vec4(vec3(1.,.94,.82)*e*vUv.y*vUv.y*.13,1.);}',
    });
    for (const r of this.rooms) {
      b.room(r);
      const tone = `#${new THREE.Color(r.floor).lerp(new THREE.Color('#8397b8'), 0.3).getHexString()}`;
      const f = r.y + r.h;
      b.slab(r.x - 60, r.y - 40, r.w + 120, r.h + 80, BACK - 10, BACK, tone, Kind.Wall);
      // Dado and pipes along the back
      b.slab(r.x, f - 30, r.w, 30, BACK, BACK + 8, DARK);
      b.slab(r.x, f - 34, r.w, 4, BACK, BACK + 10, r.accent, Kind.Glow);
      for (const [y, t] of [[40, 7], [60, 4]]) b.put(new THREE.CylinderGeometry(t, t, r.w, 14), t > 5 ? STEEL : '#a0623a', Kind.Plain, [r.x + r.w / 2, -(r.y + y), BACK + 16], [0, 0, Math.PI / 2]);
      for (const s of [0.27, 0.73]) {
        b.slab(r.x + r.w * s - 62, r.y + 6, 124, 10, -130, -60, DARK);
        b.slab(r.x + r.w * s - 54, r.y + 16, 108, 4, -122, -68, '#fff4dc', Kind.Glow);
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(40, 150, r.h - 30, 28, 1, true), beam);
        cone.scale.z = 0.5;
        cone.position.set(r.x + r.w * s, -(r.y + 20 + (r.h - 30) / 2), -95);
        group.add(cone);
      }
      if (['cryo_bay', 'quarters', 'cafeteria', 'oxygen', 'storage', 'comms'].includes(r.id)) {
        const wx = r.x + (r.id === 'cryo_bay' ? 478 : r.id === 'quarters' ? 262 : r.w / 2);
        const wide = r.id === 'cryo_bay' ? 86 : r.id === 'quarters' ? 60 : 190;
        const y = r.y + (r.id === 'cryo_bay' ? 92 : 84);
        b.slab(wx - wide / 2 - 9, y - 9, wide + 18, 116, BACK, BACK + 9, DARK);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(wide, 98), new THREE.MeshBasicMaterial({ map: view }));
        pane.position.set(wx, -(y + 49), BACK + 9.6);
        group.add(pane);
        for (let i = 1; i < wide / 80; i++) b.slab(wx - wide / 2 + i * (wide / Math.ceil(wide / 80)) - 2, y, 4, 98, BACK + 9, BACK + 13, DARK);
      }
      furnish(b, r);
    }
    const near = (x: number, y: number) => {
      let best = this.rooms[0];
      let d = Infinity;
      for (const r of this.rooms) {
        const q = Math.max(r.x - x, 0, x - r.x - r.w) + Math.max(r.y - y, 0, y - r.y - r.h) * 1.4;
        if (q < d) [best, d] = [r, q];
      }
      return best;
    };
    this.wing = [];
    this.lock = [];
    const SHELL = '#55647c';
    for (const w of map.walls) {
      b.room(near(w.x + w.w / 2, w.y - 6));
      if (w.doorId) {
        // A lit energy gate standing in the doorway
        const gate = new THREE.Group();
        const open = w.doorId === 'wing_b' ? '#38bdf8' : '#34d399';
        const shut = w.doorId === 'wing_b' ? '#f59e0b' : '#f43f5e';
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(w.w > w.h ? w.w : 16, w.w > w.h ? 14 : w.h, 92), new THREE.MeshBasicMaterial({ color: shut, transparent: true, opacity: 0.62 }));
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(leaf.geometry), new THREE.LineBasicMaterial({ color: '#fff3d6' }));
        const free = new THREE.LineSegments(new THREE.EdgesGeometry(leaf.geometry), new THREE.LineBasicMaterial({ color: open }));
        const solid = new THREE.Group();
        solid.add(leaf, edge);
        gate.add(solid, free);
        gate.position.set(w.x + w.w / 2, -(w.y + w.h / 2), -30);
        gate.userData = { solid, free };
        group.add(gate);
        (w.doorId === 'wing_b' ? this.wing : this.lock).push(gate);
        continue;
      }
      const flat = w.w > w.h;
      b.slab(w.x, w.y, w.w, w.h, BACK, FRONT, flat ? '#66758c' : SHELL, flat ? Kind.Floor : Kind.Wall);
      if (flat) {
        // Lit edge and a warning stripe along the lip of each deck
        b.slab(w.x, w.y + 5, w.w, 3, FRONT, FRONT + 2, look.accent, Kind.Glow);
        b.slab(w.x, w.y + w.h - 16, w.w, 8, FRONT, FRONT + 3, DARK);
      } else if (w.h < 400) {
        b.slab(w.x - 4, w.y + w.h - 10, w.w + 8, 10, DOOR_BACK, FRONT + 4, STEEL);
        b.slab(w.x + 6, w.y + w.h, w.w - 12, 3, -60, 10, '#fff4dc', Kind.Glow);
      }
    }
    // Behind each doorway and shaft the station carries on
    for (const r of this.rooms) {
      if (r.x + r.w > 2400) continue;
      b.room(r);
      b.slab(r.x + r.w, r.y + r.h - 162, 60, 162, BACK, DOOR_BACK, SHELL, Kind.Wall);
    }
    for (const l of map.ladders) {
      for (const deck of [460, deck2]) {
        if (l.topY >= deck || l.bottomY <= deck) continue;
        b.room(near(l.x, deck - 10));
        b.slab(l.x - 56, deck, 112, 80, BACK, HOLE_BACK, '#66758c', Kind.Floor);
      }
    }
    const ladder = (to: Builder, x: number, top: number, bottom: number) => {
      to.room(near(x, top + 20));
      for (const s of [-1, 1]) to.put(new THREE.CylinderGeometry(3.4, 3.4, bottom - top, 10), PALE, Kind.Plain, [x + s * 17, -(top + bottom) / 2, -22]);
      for (let y = top + 16; y < bottom - 6; y += 24) to.put(new THREE.CylinderGeometry(2.4, 2.4, 34, 8), STEEL, Kind.Plain, [x, -y, -22], [0, 0, Math.PI / 2]);
    };
    this.gatedLadder = null;
    for (const l of map.ladders) {
      ladder(b, l.x, l.topY, l.airlockGated ? Math.min(l.bottomY, deck2) : l.bottomY);
      if (l.airlockGated && l.bottomY > deck2) {
        const rest = new Builder();
        ladder(rest, l.x, deck2, l.bottomY);
        this.gatedLadder = rest.mesh(this.mat);
        group.add(this.gatedLadder);
      }
    }
    for (const cw of map.catwalks) {
      b.room(near(cw.x + cw.w / 2, cw.y));
      b.slab(cw.x, cw.y, cw.w, 9, -110, 12, STEEL, Kind.Floor);
      b.slab(cw.x, cw.y + 1, cw.w, 3, 12, 14, look.accent, Kind.Glow);
      for (let i = 0; i <= 3; i++) b.put(new THREE.CylinderGeometry(2, 2, 36, 8), PALE, Kind.Plain, [cw.x + 6 + ((cw.w - 12) * i) / 3, -(cw.y - 18), -106]);
      b.put(new THREE.CylinderGeometry(2.4, 2.4, cw.w, 8), PALE, Kind.Plain, [cw.x + cw.w / 2, -(cw.y - 36), -106], [0, 0, Math.PI / 2]);
    }
    const body = b.mesh(this.mat);
    body.frustumCulled = false;
    group.add(body);
    this.scene.add(group);
    this.fixed = group;
  }

  /** Red barriers over every way out of the room the hero is locked in. */
  private seal(map: StationMap, room: RoomPlan | null, time: number): void {
    if (this.sealed !== room) {
      this.sealed = room;
      this.bars.clear();
      if (room) {
        const f = room.y + room.h;
        const put = (w: number, h: number, d: number, x: number, y: number, z: number) => {
          const g = new THREE.BoxGeometry(w, h, d);
          const leaf = new THREE.Mesh(g, this.barMat);
          leaf.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), this.barEdge));
          leaf.position.set(x, -y, z);
          this.bars.add(leaf);
        };
        if (room.x > 80) put(12, 160, 100, room.x - 8, f - 80, -32);
        if (room.x + room.w < 2440) put(12, 160, 100, room.x + room.w + 8, f - 80, -32);
        for (const l of map.ladders) {
          if (l.x < room.x || l.x > room.x + room.w) continue;
          if (l.topY < f && l.bottomY > f) put(112, 10, 88, l.x, f + 6, -20);
          if (l.topY < room.y) put(112, 10, 88, l.x, room.y - 6, -20);
        }
      }
    }
    this.barMat.opacity = 0.5 + Math.sin(time * 5) * 0.14;
  }

  private drop(): void {
    if (!this.fixed) return;
    this.scene.remove(this.fixed);
    this.fixed.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.MeshBasicMaterial | undefined;
      if (mat && (mat as THREE.Material) !== this.mat) {
        mat.map?.dispose();
        mat.dispose();
      }
    });
    this.fixed = null;
  }

  /** Sets the view to what the game's canvas shows right now, so the walking line lands exactly on its coordinates. */
  draw(ctx: CanvasRenderingContext2D, map: StationMap, look: StationLook, state: { deck2: number; wingOpen: boolean; lockOpen: boolean; shut: RoomPlan | null; time: number }): boolean {
    if (!this.stage.ok) return false;
    if (this.map !== map) this.build(map, look, state.deck2);
    if (this.stage.canvas.className !== this.front.className) this.stage.canvas.className = this.front.className;
    const t = ctx.getTransform();
    const at = { x: -t.e / t.a, y: -t.f / t.d, w: this.stage.width / t.a, h: this.stage.height / t.d };
    const eye = (EYE * at.w) / 1200;
    const { camera } = this;
    const near = 200;
    const k = near / eye;
    const cx = at.x + at.w / 2;
    const cy = -(at.y + at.h / 2);
    camera.projectionMatrix.makePerspective((-at.w / 2) * k, (at.w / 2) * k, (at.h / 2 - LIFT) * k, (-at.h / 2 - LIFT) * k, near, 2600);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.position.set(cx, cy + LIFT, eye);
    this.mat.uniforms.time.value = state.time;
    this.mat.uniforms.eye.value.copy(camera.position);
    for (const [gates, open] of [[this.wing, state.wingOpen], [this.lock, state.lockOpen]] as const)
      for (const g of gates) {
        g.userData.solid.visible = !open;
        g.userData.free.visible = open;
      }
    this.seal(map, state.shut, state.time);
    if (this.gatedLadder) this.gatedLadder.visible = state.lockOpen;
    this.figures.begin();
    return true;
  }

  /** Paints the rooms, then everyone placed in them. */
  finish(): void {
    this.stage.render(this.scene, this.camera);
    this.figures.finish();
  }

  /** True once this device has shown it cannot keep up. */
  tooSlow(ms: number): boolean {
    this.frames += 1;
    if (this.frames > 20) this.spent += ms;
    if (this.frames < 90) return false;
    const mean = this.spent / (this.frames - 20);
    this.frames = 20;
    this.spent = 0;
    return mean > 75;
  }

  dispose(): void {
    this.drop();
    this.stage.dispose();
  }
}

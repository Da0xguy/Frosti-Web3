import * as THREE from 'three';
import type { CharacterRig } from '../lib/characterArt';
import { drawStickmanCharacter } from '../lib/stickmanRenderer';

type Look = Parameters<typeof drawStickmanCharacter>[1];

/** The surface everything solid is painted on. It lies right under the game's own canvas. */
export class SolidStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  ok = true;
  private spent = 0;
  private frames = 0;

  constructor(readonly width: number, readonly height: number, private readonly front?: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    this.canvas.addEventListener('webglcontextlost', () => (this.ok = false));
    this.canvas.setAttribute('aria-hidden', 'true');
    front?.before(this.canvas);
  }

  /** Keeps the two surfaces the same size on the page. */
  match(): void {
    if (this.front && this.canvas.className !== this.front.className) this.canvas.className = this.front.className;
  }

  /** Starts a new picture, or paints over the one there with `over`. */
  render(scene: THREE.Scene, camera: THREE.Camera, over = false): void {
    if (over) this.renderer.clearDepth();
    else this.renderer.clear();
    this.renderer.render(scene, camera);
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
    this.ok = false;
    this.canvas.remove();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

const EYE = 1080;
const LIFT = 70;
/** Sets the view to what the game's canvas shows right now, so the walking line lands exactly on its coordinates. */
export function aim(camera: THREE.PerspectiveCamera, ctx: CanvasRenderingContext2D, stage: SolidStage, far: number): { x: number; y: number; w: number; h: number } {
  const t = ctx.getTransform();
  const at = { x: -t.e / t.a, y: -t.f / t.d, w: stage.width / t.a, h: stage.height / t.d };
  const eye = (EYE * at.w) / 1200;
  const near = 200;
  const k = near / eye;
  camera.projectionMatrix.makePerspective((-at.w / 2) * k, (at.w / 2) * k, (at.h / 2 - LIFT) * k, (-at.h / 2 - LIFT) * k, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.position.set(at.x + at.w / 2, -(at.y + at.h / 2) + LIFT, eye);
  return at;
}

let dummy: CanvasRenderingContext2D | null = null;
export interface Taken { rig: CharacterRig; at: DOMMatrix; spec: { look?: unknown; foe?: unknown } }
/** Works out how a drawn character would be standing, without drawing it. */
export function rigFor(look: Look): Taken | null {
  if (!dummy) {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    dummy = c.getContext('2d');
  }
  if (!dummy) return null;
  let out: Taken | null = null;
  dummy.setTransform(1, 0, 0, 1, 0, 0);
  dummy.save();
  drawStickmanCharacter(dummy, { ...look, figure: { draw: (c, rig, spec) => {
    out = { rig, at: c.getTransform(), spec };
    return true;
  } } });
  dummy.restore();
  return out;
}

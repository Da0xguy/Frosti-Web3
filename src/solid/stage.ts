import * as THREE from 'three';

/** The surface everything solid is painted on. It lies right under the game's own canvas. */
export class SolidStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  ok = true;

  constructor(readonly width: number, readonly height: number) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    this.canvas.addEventListener('webglcontextlost', () => (this.ok = false));
  }

  /** Starts a new picture, or paints over the one there with `over`. */
  render(scene: THREE.Scene, camera: THREE.Camera, over = false): void {
    if (over) this.renderer.clearDepth();
    else this.renderer.clear();
    this.renderer.render(scene, camera);
  }

  dispose(): void {
    this.ok = false;
    this.canvas.remove();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

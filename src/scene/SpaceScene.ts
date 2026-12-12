import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BlackHole } from '../objects/BlackHole';
import { Starfield } from './Starfield';

const MAX_PIXEL_RATIO = 1.25;
const SPACE_BACKGROUND_HEX = 0x020308;

export interface SpaceSceneOptions {
  container: HTMLElement;
  onFrame?: (nowMs: number) => void;
  onVisibilityReset?: () => void;
}

export class SpaceScene {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly blackHole: BlackHole;
  private readonly starfield: Starfield;
  private readonly onFrame?: (nowMs: number) => void;
  private readonly onVisibilityReset?: () => void;

  private animationFrameId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSeconds = 0;
  private isRunning = false;
  private isDisposed = false;

  constructor(options: SpaceSceneOptions) {
    this.container = options.container;
    this.onFrame = options.onFrame;
    this.onVisibilityReset = options.onVisibilityReset;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = width / height;
    const pixelRatio = this.getTargetPixelRatio();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SPACE_BACKGROUND_HEX);

    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 300);
    const initialDistance =
      aspect < 1 ? Math.min(30, 19.5 / Math.max(aspect, 0.65)) : 20;
    this.camera.position.set(0, initialDistance * 0.64, initialDistance * 0.77);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enableZoom = true;
    this.controls.enableRotate = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 45;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.controls.update();

    this.starfield = new Starfield(pixelRatio);
    this.scene.add(this.starfield.points);

    this.blackHole = new BlackHole();
    this.scene.add(this.blackHole.group);

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public start(): void {
    if (this.isDisposed || this.isRunning) {
      return;
    }
    this.isRunning = true;
    this.lastFrameMs = 0;
    if (!document.hidden) {
      this.animationFrameId = requestAnimationFrame(this.animate);
    }
  }

  public stop(): void {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.lastFrameMs = 0;
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;
    this.stop();

    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.controls.dispose();
    this.blackHole.dispose();
    this.starfield.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private getTargetPixelRatio(): number {
    return Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  }

  private readonly animate = (nowMs: number): void => {
    if (!this.isRunning || this.isDisposed) {
      return;
    }

    if (this.lastFrameMs === 0) {
      this.lastFrameMs = nowMs;
    }

    const dtSeconds = Math.min((nowMs - this.lastFrameMs) * 0.001, 0.1);
    this.lastFrameMs = nowMs;
    this.elapsedSeconds += dtSeconds;

    this.controls.update();
    this.blackHole.update(this.elapsedSeconds);
    this.starfield.update(this.elapsedSeconds);

    this.renderer.render(this.scene, this.camera);
    this.onFrame?.(nowMs);

    this.animationFrameId = requestAnimationFrame(this.animate);
  };

  private readonly handleResize = (): void => {
    if (this.isDisposed) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const pixelRatio = this.getTargetPixelRatio();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.starfield.setPixelRatio(pixelRatio);
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.isDisposed) {
      return;
    }
    if (document.hidden) {
      if (this.animationFrameId !== null) {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
      this.lastFrameMs = 0;
      this.onVisibilityReset?.();
    } else if (this.isRunning && this.animationFrameId === null) {
      this.lastFrameMs = 0;
      this.onVisibilityReset?.();
      this.animationFrameId = requestAnimationFrame(this.animate);
    }
  };
}

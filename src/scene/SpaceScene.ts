import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BlackHole, EVENT_HORIZON_RADIUS } from '../objects/BlackHole';
import { OrbitPredictor } from '../objects/OrbitPredictor';
import {
  computeTimeDilation,
  createInitialShipState,
  INITIAL_ORBIT_RADIUS,
  MAX_PHYSICS_SUBSTEPS,
  PHYSICS_FIXED_DT,
  stepShipPhysics,
  type ShipControlInput,
  type ShipPhysicsState,
  type TelemetryData,
} from '../physics';
import { ExplorerShip } from '../ship';
import type { CameraFocusMode } from '../ui/HudController';
import { Starfield } from './Starfield';

const MAX_PIXEL_RATIO = 1.25;
const SPACE_BACKGROUND_HEX = 0x020308;

export interface SpaceSceneOptions {
  container: HTMLElement;
  initialFocusMode?: CameraFocusMode;
  getControlInput?: () => ShipControlInput;
  onTelemetry?: (data: TelemetryData, nowMs: number) => void;
  onHorizonReset?: () => void;
  onFrame?: (nowMs: number) => void;
  onVisibilityReset?: () => void;
}

export class SpaceScene {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly bhPointLight: THREE.PointLight;
  private readonly blackHole: BlackHole;
  private readonly starfield: Starfield;
  private readonly ship: ExplorerShip;
  private readonly orbitPredictor: OrbitPredictor;

  private readonly getControlInput?: () => ShipControlInput;
  private readonly onTelemetry?: (data: TelemetryData, nowMs: number) => void;
  private readonly onHorizonReset?: () => void;
  private readonly onFrame?: (nowMs: number) => void;
  private readonly onVisibilityReset?: () => void;

  private readonly shipState: ShipPhysicsState = createInitialShipState();
  private readonly defaultInput: ShipControlInput = { turn: 0, throttle: 0 };
  private readonly desiredTarget = new THREE.Vector3();
  private readonly targetDelta = new THREE.Vector3();
  private readonly telemetry: TelemetryData = {
    speed: 0,
    distance: INITIAL_ORBIT_RADIUS,
    timeDilation: 1,
    throttle: 0,
  };

  private focusMode: CameraFocusMode;
  private physicsAccumulator = 0;
  private animationFrameId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSeconds = 0;
  private isRunning = false;
  private isDisposed = false;

  constructor(options: SpaceSceneOptions) {
    this.container = options.container;
    this.focusMode = options.initialFocusMode ?? 'ship';
    this.getControlInput = options.getControlInput;
    this.onTelemetry = options.onTelemetry;
    this.onHorizonReset = options.onHorizonReset;
    this.onFrame = options.onFrame;
    this.onVisibilityReset = options.onVisibilityReset;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = width / height;
    const pixelRatio = this.getTargetPixelRatio();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SPACE_BACKGROUND_HEX);

    // Lightweight scene lighting strictly for the explorer ship's Lambert materials
    this.hemiLight = new THREE.HemisphereLight(0xdceaff, 0x182032, 0.95);
    this.bhPointLight = new THREE.PointLight(0xffad5c, 2.8, 45, 0.45);
    this.bhPointLight.position.set(0, 0.6, 0);
    this.scene.add(this.hemiLight, this.bhPointLight);

    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 300);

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
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enableZoom = true;
    this.controls.enableRotate = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.0;
    this.controls.maxDistance = 65;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };

    if (this.focusMode === 'ship') {
      const distance = aspect < 1 ? Math.min(26, 17.5 / Math.max(aspect, 0.65)) : 16;
      this.controls.target.set(this.shipState.x, 0, this.shipState.z);
      this.camera.position.set(
        this.shipState.x,
        distance * 0.68,
        this.shipState.z + distance * 0.73
      );
    } else {
      const distance = aspect < 1 ? Math.min(30, 19.5 / Math.max(aspect, 0.65)) : 22;
      this.controls.target.set(0, 0, 0);
      this.camera.position.set(0, distance * 0.64, distance * 0.77);
    }
    this.camera.lookAt(this.controls.target);
    this.controls.update();

    this.starfield = new Starfield(pixelRatio);
    this.scene.add(this.starfield.points);

    this.blackHole = new BlackHole();
    this.scene.add(this.blackHole.group);

    this.orbitPredictor = new OrbitPredictor();
    this.orbitPredictor.update(this.shipState);
    this.scene.add(this.orbitPredictor.line);

    this.ship = new ExplorerShip();
    this.ship.update(this.shipState, 0, 0);
    this.scene.add(this.ship.group);

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public setFocusMode(mode: CameraFocusMode): void {
    this.focusMode = mode;
  }

  public start(): void {
    if (this.isDisposed || this.isRunning) {
      return;
    }
    this.isRunning = true;
    this.lastFrameMs = 0;
    this.physicsAccumulator = 0;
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
    this.physicsAccumulator = 0;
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
    this.ship.dispose();
    this.orbitPredictor.dispose();
    this.blackHole.dispose();
    this.starfield.dispose();
    this.hemiLight.dispose();
    this.bhPointLight.dispose();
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

    const controlInput = this.getControlInput
      ? this.getControlInput()
      : this.defaultInput;

    // Fixed-timestep symplectic Euler integration
    this.physicsAccumulator += dtSeconds;
    let substeps = 0;
    let horizonCrossed = false;

    while (
      this.physicsAccumulator >= PHYSICS_FIXED_DT &&
      substeps < MAX_PHYSICS_SUBSTEPS
    ) {
      this.physicsAccumulator -= PHYSICS_FIXED_DT;
      substeps += 1;
      if (stepShipPhysics(this.shipState, controlInput, PHYSICS_FIXED_DT)) {
        horizonCrossed = true;
        this.physicsAccumulator = 0;
        break;
      }
    }

    if (
      substeps === MAX_PHYSICS_SUBSTEPS &&
      this.physicsAccumulator > PHYSICS_FIXED_DT
    ) {
      this.physicsAccumulator = 0;
    }

    if (horizonCrossed) {
      this.onHorizonReset?.();
    }

    this.ship.update(this.shipState, controlInput.throttle, this.elapsedSeconds);
    this.orbitPredictor.update(this.shipState);

    // Smooth camera target follow preserving user orbit rotation and pinch-zoom
    if (this.focusMode === 'ship') {
      this.desiredTarget.set(this.shipState.x, 0, this.shipState.z);
    } else {
      this.desiredTarget.set(0, 0, 0);
    }
    const followAlpha = 1 - Math.exp(-6.0 * dtSeconds);
    this.targetDelta
      .subVectors(this.desiredTarget, this.controls.target)
      .multiplyScalar(followAlpha);
    this.controls.target.add(this.targetDelta);
    this.camera.position.add(this.targetDelta);
    this.controls.update();

    this.blackHole.update(this.elapsedSeconds);
    this.starfield.update(this.elapsedSeconds);

    this.renderer.render(this.scene, this.camera);

    const distance = Math.sqrt(
      this.shipState.x * this.shipState.x + this.shipState.z * this.shipState.z
    );
    const speed = Math.sqrt(
      this.shipState.vx * this.shipState.vx + this.shipState.vz * this.shipState.vz
    );
    this.telemetry.speed = speed;
    this.telemetry.distance = distance;
    this.telemetry.timeDilation = computeTimeDilation(distance, EVENT_HORIZON_RADIUS);
    this.telemetry.throttle = controlInput.throttle;
    this.onTelemetry?.(this.telemetry, nowMs);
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
      this.physicsAccumulator = 0;
      this.onVisibilityReset?.();
    } else if (this.isRunning && this.animationFrameId === null) {
      this.lastFrameMs = 0;
      this.physicsAccumulator = 0;
      this.onVisibilityReset?.();
      this.animationFrameId = requestAnimationFrame(this.animate);
    }
  };
}

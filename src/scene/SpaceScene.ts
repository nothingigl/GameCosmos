import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SignalDefinition } from '../data/signals';
import type { ProgressStore } from '../game/ProgressStore';
import { AsteroidBelt } from '../objects/AsteroidBelt';
import { BlackHole, EVENT_HORIZON_RADIUS } from '../objects/BlackHole';
import { Planet } from '../objects/Planet';
import { SignalManager, type ScanHudState } from '../objects/SignalManager';
import {
  computeTimeDilation,
  createInitialShipState,
  INITIAL_SHIP_RADIUS,
  MAX_PHYSICS_SUBSTEPS,
  PHYSICS_FIXED_DT,
  stepShipPhysics,
  type ShipControlInput,
  type ShipPhysicsState,
  type TelemetryData,
} from '../physics';
import { ExplorerShip } from '../ship';
import type {
  CameraFocusMode,
  NavMarkerState,
  RawFlightInput,
} from '../ui/HudController';
import { NebulaSkybox } from './NebulaSkybox';
import { SpaceDust } from './SpaceDust';
import { Starfield } from './Starfield';

const MAX_PIXEL_RATIO = 1.25;
const SPACE_BACKGROUND_HEX = 0x020308;

export interface SpaceSceneOptions {
  container: HTMLElement;
  progressStore: ProgressStore;
  initialFocusMode?: CameraFocusMode;
  getRawInput?: () => RawFlightInput;
  onTelemetry?: (data: TelemetryData, nowMs: number) => void;
  onScanHud?: (state: ScanHudState) => void;
  onNavMarker?: (state: NavMarkerState) => void;
  onSignalScanned?: (signal: SignalDefinition) => void;
  onHorizonReset?: () => void;
  onFrame?: (nowMs: number) => void;
  onVisibilityReset?: () => void;
}

export class SpaceScene {
  private readonly container: HTMLElement;
  private readonly progressStore: ProgressStore;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly bhPointLight: THREE.PointLight;

  private readonly nebulaSkybox: NebulaSkybox;
  private readonly starfield: Starfield;
  private readonly spaceDust: SpaceDust;
  private readonly blackHole: BlackHole;
  private readonly oceanPlanet: Planet;
  private readonly icePlanet: Planet;
  private readonly asteroidBelt: AsteroidBelt;
  private readonly signalManager: SignalManager;
  private readonly ship: ExplorerShip;

  private readonly getRawInput?: () => RawFlightInput;
  private readonly onTelemetry?: (data: TelemetryData, nowMs: number) => void;
  private readonly onScanHud?: (state: ScanHudState) => void;
  private readonly onNavMarker?: (state: NavMarkerState) => void;
  private readonly onSignalScanned?: (signal: SignalDefinition) => void;
  private readonly onHorizonReset?: () => void;
  private readonly onFrame?: (nowMs: number) => void;
  private readonly onVisibilityReset?: () => void;

  private readonly shipState: ShipPhysicsState = createInitialShipState();
  private readonly defaultRawInput: RawFlightInput = {
    joyX: 0,
    joyY: 0,
    boost: false,
    scan: false,
  };
  private readonly controlInput: ShipControlInput = {
    moveX: 0,
    moveZ: 0,
    boost: false,
  };
  private readonly desiredTarget = new THREE.Vector3();
  private readonly targetDelta = new THREE.Vector3();
  private readonly lastShakeOffset = new THREE.Vector3();
  private readonly navProj = new THREE.Vector3();
  private readonly navMarker: NavMarkerState = {
    visible: false,
    x: 0,
    y: 0,
    angleRad: 0,
    distance: 0,
  };
  private readonly telemetry: TelemetryData = {
    speed: 0,
    distance: INITIAL_SHIP_RADIUS,
    timeDilation: 1,
    boosting: false,
  };

  private viewportWidth: number;
  private viewportHeight: number;
  private focusMode: CameraFocusMode;
  private physicsAccumulator = 0;
  private animationFrameId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSeconds = 0;
  private isPaused = false;
  private isRunning = false;
  private isDisposed = false;

  constructor(options: SpaceSceneOptions) {
    this.container = options.container;
    this.progressStore = options.progressStore;
    this.focusMode = options.initialFocusMode ?? 'ship';
    this.getRawInput = options.getRawInput;
    this.onTelemetry = options.onTelemetry;
    this.onScanHud = options.onScanHud;
    this.onNavMarker = options.onNavMarker;
    this.onSignalScanned = options.onSignalScanned;
    this.onHorizonReset = options.onHorizonReset;
    this.onFrame = options.onFrame;
    this.onVisibilityReset = options.onVisibilityReset;

    this.viewportWidth = Math.max(1, this.container.clientWidth || window.innerWidth);
    this.viewportHeight = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = this.viewportWidth / this.viewportHeight;
    const pixelRatio = this.getTargetPixelRatio();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SPACE_BACKGROUND_HEX);

    // Lightweight scene lighting for the ship and asteroid belt
    this.hemiLight = new THREE.HemisphereLight(0xdceaff, 0x182032, 0.95);
    this.bhPointLight = new THREE.PointLight(0xffad5c, 3.6, 140, 0.35);
    this.bhPointLight.position.set(0, 1.0, 0);
    this.scene.add(this.hemiLight, this.bhPointLight);

    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.2, 1000);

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
    this.renderer.setSize(this.viewportWidth, this.viewportHeight, false);
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enableZoom = true;
    this.controls.enableRotate = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 8.0;
    this.controls.maxDistance = 120.0;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };

    if (this.focusMode === 'ship') {
      const distance = aspect < 1 ? Math.min(34, 23 / Math.max(aspect, 0.65)) : 26;
      this.controls.target.set(this.shipState.x, 0, this.shipState.z);
      this.camera.position.set(
        this.shipState.x,
        distance * 0.62,
        this.shipState.z + distance * 0.78
      );
    } else {
      const distance = aspect < 1 ? Math.min(68, 44 / Math.max(aspect, 0.65)) : 48;
      this.controls.target.set(0, 0, 0);
      this.camera.position.set(0, distance * 0.56, distance * 0.83);
    }
    this.camera.lookAt(this.controls.target);
    this.controls.update();

    this.nebulaSkybox = new NebulaSkybox();
    this.nebulaSkybox.syncToCamera(this.camera.position);
    this.scene.add(this.nebulaSkybox.mesh);

    this.starfield = new Starfield(pixelRatio);
    this.scene.add(this.starfield.points);

    this.spaceDust = new SpaceDust(pixelRatio);
    this.spaceDust.update(this.shipState.x, this.shipState.z, 0);
    this.scene.add(this.spaceDust.points);

    this.blackHole = new BlackHole(pixelRatio);
    this.blackHole.update(0, 0, this.camera);
    this.scene.add(this.blackHole.group);

    this.oceanPlanet = new Planet({
      name: 'ocean-planet',
      variant: 'ocean',
      radius: 2.6,
      orbitRadius: 34.0,
      initialAngle: 1.02,
      orbitSpeed: 0.026,
      spinSpeed: 0.14,
      atmosphereColor: [0.24, 0.84, 0.94],
    });
    this.scene.add(this.oceanPlanet.group);

    this.icePlanet = new Planet({
      name: 'ice-planet',
      variant: 'ice',
      radius: 3.5,
      orbitRadius: 64.0,
      initialAngle: 2.18,
      orbitSpeed: 0.013,
      spinSpeed: 0.09,
      atmosphereColor: [0.42, 0.8, 1.0],
    });
    this.scene.add(this.icePlanet.group);

    this.asteroidBelt = new AsteroidBelt();
    this.scene.add(this.asteroidBelt.mesh);

    this.signalManager = new SignalManager();
    this.syncProgressVisuals();
    this.scene.add(this.signalManager.group, this.signalManager.beamLine);

    this.ship = new ExplorerShip(this.shipState);
    this.ship.update(this.shipState, 0, 0);
    this.scene.add(this.ship.trailMesh, this.ship.group);

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public setFocusMode(mode: CameraFocusMode): void {
    this.focusMode = mode;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!paused) {
      this.physicsAccumulator = 0;
    }
  }

  public syncProgressVisuals(): void {
    this.signalManager.syncScannedState(
      (id) => this.progressStore.isScanned(id),
      this.progressStore.multipliers.scanner
    );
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
    this.clearCameraShake();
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
    this.signalManager.dispose();
    this.asteroidBelt.dispose();
    this.oceanPlanet.dispose();
    this.icePlanet.dispose();
    this.blackHole.dispose();
    this.spaceDust.dispose();
    this.starfield.dispose();
    this.nebulaSkybox.dispose();
    this.hemiLight.dispose();
    this.bhPointLight.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private clearCameraShake(): void {
    if (
      this.lastShakeOffset.x !== 0 ||
      this.lastShakeOffset.y !== 0 ||
      this.lastShakeOffset.z !== 0
    ) {
      this.camera.position.sub(this.lastShakeOffset);
      this.lastShakeOffset.set(0, 0, 0);
    }
  }

  private getTargetPixelRatio(): number {
    return Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  }

  private readonly handleSignalComplete = (signal: SignalDefinition): void => {
    this.onSignalScanned?.(signal);
  };

  private readonly animate = (nowMs: number): void => {
    if (!this.isRunning || this.isDisposed) {
      return;
    }

    if (this.lastFrameMs === 0) {
      this.lastFrameMs = nowMs;
    }

    const dtSeconds = Math.min((nowMs - this.lastFrameMs) * 0.001, 0.1);
    this.lastFrameMs = nowMs;

    // Remove previous frame shake offset before reading view basis or updating OrbitControls
    this.clearCameraShake();

    const raw = this.getRawInput ? this.getRawInput() : this.defaultRawInput;

    if (!this.isPaused) {
      this.elapsedSeconds += dtSeconds;

      // Project screen-space joystick (joyX, joyY) onto camera-relative world XZ plane
      let fx = this.controls.target.x - this.camera.position.x;
      let fz = this.controls.target.z - this.camera.position.z;
      const fLen = Math.sqrt(fx * fx + fz * fz);
      if (fLen > 0.0001) {
        fx /= fLen;
        fz /= fLen;
      } else {
        fx = 0;
        fz = -1;
      }
      const rx = -fz;
      const rz = fx;
      this.controlInput.moveX = rx * raw.joyX + fx * raw.joyY;
      this.controlInput.moveZ = rz * raw.joyX + fz * raw.joyY;
      this.controlInput.boost = raw.boost;

      // Fixed-timestep semi-arcade physics integration
      this.physicsAccumulator += dtSeconds;
      let substeps = 0;
      let horizonCrossed = false;

      while (
        this.physicsAccumulator >= PHYSICS_FIXED_DT &&
        substeps < MAX_PHYSICS_SUBSTEPS
      ) {
        this.physicsAccumulator -= PHYSICS_FIXED_DT;
        substeps += 1;
        if (
          stepShipPhysics(
            this.shipState,
            this.controlInput,
            PHYSICS_FIXED_DT,
            this.progressStore.multipliers
          )
        ) {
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
        this.ship.resetTrail(this.shipState);
        this.signalManager.resetScanProgress();
        this.onHorizonReset?.();
      }

      this.ship.update(this.shipState, dtSeconds, this.elapsedSeconds);
      this.signalManager.update(
        this.shipState.x,
        this.shipState.z,
        raw.scan,
        dtSeconds,
        this.elapsedSeconds,
        this.progressStore.multipliers.scanner,
        this.handleSignalComplete
      );
    }

    const distance = Math.sqrt(
      this.shipState.x * this.shipState.x + this.shipState.z * this.shipState.z
    );
    const speed = Math.sqrt(
      this.shipState.vx * this.shipState.vx + this.shipState.vz * this.shipState.vz
    );

    if (!this.isPaused) {
      this.spaceDust.update(this.shipState.x, this.shipState.z, speed);
      this.starfield.update(this.elapsedSeconds);
      this.oceanPlanet.update(this.elapsedSeconds);
      this.icePlanet.update(this.elapsedSeconds);
      this.asteroidBelt.update(this.elapsedSeconds);
    }

    // Smooth camera target follow preserving user orbit rotation and pinch-zoom
    if (this.focusMode === 'ship') {
      this.desiredTarget.set(this.shipState.x, 0, this.shipState.z);
    } else {
      this.desiredTarget.set(0, 0, 0);
    }
    const followAlpha = 1 - Math.exp(-6.5 * dtSeconds);
    this.targetDelta
      .subVectors(this.desiredTarget, this.controls.target)
      .multiplyScalar(followAlpha);
    this.controls.target.add(this.targetDelta);
    this.camera.position.add(this.targetDelta);
    this.controls.update();

    if (!this.isPaused) {
      // Update black hole billboard and spiral stream after camera orientation updates
      this.blackHole.update(this.elapsedSeconds, dtSeconds, this.camera);

      // Non-drifting camera shake on BOOST and near the Event Horizon
      const horizonProx =
        distance < 14.0 ? Math.min(1, (14.0 - distance) / (14.0 - 4.6)) : 0;
      const shakeAmp =
        this.shipState.boostAmount * 0.16 + horizonProx * horizonProx * 0.3;
      if (shakeAmp > 0.001) {
        const sx =
          Math.sin(this.elapsedSeconds * 47.0) * 0.65 +
          Math.sin(this.elapsedSeconds * 73.0) * 0.35;
        const sy =
          Math.cos(this.elapsedSeconds * 53.0) * 0.65 +
          Math.sin(this.elapsedSeconds * 81.0) * 0.35;
        const sz =
          Math.sin(this.elapsedSeconds * 43.0 + 1.1) * 0.65 +
          Math.cos(this.elapsedSeconds * 67.0) * 0.35;
        this.lastShakeOffset.set(sx * shakeAmp, sy * shakeAmp, sz * shakeAmp);
        this.camera.position.add(this.lastShakeOffset);
      }
    }

    this.nebulaSkybox.syncToCamera(this.camera.position);
    this.renderer.render(this.scene, this.camera);

    // Project nearest unscanned signal to screen-edge navigation marker (zero allocations)
    const scanHud = this.signalManager.hudState;
    if (!scanHud.hasNearestTarget || this.isPaused) {
      this.navMarker.visible = false;
    } else {
      this.navProj.set(scanHud.nearestTargetX, 0.35, scanHud.nearestTargetZ);
      this.navProj.project(this.camera);

      const halfW = this.viewportWidth * 0.5;
      const halfH = this.viewportHeight * 0.5;
      let sx = this.navProj.x * halfW + halfW;
      let sy = -this.navProj.y * halfH + halfH;

      if (this.navProj.z > 1.0) {
        sx = this.viewportWidth - sx;
        sy = this.viewportHeight - sy;
      }

      const padX = 34;
      const padTop = 86;
      const padBottom = 136;

      const insideX = sx >= padX && sx <= this.viewportWidth - padX;
      const insideY = sy >= padTop && sy <= this.viewportHeight - padBottom;

      if (this.navProj.z <= 1.0 && insideX && insideY) {
        this.navMarker.visible = false;
      } else {
        const dx = sx - halfW;
        const dy = sy - halfH;
        const angleRad = Math.atan2(dy, dx);
        const cosA = Math.cos(angleRad);
        const sinA = Math.sin(angleRad);

        const maxHalfX = Math.max(20, halfW - padX);
        const topDist = Math.max(20, halfH - padTop);
        const botDist = Math.max(20, halfH - padBottom);

        let t = Infinity;
        if (Math.abs(cosA) > 0.0001) {
          t = Math.min(t, maxHalfX / Math.abs(cosA));
        }
        if (sinA < -0.0001) {
          t = Math.min(t, topDist / -sinA);
        } else if (sinA > 0.0001) {
          t = Math.min(t, botDist / sinA);
        }

        this.navMarker.visible = true;
        this.navMarker.x = halfW + cosA * t;
        this.navMarker.y = halfH + sinA * t;
        this.navMarker.angleRad = angleRad;
        this.navMarker.distance = scanHud.nearestDistance;
      }
    }

    this.onNavMarker?.(this.navMarker);
    this.onScanHud?.(scanHud);

    this.telemetry.speed = speed;
    this.telemetry.distance = distance;
    this.telemetry.timeDilation = computeTimeDilation(distance, EVENT_HORIZON_RADIUS);
    this.telemetry.boosting = this.controlInput.boost;
    this.onTelemetry?.(this.telemetry, nowMs);
    this.onFrame?.(nowMs);

    this.animationFrameId = requestAnimationFrame(this.animate);
  };

  private readonly handleResize = (): void => {
    if (this.isDisposed) {
      return;
    }
    this.viewportWidth = Math.max(1, this.container.clientWidth || window.innerWidth);
    this.viewportHeight = Math.max(1, this.container.clientHeight || window.innerHeight);
    const pixelRatio = this.getTargetPixelRatio();

    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.viewportWidth, this.viewportHeight, false);
    this.starfield.setPixelRatio(pixelRatio);
    this.spaceDust.setPixelRatio(pixelRatio);
    this.blackHole.setPixelRatio(pixelRatio);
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
      this.clearCameraShake();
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

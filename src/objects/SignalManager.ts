import * as THREE from 'three';
import { SIGNALS, type SignalDefinition } from '../data/signals';

const COLOR_SAFE_CYAN = 0x3ef0ff;
const COLOR_EXTREME_AMBER = 0xffb340;
const COLOR_SCANNED_GREEN = 0x2d9d6c;

export interface ScanHudState {
  inRange: boolean;
  isScanning: boolean;
  progress: number;
  activeSignalName: string;
  activeSignalId: string;
  hasNearestTarget: boolean;
  nearestTargetX: number;
  nearestTargetZ: number;
  nearestDistance: number;
  nearestLabel: string;
}

interface SignalEntry {
  readonly signal: SignalDefinition;
  readonly beaconMesh: THREE.Mesh;
  readonly beaconMaterial: THREE.MeshBasicMaterial;
  readonly ringMesh: THREE.Mesh;
  readonly ringMaterial: THREE.MeshBasicMaterial;
  scanned: boolean;
}

export class SignalManager {
  public readonly group: THREE.Group;
  public readonly beamLine: THREE.Line;
  public readonly hudState: ScanHudState = {
    inRange: false,
    isScanning: false,
    progress: 0,
    activeSignalName: '',
    activeSignalId: '',
    hasNearestTarget: false,
    nearestTargetX: 0,
    nearestTargetZ: 0,
    nearestDistance: 0,
    nearestLabel: '',
  };

  private readonly beaconGeometry: THREE.OctahedronGeometry;
  private readonly ringGeometry: THREE.RingGeometry;
  private readonly entries: SignalEntry[] = [];

  private readonly beamPositions = new Float32Array(6);
  private readonly beamPosAttr: THREE.BufferAttribute;
  private readonly beamGeometry: THREE.BufferGeometry;
  private readonly beamMaterial: THREE.LineBasicMaterial;

  private activeSignalId: string | null = null;
  private scanProgress = 0;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'signal-anomalies';

    this.beaconGeometry = new THREE.OctahedronGeometry(0.58, 0);
    this.ringGeometry = new THREE.RingGeometry(0.92, 1.0, 44, 1);
    this.ringGeometry.rotateX(-Math.PI * 0.5);

    for (let i = 0; i < SIGNALS.length; i += 1) {
      const sig = SIGNALS[i];
      const baseColor =
        sig.risk === 'extreme' ? COLOR_EXTREME_AMBER : COLOR_SAFE_CYAN;

      const beaconMaterial = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.92,
      });
      const beaconMesh = new THREE.Mesh(this.beaconGeometry, beaconMaterial);
      beaconMesh.name = `signal-beacon-${sig.id}`;
      beaconMesh.position.set(sig.x, 0.65, sig.z);

      const ringMaterial = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(this.ringGeometry, ringMaterial);
      ringMesh.name = `signal-ring-${sig.id}`;
      ringMesh.position.set(sig.x, 0.05, sig.z);
      ringMesh.scale.set(sig.scanRadius, 1, sig.scanRadius);
      ringMesh.renderOrder = 3;

      this.group.add(beaconMesh, ringMesh);
      this.entries.push({
        signal: sig,
        beaconMesh,
        beaconMaterial,
        ringMesh,
        ringMaterial,
        scanned: false,
      });
    }

    // Pre-allocated scanning beam from ship to active beacon
    this.beamGeometry = new THREE.BufferGeometry();
    this.beamPosAttr = new THREE.BufferAttribute(this.beamPositions, 3);
    this.beamPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.beamGeometry.setAttribute('position', this.beamPosAttr);

    this.beamMaterial = new THREE.LineBasicMaterial({
      color: 0x62f4ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.beamLine = new THREE.Line(this.beamGeometry, this.beamMaterial);
    this.beamLine.name = 'scan-beam';
    this.beamLine.frustumCulled = false;
    this.beamLine.visible = false;
    this.beamLine.renderOrder = 5;
  }

  public syncScannedState(
    isScannedFn: (id: string) => boolean,
    scannerMultiplier: number
  ): void {
    for (let i = 0; i < this.entries.length; i += 1) {
      const entry = this.entries[i];
      entry.scanned = isScannedFn(entry.signal.id);
      this.applyEntryVisualState(entry, scannerMultiplier);
    }

    if (this.activeSignalId !== null && isScannedFn(this.activeSignalId)) {
      this.resetScanProgress();
    }
  }

  public resetScanProgress(): void {
    this.activeSignalId = null;
    this.scanProgress = 0;
    this.beamLine.visible = false;
    this.hudState.inRange = false;
    this.hudState.isScanning = false;
    this.hudState.progress = 0;
    this.hudState.activeSignalName = '';
    this.hudState.activeSignalId = '';
  }

  public update(
    shipX: number,
    shipZ: number,
    isScanHeld: boolean,
    dt: number,
    elapsedTime: number,
    scannerMultiplier: number,
    onComplete: (signal: SignalDefinition) => void
  ): void {
    let nearestEntry: SignalEntry | null = null;
    let nearestDistSq = Infinity;
    let inRangeEntry: SignalEntry | null = null;
    let inRangeDistSq = Infinity;

    for (let i = 0; i < this.entries.length; i += 1) {
      const entry = this.entries[i];
      const sig = entry.signal;

      // Gentle idle beacon rotation and pulse
      entry.beaconMesh.rotation.y = elapsedTime * 1.4 + i;
      entry.beaconMesh.position.y = 0.65 + Math.sin(elapsedTime * 2.2 + i) * 0.14;

      if (!entry.scanned) {
        entry.ringMaterial.opacity = 0.48 + 0.2 * Math.sin(elapsedTime * 3.1 + i);

        const dx = sig.x - shipX;
        const dz = sig.z - shipZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < nearestDistSq) {
          nearestDistSq = distSq;
          nearestEntry = entry;
        }

        const effectiveRadius = sig.scanRadius * scannerMultiplier;
        if (distSq <= effectiveRadius * effectiveRadius && distSq < inRangeDistSq) {
          inRangeDistSq = distSq;
          inRangeEntry = entry;
        }
      }
    }

    if (nearestEntry !== null) {
      this.hudState.hasNearestTarget = true;
      this.hudState.nearestTargetX = nearestEntry.signal.x;
      this.hudState.nearestTargetZ = nearestEntry.signal.z;
      this.hudState.nearestDistance = Math.sqrt(nearestDistSq);
      this.hudState.nearestLabel = nearestEntry.signal.name;
    } else {
      this.hudState.hasNearestTarget = false;
      this.hudState.nearestDistance = 0;
      this.hudState.nearestLabel = '';
    }

    if (inRangeEntry !== null) {
      const sig = inRangeEntry.signal;
      if (this.activeSignalId !== sig.id) {
        this.activeSignalId = sig.id;
        this.scanProgress = 0;
      }

      this.hudState.inRange = true;
      this.hudState.activeSignalName = sig.name;
      this.hudState.activeSignalId = sig.id;

      if (isScanHeld) {
        const effectiveScanTime = sig.scanTime / Math.max(scannerMultiplier, 0.5);
        this.scanProgress = Math.min(1, this.scanProgress + dt / effectiveScanTime);
        this.hudState.isScanning = true;

        inRangeEntry.ringMaterial.opacity = 0.72 + 0.22 * Math.sin(elapsedTime * 14.0);

        this.beamPositions[0] = shipX;
        this.beamPositions[1] = 0.12;
        this.beamPositions[2] = shipZ;
        this.beamPositions[3] = sig.x;
        this.beamPositions[4] = inRangeEntry.beaconMesh.position.y;
        this.beamPositions[5] = sig.z;
        this.beamPosAttr.needsUpdate = true;
        this.beamLine.visible = true;

        if (this.scanProgress >= 1) {
          inRangeEntry.scanned = true;
          this.applyEntryVisualState(inRangeEntry, scannerMultiplier);
          this.resetScanProgress();
          onComplete(sig);
          return;
        }
      } else {
        this.scanProgress = Math.max(0, this.scanProgress - dt * 0.45);
        this.hudState.isScanning = false;
        this.beamLine.visible = false;
      }
    } else {
      this.hudState.inRange = false;
      this.hudState.isScanning = false;
      this.hudState.activeSignalName = '';
      this.hudState.activeSignalId = '';
      this.scanProgress = Math.max(0, this.scanProgress - dt * 0.45);
      if (this.scanProgress === 0) {
        this.activeSignalId = null;
      }
      this.beamLine.visible = false;
    }

    this.hudState.progress = this.scanProgress;
  }

  public dispose(): void {
    this.beaconGeometry.dispose();
    this.ringGeometry.dispose();
    for (let i = 0; i < this.entries.length; i += 1) {
      this.entries[i].beaconMaterial.dispose();
      this.entries[i].ringMaterial.dispose();
    }
    this.beamGeometry.dispose();
    this.beamMaterial.dispose();
  }

  private applyEntryVisualState(
    entry: SignalEntry,
    scannerMultiplier: number
  ): void {
    const r = entry.signal.scanRadius * scannerMultiplier;
    entry.ringMesh.scale.set(r, 1, r);

    if (entry.scanned) {
      entry.beaconMaterial.color.setHex(COLOR_SCANNED_GREEN);
      entry.beaconMaterial.opacity = 0.55;
      entry.ringMaterial.color.setHex(COLOR_SCANNED_GREEN);
      entry.ringMaterial.opacity = 0.24;
    } else {
      const hex =
        entry.signal.risk === 'extreme' ? COLOR_EXTREME_AMBER : COLOR_SAFE_CYAN;
      entry.beaconMaterial.color.setHex(hex);
      entry.beaconMaterial.opacity = 0.92;
      entry.ringMaterial.color.setHex(hex);
      entry.ringMaterial.opacity = 0.55;
    }
  }
}

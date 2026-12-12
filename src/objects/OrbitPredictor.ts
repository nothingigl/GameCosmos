import * as THREE from 'three';
import {
  predictTrajectory,
  TRAJECTORY_STEPS,
  type ShipPhysicsState,
} from '../physics';

const MAX_VERTICES = TRAJECTORY_STEPS + 1;

export class OrbitPredictor {
  public readonly line: THREE.Line;

  private readonly positions: Float32Array;
  private readonly positionAttr: THREE.BufferAttribute;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.LineBasicMaterial;

  constructor() {
    this.positions = new Float32Array(MAX_VERTICES * 3);
    const colors = new Float32Array(MAX_VERTICES * 3);

    for (let i = 0; i < MAX_VERTICES; i += 1) {
      const t = i / TRAJECTORY_STEPS;
      const fade = Math.pow(Math.max(1 - t, 0), 1.7);
      const idx = i * 3;
      colors[idx] = 0.45 * fade;
      colors[idx + 1] = 0.86 * fade;
      colors[idx + 2] = 1.0 * fade;
    }

    this.geometry = new THREE.BufferGeometry();
    this.positionAttr = new THREE.BufferAttribute(this.positions, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positionAttr);
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.line = new THREE.Line(this.geometry, this.material);
    this.line.name = 'orbit-predictor';
    this.line.frustumCulled = false;
    this.line.renderOrder = 4;
  }

  public update(state: ShipPhysicsState): void {
    const vertexCount = predictTrajectory(state, this.positions);
    this.geometry.setDrawRange(0, vertexCount);
    this.positionAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

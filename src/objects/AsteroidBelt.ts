import * as THREE from 'three';

const ASTEROID_COUNT = 400;
const INNER_BELT_RADIUS = 43.0;
const OUTER_BELT_RADIUS = 54.0;
const VERTICAL_SCATTER = 2.4;

export class AsteroidBelt {
  public readonly mesh: THREE.InstancedMesh;

  private readonly geometry: THREE.DodecahedronGeometry;
  private readonly material: THREE.MeshLambertMaterial;

  constructor() {
    this.geometry = new THREE.DodecahedronGeometry(1, 0);
    this.material = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, ASTEROID_COUNT);
    this.mesh.name = 'asteroid-belt';
    this.mesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < ASTEROID_COUNT; i += 1) {
      const radius =
        INNER_BELT_RADIUS + Math.random() * (OUTER_BELT_RADIUS - INNER_BELT_RADIUS);
      const angle = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * VERTICAL_SCATTER * 2;

      dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      dummy.rotation.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2
      );

      const baseScale = 0.22 + Math.pow(Math.random(), 1.8) * 0.5;
      dummy.scale.set(
        baseScale * (0.75 + Math.random() * 0.55),
        baseScale * (0.65 + Math.random() * 0.55),
        baseScale * (0.75 + Math.random() * 0.55)
      );
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);

      // Subtle mix of cool slate and warm iron-silicate tints
      const warmth = Math.random();
      const lum = 0.34 + Math.random() * 0.32;
      color.setRGB(
        lum * (0.92 + warmth * 0.18),
        lum * (0.90 + warmth * 0.06),
        lum * (1.02 - warmth * 0.14)
      );
      this.mesh.setColorAt(i, color);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public update(elapsedTime: number): void {
    this.mesh.rotation.y = elapsedTime * 0.016;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

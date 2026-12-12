import * as THREE from 'three';
import type { ShipPhysicsState } from './physics';

export class ExplorerShip {
  public readonly group: THREE.Group;

  private readonly engineGroup: THREE.Group;
  private readonly outerPlumeMaterial: THREE.MeshBasicMaterial;
  private readonly innerPlumeMaterial: THREE.MeshBasicMaterial;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'explorer-ship';

    // Nose cone pointing along +Z
    const noseGeo = new THREE.ConeGeometry(0.15, 0.42, 10);
    noseGeo.rotateX(Math.PI * 0.5);
    const noseMat = new THREE.MeshLambertMaterial({
      color: 0xeef4ff,
      emissive: 0x22324a,
    });
    const noseMesh = new THREE.Mesh(noseGeo, noseMat);
    noseMesh.position.set(0, 0, 0.34);

    // Cylindrical main fuselage
    const hullGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.46, 10);
    hullGeo.rotateX(Math.PI * 0.5);
    const hullMat = new THREE.MeshLambertMaterial({
      color: 0x9cb3cc,
      emissive: 0x162132,
    });
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.position.set(0, 0, -0.09);

    // Stabilizer fins for clear 2.5D top-down heading readability
    const finGeo = new THREE.BoxGeometry(0.56, 0.03, 0.16);
    const finMat = new THREE.MeshLambertMaterial({
      color: 0x5584b8,
      emissive: 0x102038,
    });
    const finMesh = new THREE.Mesh(finGeo, finMat);
    finMesh.position.set(0, 0, -0.16);

    // Engine nozzle
    const nozzleGeo = new THREE.CylinderGeometry(0.1, 0.13, 0.1, 10);
    nozzleGeo.rotateX(Math.PI * 0.5);
    const nozzleMat = new THREE.MeshLambertMaterial({
      color: 0x3b4859,
      emissive: 0x0a1018,
    });
    const nozzleMesh = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzleMesh.position.set(0, 0, -0.35);

    // Engine thrust glow cones (base at Z=0, tip pointing toward -Z)
    this.engineGroup = new THREE.Group();
    this.engineGroup.position.set(0, 0, -0.38);
    this.engineGroup.visible = false;

    const outerPlumeGeo = new THREE.ConeGeometry(0.11, 0.58, 10);
    outerPlumeGeo.rotateX(-Math.PI * 0.5);
    outerPlumeGeo.translate(0, 0, -0.29);
    this.outerPlumeMaterial = new THREE.MeshBasicMaterial({
      color: 0x4dd6ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerPlumeMesh = new THREE.Mesh(outerPlumeGeo, this.outerPlumeMaterial);

    const innerPlumeGeo = new THREE.ConeGeometry(0.055, 0.36, 8);
    innerPlumeGeo.rotateX(-Math.PI * 0.5);
    innerPlumeGeo.translate(0, 0, -0.18);
    this.innerPlumeMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerPlumeMesh = new THREE.Mesh(innerPlumeGeo, this.innerPlumeMaterial);

    this.engineGroup.add(outerPlumeMesh, innerPlumeMesh);
    this.group.add(noseMesh, hullMesh, finMesh, nozzleMesh, this.engineGroup);

    this.disposables.push(
      noseGeo,
      noseMat,
      hullGeo,
      hullMat,
      finGeo,
      finMat,
      nozzleGeo,
      nozzleMat,
      outerPlumeGeo,
      this.outerPlumeMaterial,
      innerPlumeGeo,
      this.innerPlumeMaterial
    );
  }

  public update(state: ShipPhysicsState, throttle: number, elapsedTime: number): void {
    this.group.position.set(state.x, 0, state.z);
    this.group.rotation.y = state.heading;

    if (throttle > 0.005) {
      this.engineGroup.visible = true;
      const flicker = Math.sin(elapsedTime * 52.0);
      const lengthScale = 0.35 + throttle * 1.15 + 0.08 * flicker;
      const widthScale = 0.72 + throttle * 0.35 + 0.04 * flicker;
      this.engineGroup.scale.set(widthScale, widthScale, lengthScale);
      this.outerPlumeMaterial.opacity = 0.2 + 0.65 * throttle;
      this.innerPlumeMaterial.opacity = 0.25 + 0.75 * throttle;
    } else if (this.engineGroup.visible) {
      this.engineGroup.visible = false;
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
  }
}

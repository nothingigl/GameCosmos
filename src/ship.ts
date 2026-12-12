import * as THREE from 'three';
import type { ShipPhysicsState } from './physics';

const TRAIL_SEGMENTS = 18;
const TRAIL_STEP_SECONDS = 1 / 60;

export class ExplorerShip {
  public readonly group: THREE.Group;
  public readonly trailMesh: THREE.Mesh;

  private readonly modelPivot: THREE.Group;
  private readonly leftEngineGroup: THREE.Group;
  private readonly rightEngineGroup: THREE.Group;
  private readonly outerPlumeMaterial: THREE.MeshBasicMaterial;
  private readonly innerPlumeMaterial: THREE.MeshBasicMaterial;

  private readonly trailGeometry: THREE.BufferGeometry;
  private readonly trailMaterial: THREE.MeshBasicMaterial;
  private readonly trailPositions: Float32Array;
  private readonly trailPosAttr: THREE.BufferAttribute;
  private readonly trailCenterX = new Float32Array(TRAIL_SEGMENTS);
  private readonly trailCenterZ = new Float32Array(TRAIL_SEGMENTS);
  private readonly trailSideX = new Float32Array(TRAIL_SEGMENTS);
  private readonly trailSideZ = new Float32Array(TRAIL_SEGMENTS);
  private trailAccumulator = 0;

  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(initialState?: ShipPhysicsState) {
    this.group = new THREE.Group();
    this.group.name = 'explorer-ship';

    this.modelPivot = new THREE.Group();
    this.group.add(this.modelPivot);

    // Sculpted nose cone pointing along +Z
    const noseGeo = new THREE.ConeGeometry(0.16, 0.48, 12);
    noseGeo.rotateX(Math.PI * 0.5);
    const noseMat = new THREE.MeshLambertMaterial({
      color: 0xeef4ff,
      emissive: 0x24344d,
    });
    const noseMesh = new THREE.Mesh(noseGeo, noseMat);
    noseMesh.position.set(0, 0, 0.42);

    // Cylindrical main fuselage
    const hullGeo = new THREE.CylinderGeometry(0.16, 0.21, 0.62, 12);
    hullGeo.rotateX(Math.PI * 0.5);
    const hullMat = new THREE.MeshLambertMaterial({
      color: 0x9cb3cc,
      emissive: 0x162132,
    });
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.position.set(0, 0, -0.06);

    // Dorsal avionics spine
    const spineGeo = new THREE.BoxGeometry(0.16, 0.1, 0.42);
    const spineMat = new THREE.MeshLambertMaterial({
      color: 0x7c96b4,
      emissive: 0x121d2e,
    });
    const spineMesh = new THREE.Mesh(spineGeo, spineMat);
    spineMesh.position.set(0, 0.11, -0.02);

    // Luminous cyan cockpit canopy
    const canopyGeo = new THREE.SphereGeometry(0.11, 10, 8);
    canopyGeo.scale(0.85, 0.65, 1.75);
    const canopyMat = new THREE.MeshBasicMaterial({
      color: 0x6be8ff,
    });
    const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
    canopyMesh.position.set(0, 0.15, 0.16);

    // Swept delta wings
    const wingGeo = new THREE.BoxGeometry(0.38, 0.03, 0.24);
    const wingMat = new THREE.MeshLambertMaterial({
      color: 0x527fb2,
      emissive: 0x102038,
    });
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-0.28, -0.01, -0.14);
    leftWing.rotation.y = 0.34;

    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(0.28, -0.01, -0.14);
    rightWing.rotation.y = -0.34;

    // Solar panel struts & photovoltaic arrays
    const strutGeo = new THREE.BoxGeometry(0.26, 0.024, 0.045);
    const strutMat = new THREE.MeshLambertMaterial({
      color: 0x6e85a0,
      emissive: 0x0f1824,
    });
    const leftStrut = new THREE.Mesh(strutGeo, strutMat);
    leftStrut.position.set(-0.5, 0, -0.16);
    const rightStrut = new THREE.Mesh(strutGeo, strutMat);
    rightStrut.position.set(0.5, 0, -0.16);

    const solarGeo = new THREE.BoxGeometry(0.34, 0.02, 0.28);
    const solarMat = new THREE.MeshLambertMaterial({
      color: 0x1a386b,
      emissive: 0x0b1f44,
    });
    const leftSolar = new THREE.Mesh(solarGeo, solarMat);
    leftSolar.position.set(-0.68, 0, -0.17);
    const rightSolar = new THREE.Mesh(solarGeo, solarMat);
    rightSolar.position.set(0.68, 0, -0.17);

    // Dual engine nacelles & metallic nozzles
    const nacelleGeo = new THREE.CylinderGeometry(0.082, 0.092, 0.34, 10);
    nacelleGeo.rotateX(Math.PI * 0.5);
    const nacelleMat = new THREE.MeshLambertMaterial({
      color: 0x6b7f99,
      emissive: 0x101824,
    });
    const leftNacelle = new THREE.Mesh(nacelleGeo, nacelleMat);
    leftNacelle.position.set(-0.21, 0, -0.22);
    const rightNacelle = new THREE.Mesh(nacelleGeo, nacelleMat);
    rightNacelle.position.set(0.21, 0, -0.22);

    const nozzleGeo = new THREE.CylinderGeometry(0.068, 0.088, 0.1, 10);
    nozzleGeo.rotateX(Math.PI * 0.5);
    const nozzleMat = new THREE.MeshLambertMaterial({
      color: 0x323e4e,
      emissive: 0x090e16,
    });
    const leftNozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
    leftNozzle.position.set(-0.21, 0, -0.41);
    const rightNozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
    rightNozzle.position.set(0.21, 0, -0.41);

    // Dual dynamic thruster plumes
    const outerPlumeGeo = new THREE.ConeGeometry(0.09, 0.6, 8);
    outerPlumeGeo.rotateX(-Math.PI * 0.5);
    outerPlumeGeo.translate(0, 0, -0.3);
    this.outerPlumeMaterial = new THREE.MeshBasicMaterial({
      color: 0x4dd6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const innerPlumeGeo = new THREE.ConeGeometry(0.045, 0.36, 8);
    innerPlumeGeo.rotateX(-Math.PI * 0.5);
    innerPlumeGeo.translate(0, 0, -0.18);
    this.innerPlumeMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.leftEngineGroup = new THREE.Group();
    this.leftEngineGroup.position.set(-0.21, 0, -0.44);
    this.leftEngineGroup.visible = false;
    this.leftEngineGroup.add(
      new THREE.Mesh(outerPlumeGeo, this.outerPlumeMaterial),
      new THREE.Mesh(innerPlumeGeo, this.innerPlumeMaterial)
    );

    this.rightEngineGroup = new THREE.Group();
    this.rightEngineGroup.position.set(0.21, 0, -0.44);
    this.rightEngineGroup.visible = false;
    this.rightEngineGroup.add(
      new THREE.Mesh(outerPlumeGeo, this.outerPlumeMaterial),
      new THREE.Mesh(innerPlumeGeo, this.innerPlumeMaterial)
    );

    this.modelPivot.add(
      noseMesh,
      hullMesh,
      spineMesh,
      canopyMesh,
      leftWing,
      rightWing,
      leftStrut,
      rightStrut,
      leftSolar,
      rightSolar,
      leftNacelle,
      rightNacelle,
      leftNozzle,
      rightNozzle,
      this.leftEngineGroup,
      this.rightEngineGroup
    );

    // World-space pre-allocated boost ribbon trail
    const vertexCount = TRAIL_SEGMENTS * 2;
    this.trailPositions = new Float32Array(vertexCount * 3);
    const trailColors = new Float32Array(vertexCount * 3);
    const indices = new Uint16Array((TRAIL_SEGMENTS - 1) * 6);

    for (let i = 0; i < TRAIL_SEGMENTS; i += 1) {
      const fade = Math.pow(Math.max(1 - i / (TRAIL_SEGMENTS - 1), 0), 1.5);
      const cIdx = i * 6;
      trailColors[cIdx] = 0.42 * fade;
      trailColors[cIdx + 1] = 0.9 * fade;
      trailColors[cIdx + 2] = 1.0 * fade;
      trailColors[cIdx + 3] = 0.42 * fade;
      trailColors[cIdx + 4] = 0.9 * fade;
      trailColors[cIdx + 5] = 1.0 * fade;
    }

    let ptr = 0;
    for (let i = 0; i < TRAIL_SEGMENTS - 1; i += 1) {
      const v0 = i * 2;
      const v1 = v0 + 1;
      const v2 = v0 + 2;
      const v3 = v0 + 3;
      indices[ptr++] = v0;
      indices[ptr++] = v1;
      indices[ptr++] = v2;
      indices[ptr++] = v1;
      indices[ptr++] = v3;
      indices[ptr++] = v2;
    }

    this.trailGeometry = new THREE.BufferGeometry();
    this.trailPosAttr = new THREE.BufferAttribute(this.trailPositions, 3);
    this.trailPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.trailGeometry.setAttribute('position', this.trailPosAttr);
    this.trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    this.trailGeometry.setIndex(new THREE.BufferAttribute(indices, 1));

    this.trailMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.trailMesh = new THREE.Mesh(this.trailGeometry, this.trailMaterial);
    this.trailMesh.name = 'ship-boost-trail';
    this.trailMesh.frustumCulled = false;
    this.trailMesh.visible = false;
    this.trailMesh.renderOrder = 4;

    if (initialState) {
      this.resetTrail(initialState);
    }

    this.disposables.push(
      noseGeo,
      noseMat,
      hullGeo,
      hullMat,
      spineGeo,
      spineMat,
      canopyGeo,
      canopyMat,
      wingGeo,
      wingMat,
      strutGeo,
      strutMat,
      solarGeo,
      solarMat,
      nacelleGeo,
      nacelleMat,
      nozzleGeo,
      nozzleMat,
      outerPlumeGeo,
      this.outerPlumeMaterial,
      innerPlumeGeo,
      this.innerPlumeMaterial,
      this.trailGeometry,
      this.trailMaterial
    );
  }

  public resetTrail(state: ShipPhysicsState): void {
    const sinH = Math.sin(state.heading);
    const cosH = Math.cos(state.heading);
    const tailX = state.x - sinH * 0.44;
    const tailZ = state.z - cosH * 0.44;
    const sideX = -cosH;
    const sideZ = sinH;

    for (let i = 0; i < TRAIL_SEGMENTS; i += 1) {
      this.trailCenterX[i] = tailX;
      this.trailCenterZ[i] = tailZ;
      this.trailSideX[i] = sideX;
      this.trailSideZ[i] = sideZ;
    }

    this.trailAccumulator = 0;
    this.syncTrailBuffer(0);
    this.trailMesh.visible = false;
  }

  public update(state: ShipPhysicsState, dt: number, elapsedTime: number): void {
    this.group.position.set(state.x, 0, state.z);
    this.group.rotation.y = state.heading;
    this.modelPivot.rotation.z = state.bankRoll;

    if (state.enginePower > 0.01) {
      this.leftEngineGroup.visible = true;
      this.rightEngineGroup.visible = true;
      const flicker = Math.sin(elapsedTime * 56.0);
      const lengthScale =
        (0.32 + state.enginePower * 0.95 + 0.08 * flicker) *
        (1 + 1.15 * state.boostAmount);
      const widthScale =
        0.72 + state.enginePower * 0.3 + state.boostAmount * 0.35 + 0.04 * flicker;

      this.leftEngineGroup.scale.set(widthScale, widthScale, lengthScale);
      this.rightEngineGroup.scale.set(widthScale, widthScale, lengthScale);

      this.outerPlumeMaterial.opacity = Math.min(
        1,
        0.22 + 0.55 * state.enginePower + 0.35 * state.boostAmount
      );
      this.innerPlumeMaterial.opacity = Math.min(
        1,
        0.28 + 0.6 * state.enginePower + 0.35 * state.boostAmount
      );
    } else if (this.leftEngineGroup.visible) {
      this.leftEngineGroup.visible = false;
      this.rightEngineGroup.visible = false;
    }

    // Advance boost trail at fixed 60 Hz cadence without allocations
    this.trailAccumulator += dt;
    let steps = 0;
    while (this.trailAccumulator >= TRAIL_STEP_SECONDS && steps < 4) {
      this.trailAccumulator -= TRAIL_STEP_SECONDS;
      steps += 1;

      for (let i = TRAIL_SEGMENTS - 1; i > 0; i -= 1) {
        this.trailCenterX[i] = this.trailCenterX[i - 1];
        this.trailCenterZ[i] = this.trailCenterZ[i - 1];
        this.trailSideX[i] = this.trailSideX[i - 1];
        this.trailSideZ[i] = this.trailSideZ[i - 1];
      }

      const sinH = Math.sin(state.heading);
      const cosH = Math.cos(state.heading);
      this.trailCenterX[0] = state.x - sinH * 0.44;
      this.trailCenterZ[0] = state.z - cosH * 0.44;
      this.trailSideX[0] = -cosH;
      this.trailSideZ[0] = sinH;
    }
    if (steps === 4 && this.trailAccumulator > TRAIL_STEP_SECONDS) {
      this.trailAccumulator = 0;
    }

    if (state.boostAmount > 0.02) {
      this.trailMesh.visible = true;
      this.trailMaterial.opacity = state.boostAmount * 0.62;
      this.syncTrailBuffer(state.boostAmount);
    } else if (this.trailMesh.visible) {
      this.trailMesh.visible = false;
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
  }

  private syncTrailBuffer(boostAmount: number): void {
    for (let i = 0; i < TRAIL_SEGMENTS; i += 1) {
      const taper = 1 - i / (TRAIL_SEGMENTS - 1);
      const halfWidth = 0.24 * taper * (0.35 + 0.65 * boostAmount);
      const cx = this.trailCenterX[i];
      const cz = this.trailCenterZ[i];
      const sx = this.trailSideX[i] * halfWidth;
      const sz = this.trailSideZ[i] * halfWidth;

      const idx = i * 6;
      this.trailPositions[idx] = cx - sx;
      this.trailPositions[idx + 1] = 0.02;
      this.trailPositions[idx + 2] = cz - sz;
      this.trailPositions[idx + 3] = cx + sx;
      this.trailPositions[idx + 4] = 0.02;
      this.trailPositions[idx + 5] = cz + sz;
    }
    this.trailPosAttr.needsUpdate = true;
  }
}

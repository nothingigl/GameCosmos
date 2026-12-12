import * as THREE from 'three';
import { accretionDiskShader, photonRingShader } from '../shaders';

export const EVENT_HORIZON_RADIUS = 1.5;
const PHOTON_RING_RADIUS = 1.82;
const DISK_INNER_RADIUS = 1.62;
const DISK_OUTER_RADIUS = 7.4;

export class BlackHole {
  public readonly group: THREE.Group;

  private readonly eventHorizonGeometry: THREE.SphereGeometry;
  private readonly eventHorizonMaterial: THREE.MeshBasicMaterial;
  private readonly photonRingGeometry: THREE.SphereGeometry;
  private readonly photonRingMaterial: THREE.ShaderMaterial;
  private readonly accretionDiskGeometry: THREE.RingGeometry;
  private readonly accretionDiskMaterial: THREE.ShaderMaterial;

  private readonly timeUniforms: Array<{ value: number }>;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'black-hole';

    // 1. Event Horizon: pure black sphere occluding background & rear accretion disk
    this.eventHorizonGeometry = new THREE.SphereGeometry(EVENT_HORIZON_RADIUS, 36, 24);
    this.eventHorizonMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
    });
    const eventHorizonMesh = new THREE.Mesh(
      this.eventHorizonGeometry,
      this.eventHorizonMaterial
    );
    eventHorizonMesh.name = 'event-horizon';
    eventHorizonMesh.renderOrder = 1;

    // 2. Photon Ring: slightly larger sphere with Fresnel silhouette glow
    const horizonRatio = EVENT_HORIZON_RADIUS / PHOTON_RING_RADIUS;
    const horizonDot = Math.sqrt(1 - horizonRatio * horizonRatio);

    this.photonRingGeometry = new THREE.SphereGeometry(PHOTON_RING_RADIUS, 36, 24);
    this.photonRingMaterial = new THREE.ShaderMaterial({
      vertexShader: photonRingShader.vertexShader,
      fragmentShader: photonRingShader.fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uHorizonDot: { value: horizonDot },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.FrontSide,
    });
    const photonRingMesh = new THREE.Mesh(
      this.photonRingGeometry,
      this.photonRingMaterial
    );
    photonRingMesh.name = 'photon-ring';
    photonRingMesh.renderOrder = 2;

    // 3. Accretion Disk: flat XZ ring with procedural swirling plasma shader
    this.accretionDiskGeometry = new THREE.RingGeometry(
      DISK_INNER_RADIUS,
      DISK_OUTER_RADIUS,
      72,
      1
    );
    this.accretionDiskMaterial = new THREE.ShaderMaterial({
      vertexShader: accretionDiskShader.vertexShader,
      fragmentShader: accretionDiskShader.fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uInnerRadius: { value: DISK_INNER_RADIUS },
        uOuterRadius: { value: DISK_OUTER_RADIUS },
      },
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
    const accretionDiskMesh = new THREE.Mesh(
      this.accretionDiskGeometry,
      this.accretionDiskMaterial
    );
    accretionDiskMesh.name = 'accretion-disk';
    accretionDiskMesh.rotation.x = -Math.PI / 2;
    accretionDiskMesh.renderOrder = 3;

    this.timeUniforms = [
      this.photonRingMaterial.uniforms.uTime as { value: number },
      this.accretionDiskMaterial.uniforms.uTime as { value: number },
    ];

    this.group.add(eventHorizonMesh, photonRingMesh, accretionDiskMesh);
  }

  public update(elapsedTime: number): void {
    this.timeUniforms[0].value = elapsedTime;
    this.timeUniforms[1].value = elapsedTime;
  }

  public dispose(): void {
    this.eventHorizonGeometry.dispose();
    this.eventHorizonMaterial.dispose();
    this.photonRingGeometry.dispose();
    this.photonRingMaterial.dispose();
    this.accretionDiskGeometry.dispose();
    this.accretionDiskMaterial.dispose();
  }
}

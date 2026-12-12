import * as THREE from 'three';
import {
  accretionDiskShader,
  infallParticlesShader,
  lensingArchShader,
  photonRingShader,
} from '../shaders';

export const EVENT_HORIZON_RADIUS = 4.2;
export const DISK_OUTER_RADIUS = 19.5;

const PHOTON_RING_RADIUS = 5.0;
const DISK_INNER_RADIUS = 4.55;
const ARCH_INNER_RADIUS = 4.15;
const ARCH_OUTER_RADIUS = 10.6;

const INFALL_PARTICLE_COUNT = 260;
const PARTICLE_MIN_RADIUS = 4.35;
const PARTICLE_SPAWN_MIN = 18.2;
const PARTICLE_SPAWN_MAX = 21.2;

export class BlackHole {
  public readonly group: THREE.Group;

  private readonly eventHorizonGeometry: THREE.SphereGeometry;
  private readonly eventHorizonMaterial: THREE.MeshBasicMaterial;
  private readonly photonRingGeometry: THREE.SphereGeometry;
  private readonly photonRingMaterial: THREE.ShaderMaterial;
  private readonly lensingArchGeometry: THREE.RingGeometry;
  private readonly lensingArchMaterial: THREE.ShaderMaterial;
  private readonly lensingArchMesh: THREE.Mesh;
  private readonly accretionDiskGeometry: THREE.RingGeometry;
  private readonly accretionDiskMaterial: THREE.ShaderMaterial;

  private readonly particlesGeometry: THREE.BufferGeometry;
  private readonly particlesMaterial: THREE.ShaderMaterial;
  private readonly particlePositions: Float32Array;
  private readonly particlePosAttr: THREE.BufferAttribute;
  private readonly particleAngles: Float32Array;
  private readonly particleRadii: Float32Array;
  private readonly particleHeights: Float32Array;
  private readonly particleRadialSpeeds: Float32Array;

  private readonly timeUniforms: Array<{ value: number }>;
  private readonly uArchStrength: { value: number };
  private readonly uParticlePixelRatio: { value: number };

  constructor(pixelRatio: number = 1) {
    this.group = new THREE.Group();
    this.group.name = 'black-hole';

    // 1. Event Horizon: massive black sphere occluding background & rear accretion disk
    this.eventHorizonGeometry = new THREE.SphereGeometry(EVENT_HORIZON_RADIUS, 40, 28);
    this.eventHorizonMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
    });
    const eventHorizonMesh = new THREE.Mesh(
      this.eventHorizonGeometry,
      this.eventHorizonMaterial
    );
    eventHorizonMesh.name = 'event-horizon';
    eventHorizonMesh.renderOrder = 1;

    // 2. Soft Fresnel Photon Ring
    const horizonRatio = EVENT_HORIZON_RADIUS / PHOTON_RING_RADIUS;
    const horizonDot = Math.sqrt(1 - horizonRatio * horizonRatio);

    this.photonRingGeometry = new THREE.SphereGeometry(PHOTON_RING_RADIUS, 40, 28);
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

    // 3. Gravitational Lensing Arch Billboard (bends disk plasma over top & bottom)
    this.lensingArchGeometry = new THREE.RingGeometry(
      ARCH_INNER_RADIUS,
      ARCH_OUTER_RADIUS,
      64,
      1
    );
    this.lensingArchMaterial = new THREE.ShaderMaterial({
      vertexShader: lensingArchShader.vertexShader,
      fragmentShader: lensingArchShader.fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uInnerRadius: { value: ARCH_INNER_RADIUS },
        uOuterRadius: { value: ARCH_OUTER_RADIUS },
        uArchStrength: { value: 0.85 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    this.lensingArchMesh = new THREE.Mesh(
      this.lensingArchGeometry,
      this.lensingArchMaterial
    );
    this.lensingArchMesh.name = 'lensing-arch';
    this.lensingArchMesh.renderOrder = 2;

    // 4. Main Accretion Disk: dual-layer turbulent plasma with Doppler beaming
    this.accretionDiskGeometry = new THREE.RingGeometry(
      DISK_INNER_RADIUS,
      DISK_OUTER_RADIUS,
      84,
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

    // 5. Spiral Infalling Plasma Particles (260 points)
    this.particlePositions = new Float32Array(INFALL_PARTICLE_COUNT * 3);
    this.particleAngles = new Float32Array(INFALL_PARTICLE_COUNT);
    this.particleRadii = new Float32Array(INFALL_PARTICLE_COUNT);
    this.particleHeights = new Float32Array(INFALL_PARTICLE_COUNT);
    this.particleRadialSpeeds = new Float32Array(INFALL_PARTICLE_COUNT);
    const particleSizes = new Float32Array(INFALL_PARTICLE_COUNT);

    for (let i = 0; i < INFALL_PARTICLE_COUNT; i += 1) {
      const r =
        PARTICLE_MIN_RADIUS +
        Math.random() * (PARTICLE_SPAWN_MAX - PARTICLE_MIN_RADIUS);
      const angle = Math.random() * Math.PI * 2;
      const height = (Math.random() - 0.5) * 0.52;

      this.particleRadii[i] = r;
      this.particleAngles[i] = angle;
      this.particleHeights[i] = height;
      this.particleRadialSpeeds[i] = 0.75 + Math.random() * 0.7;
      particleSizes[i] = 1.6 + Math.random() * 2.2;

      const idx = i * 3;
      this.particlePositions[idx] = r * Math.cos(angle);
      this.particlePositions[idx + 1] = height * ((r - EVENT_HORIZON_RADIUS) / 17.0);
      this.particlePositions[idx + 2] = -r * Math.sin(angle);
    }

    this.particlesGeometry = new THREE.BufferGeometry();
    this.particlePosAttr = new THREE.BufferAttribute(this.particlePositions, 3);
    this.particlePosAttr.setUsage(THREE.DynamicDrawUsage);
    this.particlesGeometry.setAttribute('position', this.particlePosAttr);
    this.particlesGeometry.setAttribute(
      'aSize',
      new THREE.BufferAttribute(particleSizes, 1)
    );

    this.particlesMaterial = new THREE.ShaderMaterial({
      vertexShader: infallParticlesShader.vertexShader,
      fragmentShader: infallParticlesShader.fragmentShader,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uInnerRadius: { value: PARTICLE_MIN_RADIUS },
        uOuterRadius: { value: PARTICLE_SPAWN_MAX },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    const infallParticles = new THREE.Points(
      this.particlesGeometry,
      this.particlesMaterial
    );
    infallParticles.name = 'infall-particles';
    infallParticles.renderOrder = 4;
    infallParticles.frustumCulled = false;

    this.timeUniforms = [
      this.photonRingMaterial.uniforms.uTime as { value: number },
      this.lensingArchMaterial.uniforms.uTime as { value: number },
      this.accretionDiskMaterial.uniforms.uTime as { value: number },
    ];
    this.uArchStrength = this.lensingArchMaterial.uniforms.uArchStrength as {
      value: number;
    };
    this.uParticlePixelRatio = this.particlesMaterial.uniforms.uPixelRatio as {
      value: number;
    };

    this.group.add(
      eventHorizonMesh,
      photonRingMesh,
      this.lensingArchMesh,
      accretionDiskMesh,
      infallParticles
    );
  }

  public setPixelRatio(pixelRatio: number): void {
    this.uParticlePixelRatio.value = pixelRatio;
  }

  public update(elapsedTime: number, dt: number, camera: THREE.Camera): void {
    this.timeUniforms[0].value = elapsedTime;
    this.timeUniforms[1].value = elapsedTime;
    this.timeUniforms[2].value = elapsedTime;

    // Orient lensing arch billboard toward camera without allocations
    this.lensingArchMesh.quaternion.copy(camera.quaternion);
    const camLen = camera.position.length() || 1;
    const horiz = Math.sqrt(Math.max(0, 1 - (camera.position.y / camLen) ** 2));
    this.uArchStrength.value = 0.28 + 0.72 * Math.min(1, horiz / 0.75);

    // Advance spiral infalling particles in place
    for (let i = 0; i < INFALL_PARTICLE_COUNT; i += 1) {
      let r = this.particleRadii[i];
      let angle = this.particleAngles[i];
      let height = this.particleHeights[i];

      const omega = 1.9 / Math.max(r * 0.25, 0.8);
      const radialRate =
        this.particleRadialSpeeds[i] * (0.45 + 1.45 / Math.max(r * 0.16, 0.5));

      angle += omega * dt;
      r -= radialRate * dt;

      if (r <= PARTICLE_MIN_RADIUS) {
        r =
          PARTICLE_SPAWN_MIN +
          Math.random() * (PARTICLE_SPAWN_MAX - PARTICLE_SPAWN_MIN);
        angle = Math.random() * Math.PI * 2;
        height = (Math.random() - 0.5) * 0.52;
        this.particleHeights[i] = height;
      }

      this.particleRadii[i] = r;
      this.particleAngles[i] = angle;

      const idx = i * 3;
      this.particlePositions[idx] = r * Math.cos(angle);
      this.particlePositions[idx + 1] = height * ((r - EVENT_HORIZON_RADIUS) / 17.0);
      this.particlePositions[idx + 2] = -r * Math.sin(angle);
    }

    this.particlePosAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.eventHorizonGeometry.dispose();
    this.eventHorizonMaterial.dispose();
    this.photonRingGeometry.dispose();
    this.photonRingMaterial.dispose();
    this.lensingArchGeometry.dispose();
    this.lensingArchMaterial.dispose();
    this.accretionDiskGeometry.dispose();
    this.accretionDiskMaterial.dispose();
    this.particlesGeometry.dispose();
    this.particlesMaterial.dispose();
  }
}

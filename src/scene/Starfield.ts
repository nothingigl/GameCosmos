import * as THREE from 'three';
import { starfieldShader } from '../shaders';

const DEFAULT_STAR_COUNT = 1500;
const MIN_RADIUS = 180;
const MAX_RADIUS = 360;

interface SpectralEntry {
  readonly weight: number;
  readonly rgb: readonly [number, number, number];
}

const SPECTRAL_PALETTE: readonly SpectralEntry[] = [
  { weight: 0.2, rgb: [0.65, 0.78, 1.0] },   // Blue-white
  { weight: 0.45, rgb: [0.96, 0.97, 1.0] },  // Crisp white
  { weight: 0.22, rgb: [1.0, 0.93, 0.78] },  // Warm yellow-white
  { weight: 0.13, rgb: [1.0, 0.78, 0.56] },  // Soft orange
];

function pickSpectralColor(): readonly [number, number, number] {
  const roll = Math.random();
  let cumulative = 0;
  for (let i = 0; i < SPECTRAL_PALETTE.length; i += 1) {
    cumulative += SPECTRAL_PALETTE[i].weight;
    if (roll <= cumulative) {
      return SPECTRAL_PALETTE[i].rgb;
    }
  }
  return SPECTRAL_PALETTE[1].rgb;
}

export class Starfield {
  public readonly points: THREE.Points;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly uTime: { value: number };
  private readonly uPixelRatio: { value: number };

  constructor(pixelRatio: number, starCount: number = DEFAULT_STAR_COUNT) {
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);

    for (let i = 0; i < starCount; i += 1) {
      const i3 = i * 3;

      // Uniform 3D spherical distribution outside max camera distance
      const cosPhi = Math.random() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const theta = Math.random() * Math.PI * 2;
      const radius = MIN_RADIUS + Math.random() * (MAX_RADIUS - MIN_RADIUS);

      positions[i3] = radius * sinPhi * Math.cos(theta);
      positions[i3 + 1] = radius * cosPhi;
      positions[i3 + 2] = radius * sinPhi * Math.sin(theta);

      const [r, g, b] = pickSpectralColor();
      const brightness = 0.65 + Math.random() * 0.35;
      colors[i3] = r * brightness;
      colors[i3 + 1] = g * brightness;
      colors[i3 + 2] = b * brightness;

      // Power-law size distribution: many small stars, few brighter stars
      sizes[i] = 1.2 + Math.pow(Math.random(), 2.6) * 4.2;
      phases[i] = Math.random() * Math.PI * 2;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.material = new THREE.ShaderMaterial({
      vertexShader: starfieldShader.vertexShader,
      fragmentShader: starfieldShader.fragmentShader,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.uTime = this.material.uniforms.uTime as { value: number };
    this.uPixelRatio = this.material.uniforms.uPixelRatio as { value: number };

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'starfield';
    this.points.frustumCulled = false;
  }

  public update(elapsedTime: number): void {
    this.uTime.value = elapsedTime;
  }

  public setPixelRatio(pixelRatio: number): void {
    this.uPixelRatio.value = pixelRatio;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

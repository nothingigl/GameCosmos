import * as THREE from 'three';
import { spaceDustShader } from '../shaders';

const DUST_COUNT = 250;
const BOX_WIDTH = 52;
const BOX_HEIGHT = 14;
const BOX_DEPTH = 52;

export class SpaceDust {
  public readonly points: THREE.Points;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly uShipPos: { value: THREE.Vector3 };
  private readonly uPixelRatio: { value: number };
  private readonly uSpeedFactor: { value: number };

  constructor(pixelRatio: number) {
    const positions = new Float32Array(DUST_COUNT * 3);
    const sizes = new Float32Array(DUST_COUNT);
    const shades = new Float32Array(DUST_COUNT);

    for (let i = 0; i < DUST_COUNT; i += 1) {
      const idx = i * 3;
      positions[idx] = (Math.random() - 0.5) * BOX_WIDTH;
      positions[idx + 1] = (Math.random() - 0.5) * BOX_HEIGHT;
      positions[idx + 2] = (Math.random() - 0.5) * BOX_DEPTH;

      sizes[i] = 1.2 + Math.random() * 1.8;
      shades[i] = Math.random();
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aShade', new THREE.BufferAttribute(shades, 1));

    this.material = new THREE.ShaderMaterial({
      vertexShader: spaceDustShader.vertexShader,
      fragmentShader: spaceDustShader.fragmentShader,
      uniforms: {
        uShipPos: { value: new THREE.Vector3() },
        uBoxSize: { value: new THREE.Vector3(BOX_WIDTH, BOX_HEIGHT, BOX_DEPTH) },
        uPixelRatio: { value: pixelRatio },
        uSpeedFactor: { value: 0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });

    this.uShipPos = this.material.uniforms.uShipPos as { value: THREE.Vector3 };
    this.uPixelRatio = this.material.uniforms.uPixelRatio as { value: number };
    this.uSpeedFactor = this.material.uniforms.uSpeedFactor as { value: number };

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'space-dust';
    this.points.frustumCulled = false;
  }

  public update(shipX: number, shipZ: number, speed: number): void {
    this.uShipPos.value.set(shipX, 0, shipZ);
    this.uSpeedFactor.value = Math.min(1, speed / 18);
  }

  public setPixelRatio(pixelRatio: number): void {
    this.uPixelRatio.value = pixelRatio;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

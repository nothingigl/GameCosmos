import * as THREE from 'three';
import { planetAtmosphereShader, planetSurfaceShader } from '../shaders';

export type PlanetVariant = 'ice' | 'ocean';

export interface PlanetOptions {
  name: string;
  variant: PlanetVariant;
  radius: number;
  orbitRadius: number;
  initialAngle: number;
  orbitSpeed: number;
  spinSpeed: number;
  atmosphereColor: readonly [number, number, number];
}

export class Planet {
  public readonly group: THREE.Group;

  private readonly orbitRadius: number;
  private readonly initialAngle: number;
  private readonly orbitSpeed: number;
  private readonly spinSpeed: number;

  private readonly surfaceGeometry: THREE.SphereGeometry;
  private readonly surfaceMaterial: THREE.ShaderMaterial;
  private readonly surfaceMesh: THREE.Mesh;
  private readonly atmosphereGeometry: THREE.SphereGeometry;
  private readonly atmosphereMaterial: THREE.ShaderMaterial;
  private readonly uTime: { value: number };

  constructor(options: PlanetOptions) {
    this.orbitRadius = options.orbitRadius;
    this.initialAngle = options.initialAngle;
    this.orbitSpeed = options.orbitSpeed;
    this.spinSpeed = options.spinSpeed;

    this.group = new THREE.Group();
    this.group.name = options.name;

    this.surfaceGeometry = new THREE.SphereGeometry(options.radius, 32, 24);
    this.surfaceMaterial = new THREE.ShaderMaterial({
      vertexShader: planetSurfaceShader.vertexShader,
      fragmentShader: planetSurfaceShader.fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uVariant: { value: options.variant === 'ice' ? 0.0 : 1.0 },
      },
    });
    this.surfaceMesh = new THREE.Mesh(this.surfaceGeometry, this.surfaceMaterial);
    this.surfaceMesh.name = `${options.name}-surface`;

    this.atmosphereGeometry = new THREE.SphereGeometry(options.radius * 1.14, 28, 20);
    this.atmosphereMaterial = new THREE.ShaderMaterial({
      vertexShader: planetAtmosphereShader.vertexShader,
      fragmentShader: planetAtmosphereShader.fragmentShader,
      uniforms: {
        uColor: {
          value: new THREE.Color(
            options.atmosphereColor[0],
            options.atmosphereColor[1],
            options.atmosphereColor[2]
          ),
        },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const atmosphereMesh = new THREE.Mesh(
      this.atmosphereGeometry,
      this.atmosphereMaterial
    );
    atmosphereMesh.name = `${options.name}-atmosphere`;

    this.uTime = this.surfaceMaterial.uniforms.uTime as { value: number };

    this.group.add(this.surfaceMesh, atmosphereMesh);
    this.update(0);
  }

  public update(elapsedTime: number): void {
    const angle = this.initialAngle + elapsedTime * this.orbitSpeed;
    this.group.position.set(
      Math.cos(angle) * this.orbitRadius,
      0,
      Math.sin(angle) * this.orbitRadius
    );
    this.surfaceMesh.rotation.y = elapsedTime * this.spinSpeed;
    this.uTime.value = elapsedTime;
  }

  public dispose(): void {
    this.surfaceGeometry.dispose();
    this.surfaceMaterial.dispose();
    this.atmosphereGeometry.dispose();
    this.atmosphereMaterial.dispose();
  }
}

import * as THREE from 'three';
import { nebulaShader } from '../shaders';

export class NebulaSkybox {
  public readonly mesh: THREE.Mesh;

  private readonly geometry: THREE.SphereGeometry;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.geometry = new THREE.SphereGeometry(420, 24, 16);
    this.material = new THREE.ShaderMaterial({
      vertexShader: nebulaShader.vertexShader,
      fragmentShader: nebulaShader.fragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'nebula-skybox';
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }

  public syncToCamera(cameraPosition: THREE.Vector3): void {
    this.mesh.position.copy(cameraPosition);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

import photonRingVert from './photonRing.vert.glsl?raw';
import photonRingFrag from './photonRing.frag.glsl?raw';
import accretionDiskVert from './accretionDisk.vert.glsl?raw';
import accretionDiskFrag from './accretionDisk.frag.glsl?raw';
import lensingArchVert from './lensingArch.vert.glsl?raw';
import lensingArchFrag from './lensingArch.frag.glsl?raw';
import infallParticlesVert from './infallParticles.vert.glsl?raw';
import infallParticlesFrag from './infallParticles.frag.glsl?raw';
import starfieldVert from './starfield.vert.glsl?raw';
import starfieldFrag from './starfield.frag.glsl?raw';
import nebulaVert from './nebula.vert.glsl?raw';
import nebulaFrag from './nebula.frag.glsl?raw';
import spaceDustVert from './spaceDust.vert.glsl?raw';
import spaceDustFrag from './spaceDust.frag.glsl?raw';
import planetSurfaceVert from './planetSurface.vert.glsl?raw';
import planetSurfaceFrag from './planetSurface.frag.glsl?raw';
import planetAtmosphereVert from './planetAtmosphere.vert.glsl?raw';
import planetAtmosphereFrag from './planetAtmosphere.frag.glsl?raw';

export interface ShaderPair {
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export const photonRingShader: ShaderPair = {
  vertexShader: photonRingVert,
  fragmentShader: photonRingFrag,
};

export const accretionDiskShader: ShaderPair = {
  vertexShader: accretionDiskVert,
  fragmentShader: accretionDiskFrag,
};

export const lensingArchShader: ShaderPair = {
  vertexShader: lensingArchVert,
  fragmentShader: lensingArchFrag,
};

export const infallParticlesShader: ShaderPair = {
  vertexShader: infallParticlesVert,
  fragmentShader: infallParticlesFrag,
};

export const starfieldShader: ShaderPair = {
  vertexShader: starfieldVert,
  fragmentShader: starfieldFrag,
};

export const nebulaShader: ShaderPair = {
  vertexShader: nebulaVert,
  fragmentShader: nebulaFrag,
};

export const spaceDustShader: ShaderPair = {
  vertexShader: spaceDustVert,
  fragmentShader: spaceDustFrag,
};

export const planetSurfaceShader: ShaderPair = {
  vertexShader: planetSurfaceVert,
  fragmentShader: planetSurfaceFrag,
};

export const planetAtmosphereShader: ShaderPair = {
  vertexShader: planetAtmosphereVert,
  fragmentShader: planetAtmosphereFrag,
};

import photonRingVert from './photonRing.vert.glsl?raw';
import photonRingFrag from './photonRing.frag.glsl?raw';
import accretionDiskVert from './accretionDisk.vert.glsl?raw';
import accretionDiskFrag from './accretionDisk.frag.glsl?raw';
import starfieldVert from './starfield.vert.glsl?raw';
import starfieldFrag from './starfield.frag.glsl?raw';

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

export const starfieldShader: ShaderPair = {
  vertexShader: starfieldVert,
  fragmentShader: starfieldFrag,
};

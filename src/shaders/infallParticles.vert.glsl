attribute float aSize;

uniform float uPixelRatio;
uniform float uInnerRadius;
uniform float uOuterRadius;

varying float vRNorm;
varying float vAlpha;

void main() {
  float r = length(position.xz);
  float span = max(uOuterRadius - uInnerRadius, 0.0001);
  float rNorm = clamp((r - uInnerRadius) / span, 0.0, 1.0);
  vRNorm = rNorm;

  // Fade gently at spawn rim and when plunging into the horizon
  vAlpha = smoothstep(0.0, 0.08, rNorm) * smoothstep(1.0, 0.82, rNorm);

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(aSize * uPixelRatio * (180.0 / max(-mvPosition.z, 1.0)), 1.5, 7.0);
}

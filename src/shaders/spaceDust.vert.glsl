attribute float aSize;
attribute float aShade;

uniform vec3 uShipPos;
uniform vec3 uBoxSize;
uniform float uPixelRatio;
uniform float uSpeedFactor;

varying float vAlpha;
varying float vShade;

void main() {
  // Cyclic wrapping around the ship's current position with zero CPU updates
  vec3 offset = mod(position - uShipPos + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
  vec3 worldPos = uShipPos + offset;

  vec2 normXZ = offset.xz / max(uBoxSize.xz, vec2(0.001));
  float edgeFade = smoothstep(0.5, 0.24, length(normXZ));

  vAlpha = edgeFade * (0.28 + 0.52 * uSpeedFactor);
  vShade = aShade;

  vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(aSize * uPixelRatio * (160.0 / max(-mvPosition.z, 1.0)), 1.2, 4.8);
}

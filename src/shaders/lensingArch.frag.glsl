uniform float uTime;
uniform float uInnerRadius;
uniform float uOuterRadius;
uniform float uArchStrength;

varying vec2 vLocalPos;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  float r = length(vLocalPos);
  float span = max(uOuterRadius - uInnerRadius, 0.0001);
  float rNorm = clamp((r - uInnerRadius) / span, 0.0, 1.0);
  float invR = 1.0 / max(r, 0.0001);
  float nx = vLocalPos.x * invR;
  float ny = vLocalPos.y * invR;
  float angle = atan(vLocalPos.y, vLocalPos.x);

  // Bend over top and under bottom while smoothly merging toward equator
  float archMask = smoothstep(0.06, 0.65, abs(ny));
  float topBias = mix(0.68, 1.08, smoothstep(-0.35, 0.45, ny));

  float radial = exp(-rNorm * 4.8) * smoothstep(0.0, 0.08, rNorm) * smoothstep(1.0, 0.62, rNorm);

  vec2 uv1 = vec2(cos(angle + uTime * 0.28), sin(angle + uTime * 0.28)) * (2.6 + rNorm * 3.5);
  vec2 uv2 = vec2(cos(angle - uTime * 0.46), sin(angle - uTime * 0.46)) * (4.4 + rNorm * 4.8);
  float plasma = valueNoise(uv1) * 0.65 + valueNoise(uv2) * 0.35;

  float doppler01 = clamp(0.5 - 0.5 * nx, 0.0, 1.0);
  float dopplerGain = mix(0.55, 1.35, doppler01);

  float intensity = radial * archMask * topBias * (0.55 + 0.68 * plasma) * dopplerGain * uArchStrength;

  vec3 deepOrange = vec3(0.84, 0.22, 0.04);
  vec3 warmAmber = vec3(1.0, 0.60, 0.16);
  vec3 hotCream = vec3(1.0, 0.96, 0.88);

  vec3 col = mix(deepOrange, warmAmber, clamp(doppler01 * 0.65 + (1.0 - rNorm) * 0.5, 0.0, 1.0));
  col = mix(col, hotCream, clamp(exp(-rNorm * 7.5) * (0.45 + 0.55 * doppler01), 0.0, 1.0));

  float alpha = clamp(intensity * 1.15, 0.0, 0.9);
  gl_FragColor = vec4(col * (0.85 + 0.45 * intensity), alpha);
}

uniform float uTime;
uniform float uInnerRadius;
uniform float uOuterRadius;

varying vec2 vLocalPos;

// Sin-free 2D hash (Dave Hoskins) to avoid precision banding on mobile GPUs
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
  float angle = atan(vLocalPos.y, vLocalPos.x);
  float logR = log(max(r, 0.1));

  // Seamless logarithmic-spiral coordinates rotating at differential velocities
  float a1 = angle - uTime * 0.48 + logR * 3.6;
  float a2 = angle - uTime * 0.82 + logR * 5.8;

  vec2 uv1 = vec2(cos(a1), sin(a1)) * (1.8 + rNorm * 2.8);
  vec2 uv2 = vec2(cos(a2), sin(a2)) * (3.4 + rNorm * 4.6);

  float n1 = valueNoise(uv1);
  float n2 = valueNoise(uv2);
  float n3 = valueNoise(uv1 * 2.1 + vec2(n2 * 1.4, -n1 * 1.1));
  float swirl = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;

  float rings = 0.62 + 0.38 * sin(r * 6.8 - n1 * 4.2 + uTime * 0.35);

  float innerEdge = smoothstep(0.0, 0.055, rNorm);
  float outerEdge = pow(max(1.0 - smoothstep(0.05, 1.0, rNorm), 0.0001), 2.05);
  float hotInnerCore = exp(-rNorm * 11.5) * innerEdge;

  float diskDensity = innerEdge * outerEdge * (0.42 + 0.78 * swirl) * rings;
  float intensity = clamp(diskDensity + hotInnerCore * 1.15, 0.0, 1.6);

  vec3 outerCrimson = vec3(0.38, 0.04, 0.01);
  vec3 midRedOrange = vec3(0.90, 0.22, 0.03);
  vec3 innerAmber = vec3(1.0, 0.64, 0.18);
  vec3 coreWhite = vec3(1.0, 0.98, 0.92);

  vec3 col = mix(midRedOrange, outerCrimson, smoothstep(0.35, 0.95, rNorm));
  col = mix(col, innerAmber, smoothstep(0.45, 0.08, rNorm));
  col = mix(col, coreWhite, clamp(hotInnerCore * 1.15 + swirl * hotInnerCore * 0.4, 0.0, 1.0));

  float alpha = clamp(diskDensity * 1.1 + hotInnerCore * 0.95, 0.0, 1.0) * smoothstep(1.0, 0.92, rNorm);
  gl_FragColor = vec4(col * (0.85 + 0.55 * intensity), alpha);
}

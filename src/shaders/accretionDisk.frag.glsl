uniform float uTime;
uniform float uInnerRadius;
uniform float uOuterRadius;

varying vec2 vLocalPos;
varying vec3 vWorldPos;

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

  // Two distinct turbulent plasma layers rotating at different angular speeds
  float aSlow = angle - uTime * 0.34 + logR * 3.4;
  float aFast = angle - uTime * 0.88 + logR * 6.2;

  vec2 uvSlow = vec2(cos(aSlow), sin(aSlow)) * (2.0 + rNorm * 3.4);
  vec2 uvFast = vec2(cos(aFast), sin(aFast)) * (3.8 + rNorm * 5.2);

  float layerSlow = valueNoise(uvSlow);
  float layerFast = valueNoise(uvFast);
  float detail = valueNoise(uvFast * 1.85 + vec2(layerSlow * 1.4, -layerFast * 1.2));
  float plasma = layerSlow * 0.48 + layerFast * 0.36 + detail * 0.16;

  float rings = 0.64 + 0.36 * sin(r * 2.7 - layerSlow * 4.0 + uTime * 0.45);

  float innerEdge = smoothstep(0.0, 0.055, rNorm);
  float outerEdge = pow(max(1.0 - smoothstep(0.06, 1.0, rNorm), 0.0001), 2.0);
  float hotInnerCore = exp(-rNorm * 10.5) * innerEdge;

  // Relativistic Doppler beaming based on viewing direction toward CCW plasma flow
  vec2 horizPos = vWorldPos.xz;
  float posLen = max(length(horizPos), 0.0001);
  vec3 tangentDir = vec3(horizPos.y / posLen, 0.0, -horizPos.x / posLen);
  vec3 toCam = normalize(cameraPosition - vWorldPos);
  float doppler = dot(tangentDir, toCam);
  float doppler01 = clamp(0.5 + 0.5 * doppler, 0.0, 1.0);
  float dopplerBoost = mix(0.46, 1.48, pow(max(doppler01, 0.0001), 1.15));

  float diskDensity = innerEdge * outerEdge * (0.40 + 0.82 * plasma) * rings;
  float intensity = clamp((diskDensity + hotInnerCore * 1.05) * dopplerBoost, 0.0, 1.85);

  vec3 outerCrimson = vec3(0.34, 0.03, 0.01);
  vec3 recedingRed = vec3(0.78, 0.15, 0.02);
  vec3 warmOrange = vec3(1.0, 0.52, 0.12);
  vec3 approachingGold = vec3(1.0, 0.84, 0.48);
  vec3 hotWhite = vec3(1.0, 0.98, 0.93);

  vec3 baseBand = mix(recedingRed, warmOrange, clamp(doppler01 * 0.9 + (1.0 - rNorm) * 0.35, 0.0, 1.0));
  vec3 col = mix(baseBand, outerCrimson, smoothstep(0.38, 0.96, rNorm));
  col = mix(col, approachingGold, smoothstep(0.45, 0.08, rNorm) * (0.45 + 0.55 * doppler01));
  float whiteMix = clamp(hotInnerCore * 0.95 + doppler01 * (1.0 - rNorm) * 0.42 * plasma, 0.0, 1.0);
  col = mix(col, hotWhite, whiteMix);

  float alpha = clamp((diskDensity * 1.05 + hotInnerCore * 0.92) * mix(0.68, 1.18, doppler01), 0.0, 1.0)
    * smoothstep(1.0, 0.90, rNorm);
  gl_FragColor = vec4(col * (0.76 + 0.54 * intensity), alpha);
}

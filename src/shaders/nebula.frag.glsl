varying vec3 vDir;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float valueNoise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

void main() {
  vec3 dir = normalize(vDir);

  // Tilted galactic plane band for depth
  float tilt = clamp(abs(dir.y * 0.78 + dir.x * 0.42 - dir.z * 0.25), 0.0, 1.0);
  float band = pow(max(1.0 - tilt, 0.0001), 2.4);

  float n1 = valueNoise3D(dir * 2.6 + vec3(1.4, -0.8, 2.1));
  float n2 = valueNoise3D(dir * 5.8 + vec3(n1 * 1.1, 2.3, -1.7));
  float cloud = clamp(n1 * 0.65 + n2 * 0.35, 0.0, 1.0);

  vec3 voidBase = vec3(0.010, 0.014, 0.032);
  vec3 deepBlue = vec3(0.032, 0.068, 0.145);
  vec3 cosmicViolet = vec3(0.095, 0.045, 0.140);
  vec3 warmDust = vec3(0.140, 0.068, 0.042);

  vec3 nebula = mix(voidBase, deepBlue, smoothstep(0.32, 0.85, cloud) * (0.45 + 0.55 * band));
  nebula = mix(nebula, cosmicViolet, smoothstep(0.45, 0.90, n2) * band * 0.65);
  nebula += warmDust * smoothstep(0.55, 0.92, n1 * n2 * 1.6) * band * 0.55;

  gl_FragColor = vec4(nebula, 1.0);
}

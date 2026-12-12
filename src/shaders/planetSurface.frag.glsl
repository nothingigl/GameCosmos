uniform float uTime;
uniform float uVariant;

varying vec3 vLocalDir;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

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

  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

void main() {
  vec3 normal = normalize(vWorldNormal);
  vec3 lightDir = normalize(-vWorldPos);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);

  float ndotl = max(dot(normal, lightDir), 0.0);
  float wrapLight = clamp(dot(normal, lightDir) * 0.55 + 0.45, 0.0, 1.0);

  vec3 surfaceColor;
  float specularStrength = 0.0;

  if (uVariant < 0.5) {
    // Ice planet: pale glacier plates, cyan ridges, dark cryo-fissures
    float n1 = valueNoise3D(vLocalDir * 3.6);
    float n2 = valueNoise3D(vLocalDir * 8.4 + vec3(n1 * 1.3));
    float ridge = abs(n2 - 0.5) * 2.0;

    vec3 deepIce = vec3(0.22, 0.36, 0.52);
    vec3 glacierBlue = vec3(0.58, 0.80, 0.94);
    vec3 snowFrost = vec3(0.88, 0.95, 1.0);

    surfaceColor = mix(deepIce, glacierBlue, smoothstep(0.25, 0.72, n1));
    surfaceColor = mix(surfaceColor, snowFrost, smoothstep(0.55, 0.90, ridge));
    specularStrength = 0.25;
  } else {
    // Oceanic planet: deep sapphire ocean, turquoise shallows, drifting clouds
    float n1 = valueNoise3D(vLocalDir * 3.2);
    float n2 = valueNoise3D(vLocalDir * 7.2 + vec3(0.0, uTime * 0.04, uTime * 0.03));
    float clouds = smoothstep(0.54, 0.82, n2 * 0.7 + n1 * 0.3);

    vec3 deepOcean = vec3(0.04, 0.16, 0.34);
    vec3 turquoise = vec3(0.08, 0.52, 0.64);
    vec3 cloudWhite = vec3(0.86, 0.95, 0.99);

    surfaceColor = mix(deepOcean, turquoise, smoothstep(0.30, 0.76, n1));
    surfaceColor = mix(surfaceColor, cloudWhite, clouds * 0.72);
    specularStrength = (1.0 - clouds * 0.8) * 0.55;
  }

  vec3 halfVec = normalize(lightDir + viewDir);
  float spec = pow(max(dot(normal, halfVec), 0.0001), 24.0) * specularStrength * ndotl;

  vec3 warmBhLight = vec3(1.0, 0.78, 0.58);
  vec3 ambientCol = vec3(0.11, 0.16, 0.26);
  vec3 lit = surfaceColor * (ambientCol + warmBhLight * (ndotl * 1.15 + wrapLight * 0.22));
  lit += warmBhLight * spec;

  gl_FragColor = vec4(lit, 1.0);
}

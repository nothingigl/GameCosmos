uniform vec3 uColor;

varying vec3 vNormalView;
varying vec3 vViewDir;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
  float fresnel = pow(max(1.0 - ndotv, 0.0001), 3.0) * smoothstep(0.0, 0.35, ndotv);

  vec3 lightDir = normalize(-vWorldPos);
  float dayMask = 0.32 + 0.68 * smoothstep(-0.35, 0.70, dot(normalize(vWorldNormal), lightDir));

  float alpha = clamp(fresnel * dayMask * 1.45, 0.0, 0.85);
  gl_FragColor = vec4(uColor * (0.95 + 0.35 * dayMask), alpha);
}

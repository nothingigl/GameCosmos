varying float vRNorm;
varying float vAlpha;

void main() {
  vec2 centered = gl_PointCoord - 0.5;
  float distSq = dot(centered, centered);
  if (distSq > 0.25) discard;

  float dist = sqrt(distSq);
  float glow = smoothstep(0.5, 0.05, dist);

  vec3 outerColor = vec3(0.95, 0.36, 0.08);
  vec3 innerColor = vec3(1.0, 0.94, 0.80);
  vec3 col = mix(innerColor, outerColor, smoothstep(0.05, 0.85, vRNorm));

  gl_FragColor = vec4(col, glow * glow * vAlpha * 0.85);
}

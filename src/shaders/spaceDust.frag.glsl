varying float vAlpha;
varying float vShade;

void main() {
  vec2 centered = gl_PointCoord - 0.5;
  float distSq = dot(centered, centered);
  if (distSq > 0.25) discard;

  float glow = smoothstep(0.5, 0.08, sqrt(distSq));
  vec3 dustCol = mix(vec3(0.55, 0.78, 1.0), vec3(0.95, 0.90, 0.85), vShade);
  gl_FragColor = vec4(dustCol, glow * vAlpha);
}

varying vec3 vColor;
varying float vTwinkle;

void main() {
  vec2 centered = gl_PointCoord - 0.5;
  float distSq = dot(centered, centered);
  if (distSq > 0.25) discard;

  float dist = sqrt(distSq);
  float glow = smoothstep(0.5, 0.04, dist);
  float core = smoothstep(0.24, 0.0, dist);
  float alpha = (glow * glow * 0.65 + core * 0.55) * vTwinkle;

  vec3 col = mix(vColor, vec3(1.0), core * 0.45);
  gl_FragColor = vec4(col, alpha);
}

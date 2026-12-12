uniform float uTime;
uniform float uHorizonDot;

varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);

  // Sharp incandescent Fresnel photon ring peaking at the event horizon silhouette
  float ringDelta = (ndotv - uHorizonDot) / 0.052;
  float photonPeak = exp(-ringDelta * ringDelta);

  // Keep the event horizon core cleanly dark
  float innerMask = smoothstep(uHorizonDot + 0.12, uHorizonDot - 0.02, ndotv);

  // Soft outer orange-amber Fresnel halo decaying seamlessly to 0.0 at sphere rim
  float outerFade = smoothstep(0.0, 0.42, ndotv);
  float fresnelHalo = (outerFade * outerFade) * innerMask * pow(max(1.0 - ndotv, 0.0001), 1.85) * 1.55;

  float pulse = 0.97 + 0.03 * sin(uTime * 1.4);

  vec3 deepOrange = vec3(0.95, 0.28, 0.04);
  vec3 solarOrange = vec3(1.0, 0.62, 0.18);
  vec3 whiteCream = vec3(1.0, 0.97, 0.90);

  vec3 col = mix(deepOrange, solarOrange, clamp(fresnelHalo, 0.0, 1.0));
  col = mix(col, whiteCream, clamp(photonPeak, 0.0, 1.0));

  float alpha = clamp(photonPeak + fresnelHalo, 0.0, 1.0);
  gl_FragColor = vec4(col * (1.15 * pulse), alpha);
}

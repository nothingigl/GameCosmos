uniform float uTime;
uniform float uHorizonDot;

varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);

  // Soft incandescent Fresnel photon ring peaking near the event horizon silhouette
  float ringDelta = (ndotv - uHorizonDot) / 0.088;
  float photonPeak = exp(-ringDelta * ringDelta) * 0.58;

  // Keep the event horizon core cleanly dark
  float innerMask = smoothstep(uHorizonDot + 0.14, uHorizonDot - 0.04, ndotv);

  // Soft outer orange-amber Fresnel halo decaying smoothly to 0.0 at sphere rim
  float outerFade = smoothstep(0.0, 0.48, ndotv);
  float fresnelTerm = pow(max(1.0 - ndotv, 0.0001), 3.4);
  float fresnelHalo = (outerFade * outerFade) * innerMask * fresnelTerm * 2.2;

  float pulse = 0.97 + 0.03 * sin(uTime * 1.4);

  vec3 deepOrange = vec3(0.95, 0.28, 0.04);
  vec3 solarOrange = vec3(1.0, 0.62, 0.18);
  vec3 whiteCream = vec3(1.0, 0.97, 0.90);

  vec3 col = mix(deepOrange, solarOrange, clamp(fresnelHalo, 0.0, 1.0));
  col = mix(col, whiteCream, clamp(photonPeak * 0.85, 0.0, 1.0));

  float alpha = clamp(photonPeak + fresnelHalo, 0.0, 1.0);
  gl_FragColor = vec4(col * (0.78 * pulse), alpha);
}

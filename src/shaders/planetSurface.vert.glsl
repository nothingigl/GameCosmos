varying vec3 vLocalDir;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vLocalDir = normalize(position);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}

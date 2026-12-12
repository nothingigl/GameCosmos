varying vec2 vLocalPos;
varying vec3 vWorldPos;

void main() {
  vLocalPos = position.xy;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}

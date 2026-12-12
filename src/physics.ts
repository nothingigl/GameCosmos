import { EVENT_HORIZON_RADIUS } from './objects/BlackHole';

export const GRAVITATIONAL_PARAMETER = 36.0;
export const INITIAL_ORBIT_RADIUS = 9.5;
export const MAX_THRUST_ACCEL = 1.45;
export const TURN_SPEED = 2.4;
export const PHYSICS_FIXED_DT = 1 / 120;
export const MAX_PHYSICS_SUBSTEPS = 8;
export const TRAJECTORY_STEPS = 120;
export const TRAJECTORY_STEP_DT = 0.22;

const TRAJECTORY_SUBSTEPS = 4;
const EVENT_HORIZON_RADIUS_SQ = EVENT_HORIZON_RADIUS * EVENT_HORIZON_RADIUS;

export interface ShipPhysicsState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
}

export interface ShipControlInput {
  turn: number;
  throttle: number;
}

export interface TelemetryData {
  speed: number;
  distance: number;
  timeDilation: number;
  throttle: number;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function resetToCircularOrbit(state: ShipPhysicsState): void {
  const circularSpeed = Math.sqrt(GRAVITATIONAL_PARAMETER / INITIAL_ORBIT_RADIUS);
  state.x = 0;
  state.z = INITIAL_ORBIT_RADIUS;
  state.vx = circularSpeed;
  state.vz = 0;
  state.heading = Math.PI * 0.5;
}

export function createInitialShipState(): ShipPhysicsState {
  const state: ShipPhysicsState = {
    x: 0,
    z: INITIAL_ORBIT_RADIUS,
    vx: 0,
    vz: 0,
    heading: Math.PI * 0.5,
  };
  resetToCircularOrbit(state);
  return state;
}

/**
 * Advances ship state by one fixed timestep using Symplectic Euler in the Y=0 plane.
 * Returns true if the ship crossed the Event Horizon and was reset to circular orbit.
 */
export function stepShipPhysics(
  state: ShipPhysicsState,
  input: ShipControlInput,
  dt: number
): boolean {
  const turn = clamp(input.turn, -1, 1);
  if (turn !== 0) {
    state.heading = wrapAngle(state.heading + turn * TURN_SPEED * dt);
  }

  const rSq = state.x * state.x + state.z * state.z;
  if (rSq <= EVENT_HORIZON_RADIUS_SQ) {
    resetToCircularOrbit(state);
    return true;
  }

  const r = Math.sqrt(rSq);
  const invR3 = 1 / (rSq * r);
  let ax = -GRAVITATIONAL_PARAMETER * state.x * invR3;
  let az = -GRAVITATIONAL_PARAMETER * state.z * invR3;

  const throttle = clamp(input.throttle, 0, 1);
  if (throttle > 0) {
    const thrust = throttle * MAX_THRUST_ACCEL;
    ax += Math.sin(state.heading) * thrust;
    az += Math.cos(state.heading) * thrust;
  }

  // Symplectic Euler: velocity first, then position using updated velocity
  state.vx += ax * dt;
  state.vz += az * dt;
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  const nextRSq = state.x * state.x + state.z * state.z;
  if (nextRSq <= EVENT_HORIZON_RADIUS_SQ) {
    resetToCircularOrbit(state);
    return true;
  }

  return false;
}

export function computeTimeDilation(
  distance: number,
  schwarzschildRadius: number = EVENT_HORIZON_RADIUS
): number {
  const safeDistance = Math.max(distance, 0.0001);
  return Math.sqrt(Math.max(0.01, 1 - schwarzschildRadius / safeDistance));
}

/**
 * Predicts future ballistic trajectory (gravity + inertia only, zero allocations).
 * Writes XYZ triples into `outPositions` and returns the active vertex count.
 */
export function predictTrajectory(
  state: ShipPhysicsState,
  outPositions: Float32Array,
  steps: number = TRAJECTORY_STEPS,
  stepDt: number = TRAJECTORY_STEP_DT,
  yOffset: number = 0.03
): number {
  let x = state.x;
  let z = state.z;
  let vx = state.vx;
  let vz = state.vz;

  outPositions[0] = x;
  outPositions[1] = yOffset;
  outPositions[2] = z;

  let vertexCount = 1;
  const subDt = stepDt / TRAJECTORY_SUBSTEPS;

  for (let i = 0; i < steps; i += 1) {
    for (let s = 0; s < TRAJECTORY_SUBSTEPS; s += 1) {
      const rSq = x * x + z * z;
      if (rSq <= EVENT_HORIZON_RADIUS_SQ) {
        const r = Math.max(Math.sqrt(rSq), 0.0001);
        const clampScale = EVENT_HORIZON_RADIUS / r;
        const idx = vertexCount * 3;
        outPositions[idx] = x * clampScale;
        outPositions[idx + 1] = yOffset;
        outPositions[idx + 2] = z * clampScale;
        return vertexCount + 1;
      }

      const r = Math.sqrt(rSq);
      const factor = -GRAVITATIONAL_PARAMETER / (rSq * r);
      vx += x * factor * subDt;
      vz += z * factor * subDt;
      x += vx * subDt;
      z += vz * subDt;
    }

    const rSqAfter = x * x + z * z;
    if (rSqAfter <= EVENT_HORIZON_RADIUS_SQ) {
      const r = Math.max(Math.sqrt(rSqAfter), 0.0001);
      const clampScale = EVENT_HORIZON_RADIUS / r;
      const idx = vertexCount * 3;
      outPositions[idx] = x * clampScale;
      outPositions[idx + 1] = yOffset;
      outPositions[idx + 2] = z * clampScale;
      return vertexCount + 1;
    }

    const idx = vertexCount * 3;
    outPositions[idx] = x;
    outPositions[idx + 1] = yOffset;
    outPositions[idx + 2] = z;
    vertexCount += 1;
  }

  return vertexCount;
}

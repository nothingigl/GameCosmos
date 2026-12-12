import type { UpgradeMultipliers } from './game/ProgressStore';
import { EVENT_HORIZON_RADIUS } from './objects/BlackHole';

export const INITIAL_SHIP_RADIUS = 28.0;
export const GRAVITY_STRENGTH = 22500.0;
export const NORMAL_THRUST_ACCEL = 16.0;
export const BOOST_THRUST_ACCEL = 34.0;
export const ACTIVE_DAMPING = 1.35;
export const IDLE_DAMPING = 2.9;
export const HEADING_TURN_RESPONSE = 9.5;
export const MAX_ABSOLUTE_SPEED = 52.0;
export const PHYSICS_FIXED_DT = 1 / 120;
export const MAX_PHYSICS_SUBSTEPS = 8;

const EVENT_HORIZON_RADIUS_SQ = EVENT_HORIZON_RADIUS * EVENT_HORIZON_RADIUS;

export interface ShipPhysicsState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  bankRoll: number;
  enginePower: number;
  boostAmount: number;
}

export interface ShipControlInput {
  moveX: number;
  moveZ: number;
  boost: boolean;
}

export interface TelemetryData {
  speed: number;
  distance: number;
  timeDilation: number;
  boosting: boolean;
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

export function resetShipState(state: ShipPhysicsState): void {
  state.x = 0;
  state.z = INITIAL_SHIP_RADIUS;
  state.vx = 0;
  state.vz = 0;
  state.heading = Math.PI;
  state.bankRoll = 0;
  state.enginePower = 0;
  state.boostAmount = 0;
}

export function createInitialShipState(): ShipPhysicsState {
  const state: ShipPhysicsState = {
    x: 0,
    z: INITIAL_SHIP_RADIUS,
    vx: 0,
    vz: 0,
    heading: Math.PI,
    bankRoll: 0,
    enginePower: 0,
    boostAmount: 0,
  };
  resetShipState(state);
  return state;
}

/**
 * Semi-arcade 2.5D flight integrator in the Y=0 plane with inertial dampeners,
 * upgradeable thrust multipliers, and steep inverse-cube black-hole tidal pull.
 * Returns true when the ship crosses the Event Horizon and is reset.
 */
export function stepShipPhysics(
  state: ShipPhysicsState,
  input: ShipControlInput,
  dt: number,
  multipliers?: UpgradeMultipliers
): boolean {
  const rSq = state.x * state.x + state.z * state.z;
  if (rSq <= EVENT_HORIZON_RADIUS_SQ) {
    resetShipState(state);
    return true;
  }

  const r = Math.sqrt(rSq);
  const invR = 1 / r;
  const gravMag = GRAVITY_STRENGTH / (rSq * r);
  let ax = -state.x * invR * gravMag;
  let az = -state.z * invR * gravMag;

  const joyMagRaw = Math.sqrt(input.moveX * input.moveX + input.moveZ * input.moveZ);
  const joyMag = joyMagRaw > 1 ? 1 : joyMagRaw;
  const hasStick = joyMag > 0.04;

  let targetBank = 0;
  let thrustDirX = Math.sin(state.heading);
  let thrustDirZ = Math.cos(state.heading);

  if (hasStick) {
    const invJoy = 1 / joyMagRaw;
    thrustDirX = input.moveX * invJoy;
    thrustDirZ = input.moveZ * invJoy;

    const targetHeading = Math.atan2(thrustDirX, thrustDirZ);
    const diff = wrapAngle(targetHeading - state.heading);
    state.heading = wrapAngle(
      state.heading + diff * Math.min(1, HEADING_TURN_RESPONSE * dt)
    );
    targetBank = -clamp(diff, -1.2, 1.2) * 0.42;
  }

  state.bankRoll += (targetBank - state.bankRoll) * Math.min(1, 10.0 * dt);

  const engineMul = multipliers ? multipliers.engine : 1;
  const boostMul = multipliers ? multipliers.boost : 1;

  const isThrusting = input.boost || hasStick;
  if (input.boost) {
    const boostAccel = BOOST_THRUST_ACCEL * engineMul * boostMul;
    ax += thrustDirX * boostAccel;
    az += thrustDirZ * boostAccel;
  } else if (hasStick) {
    const accel = NORMAL_THRUST_ACCEL * engineMul * joyMag;
    ax += thrustDirX * accel;
    az += thrustDirZ * accel;
  }

  state.vx += ax * dt;
  state.vz += az * dt;

  const dampingFactor = Math.exp(
    -(isThrusting ? ACTIVE_DAMPING : IDLE_DAMPING) * dt
  );
  state.vx *= dampingFactor;
  state.vz *= dampingFactor;

  const speedSq = state.vx * state.vx + state.vz * state.vz;
  if (speedSq > MAX_ABSOLUTE_SPEED * MAX_ABSOLUTE_SPEED) {
    const scale = MAX_ABSOLUTE_SPEED / Math.sqrt(speedSq);
    state.vx *= scale;
    state.vz *= scale;
  }

  const targetEnginePower = input.boost ? 1 : hasStick ? joyMag : 0;
  const targetBoostAmount = input.boost ? 1 : 0;
  state.enginePower += (targetEnginePower - state.enginePower) * Math.min(1, 12.0 * dt);
  state.boostAmount += (targetBoostAmount - state.boostAmount) * Math.min(1, 10.0 * dt);

  state.x += state.vx * dt;
  state.z += state.vz * dt;

  const nextRSq = state.x * state.x + state.z * state.z;
  if (nextRSq <= EVENT_HORIZON_RADIUS_SQ) {
    resetShipState(state);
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

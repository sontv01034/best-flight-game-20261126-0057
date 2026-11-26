// Ridge Runner — the flight model and the run: an arcade sim with a
// throttle, banked turns, a stall, fuel, rings, landings and crashes.
// Everything the HUD and the screenshots show comes from this state.
import * as THREE from 'three';
import { COURSE, FUEL, PLANE, RING_COUNT, RING_RADIUS, RUNWAY, SCORE, STEP, WORLD } from './config.js';
import { angleDelta, clamp, lerp } from './random.js';
import { courseDistance } from './terrain.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_CRASH = 2;
export const EVENT_LANDED = 4;
export const EVENT_FUEL_LOW = 8;
export const EVENT_ENGINE_OUT = 16;

export const MODE_RING = 'ring';
export const MODE_FREE = 'free';

const MAX_BANK = 1.05;
const MAX_PITCH_UP = 0.55;
const MAX_PITCH_DOWN = -0.5;

export function createFlight(heightAt, rings) {
  const state = {
    mode: MODE_RING,
    status: 'ready', // ready | flying | crashed | landed
    pos: new THREE.Vector3(RUNWAY.x, RUNWAY.elevation + 1.6, RUNWAY.z + 110),
    heading: 0, // 0 = north (-Z); grows clockwise
    pitch: 0,
    bank: 0,
    speed: 0,
    throttle: 0,
    fuel: FUEL.start,
    score: 0,
    ringsPassed: 0,
    time: 0,
    distance: 0,
    crashSpeed: 0,
    landedCleanly: false,
    airborne: false, // true once the plane has actually left the ground
    fuelLowWarned: false,
    engineOutWarned: false,
    message: '',
    messageUntil: 0,
  };

  function reset(mode) {
    state.mode = mode;
    state.status = 'ready';
    state.pos.set(RUNWAY.x, RUNWAY.elevation + 1.6, RUNWAY.z + 110);
    state.heading = 0;
    state.pitch = 0;
    state.bank = 0;
    state.speed = 0;
    state.throttle = 0;
    state.fuel = FUEL.start;
    state.score = 0;
    state.ringsPassed = 0;
    state.time = 0;
    state.distance = 0;
    state.crashSpeed = 0;
    state.landedCleanly = false;
    state.airborne = false;
    state.fuelLowWarned = false;
    state.engineOutWarned = false;
    state.message = '';
    state.messageUntil = 0;
    for (const entry of rings.meshes) entry.passed = false;
    rings.setNext(0);
  }

  function forwardVector() {
    const cp = Math.cos(state.pitch);
    return new THREE.Vector3(
      Math.sin(state.heading) * cp,
      Math.sin(state.pitch),
      -Math.cos(state.heading) * cp,
    );
  }

  function say(text, seconds) {
    state.message = text;
    state.messageUntil = state.time + seconds;
  }

  function step(dt, input) {
    if (state.status !== 'flying') return EVENT_NONE;
    let events = EVENT_NONE;
    state.time += dt;

    // --- Throttle -----------------------------------------------------------
    if (typeof input.throttleValue === 'number') {
      state.throttle = clamp(input.throttleValue, 0, 1);
    } else {
      state.throttle = clamp(state.throttle + (input.throttleDelta() ?? 0) * dt * 0.45, 0, 1);
    }
    if (state.fuel <= 0) {
      state.throttle = 0;
      if (!state.engineOutWarned) {
        state.engineOutWarned = true;
        events |= EVENT_ENGINE_OUT;
        say('ENGINE OUT — out of fuel, glide to the runway!', 4);
      }
    }

    // --- Speed: throttle pulls toward its top speed, climbing costs speed ---
    const target = state.throttle * PLANE.maxSpeed;
    const rate = target > state.speed ? PLANE.accel : PLANE.accel * 1.4;
    state.speed += clamp(target - state.speed, -rate * dt, rate * dt);
    state.speed -= Math.sin(state.pitch) * 5.5 * dt;
    state.speed = clamp(state.speed, 0, PLANE.maxSpeed + 18);

    // --- Attitude: banked turns, pitch authority, gentle auto-level --------
    const rollInput = clamp(input.roll(), -1, 1);
    const pitchInput = clamp(input.pitch(), -1, 1);
    const targetBank = rollInput * MAX_BANK;
    state.bank = lerp(state.bank, targetBank, clamp(dt * 3.2, 0, 1));
    if (rollInput === 0) state.bank = lerp(state.bank, 0, clamp(dt * 0.9, 0, 1));
    const pitchAuthority = clamp(state.speed / PLANE.minSpeed, 0.25, 1);
    state.pitch += pitchInput * PLANE.pitchRate * pitchAuthority * dt;
    if (pitchInput === 0) state.pitch = lerp(state.pitch, 0, clamp(dt * 0.55, 0, 1));
    state.pitch = clamp(state.pitch, MAX_PITCH_DOWN, MAX_PITCH_UP);
    state.heading += Math.sin(state.bank) * PLANE.turnRate * (state.speed / PLANE.maxSpeed) * dt * 2.4;

    // --- Position ------------------------------------------------------------
    const groundBefore = heightAt(state.pos.x, state.pos.z);
    const aglBefore = state.pos.y - groundBefore;
    const forward = forwardVector();
    const stepDistance = state.speed * dt;
    state.pos.addScaledVector(forward, stepDistance);
    state.distance += stepDistance;
    // Stall: below flying speed the wing quits and the plane sinks — but only
    // in the air; on its gear the plane rolls, it does not sink.
    if (aglBefore > 1.7 && state.speed < PLANE.minSpeed) {
      state.pos.y -= (PLANE.minSpeed - state.speed) * 0.55 * dt;
    }

    // --- Fuel ----------------------------------------------------------------
    if (state.mode === MODE_RING) {
      state.fuel -= (FUEL.baseDrain + FUEL.drainPerSecond * state.throttle) * dt;
      state.fuel = Math.max(0, state.fuel);
      if (state.fuel < 25 && !state.fuelLowWarned) {
        state.fuelLowWarned = true;
        events |= EVENT_FUEL_LOW;
        say('LOW FUEL — a ring refuels you +22', 3.5);
      }
    }

    // --- Rings ---------------------------------------------------------------
    if (state.mode === MODE_RING && state.ringsPassed < RING_COUNT) {
      const next = rings.meshes[state.ringsPassed];
      const d = state.pos.distanceTo(next.ring.position);
      if (d < RING_RADIUS * 0.95) {
        next.passed = true;
        state.ringsPassed += 1;
        state.score += SCORE.ring;
        state.fuel = Math.min(100, state.fuel + FUEL.ringBonus);
        rings.setNext(state.ringsPassed);
        events |= EVENT_RING;
        say(`RING ${state.ringsPassed}/${RING_COUNT}  +${SCORE.ring}   fuel +${FUEL.ringBonus}`, 2.5);
      }
    }
    if (state.mode === MODE_FREE) {
      state.score = Math.floor(state.distance / 10);
    }

    // --- Soft world edge: steer back toward the valley ----------------------
    const radius = Math.hypot(state.pos.x, state.pos.z);
    if (radius > 1320) {
      const home = Math.atan2(-state.pos.x, state.pos.z);
      state.heading += angleDelta(state.heading, home) * clamp(dt * 0.8, 0, 1);
      if (state.time % 1 < dt * 2) say('Turn back — edge of the valley', 1.5);
    }
    if (state.pos.y > 620) {
      state.pos.y = 620;
      state.pitch = Math.min(state.pitch, 0);
    }

    // --- Ground ---------------------------------------------------------------
    const ground = heightAt(state.pos.x, state.pos.z);
    if (state.pos.y - ground > 10) state.airborne = true;
    const overRunway =
      Math.abs(state.pos.x - RUNWAY.x) < RUNWAY.width / 2 - 2 &&
      Math.abs(state.pos.z - RUNWAY.z) < RUNWAY.length / 2;
    const lowSpeed = state.speed < 30;
    const level = Math.abs(state.pitch) < 0.2 && Math.abs(state.bank) < 0.25;
    const gentle = state.pos.y - ground < 3.2;
    if (state.airborne && overRunway && lowSpeed && level && gentle && state.pos.y <= RUNWAY.elevation + 3.4) {
      state.status = 'landed';
      state.landedCleanly = true;
      state.pos.y = RUNWAY.elevation + 1.6;
      state.speed = Math.min(state.speed, 12);
      const fuelBonus = state.mode === MODE_RING ? Math.round(state.fuel) * SCORE.fuelBonusPerPoint : 0;
      const timeBonus =
        state.mode === MODE_RING && state.ringsPassed >= RING_COUNT
          ? Math.max(0, Math.round((SCORE.parSeconds - state.time) * SCORE.timeBonusPerSecond))
          : 0;
      state.score += SCORE.landing + fuelBonus + timeBonus;
      events |= EVENT_LANDED;
      say(`LANDED! +${SCORE.landing}  fuel +${fuelBonus}  time +${timeBonus}`, 6);
      return events;
    }
    if (state.pos.y < ground + 1.6) {
      if (state.airborne) {
        // Flew into the ground: a crash.
        state.status = 'crashed';
        state.crashSpeed = state.speed;
        state.pos.y = ground + 1.2;
        events |= EVENT_CRASH;
        return events;
      }
      // Still on its gear (takeoff roll, taxi): rest on the ground.
      state.pos.y = ground + 1.6;
    }
    return events;
  }

  /** Chase camera: behind and above the plane, looking down the nose. */
  function chaseCamera(camera, dt, shake) {
    const forward = forwardVector();
    const wanted = state.pos
      .clone()
      .addScaledVector(forward, -15)
      .add(new THREE.Vector3(0, 4.6, 0));
    const k = 1 - Math.exp(-dt * 4.5);
    camera.position.lerp(wanted, k);
    if (shake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
    }
    const look = state.pos.clone().addScaledVector(forward, 26).add(new THREE.Vector3(0, 0.5, 0));
    camera.lookAt(look);
  }

  /** Title camera: slow orbit around the parked plane on the runway. */
  function titleCamera(camera, time) {
    const angle = time * 0.12;
    const centre = new THREE.Vector3(RUNWAY.x, RUNWAY.elevation + 2, RUNWAY.z + 110);
    camera.position.set(
      centre.x + Math.sin(angle) * 26,
      centre.y + 7 + Math.sin(time * 0.3) * 1.5,
      centre.z + Math.cos(angle) * 26,
    );
    camera.lookAt(centre.x, centre.y + 1, centre.z - 20);
  }

  /** Where the next ring is, for the HUD arrow. */
  function nextRing() {
    if (state.mode !== MODE_RING || state.ringsPassed >= RING_COUNT) return null;
    return rings.meshes[state.ringsPassed].ring.position;
  }

  function headingDegrees() {
    return ((state.heading * 180) / Math.PI % 360 + 360) % 360;
  }

  return {
    state,
    reset,
    step,
    chaseCamera,
    titleCamera,
    nextRing,
    headingDegrees,
    groundAt: (x, z) => heightAt(x, z),
    courseDistance,
    STEP,
  };
}

// Re-exported so main.js can step in fixed increments without importing config.
export { STEP };

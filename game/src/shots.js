// Ridge Runner — the screenshot scenes behind ?shot=start|play|ring|land.
// Each one plays the real rules forward from a fresh run for a fixed number
// of steps, steered by a simple autopilot (bank toward the next ring, climb
// or descend toward its height), so the frame is what a real flight looks
// like and the same seed always gives the same frame.
import { MODE_RING, STEP } from './flight.js';
import { RUNWAY } from './config.js';
import { angleDelta, clamp } from './random.js';

const PLAY_SECONDS = 24;
const RING_SECONDS = 40;
const LAND_SECONDS = 55;

/**
 * A pilot that flies toward a point: bank into the heading error, pitch
 * toward the height error, and hold a steady throttle.
 */
export function createShotPilot(flight) {
  const pilot = {
    rollValue: 0,
    pitchValue: 0,
    throttleValue: 0.72,
    target: null,
    mouse: { x: 0, y: 0, active: false },
    roll() {
      return this.rollValue;
    },
    pitch() {
      return this.pitchValue;
    },
    throttleDelta() {
      return 0;
    },
    takeActions() {
      return 0;
    },
  };

  /** Steer toward `target` ({x, y, z}) for one step. */
  function steer(target, throttle) {
    const s = flight.state;
    const dx = target.x - s.pos.x;
    const dz = target.z - s.pos.z;
    const desiredHeading = Math.atan2(dx, -dz);
    const error = angleDelta(s.heading, desiredHeading);
    pilot.rollValue = clamp(error * 1.6, -1, 1);
    const altError = target.y - s.pos.y;
    const vy = Math.sin(s.pitch) * s.speed;
    // Vertical-speed damping keeps the climb from overshooting the ring.
    pilot.pitchValue = clamp(altError * 0.02 - vy * 0.03, -0.6, 0.6);
    pilot.throttleValue = throttle;
  }

  /** Fly the ring course: the next ring is always the target. */
  function flyRings() {
    const next = flight.nextRing();
    if (!next) {
      // All rings done: head home to the runway.
      steer({ x: RUNWAY.x, y: RUNWAY.elevation + 30, z: RUNWAY.z }, 0.5);
      return;
    }
    steer(next, 0.72);
  }

  /** Fly a landing: a shallow glide slope onto the runway, then flare. */
  function flyLanding() {
    const s = flight.state;
    const dist = Math.hypot(s.pos.x - RUNWAY.x, s.pos.z - RUNWAY.z);
    const vy = Math.sin(s.pitch) * s.speed;
    if (dist < 130 && s.pos.y < RUNWAY.elevation + 14) {
      // Flare: level off, throttle back, bleed speed below 30.
      pilot.rollValue = clamp(angleDelta(s.heading, 0) * 1.6, -1, 1);
      pilot.pitchValue = clamp(0.1 - vy * 0.06, -0.2, 0.25);
      pilot.throttleValue = 0.18;
      return;
    }
    // Glide slope: 6 m over the threshold, rising 6 m per 100 m out.
    const glideAlt = RUNWAY.elevation + 6 + Math.max(0, dist - 150) * 0.06;
    const altError = glideAlt - s.pos.y;
    pilot.rollValue = clamp(angleDelta(s.heading, 0) * 1.6, -1, 1);
    // Vertical-speed damping keeps the descent from overshooting the slope.
    pilot.pitchValue = clamp(altError * 0.02 - vy * 0.05, -0.45, 0.35);
    pilot.throttleValue = 0.45;
  }

  return { pilot, flyRings, flyLanding };
}

/**
 * Set the flight to the named scene and return the screen to show over it.
 * Screens: 'title' | 'play' | 'landed' | 'crashed'.
 */
export function stageShot(name, flight, pilot) {
  flight.reset(MODE_RING);
  const s = flight.state;

  if (name === 'land') {
    // Start on final approach, 250 m south of the runway, already on the
    // glide slope and lined up.
    s.status = 'flying';
    s.pos.set(RUNWAY.x, RUNWAY.elevation + 16, RUNWAY.z + 250);
    s.heading = 0;
    s.speed = 34;
    s.throttle = 0.45;
    for (let i = 0; i < LAND_SECONDS / STEP; i += 1) {
      pilot.flyLanding();
      flight.step(STEP, pilot.pilot);
      if (s.status !== 'flying') break;
    }
    return { screen: s.status === 'landed' ? 'landed' : s.status === 'crashed' ? 'crashed' : 'play' };
  }

  if (name === 'ring') {
    s.status = 'flying';
    s.throttle = 0.72;
    s.speed = 30;
    for (let i = 0; i < RING_SECONDS / STEP; i += 1) {
      pilot.flyRings();
      flight.step(STEP, pilot.pilot);
      if (s.status !== 'flying') break;
      if (s.ringsPassed >= 2) break;
    }
    return { screen: s.status === 'crashed' ? 'crashed' : 'play' };
  }

  if (name === 'play') {
    s.status = 'flying';
    s.throttle = 0.72;
    s.speed = 30;
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      pilot.flyRings();
      flight.step(STEP, pilot.pilot);
      if (s.status !== 'flying') break;
    }
    return { screen: s.status === 'crashed' ? 'crashed' : 'play' };
  }

  // 'start' (and anything else): the plane parked on the runway, title up.
  return { screen: 'title' };
}

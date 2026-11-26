// Ridge Runner — boot and the one loop: input is read every frame, the
// flight advances in fixed 1/60 s steps, the chase camera follows, and the
// HUD paints the instruments. Screens: title, play, paused, crashed, landed.
//
// ?seed=N fixes the valley. ?shot=start|play|ring|land (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import * as THREE from 'three';
import { BEST_KEY, MUTE_KEY, RING_COUNT, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTerrain } from './terrain.js';
import { createPlane } from './plane.js';
import { createRings } from './rings.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { EVENT_CRASH, EVENT_LANDED, EVENT_RING, MODE_FREE, MODE_RING, createFlight } from './flight.js';
import { createHud } from './hud.js';
import { createShotPilot, stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');
const titlePanel = document.getElementById('title-panel');
const pausePanel = document.getElementById('pause-panel');
const endPanel = document.getElementById('end-panel');
const endTitle = document.getElementById('end-title');
const endLines = document.getElementById('end-lines');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd4ef);
scene.fog = new THREE.Fog(0xcfe6f2, 500, 2600);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 6000);
camera.position.set(0, 60, 960);

const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
sun.position.set(600, 900, 400);
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x5d6b4a, 1.1));

const terrain = createTerrain(seed);
scene.add(terrain.group);
const rings = createRings();
scene.add(rings.group);
const plane = createPlane();
scene.add(plane.group);
const flight = createFlight(terrain.heightAt, rings);
const hud = createHud(hudCanvas);
const audio = createAudio();
// Debug handle for live testing (score, status, position): read-only view.
window.__ridge = { state: flight.state };

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  hud.resize();
});

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function showPanel(which) {
  titlePanel.classList.toggle('hidden', which !== 'title');
  pausePanel.classList.toggle('hidden', which !== 'paused');
  endPanel.classList.toggle('hidden', which !== 'end');
  hudCanvas.classList.toggle('hidden', which === 'title');
}

function placePlaneMesh(time) {
  const s = flight.state;
  plane.group.position.copy(s.pos);
  plane.group.rotation.set(s.pitch, -s.heading, -s.bank, 'YXZ');
  const spin = s.status === 'flying' ? 4 + s.throttle * 42 + s.speed * 0.4 : 0;
  plane.propeller.rotation.z += spin * (1 / 60);
  void time;
}

function renderFrame(time) {
  rings.update(time, flight.state.ringsPassed);
  terrain.update(1 / 60);
  placePlaneMesh(time);
  renderer.render(scene, camera);
  if (flight.state.status === 'flying' || flight.state.status === 'crashed' || flight.state.status === 'landed') {
    flight.state.best = readBest();
    hud.draw(flight.state, flight.headingDegrees(), camera, flight.nextRing(), flight.state.message);
  }
}

function runShot(name) {
  document.body.classList.add('shot');
  const pilot = createShotPilot(flight);
  const staged = stageShot(name, flight, pilot);
  const screen = staged.screen;
  const s = flight.state;
  if (screen === 'title') {
    showPanel('title');
    flight.titleCamera(camera, 8);
  } else {
    showPanel('none');
    // Snap the chase camera behind the plane (a lerp from the title camera
    // would still be hundreds of metres out after a long flight).
    flight.chaseCamera(camera, 5, 0);
    for (let i = 0; i < 5; i += 1) flight.chaseCamera(camera, 1 / 60, 0);
    if (screen === 'landed') {
      // Slide the camera sideways but keep looking down the runway, so the
      // parked plane sits left of the results panel instead of behind it.
      camera.position.x += 20;
      camera.lookAt(s.pos.x, s.pos.y + 0.5, s.pos.z - 26);
    }
  }
  if (screen === 'landed' || screen === 'crashed') {
    showPanel('end');
    endTitle.textContent = screen === 'landed' ? 'Landed!' : 'Crashed!';
    endLines.innerHTML =
      `<p>Score <strong>${s.score}</strong> &nbsp;·&nbsp; Rings ${s.ringsPassed}/${RING_COUNT} &nbsp;·&nbsp; Time ${Math.floor(s.time)}s</p>` +
      `<p class="muted">Press R to fly again.</p>`;
  }
  let painted = 0;
  function paint() {
    renderFrame(8);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  let shake = 0;
  let mode = MODE_RING;

  flight.reset(MODE_RING);
  showPanel('title');
  announce('Ridge Runner. Fly the Kestrel through the rings and land on the airstrip.');

  function startRun(nextMode) {
    mode = nextMode;
    audio.ensure();
    flight.reset(mode);
    flight.state.status = 'flying';
    flight.state.throttle = 0.55;
    accumulator = 0;
    shake = 0;
    screen = 'play';
    showPanel('none');
    announce(mode === MODE_RING ? 'Ring run. Nine rings, then land.' : 'Free flight. Fly anywhere, land when you like.');
  }

  function endRun(title, crashed) {
    screen = crashed ? 'crashed' : 'landed';
    if (flight.state.score > best) {
      best = flight.state.score;
      saveBest(best);
    }
    showPanel('end');
    endTitle.textContent = title;
    const s = flight.state;
    endLines.innerHTML =
      `<p>Score <strong>${s.score}</strong> &nbsp;·&nbsp; Best ${best}</p>` +
      `<p>Rings ${s.ringsPassed}/9 &nbsp;·&nbsp; Time ${Math.floor(s.time)}s &nbsp;·&nbsp; Distance ${(s.distance / 1000).toFixed(1)} km</p>` +
      `<p class="muted">Press R to fly again, or Space for a new run.</p>`;
    announce(`${title} Score ${s.score}. Best ${best}.`);
  }

  document.getElementById('btn-ring').addEventListener('click', () => startRun(MODE_RING));
  document.getElementById('btn-free').addEventListener('click', () => startRun(MODE_FREE));
  document.getElementById('btn-resume').addEventListener('click', () => {
    screen = 'play';
    showPanel('none');
  });
  document.getElementById('btn-again').addEventListener('click', () => startRun(mode));
  document.getElementById('btn-title').addEventListener('click', () => {
    screen = 'title';
    flight.reset(mode);
    showPanel('title');
  });
  document.getElementById('btn-title-2').addEventListener('click', () => {
    screen = 'title';
    flight.reset(mode);
    showPanel('title');
  });
  document.getElementById('btn-mute').addEventListener('click', (event) => {
    const muted = audio.toggleMute();
    event.currentTarget.textContent = muted ? 'Sound: off (M)' : 'Sound: on (M)';
  });
  try {
    if (window.localStorage.getItem(MUTE_KEY) === '1') {
      document.getElementById('btn-mute').textContent = 'Sound: off (M)';
    }
  } catch {
    // Storage can be off.
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      document.getElementById('btn-mute').textContent = muted ? 'Sound: off (M)' : 'Sound: on (M)';
    }
    if (actions & ACTION_CONFIRM) {
      audio.ensure();
      if (screen === 'title') startRun(MODE_RING);
      else if (screen === 'crashed' || screen === 'landed') startRun(mode);
      else if (screen === 'paused') {
        screen = 'play';
        showPanel('none');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === 'play') {
        screen = 'paused';
        showPanel('paused');
        announce('Paused.');
      } else if (screen === 'paused') {
        screen = 'play';
        showPanel('none');
        announce('Flying.');
      }
    }
    if (actions & ACTION_RESTART) {
      if (screen === 'play' || screen === 'paused' || screen === 'crashed' || screen === 'landed') startRun(mode);
    }
  }

  function step() {
    const events = flight.step(STEP, input);
    if (events & EVENT_RING) audio.ring();
    if (events & EVENT_CRASH) {
      audio.crash();
      shake = 1.4;
      endRun('Crashed!', true);
    } else if (events & EVENT_LANDED) {
      audio.thud();
      endRun('Landed!', false);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    elapsed += dt;
    handleActions();
    audio.update(flight.state.throttle, flight.state.speed / 58, flight.state.status === 'flying');
    if (screen === 'title') {
      flight.titleCamera(camera, elapsed);
    } else if (screen === 'play') {
      accumulator += dt;
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== 'play') break;
      }
      flight.chaseCamera(camera, dt, shake);
    }
    shake = Math.max(0, shake - dt * 1.8);
    renderFrame(elapsed);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      showPanel('paused');
      announce('Paused.');
    }
  });

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

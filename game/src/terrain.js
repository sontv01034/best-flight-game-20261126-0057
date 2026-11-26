// Ridge Runner — the alpine valley: terrain mesh, lake, forest, rocks,
// clouds, and the mountain airstrip. heightAt() is the single source of
// truth for the ground: the mesh, the trees and the flight collision all
// read it, so the plane can never fly through a hill the player sees.
import * as THREE from 'three';
import { COURSE, PALETTE, RUNWAY, WORLD } from './config.js';
import { clamp, createRandom, lerp, makeFbm, makeRidged, smoothstep } from './random.js';

const LAKE = { x: -720, z: 420, rx: 260, ry: 190 };

/** Distance from (x, z) to the course polyline, plus the nearest leg and its t. */
export function courseDistance(x, z) {
  let best = { dist: Infinity, leg: 0, t: 0 };
  for (let i = 0; i < COURSE.length - 1; i += 1) {
    const a = COURSE[i];
    const b = COURSE[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 === 0 ? 0 : clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.dist) best = { dist: d, leg: i, t };
  }
  return best;
}

/** Distance from (x, z) to the runway centreline segment. */
function runwayDistance(x, z) {
  const half = RUNWAY.length / 2;
  const dz = clamp(z - RUNWAY.z, -half, half);
  return Math.hypot(x - RUNWAY.x, z - (RUNWAY.z + dz));
}

/** Height of the ground at (x, z), in metres. */
export function makeHeightAt(seed) {
  const fbm = makeFbm(seed + 11);
  const ridged = makeRidged(seed + 77);
  const meadow = makeFbm(seed + 131);
  return function heightAt(x, z) {
    const near = courseDistance(x, z);
    // Valley floor follows the course, gently descending north.
    const a = COURSE[near.leg];
    const b = COURSE[near.leg + 1];
    const floorAlt = lerp(a.alt, b.alt, near.t) - 34;
    // Rolling hills plus sharp ridges that only rise away from the valley.
    const hills = fbm(x * 0.0016, z * 0.0016, 4) * 34;
    const ridge = ridged(x * 0.0011 + 5.2, z * 0.0011 + 2.7, 4);
    const far = 46 + hills * 0.7 + Math.pow(ridge, 1.7) * 330 + meadow(x * 0.004, z * 0.004, 2) * 6;
    let h = lerp(floorAlt, far, smoothstep(130, 640, near.dist));
    // A lake basin in the western lowland.
    const lakeD = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.ry);
    h = lerp(h, 12, smoothstep(1.15, 0.55, lakeD));
    // Flat apron around the airstrip.
    h = lerp(RUNWAY.elevation, h, smoothstep(46, 190, runwayDistance(x, z)));
    return h;
  };
}

function slopeAt(heightAt, x, z) {
  const e = 6;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

export function createTerrain(seed) {
  const heightAt = makeHeightAt(seed);
  const rand = createRandom(seed + 999);
  const group = new THREE.Group();
  group.name = 'terrain';

  // --- Ground mesh with vertex colours -------------------------------------
  const size = WORLD.size;
  const segments = WORLD.segments;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colours = new Float32Array(positions.count * 3);
  const grass = new THREE.Color(PALETTE.grass);
  const meadow = new THREE.Color(PALETTE.meadow);
  const rock = new THREE.Color(PALETTE.rock);
  const snow = new THREE.Color(PALETTE.snow);
  const sand = new THREE.Color(PALETTE.sand);
  const colour = new THREE.Color();
  const patch = makeFbm(seed + 55);
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const h = heightAt(x, z);
    positions.setY(i, h);
    const slope = slopeAt(heightAt, x, z);
    const m = patch(x * 0.01, z * 0.01, 2) * 0.5 + 0.5;
    colour.copy(grass).lerp(meadow, m);
    if (h < WORLD.seaLevel + 5) colour.lerp(sand, smoothstep(WORLD.seaLevel + 5, WORLD.seaLevel + 1, h));
    const rockMix = clamp(smoothstep(0.55, 0.9, slope) * 0.8 + smoothstep(WORLD.rockLine, WORLD.rockLine + 40, h) * 0.6, 0, 1);
    if (slope > 0.55 || h > WORLD.rockLine) colour.lerp(rock, rockMix);
    if (h > WORLD.snowLine) colour.lerp(snow, smoothstep(WORLD.snowLine, WORLD.snowLine + 45, h));
    colours[i * 3] = colour.r;
    colours[i * 3 + 1] = colour.g;
    colours[i * 3 + 2] = colour.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  ground.name = 'ground';
  group.add(ground);

  // --- Lake -----------------------------------------------------------------
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(1, 40),
    new THREE.MeshLambertMaterial({ color: PALETTE.water, transparent: true, opacity: 0.92 }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.scale.set(LAKE.rx, LAKE.ry, 1);
  lake.position.set(LAKE.x, WORLD.seaLevel, LAKE.z);
  lake.name = 'lake';
  group.add(lake);

  // --- Forest: instanced pines on the lower slopes --------------------------
  const treeSpots = [];
  let guard = 0;
  while (treeSpots.length < 520 && guard < 20000) {
    guard += 1;
    const x = (rand() - 0.5) * (size - 120);
    const z = (rand() - 0.5) * (size - 120);
    const h = heightAt(x, z);
    if (h < 34 || h > 165) continue;
    if (courseDistance(x, z).dist < 95) continue;
    if (runwayDistance(x, z) < 120) continue;
    if (slopeAt(heightAt, x, z) > 0.5) continue;
    treeSpots.push({ x, z, h, s: 0.7 + rand() * 0.9 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 4, 5);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const crownGeo = new THREE.ConeGeometry(3.4, 11, 6);
  const crownMat = new THREE.MeshLambertMaterial({ color: 0x2f5d33 });
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const pos = new THREE.Vector3();
  treeSpots.forEach((spot, i) => {
    pos.set(spot.x, spot.h + 2, spot.z);
    scale.set(spot.s, spot.s, spot.s);
    matrix.compose(pos, quat, scale);
    trunks.setMatrixAt(i, matrix);
    pos.set(spot.x, spot.h + 4 + 5.5 * spot.s, spot.z);
    matrix.compose(pos, quat, scale);
    crowns.setMatrixAt(i, matrix);
  });
  trunks.name = 'tree-trunks';
  crowns.name = 'tree-crowns';
  group.add(trunks);
  group.add(crowns);

  // --- Boulders on the high slopes ------------------------------------------
  const rockGeo = new THREE.DodecahedronGeometry(2.2, 0);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x7d7468 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 180);
  for (let i = 0; i < 180; i += 1) {
    const x = (rand() - 0.5) * (size - 100);
    const z = (rand() - 0.5) * (size - 100);
    const h = heightAt(x, z);
    pos.set(x, h + 0.6, z);
    quat.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
    const s = 0.6 + rand() * 2.2;
    scale.set(s, s * 0.7, s);
    matrix.compose(pos, quat, scale);
    rocks.setMatrixAt(i, matrix);
  }
  quat.identity();
  rocks.name = 'boulders';
  group.add(rocks);

  // --- Runway: strip, dashes, edge lights, windsock, hangar ----------------
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new THREE.MeshLambertMaterial({ color: PALETTE.runway }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(RUNWAY.x, RUNWAY.elevation + 0.25, RUNWAY.z);
  strip.name = 'runway-strip';
  group.add(strip);

  const dashGeo = new THREE.PlaneGeometry(1.2, 14);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 12);
  for (let i = 0; i < 12; i += 1) {
    pos.set(RUNWAY.x, RUNWAY.elevation + 0.35, RUNWAY.z - 140 + i * 26);
    matrix.compose(pos, quat, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(i, matrix);
  }
  dashes.name = 'runway-dashes';
  group.add(dashes);

  const lightGeo = new THREE.SphereGeometry(0.7, 8, 6);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  const edgeLights = new THREE.InstancedMesh(lightGeo, lightMat, 22);
  for (let i = 0; i < 11; i += 1) {
    const z = RUNWAY.z - 150 + i * 30;
    pos.set(RUNWAY.x - RUNWAY.width / 2 - 2, RUNWAY.elevation + 0.8, z);
    matrix.compose(pos, quat, new THREE.Vector3(1, 1, 1));
    edgeLights.setMatrixAt(i * 2, matrix);
    pos.set(RUNWAY.x + RUNWAY.width / 2 + 2, RUNWAY.elevation + 0.8, z);
    matrix.compose(pos, quat, new THREE.Vector3(1, 1, 1));
    edgeLights.setMatrixAt(i * 2 + 1, matrix);
  }
  edgeLights.name = 'runway-lights';
  group.add(edgeLights);

  const sockPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 9, 6),
    new THREE.MeshLambertMaterial({ color: 0xdddddd }),
  );
  sockPole.position.set(RUNWAY.x - 22, RUNWAY.elevation + 4.5, RUNWAY.z + 120);
  group.add(sockPole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 4.5, 8),
    new THREE.MeshLambertMaterial({ color: 0xff7a1a }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(RUNWAY.x - 22 - 2.2, RUNWAY.elevation + 8.4, RUNWAY.z + 120);
  sock.name = 'windsock';
  group.add(sock);

  const hangar = new THREE.Group();
  hangar.name = 'hangar';
  const hangarBody = new THREE.Mesh(
    new THREE.BoxGeometry(26, 9, 20),
    new THREE.MeshLambertMaterial({ color: 0xb8433a }),
  );
  hangarBody.position.y = 4.5;
  hangar.add(hangarBody);
  const hangarRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(10, 10, 26, 12, 1, false, 0, Math.PI),
    new THREE.MeshLambertMaterial({ color: 0x8e2f28 }),
  );
  hangarRoof.rotation.z = Math.PI / 2;
  hangarRoof.rotation.y = Math.PI / 2;
  hangarRoof.position.y = 9;
  hangar.add(hangarRoof);
  hangar.position.set(RUNWAY.x - 42, RUNWAY.elevation, RUNWAY.z + 90);
  group.add(hangar);

  // --- Clouds: drifting puffs of flattened spheres -------------------------
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 22; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p += 1) {
      const s = 9 + rand() * 16;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), cloudMat);
      puff.position.set((rand() - 0.5) * 42, (rand() - 0.5) * 5, (rand() - 0.5) * 20);
      puff.scale.y = 0.42;
      cloud.add(puff);
    }
    cloud.position.set((rand() - 0.5) * 2600, 290 + rand() * 110, (rand() - 0.5) * 2600);
    cloud.name = `cloud-${i}`;
    clouds.push(cloud);
    group.add(cloud);
  }

  function update(dt) {
    for (const cloud of clouds) {
      cloud.position.x += dt * 3.2;
      if (cloud.position.x > 1400) cloud.position.x = -1400;
    }
    sock.rotation.y += dt * 0.4;
  }

  return { group, heightAt, update };
}

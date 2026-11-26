// Ridge Runner — the ring course: glowing hoops strung along the valley.
// Each ring is a torus that faces the next waypoint, so the pilot always
// flies through the hole, never around the edge.
import * as THREE from 'three';
import { COURSE, PALETTE, RING_COUNT, RING_RADIUS } from './config.js';

/** Positions of the rings: spread along the course legs, above the valley. */
export function ringPositions() {
  const spots = [];
  const legs = COURSE.length - 1;
  for (let i = 0; i < RING_COUNT; i += 1) {
    // One ring in the middle of each course leg.
    const leg = Math.min(legs - 1, i);
    const t = 0.5;
    const a = COURSE[leg];
    const b = COURSE[leg + 1];
    spots.push({
      x: a.x + (b.x - a.x) * t,
      y: a.alt + (b.alt - a.alt) * t,
      z: a.z + (b.z - a.z) * t,
      heading: Math.atan2(b.x - a.x, -(b.z - a.z)),
    });
  }
  return spots;
}

export function createRings() {
  const group = new THREE.Group();
  group.name = 'rings';
  const spots = ringPositions();
  const meshes = [];

  const ringGeo = new THREE.TorusGeometry(RING_RADIUS, 0.9, 10, 40);
  const passedMat = new THREE.MeshBasicMaterial({ color: 0x37e08a, transparent: true, opacity: 0.45 });
  const nextMat = new THREE.MeshBasicMaterial({ color: PALETTE.ringNext });
  const laterMat = new THREE.MeshBasicMaterial({ color: PALETTE.ring, transparent: true, opacity: 0.85 });

  spots.forEach((spot, i) => {
    const ring = new THREE.Mesh(ringGeo, i === 0 ? nextMat : laterMat);
    ring.position.set(spot.x, spot.y, spot.z);
    // Face along the course: a torus lies in XY by default, so rotate it to
    // face the direction of travel (heading measured from -Z).
    ring.rotation.y = spot.heading;
    ring.name = `ring-${i + 1}`;
    ring.userData.index = i;
    group.add(ring);
    // A small beacon light floating in the middle, so the ring reads at range.
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 10, 8),
      new THREE.MeshBasicMaterial({ color: i === 0 ? 0x37e08a : PALETTE.ring }),
    );
    beacon.position.copy(ring.position);
    beacon.name = `ring-beacon-${i + 1}`;
    group.add(beacon);
    meshes.push({ ring, beacon, spot, passed: false });
  });

  // The next ring glows green and pulses; passed rings go dim.
  function setNext(index) {
    meshes.forEach((entry, i) => {
      if (entry.passed) {
        entry.ring.material = passedMat;
        entry.beacon.material = passedMat;
      } else if (i === index) {
        entry.ring.material = nextMat;
        entry.beacon.material = nextMat;
      } else {
        entry.ring.material = laterMat;
        entry.beacon.material = laterMat;
      }
    });
  }

  function update(time, nextIndex) {
    meshes.forEach((entry, i) => {
      if (!entry.passed && i === nextIndex) {
        const pulse = 1 + Math.sin(time * 4) * 0.08;
        entry.ring.scale.set(pulse, pulse, pulse);
        entry.beacon.position.y = entry.spot.y + Math.sin(time * 2.2) * 1.2;
      } else {
        entry.ring.scale.set(1, 1, 1);
      }
    });
  }

  return { group, spots, meshes, setNext, update };
}

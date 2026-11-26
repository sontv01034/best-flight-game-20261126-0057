// Ridge Runner — the Kestrel bush plane, built from primitives: fuselage,
// wings, tail, a spinning propeller, nav lights and fixed gear. No model
// files, no copied art: every part is a box, cylinder or cone placed here.
import * as THREE from 'three';
import { PALETTE } from './config.js';

function lambert(color) {
  return new THREE.MeshLambertMaterial({ color });
}

function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  mesh.position.set(x, y, z);
  return mesh;
}

/** Build the aircraft. Forward is -Z, up is +Y. Returns { group, propeller }. */
export function createPlane() {
  const group = new THREE.Group();
  group.name = 'kestrel';

  const cream = PALETTE.planeCream;
  const red = PALETTE.planeRed;
  const teal = PALETTE.planeTeal;
  const dark = 0x2b2f36;

  // Fuselage: a tapered cylinder along Z, nose forward.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 5.4, 10), lambert(cream));
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0, 0.2);
  group.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.1, 10), lambert(red));
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0, -3.05);
  group.add(nose);
  // Red cheatline stripe along each side.
  group.add(box(0.06, 0.28, 4.6, red, -0.93, -0.05, 0.1));
  group.add(box(0.06, 0.28, 4.6, red, 0.93, -0.05, 0.1));
  // Tail cone.
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.6, 10), lambert(cream));
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 0.15, 3.6);
  group.add(tail);

  // Canopy: dark glass bubble over the cockpit.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x1d2b36, emissive: 0x0e2a33 }),
  );
  canopy.scale.set(1, 0.85, 1.7);
  canopy.position.set(0, 0.55, -0.7);
  group.add(canopy);

  // Main wing: long, slightly swept, with red tips.
  const wing = box(10.4, 0.16, 1.7, cream, 0, 0.28, -0.4);
  group.add(wing);
  group.add(box(1.5, 0.18, 1.72, red, -4.5, 0.28, -0.4));
  group.add(box(1.5, 0.18, 1.72, red, 4.5, 0.28, -0.4));
  // Wing struts.
  const strutGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 5);
  const strutMat = lambert(dark);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(strutGeo, strutMat);
    strut.position.set(side * 2.6, -0.45, -0.4);
    strut.rotation.z = side * 0.6;
    group.add(strut);
  }

  // Tail: horizontal stabiliser and vertical fin.
  group.add(box(3.6, 0.12, 1.0, cream, 0, 0.35, 3.9));
  const fin = box(0.14, 1.5, 1.4, red, 0, 1.0, 4.0);
  fin.rotation.x = -0.18;
  group.add(fin);
  group.add(box(0.16, 0.5, 1.0, teal, 0, 0.35, 4.0));

  // Propeller: spinner cone plus two blades that spin around Z.
  const propeller = new THREE.Group();
  propeller.name = 'propeller';
  propeller.position.set(0, 0, -3.65);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8), lambert(teal));
  spinner.rotation.x = -Math.PI / 2;
  propeller.add(spinner);
  const bladeGeo = new THREE.BoxGeometry(0.28, 2.6, 0.08);
  const bladeMat = lambert(dark);
  const bladeA = new THREE.Mesh(bladeGeo, bladeMat);
  const bladeB = new THREE.Mesh(bladeGeo, bladeMat);
  bladeB.rotation.z = Math.PI / 2;
  propeller.add(bladeA);
  propeller.add(bladeB);
  group.add(propeller);

  // Fixed landing gear: two legs, wheels and a tail wheel.
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 5), lambert(dark));
    leg.position.set(side * 0.7, -0.95, -0.6);
    leg.rotation.z = side * 0.35;
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.14, 8, 14), lambert(0x14161a));
    wheel.position.set(side * 0.95, -1.45, -0.6);
    group.add(wheel);
  }

  // Nav lights: red left, green right, white tail — emissive so they glow.
  const navLight = (color, x, y, z) => {
    const light = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color }),
    );
    light.position.set(x, y, z);
    group.add(light);
  };
  navLight(0xff2a22, -5.2, 0.28, -0.4);
  navLight(0x2aff66, 5.2, 0.28, -0.4);
  navLight(0xffffff, 0, 0.4, 4.5);

  // Registration on the fin, drawn as a tiny canvas texture (original art).
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f3ead2';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#c23b2e';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RR-7', 64, 34);
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.75),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) }),
  );
  decal.position.set(0.09, 1.0, 4.0);
  decal.rotation.y = Math.PI / 2;
  group.add(decal);

  return { group, propeller };
}

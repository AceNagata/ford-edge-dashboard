import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { isLow, type BodyState, type Corner, type Door } from "./body";

/**
 * A simple, original low-poly mid-size SUV drawn from basic shapes (no Ford
 * model or artwork). Wheels and road markings move with the live speed; doors,
 * liftgate, turn signals and low tires show on the model.
 *
 * Car faces +x, y is up, driver side (left) is -z.
 */

interface Props {
  /** km/h */
  speed: number;
  body: BodyState;
}

const WHEEL_R = 0.38;
const AXLE_X = 1.45;
const TRACK_Z = 0.93;
const BODY_COLOR = 0x3a4f6b; // a dark steel blue
const DASH_SPACING = 4;

export function CarScene({ speed, body }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const speedRef = useRef(speed);
  const bodyRef = useRef(body);
  speedRef.current = speed;
  bodyRef.current = body;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1f26, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 8, -3);
    scene.add(sun);

    const car = buildCar();
    scene.add(car.root);
    const road = buildRoad();
    scene.add(road.root);

    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let last = performance.now();
    let distance = 0;
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const v = Math.max(0, speedRef.current) / 3.6; // m/s
      distance += v * dt;
      car.update(bodyRef.current, distance, now / 1000);
      road.update(distance);

      // Slow sway of the camera so the model reads as 3D; further back at speed.
      const a = -0.75 + Math.sin(now / 6000) * 0.18;
      const r = 10.5 + Math.min(1.2, v / 30);
      camera.position.set(Math.cos(a) * r, 3.8, Math.sin(a) * r);
      camera.lookAt(-0.2, 0.55, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.domElement.remove();
    };
  }, []);

  if (failed) return <div className="hu-scene hu-scene-fallback">3D view not available on this screen.</div>;
  return <div ref={host} className="hu-scene" aria-label="3D model of the car" role="img" />;
}

// ---------------------------------------------------------------- model

function mat(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2, ...extra });
}

function extrudeProfile(points: [number, number][], depth: number, material: THREE.Material) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, material);
}

function buildCar() {
  const root = new THREE.Group();
  const paint = mat(BODY_COLOR, { metalness: 0.45, roughness: 0.35 });
  const glass = mat(0x0d1219, { metalness: 0.6, roughness: 0.15 });
  const trim = mat(0x15181c, { roughness: 0.8 });
  const interior = mat(0x08090b, { roughness: 1 });

  // Side profile of the whole body, extruded across the width.
  root.add(
    extrudeProfile(
      [
        [2.3, 0.36],
        [2.4, 0.82],
        [2.25, 1.06],
        [1.0, 1.2],
        [0.15, 1.66],
        [-1.85, 1.68],
        [-2.28, 1.18],
        [-2.36, 0.8],
        [-2.32, 0.36],
      ],
      1.78,
      paint,
    ),
  );
  // Greenhouse (windows), slightly wider so it shows on the sides.
  const gh = extrudeProfile(
    [
      [0.98, 1.22],
      [0.2, 1.6],
      [-1.8, 1.62],
      [-2.2, 1.18],
    ],
    1.8,
    glass,
  );
  root.add(gh);
  // Black lower cladding and bumpers
  const clad = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.2, 1.92), trim);
  clad.position.set(0, 0.42, 0);
  root.add(clad);
  // Grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 1.1), mat(0x9aa3ad, { metalness: 0.9, roughness: 0.25 }));
  grille.position.set(2.42, 0.76, 0);
  root.add(grille);

  // Headlights and taillights
  const head = mat(0xe8f0ff, { emissive: 0xbfd4ff, emissiveIntensity: 0.6 });
  const tail = mat(0x5a0b0b, { emissive: 0xc01818, emissiveIntensity: 0.5 });
  for (const z of [-0.68, 0.68]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.36), head);
    h.position.set(2.36, 0.9, z);
    root.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.26), tail);
    t.position.set(-2.38, 1.0, z * 1.15);
    root.add(t);
  }

  // Turn signals: front corners, rear corners and mirrors.
  const blinkerMats = { left: mat(0x3a2a08, { emissive: 0xffa000, emissiveIntensity: 0 }), right: mat(0x3a2a08, { emissive: 0xffa000, emissiveIntensity: 0 }) };
  for (const [side, z] of [
    ["left", -1],
    ["right", 1],
  ] as const) {
    const m = blinkerMats[side];
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.18), m);
    f.position.set(2.34, 0.74, z * 0.86);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.16), m);
    r.position.set(-2.4, 0.8, z * 0.82);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.18), paint);
    mirror.position.set(0.85, 1.22, z * 1.02);
    const rep = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.04), m);
    rep.position.set(0.85, 1.15, z * 1.1);
    root.add(f, r, mirror, rep);
  }

  // Doors: panels hinged at their front edge, with a dark opening behind.
  const doors = {} as Record<Door, THREE.Group>;
  const doorDefs: [Door, number, number][] = [
    ["fl", 1.05, -1],
    ["rl", 0.0, -1],
    ["fr", 1.05, 1],
    ["rr", 0.0, 1],
  ];
  for (const [id, frontX, side] of doorDefs) {
    const len = 1.05;
    const hole = new THREE.Mesh(new THREE.BoxGeometry(len - 0.08, 0.95, 0.02), interior);
    hole.position.set(frontX - len / 2, 1.0, side * 0.93);
    root.add(hole);
    const hinge = new THREE.Group();
    hinge.position.set(frontX, 0, side * 0.96);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(len - 0.04, 0.62, 0.05), paint);
    panel.position.set(-len / 2, 0.84, 0);
    const win = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 0.4, 0.04), glass);
    win.position.set(-len / 2 - 0.02, 1.36, -side * 0.03);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), trim);
    handle.position.set(-len + 0.25, 1.02, side * 0.03);
    hinge.add(panel, win, handle);
    root.add(hinge);
    doors[id] = hinge;
  }
  // Liftgate, hinged at the roof.
  const hatch = new THREE.Group();
  hatch.position.set(-1.9, 1.66, 0);
  const hatchPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 1.6), paint);
  hatchPanel.position.set(-0.44, -0.5, 0);
  hatchPanel.rotation.z = -0.38;
  hatch.add(hatchPanel);
  root.add(hatch);
  doors.hatch = hatch;

  // Wheels
  const tireMats = {} as Record<Corner, THREE.MeshStandardMaterial>;
  const wheels: THREE.Group[] = [];
  const warnRings = {} as Record<Corner, THREE.Mesh>;
  const rimMat = mat(0xb8c0c8, { metalness: 0.85, roughness: 0.3 });
  const corners: [Corner, number, number][] = [
    ["fl", AXLE_X, -TRACK_Z],
    ["fr", AXLE_X, TRACK_Z],
    ["rl", -AXLE_X, -TRACK_Z],
    ["rr", -AXLE_X, TRACK_Z],
  ];
  for (const [c, x, z] of corners) {
    const tireMat = mat(0x16181b, { roughness: 0.9, emissive: 0xff2a2a, emissiveIntensity: 0 });
    tireMats[c] = tireMat;
    const wheel = new THREE.Group();
    wheel.position.set(x, WHEEL_R, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.26, 28), tireMat);
    tire.rotation.x = Math.PI / 2;
    const spin = new THREE.Group();
    spin.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.27, 20), rimMat);
    rim.rotation.x = Math.PI / 2;
    spin.add(rim);
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.04), trim);
      spoke.rotation.z = (i / 5) * Math.PI * 2;
      spoke.position.z = Math.sign(z) * 0.14;
      spin.add(spoke);
    }
    wheel.add(spin);
    wheel.userData.spin = spin;
    root.add(wheel);
    wheels.push(wheel);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.012, z);
    root.add(ring);
    warnRings[c] = ring;
  }

  // Soft shadow
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.4), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  root.add(shadow);

  const doorAngle = Object.fromEntries(Object.keys(doors).map((d) => [d, 0])) as Record<Door, number>;

  function update(b: BodyState, distance: number, t: number) {
    const rot = -distance / WHEEL_R;
    for (const w of wheels) (w.userData.spin as THREE.Group).rotation.z = rot;

    // Ease doors toward open/closed.
    for (const d of Object.keys(doors) as Door[]) {
      const target = b.doors[d] ? 1 : 0;
      doorAngle[d] += (target - doorAngle[d]) * 0.12;
      const k = doorAngle[d];
      if (d === "hatch") doors[d].rotation.z = -k * 1.15;
      else doors[d].rotation.y = (d === "fl" || d === "rl" ? -1 : 1) * k * 1.0;
    }

    blinkerMats.left.emissiveIntensity = b.blinker.left ? 3 : 0;
    blinkerMats.right.emissiveIntensity = b.blinker.right ? 3 : 0;

    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    for (const [c] of corners) {
      const low = isLow(b.tirePsi[c]);
      tireMats[c].emissiveIntensity = low ? 0.35 + pulse * 0.5 : 0;
      (warnRings[c].material as THREE.MeshBasicMaterial).opacity = low ? 0.4 + pulse * 0.5 : 0;
    }
  }

  return { root, update };
}

function buildRoad() {
  const root = new THREE.Group();
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(60, 7), new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 1 }));
  asphalt.rotation.x = -Math.PI / 2;
  root.add(asphalt);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x59636f });
  for (const z of [-3.3, 3.3]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(60, 0.08), edgeMat);
    e.rotation.x = -Math.PI / 2;
    e.position.set(0, 0.003, z);
    root.add(e);
  }
  const dashes = new THREE.Group();
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xc9ced6 });
  for (let i = -8; i <= 8; i++) {
    for (const z of [-1.9, 1.9]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.1), dashMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(i * DASH_SPACING, 0.004, z);
      dashes.add(d);
    }
  }
  root.add(dashes);
  return {
    root,
    update(distance: number) {
      dashes.position.x = -(distance % DASH_SPACING);
    },
  };
}

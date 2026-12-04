import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { isLow, type BodyState, type Corner, type Door } from "./body";
import type { CameraView, Quality, ResolvedTheme } from "../settings/settings";

/**
 * The Edge in 3D, from the model Ace supplied (built into public/models/edge.glb
 * by scripts/build-car-model.mjs). Wheels and road move with the live speed;
 * doors, liftgate, turn signals and low tires show on the model. Drag to turn it.
 *
 * Car faces +x, y is up, driver side (left) is -z.
 */

export interface CarSceneProps {
  /** km/h */
  speed: number;
  body: BodyState;
  paint?: string;
  camera?: CameraView;
  autoRotate?: boolean;
  showRoad?: boolean;
  quality?: Quality;
  theme?: ResolvedTheme;
  /** "pan-y" lets a phone page scroll vertically over the car; sideways drags still turn it. */
  touchAction?: "none" | "pan-y";
}

const MODEL_URL = `${import.meta.env.BASE_URL}models/edge.glb`;
const TARGET = new THREE.Vector3(0, 0.72, 0);
const DASH_SPACING = 4;
const CORNERS: Corner[] = ["fl", "fr", "rl", "rr"];
const DOORS: Door[] = ["fl", "fr", "rl", "rr", "hatch"];

/** Camera offsets from the target for each preset view. */
const VIEWS: Record<CameraView, [number, number, number]> = {
  front34: [6.4, 2.2, -6.1],
  side: [0.3, 1.3, -9.4],
  rear34: [-6.4, 2.4, -6.1],
  front: [9.2, 1.4, 0],
  top: [0.6, 11.5, 0],
};

let modelPromise: Promise<THREE.Object3D> | null = null;
function loadModel(): Promise<THREE.Object3D> {
  if (!modelPromise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    modelPromise = loader.loadAsync(MODEL_URL).then((g) => g.scene);
    modelPromise.catch(() => (modelPromise = null));
  }
  return modelPromise;
}

const LOOK: Record<ResolvedTheme, { asphalt: number; edge: number; dash: number; exposure: number; lamps: number }> = {
  dark: { asphalt: 0x1b2028, edge: 0x59636f, dash: 0xc9ced6, exposure: 1.0, lamps: 0.25 },
  light: { asphalt: 0xc4cad2, edge: 0xf4f6f8, dash: 0xffffff, exposure: 1.1, lamps: 0.15 },
  night: { asphalt: 0x0b0d10, edge: 0x2a2f36, dash: 0x5f6670, exposure: 0.75, lamps: 1.4 },
};

export function CarScene({
  speed,
  body,
  paint = "#1c2b47",
  camera: view = "front34",
  autoRotate = false,
  showRoad = true,
  quality = "balanced",
  theme = "dark",
  touchAction = "none",
}: CarSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ speed, body, paint, view, autoRotate, showRoad, theme });
  live.current = { speed, body, paint, view, autoRotate, showRoad, theme };
  /** Lets the effects below poke the running scene. */
  const api = useRef<{ setView(v: CameraView): void; apply(): void } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "nogl" | "error">("loading");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: quality !== "saver", alpha: true, powerPreference: quality === "high" ? "high-performance" : "low-power" });
    } catch {
      setStatus("nogl");
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(quality === "saver" ? 1 : Math.min(dpr, quality === "high" ? 2 : 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const shadows = quality === "high";
    renderer.shadowMap.enabled = shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a1f26, 0.6);
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(3, 9, -4);
    if (shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = sun.shadow.camera.bottom = -4;
      sun.shadow.camera.right = sun.shadow.camera.top = 4;
      sun.shadow.radius = 4;
      sun.shadow.bias = -0.0005;
    }
    scene.add(hemi, sun);

    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const controls = new OrbitControls(cam, renderer.domElement);
    controls.target.copy(TARGET);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 20;
    controls.maxPolarAngle = 1.52;
    controls.autoRotateSpeed = 0.7;
    renderer.domElement.style.touchAction = touchAction; // OrbitControls sets "none"

    let aspect = 1;
    let goal: THREE.Vector3 | null = null;
    const viewPos = (v: CameraView) => {
      // Narrow screens need the camera further back to fit the car's length.
      const k = aspect < 1.35 ? Math.min(1.9, 1.35 / aspect) : 1;
      const [x, y, z] = VIEWS[v];
      return new THREE.Vector3(x * k, y * (v === "top" ? k : 1), z * k).add(TARGET);
    };
    controls.addEventListener("start", () => (goal = null));

    const road = buildRoad();
    scene.add(road.root);
    const shadow = buildShadow();
    scene.add(shadow);

    let car: ReturnType<typeof rigCar> | null = null;
    let disposed = false;

    function apply() {
      const s = live.current;
      const c = LOOK[s.theme];
      road.setColors(c.asphalt, c.edge, c.dash);
      road.root.visible = s.showRoad;
      renderer.toneMappingExposure = c.exposure;
      hemi.intensity = s.theme === "night" ? 0.25 : 0.6;
      sun.intensity = s.theme === "night" ? 0.7 : 1.4;
      controls.autoRotate = s.autoRotate;
      car?.setPaint(s.paint);
      car?.setLamps(c.lamps, s.theme === "night" ? 0.9 : 0.35);
    }
    api.current = {
      setView: (v) => {
        goal = viewPos(v);
      },
      apply,
    };

    loadModel()
      .then((template) => {
        if (disposed) return;
        car = rigCar(template.clone(true), { physical: quality !== "saver", shadows });
        road.setReceiveShadow(shadows);
        scene.add(car.root);
        apply();
        setStatus("ready");
      })
      .catch(() => !disposed && setStatus("error"));

    let first = true;
    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      aspect = w / h;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      if (first) {
        cam.position.copy(viewPos(live.current.view));
        first = false;
      } else if (!controls.autoRotate) goal = viewPos(live.current.view);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const minFrame = quality === "saver" ? 1000 / 30 : 0;
    let last = performance.now();
    let lastDraw = 0;
    let distance = 0;
    let smoothV = 0;
    let braking = 0;
    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const v = Math.max(0, live.current.speed) / 3.6; // m/s
      distance += v * dt;
      // Brake lights: on while the car slows faster than ~1.5 m/s² (speed arrives in steps, so smooth it).
      const prev = smoothV;
      smoothV += (v - smoothV) * Math.min(1, dt * 3);
      const decel = dt > 0 ? (prev - smoothV) / dt : 0;
      braking = decel > 1.5 || (v < 0.3 && live.current.speed > 0) ? 0.4 : Math.max(0, braking - dt);
      if (now - lastDraw < minFrame) return;
      lastDraw = now;
      if (goal) {
        cam.position.lerp(goal, 1 - Math.exp(-dt * 4));
        if (cam.position.distanceTo(goal) < 0.01) goal = null;
      }
      controls.update(dt);
      car?.update(live.current.body, distance, now / 1000, braking > 0);
      road.update(distance);
      renderer.render(scene, cam);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      api.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      car?.dispose();
      road.dispose();
      const sm = shadow.material as THREE.MeshBasicMaterial;
      sm.map?.dispose();
      sm.dispose();
      shadow.geometry.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [quality, touchAction]);

  useEffect(() => {
    api.current?.setView(view);
  }, [view]);
  useEffect(() => {
    api.current?.apply();
  }, [paint, autoRotate, showRoad, theme, status]);

  if (status === "nogl") return <div className="hu-scene hu-scene-fallback">3D view not available on this screen.</div>;
  return (
    <div ref={host} className="hu-scene" aria-label="3D model of the car. Drag to turn it." role="img">
      {status === "loading" && <div className="hu-scene-status">Loading car…</div>}
      {status === "error" && <div className="hu-scene-status">Couldn't load the 3D car.</div>}
    </div>
  );
}

// ---------------------------------------------------------------- model rig

type Mat = THREE.MeshStandardMaterial;

/** Finds the moving parts in the loaded model and gives this copy its own materials. */
function rigCar(root: THREE.Object3D, opts: { physical: boolean; shadows: boolean }) {
  const owned: Mat[] = [];
  const paints: Mat[] = [];
  const lamps: Mat[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.material as Mat;
    let mat: Mat;
    if (opts.physical && (src.name === "paint" || src.name === "glass")) {
      // Clear-coated paint and glass catch reflections the way the real car does.
      const phys = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(phys, src);
      phys.clearcoat = 1;
      phys.clearcoatRoughness = src.name === "paint" ? 0.06 : 0.02;
      if (src.name === "paint") phys.envMapIntensity = 1.2;
      mat = phys;
    } else mat = src.clone();
    mat.side = THREE.DoubleSide; // the source model's faces aren't consistently wound
    m.material = mat;
    m.castShadow = opts.shadows;
    owned.push(mat);
    if (mat.name === "paint") paints.push(mat);
    if (mat.name === "lamp") lamps.push(mat);
    if (mat.name === "reverse") mat.emissiveIntensity = 0; // no gear data yet
  });
  const matsIn = (o: THREE.Object3D | undefined, name: string) => {
    const out: Mat[] = [];
    o?.traverse((x) => {
      const m = x as THREE.Mesh;
      if (m.isMesh && (m.material as Mat).name === name) out.push(m.material as Mat);
    });
    return out;
  };

  const wheels = CORNERS.map((c) => root.getObjectByName(`wheel_${c}`)).filter((w): w is THREE.Object3D => !!w);
  const box = new THREE.Box3();
  const radius = wheels[0] ? (box.setFromObject(wheels[0]).max.y - box.min.y) / 2 : 0.36;

  const doors = {} as Partial<Record<Door, THREE.Object3D>>;
  for (const d of DOORS) {
    const o = root.getObjectByName(d === "hatch" ? "hatch" : `door_${d}`);
    if (o) doors[d] = o;
  }
  const blinkers = {
    left: matsIn(root.getObjectByName("blinker_fl"), "blinker"),
    right: matsIn(root.getObjectByName("blinker_fr"), "blinker"),
  };
  for (const m of [...blinkers.left, ...blinkers.right]) m.emissiveIntensity = 0;
  // North American Edges flash the red tail lamp as the rear signal.
  const tails = { left: matsIn(root.getObjectByName("tail_l"), "taillamp"), right: matsIn(root.getObjectByName("tail_r"), "taillamp") };
  const chmsl: Mat[] = [];
  root.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.isMesh && (m.material as Mat).name === "chmsl") chmsl.push(m.material as Mat);
  });
  let tailBase = 0.35;

  const tires = {} as Record<Corner, Mat[]>;
  const rings = {} as Record<Corner, THREE.Mesh>;
  for (const c of CORNERS) {
    const w = root.getObjectByName(`wheel_${c}`);
    tires[c] = matsIn(w, "tire");
    for (const t of tires[c]) t.emissive.set(0xff2a2a), (t.emissiveIntensity = 0);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.58, 40),
      new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    if (w) {
      w.updateWorldMatrix(true, false);
      const centre = new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3());
      ring.position.set(centre.x, 0.012, centre.z);
    }
    root.add(ring);
    rings[c] = ring;
  }

  const angle = Object.fromEntries(DOORS.map((d) => [d, 0])) as Record<Door, number>;

  return {
    root,
    setPaint(hex: string) {
      for (const m of paints) m.color.set(hex);
    },
    setLamps(strength: number, tail: number) {
      for (const m of lamps) m.emissiveIntensity = strength;
      tailBase = tail;
    },
    update(b: BodyState, distance: number, t: number, braking: boolean) {
      const rot = -distance / radius;
      for (const w of wheels) w.rotation.z = rot;

      for (const d of DOORS) {
        const o = doors[d];
        if (!o) continue;
        angle[d] += ((b.doors[d] ? 1 : 0) - angle[d]) * 0.12;
        const k = angle[d];
        if (d === "hatch") o.rotation.z = -k * 1.2;
        else o.rotation.y = (d === "fl" || d === "rl" ? -1 : 1) * k * 0.95;
      }

      for (const m of blinkers.left) m.emissiveIntensity = b.blinker.left ? 2.5 : 0;
      for (const m of blinkers.right) m.emissiveIntensity = b.blinker.right ? 2.5 : 0;
      const tail = (on: boolean) => (on ? 2.2 : braking ? 1.6 : tailBase);
      for (const m of tails.left) m.emissiveIntensity = tail(b.blinker.left);
      for (const m of tails.right) m.emissiveIntensity = tail(b.blinker.right);
      for (const m of chmsl) m.emissiveIntensity = braking ? 2 : 0;

      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      for (const c of CORNERS) {
        const low = isLow(b.tirePsi[c]);
        for (const m of tires[c]) m.emissiveIntensity = low ? 0.04 + pulse * 0.12 : 0;
        (rings[c].material as THREE.MeshBasicMaterial).opacity = low ? 0.4 + pulse * 0.5 : 0;
      }
    },
    dispose() {
      owned.forEach((m) => m.dispose());
      for (const c of CORNERS) {
        rings[c].geometry.dispose();
        (rings[c].material as THREE.Material).dispose();
      }
    },
  };
}

// ---------------------------------------------------------------- road

/** A soft contact shadow under the body plus darker patches under each tire. Drawn once. */
function buildShadow() {
  const W = 5.6;
  const D = 2.8;
  const c = document.createElement("canvas");
  c.width = 448;
  c.height = 224;
  const g = c.getContext("2d")!;
  const px = c.width / W;
  const toX = (x: number) => c.width / 2 + x * px;
  const toY = (z: number) => c.height / 2 + z * px;
  g.filter = "blur(14px)";
  g.fillStyle = "rgba(0,0,0,0.55)";
  g.beginPath();
  g.roundRect(toX(-2.3), toY(-0.9), 4.6 * px, 1.8 * px, 0.4 * px);
  g.fill();
  g.filter = "blur(6px)";
  g.fillStyle = "rgba(0,0,0,0.75)";
  for (const x of [1.45, -1.44]) for (const z of [-0.82, 0.82]) {
    g.beginPath();
    g.ellipse(toX(x), toY(z), 0.42 * px, 0.16 * px, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.006;
  return m;
}

function buildRoad() {
  const root = new THREE.Group();
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 1 });
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(60, 7), asphaltMat);
  asphalt.rotation.x = -Math.PI / 2;
  root.add(asphalt);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x59636f });
  const edgeGeo = new THREE.PlaneGeometry(60, 0.08);
  for (const z of [-3.3, 3.3]) {
    const e = new THREE.Mesh(edgeGeo, edgeMat);
    e.rotation.x = -Math.PI / 2;
    e.position.set(0, 0.003, z);
    root.add(e);
  }
  const dashes = new THREE.Group();
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xc9ced6 });
  const dashGeo = new THREE.PlaneGeometry(1.8, 0.1);
  for (let i = -8; i <= 8; i++) {
    for (const z of [-1.9, 1.9]) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(i * DASH_SPACING, 0.004, z);
      dashes.add(d);
    }
  }
  root.add(dashes);
  return {
    root,
    setReceiveShadow(on: boolean) {
      asphalt.receiveShadow = on;
    },
    setColors(asphaltC: number, edge: number, dash: number) {
      asphaltMat.color.set(asphaltC);
      edgeMat.color.set(edge);
      dashMat.color.set(dash);
    },
    update(distance: number) {
      dashes.position.x = -(distance % DASH_SPACING);
    },
    dispose() {
      asphalt.geometry.dispose();
      edgeGeo.dispose();
      dashGeo.dispose();
      [asphaltMat, edgeMat, dashMat].forEach((m) => m.dispose());
    },
  };
}

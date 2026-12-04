#!/usr/bin/env node
/**
 * Turns the Ford Edge OBJ (supplied by Ace, 1.6 MB, no materials) into a small
 * GLB the app can load fast: public/models/edge.glb.
 *
 *   node scripts/build-car-model.mjs path/to/26993_Ford_Edge_2008.obj
 *
 * The OBJ's groups are only numbered ("Mesh103_Gr"), so the part map below was
 * worked out from each group's position and size. It splits the model into:
 *   body           everything that doesn't move, one primitive per material
 *   wheel_xx       tire, rim, hub and rotor, pivot at the hub (spins on z)
 *   brake_xx       calipers (don't spin)
 *   door_xx        door skin, glass, handle, mirror, pivot at the front hinge (turns on y)
 *   hatch          liftgate, pivot at the roof hinge (turns on z)
 *   blinker_xx     the lamp lens that flashes for each turn signal
 *
 * Output axes match the app: car faces +x, y up, driver side (left) is -z,
 * metres, wheels on y = 0, car centred on x and z.
 */
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsEmissiveStrength } from "@gltf-transform/extensions";
import { dedup, prune, weld, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const src = process.argv[2];
const out = resolve(process.argv[3] ?? "public/models/edge.glb");
if (!src) {
  console.error("usage: node scripts/build-car-model.mjs <model.obj> [out.glb]");
  process.exit(1);
}

// ------------------------------------------------------------ part map
// OBJ axes: front is +z, driver (left) side is +x.
const g = (...ns) => ns.map((n) => `Mesh${n}`);
const range = (a, b) => g(...Array.from({ length: b - a + 1 }, (_, i) => a + i));

/** Wheels: [tire, rim, hub, rotor] spin; the rest are calipers. */
const WHEELS = {
  fl: { spin: g(127, 128, 129, 130), brake: g(131, 132, 133, 134), z: 25.25 },
  fr: { spin: g(103, 104, 105, 106), brake: g(107, 108, 109, 110), z: 25.25 },
  rl: { spin: g(119, 120, 121, 122), brake: g(123, 124, 125, 126), z: -186.05 },
  rr: { spin: g(111, 112, 113, 114), brake: g(115, 116, 117, 118), z: -186.05 },
};
const WHEEL_Y = 25.9;

/** Doors with their hinge line (x of the skin, z of the front edge). */
const DOORS = {
  fl: { parts: [...range(60, 68), ...g(75, 76)], x: 88.5, z: -8 },
  fr: { parts: [...range(36, 44), ...g(71, 72)], x: -45.3, z: -8 },
  rl: { parts: range(52, 59), x: 88.5, z: -93.8 },
  rr: { parts: range(28, 35), x: -45.3, z: -93.8 },
};
const HATCH = { parts: g(45, 46, 47, 48, 49, 102), y: 116.5, z: -196 };

/**
 * Front turn signals: the amber outer corner of each headlamp. North American
 * 2007-2010 Edges flash the red tail lamp for the rear signal (no amber at the
 * back), so the rear lamps are their own nodes (tail_l / tail_r) that the app
 * lights for running, brake and turn.
 */
const BLINKERS = {
  fl: g(17),
  fr: g(22),
};
const TAILS = {
  l: g(95, 96, 97, 98, 99, 100, 101),
  r: g(82, 83, 84, 85, 86, 87, 88),
};
/** Inside the cabin: a dark box so the tinted glass reads as glass, not a hole (OBJ units). */
const CABIN = [
  { min: [-36, 58, -200], max: [80, 80, -22] },
  { min: [-20, 80, -185], max: [63, 106, -48] }, // the greenhouse narrows toward the roof
  { min: [-20, 60, -224], max: [64, 88, -185] }, // cargo area behind the rear glass
];

// Materials by group. Anything not listed is body paint.
const MATERIAL_OF = new Map();
const setMat = (mat, names) => names.forEach((n) => MATERIAL_OF.set(n, mat));
setMat("tire", g(103, 111, 119, 127));
setMat("rim", g(104, 112, 120, 128));
setMat("chrome", g(105, 113, 121, 129, 3, 4, 5, 8, 79, 80, "79_Gro_1", "80_Gro_1"));
setMat("metal", g(106, 114, 122, 130));
setMat("caliper", g(107, 108, 109, 110, 115, 116, 117, 118, 123, 124, 125, 126, 131, 132, 133, 134));
setMat("glass", g(1, 33, 34, 38, 48, 57, 58, 62, 69, 73));
// Door handles (29, 42, 53, 66) and mirror caps are body colour on the SEL, so they stay paint.
setMat("trim", g(6, 9, 11, 26, 28, 31, 32, 35, 36, 40, 43, 51, 52, 55, 56, 59, 60, 64, 67, 70, 71, 72, 74, 75, 76, 77, 78, 89, 90, 94));
setMat("lens", g(15, 16, 20, 21));
setMat("lamp", g(18, 19, 23, 24, 7, 10));
setMat("taillens", g(82, 83, 95, 96));
setMat("taillamp", g(84, 85, 87, 88, 97, 98, 100, 101));
setMat("reverse", g(86, 99));
setMat("chmsl", g(46));
for (const names of Object.values(BLINKERS)) setMat("blinker", names);

const MATERIALS = {
  paint: { color: [0.08, 0.13, 0.22], metal: 0.5, rough: 0.35 },
  interior: { color: [0.012, 0.012, 0.014], metal: 0, rough: 0.95 },
  glass: { color: [0.015, 0.02, 0.025], metal: 0.6, rough: 0.04, alpha: 0.7 },
  trim: { color: [0.025, 0.027, 0.03], metal: 0.1, rough: 0.75 },
  chrome: { color: [0.85, 0.87, 0.9], metal: 1, rough: 0.18 },
  rim: { color: [0.2, 0.21, 0.22], metal: 0.85, rough: 0.32 },
  metal: { color: [0.32, 0.32, 0.33], metal: 0.9, rough: 0.5 },
  caliper: { color: [0.12, 0.12, 0.13], metal: 0.6, rough: 0.5 },
  tire: { color: [0.035, 0.035, 0.038], metal: 0, rough: 0.82 },
  lamp: { color: [0.85, 0.88, 0.92], metal: 0.4, rough: 0.12, emissive: [0.55, 0.6, 0.7], strength: 0.25 },
  lens: { color: [0.9, 0.93, 0.97], metal: 0.1, rough: 0.05, alpha: 0.28 },
  taillens: { color: [0.7, 0.04, 0.04], metal: 0.1, rough: 0.08, alpha: 0.55 },
  taillamp: { color: [0.4, 0.015, 0.015], metal: 0.2, rough: 0.2, emissive: [1, 0.04, 0.03] },
  reverse: { color: [0.8, 0.82, 0.85], metal: 0.5, rough: 0.1, emissive: [1, 1, 1] },
  chmsl: { color: [0.3, 0.02, 0.02], metal: 0.2, rough: 0.2, emissive: [1, 0.04, 0.03] },
  blinker: { color: [0.55, 0.35, 0.05], metal: 0.2, rough: 0.2, emissive: [1, 0.55, 0], strength: 0 },
};

// ------------------------------------------------------------ OBJ parse
const text = readFileSync(src, "utf8");
const V = [];
const N = [];
const faces = new Map(); // group -> [[vi, ni] x3][]
let cur = "default";
for (const line of text.split("\n")) {
  if (line.startsWith("v ")) {
    const [, x, y, z] = line.trim().split(/\s+/).map(Number);
    V.push([x, y, z]);
  } else if (line.startsWith("vn ")) {
    const [, x, y, z] = line.trim().split(/\s+/).map(Number);
    N.push([x, y, z]);
  } else if (line.startsWith("g ")) {
    cur = line.trim().split(/\s+/)[1];
    if (!faces.has(cur)) faces.set(cur, []);
  } else if (line.startsWith("f ")) {
    const corners = line
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((t) => {
        const [v, , n] = t.split("/");
        const vi = Number(v);
        const ni = n ? Number(n) : 0;
        return [vi > 0 ? vi - 1 : V.length + vi, ni > 0 ? ni - 1 : ni < 0 ? N.length + ni : -1];
      });
    for (let i = 1; i + 1 < corners.length; i++) faces.get(cur).push([corners[0], corners[i], corners[i + 1]]);
  }
}
// "Mesh103_Gr" and "Mesh103_Gro" are the same truncated name; key by the number (+ "_1" suffix).
const keyOf = (name) => {
  const m = /^Mesh(\d+)_[A-Za-z]+(_1)?$/.exec(name);
  return m ? `Mesh${m[1]}${m[2] ? `_${name.split("_")[1]}_1` : ""}` : name;
};
const groups = new Map();
for (const [name, f] of faces) groups.set(keyOf(name), f);
const known = new Set(groups.keys());
for (const name of [...MATERIAL_OF.keys(), ...Object.values(WHEELS).flatMap((w) => [...w.spin, ...w.brake]), ...Object.values(DOORS).flatMap((d) => d.parts), ...HATCH.parts]) {
  if (!known.has(name)) throw new Error(`part map names ${name}, which isn't in the OBJ`);
}

// ------------------------------------------------------------ transform
let min = [Infinity, Infinity, Infinity];
let max = [-Infinity, -Infinity, -Infinity];
for (const v of V) for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], v[k])), (max[k] = Math.max(max[k], v[k]));
const LENGTH_M = 4.717; // 2009 Edge overall length (185.7 in)
const S = LENGTH_M / (max[2] - min[2]);
const XC = 21.6; // body centre line (mirrors are symmetric about it)
const ZC = (max[2] + min[2]) / 2;
/** OBJ point -> app point (metres, +x forward, -z driver side). */
const P = ([x, y, z]) => [(z - ZC) * S, (y - min[1]) * S, -(x - XC) * S];
const R = ([x, y, z]) => [z, y, -x];

// ------------------------------------------------------------ glTF
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene("edge");
const root = doc.createNode("edge");
scene.addChild(root);

const mats = {};
for (const [name, m] of Object.entries(MATERIALS)) {
  const mat = doc
    .createMaterial(name)
    .setBaseColorFactor([...m.color, m.alpha ?? 1])
    .setMetallicFactor(m.metal)
    .setRoughnessFactor(m.rough);
  if (m.alpha != null) mat.setAlphaMode("BLEND");
  if (m.emissive) mat.setEmissiveFactor(m.emissive);
  mats[name] = mat;
}

const used = new Set();
/** Builds a mesh from OBJ groups, positions relative to `pivot` (app coords). */
function buildMesh(name, groupNames, pivot = [0, 0, 0]) {
  const byMat = new Map();
  for (const gn of groupNames) {
    if (used.has(gn)) throw new Error(`${gn} used twice`);
    used.add(gn);
    const mat = MATERIAL_OF.get(gn) ?? "paint";
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(...(groups.get(gn) ?? []));
  }
  const mesh = doc.createMesh(name);
  for (const [matName, tris] of byMat) {
    const index = new Map();
    const pos = [];
    const nor = [];
    const idx = [];
    for (const tri of tris) {
      for (const [vi, ni] of tri) {
        const key = `${vi}/${ni}`;
        let i = index.get(key);
        if (i == null) {
          i = pos.length / 3;
          index.set(key, i);
          const p = P(V[vi]);
          pos.push(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]);
          nor.push(...(ni >= 0 ? R(N[ni]) : [0, 1, 0]));
        }
        idx.push(i);
      }
    }
    const prim = doc
      .createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(pos)).setBuffer(buffer))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(nor)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)).setBuffer(buffer))
      .setMaterial(mats[matName]);
    mesh.addPrimitive(prim);
  }
  return mesh;
}
/** An axis-aligned box (OBJ coords), faces pointing out. */
function boxMesh(name, mn, mx, material) {
  const a = P(mn);
  const b = P(mx);
  const lo = [0, 1, 2].map((k) => Math.min(a[k], b[k]));
  const hi = [0, 1, 2].map((k) => Math.max(a[k], b[k]));
  const pos = [];
  const nor = [];
  const idx = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const u = (axis + 1) % 3;
      const v = (axis + 2) % 3;
      const base = pos.length / 3;
      for (const [du, dv] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = [0, 0, 0];
        p[axis] = sign < 0 ? lo[axis] : hi[axis];
        p[u] = du ? hi[u] : lo[u];
        p[v] = dv ? hi[v] : lo[v];
        pos.push(...p);
        const n = [0, 0, 0];
        n[axis] = sign;
        nor.push(...n);
      }
      idx.push(...(sign > 0 ? [base, base + 1, base + 2, base, base + 2, base + 3] : [base, base + 2, base + 1, base, base + 3, base + 2]));
    }
  }
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(pos)).setBuffer(buffer))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(nor)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array(idx)).setBuffer(buffer))
    .setMaterial(material);
  return doc.createMesh(name).addPrimitive(prim);
}
function addPart(name, groupNames, pivotObj) {
  const pivot = pivotObj ? P(pivotObj) : [0, 0, 0];
  const node = doc.createNode(name).setTranslation(pivot).setMesh(buildMesh(name, groupNames, pivot));
  root.addChild(node);
  return node;
}

for (const [c, w] of Object.entries(WHEELS)) {
  const x = c.endsWith("l") ? 77 : -34; // hub plane, roughly
  addPart(`wheel_${c}`, w.spin, [x, WHEEL_Y, w.z]);
  addPart(`brake_${c}`, w.brake);
}
for (const [d, def] of Object.entries(DOORS)) addPart(`door_${d}`, def.parts, [def.x, 60, def.z]);
addPart("hatch", HATCH.parts, [XC, HATCH.y, HATCH.z]);
for (const [c, names] of Object.entries(BLINKERS)) addPart(`blinker_${c}`, names);
for (const [side, names] of Object.entries(TAILS)) addPart(`tail_${side}`, names);
CABIN.forEach((b, i) => root.addChild(doc.createNode(`cabin_${i}`).setMesh(boxMesh(`cabin_${i}`, b.min, b.max, mats.interior))));
addPart(
  "body",
  [...groups.keys()].filter((n) => !used.has(n) && groups.get(n).length),
);

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsEmissiveStrength])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
await doc.transform(weld(), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
mkdirSync(dirname(out), { recursive: true });
await io.write(out, doc);
const size = readFileSync(out).length;
console.log(`wrote ${out}: ${(size / 1024).toFixed(0)} KB, ${V.length} vertices, ${[...groups.values()].reduce((a, f) => a + f.length, 0)} triangles`);

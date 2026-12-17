// Rebuild the two original ModularHub models in metres, facing +Z.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { writeFile, mkdir } from "node:fs/promises";
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const { sin, cos, abs, PI } = Math;
const output = "public/studio";
await mkdir("tmp", { recursive: true });
await mkdir(output, { recursive: true });
const pieces = new Map();
function add(g, slot) {
  if (!pieces.has(slot)) pieces.set(slot, []);
  pieces.get(slot).push(g);
}
function leg(from, to, top, bottom) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to);
  const mid = a.clone().lerp(b, 0.5);
  const g = new T.CylinderGeometry(top, bottom, a.distanceTo(b), 16);
  g.applyQuaternion(
    new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      b.sub(a).normalize(),
    ),
  );
  add(g.translate(...mid.toArray()), "walnut");
}

// Upholstery from a rounded box with softly crowned panels, gathered
// edge folds, a welt cord and an optional curved profile for the armchair.
function pad(
  slot,
  center,
  dims,
  r,
  angles = [0, 0, 0],
  soft = 0.012,
  curve = 0,
  piping = true,
) {
  const [w, h, d] = dims;
  const half = new T.Vector3(w / 2, h / 2, d / 2);
  const inner = half.clone().subScalar(r);
  const rotation = new T.Euler(...angles);
  const segments = (x) => Math.min(34, Math.max(8, Math.ceil(x * 39)));
  const g = new T.BoxGeometry(w, h, d, segments(w), segments(h), segments(d));
  const { position, uv, normal } = g.attributes;
  const p = new T.Vector3(),
    n = new T.Vector3(),
    base = new T.Vector3();
  function shape(v) {
    const x = v.x / half.x,
      y = v.y / half.y,
      z = v.z / half.z;
    base.copy(v).clamp(inner.clone().negate(), inner);
    n.subVectors(v, base).normalize();
    const phase = center[0] * 12 + center[1] * 8;
    const folds =
      sin(21 * x + 4 * y + phase) * y ** 8 +
      sin(28 * y + 4 * x + phase) * x ** 8 +
      sin(16 * z + 4 * y) * x ** 8;
    const crown =
      abs(n.x) * (1 - y * y) * (1 - z * z) +
      abs(n.y) * (1 - x * x) * (1 - z * z) +
      abs(n.z) * (1 - x * x) * (1 - y * y);
    v.copy(base).addScaledVector(
      n,
      r + soft * (crown + 0.135 * folds + 0.05 * sin(x * 11 + y * 3 + phase)),
    );
    if (curve) {
      const theta = v.x / curve;
      const radius = curve - v.z;
      v.x = sin(theta) * radius;
      v.z = curve - cos(theta) * radius;
      v.y -= 0.14 * x ** 4 * (y + 1) * 0.5;
    }
    return v.applyEuler(rotation).add(new T.Vector3(...center));
  }
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const top = abs(normal.getY(i)) > 0.5;
    uv.setXY(i, (normal.getX(i) ? p.z : p.x) * 2.65, (top ? -p.z : p.y) * 2.65);
    shape(p);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  // Smooth the split UV edges.
  const normals = new Map(),
    keys = [];
  for (let i = 0; i < position.count; i++) {
    const key = p
      .fromBufferAttribute(position, i)
      .toArray()
      .map((a) => a.toFixed(5))
      .join();
    keys.push(key);
    if (!normals.has(key)) normals.set(key, new T.Vector3());
    normals.get(key).add(n.fromBufferAttribute(normal, i));
  }
  keys.forEach((key, i) => {
    n.copy(normals.get(key)).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  });
  add(g, slot);
  if (!piping) return;
  const points = [];
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const alongX = a === b;
    const count = alongX ? 36 : 20;
    for (let i = 0; i < count; i++) {
      const t = 1 - (2 * i) / count;
      points.push(
        shape(
          new T.Vector3(
            half.x * a * (alongX ? t : 1),
            half.y * b * (alongX ? 1 : t),
            half.z * (slot === "linen" ? 1 : 0.85),
          ),
        ),
      );
    }
  }
  add(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points, true),
      144,
      0.00265,
      5,
      true,
    ),
    slot,
  );
}

// Offline cosine-weighted visibility using orthographic depth buffers.
// Store contact shading on vertices so the browser never repeats these passes.
function occlude(geometries) {
  const size = 512;
  const depth = new Float32Array(size * size);
  const all = mergeGeometries(geometries);
  const { position, normal } = all.attributes;
  const count = position.count,
    index = all.index.array;
  const x = new Float32Array(count),
    y = new Float32Array(count),
    z = new Float32Array(count);
  const visible = new Float32Array(count),
    total = new Float32Array(count);
  const samples = 88;
  const scale = size / 2.6;
  const v = new T.Vector3();
  for (let k = 0; k < samples; k++) {
    const dir = new T.Vector3().setFromSphericalCoords(
      1,
      Math.acos(1 - (2 * (k + 0.5)) / samples),
      k * 2.399963,
    );
    const u = new T.Vector3(dir.z, 0, -dir.x).normalize(),
      up = new T.Vector3().crossVectors(dir, u);
    depth.fill(-10);
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(position, i);
      v.y -= 0.5;
      x[i] = v.dot(u) * scale + size / 2;
      y[i] = v.dot(up) * scale + size / 2;
      z[i] = v.dot(dir);
    }
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i],
        b = index[i + 1],
        c = index[i + 2];
      const dx = x[b] - x[a],
        dy = y[b] - y[a],
        ex = x[c] - x[a],
        ey = y[c] - y[a];
      const det = dx * ey - dy * ex;
      if (abs(det) < 0.001) continue;
      const x0 = Math.ceil(Math.min(x[a], x[b], x[c])),
        x1 = Math.max(x[a], x[b], x[c]);
      const y0 = Math.ceil(Math.min(y[a], y[b], y[c])),
        y1 = Math.max(y[a], y[b], y[c]);
      for (let j = y0; j <= y1; j++)
        for (let l = x0; l <= x1; l++) {
          const s = ((l - x[a]) * ey - (j - y[a]) * ex) / det;
          const t = ((j - y[a]) * dx - (l - x[a]) * dy) / det;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const off = j * size + l;
          depth[off] = Math.max(
            depth[off],
            z[a] + s * (z[b] - z[a]) + t * (z[c] - z[a]),
          );
        }
    }
    for (let i = 0; i < count; i++) {
      const weight = v.fromBufferAttribute(normal, i).dot(dir);
      if (weight <= 0) continue;
      total[i] += weight;
      const gap = depth[Math.round(y[i]) * size + Math.round(x[i])] - z[i];
      if (gap < 0.004 / weight) visible[i] += weight;
    }
  }
  let offset = 0;
  for (const g of geometries) {
    const colors = new Uint8Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3, offset++) {
      const occlusion = visible[offset] / (total[offset] || 1);
      const light = 0.22 + 0.78 * occlusion;
      colors.set([255 * light, 255 * light, 255 * light], i);
    }
    g.setAttribute("color", new T.BufferAttribute(colors, 3, true));
  }
}

async function save(name) {
  const group = new T.Group();
  const geometry = [...pieces.values()].map((parts) => mergeGeometries(parts));
  const bounds = new T.Box3();
  for (const part of geometry) {
    part.computeBoundingBox();
    bounds.union(part.boundingBox);
  }
  const center = bounds.getCenter(new T.Vector3());
  const span = bounds.getSize(new T.Vector3());
  const [width, depth] = name === "cove-sofa" ? [2, 0.9] : [0.6, 0.6];
  for (const part of geometry) {
    part.translate(-center.x, 0, -center.z);
    part.scale(width / span.x, 1, depth / span.z);
    // Level the angled ends of the legs at the finished floor.
    const p = part.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.02) p.setY(i, 0);
    part.computeBoundingBox();
  }
  occlude(geometry);
  let i = 0;
  for (const slot of pieces.keys()) {
    const color = {
      linen: 0xd9cdb6,
      terracotta: 0xba6944,
      moss: 0x626851,
      walnut: 0x754430,
      cream: 0xfff0d7,
    }[slot];
    const material = new T.MeshStandardMaterial({
      color,
      roughness: slot === "walnut" ? 0.42 : 0.93,
      vertexColors: true,
    });
    material.name = slot;
    const mesh = new T.Mesh(geometry[i++], material);
    mesh.name = slot;
    group.add(mesh);
  }
  const bytes = await new GLTFExporter().parseAsync(group, { binary: true });
  await writeFile(
    name === "cove-sofa" ? "tmp/cove-base.glb" : output + "/" + name + ".glb",
    new Uint8Array(bytes),
  );
  console.log(
    name,
    bytes.byteLength,
    geometry.reduce((s, g) => s + g.index.count / 3, 0),
  );
  pieces.clear();
}
pad(
  "walnut",
  [0, 0.117, 0],
  [1.84, 0.054, 0.78],
  0.012,
  undefined,
  0,
  0,
  false,
);
pad(
  "linen",
  [0, 0.206, 0],
  [1.967, 0.148, 0.87],
  0.048,
  undefined,
  0.006,
  0,
  false,
);
pad(
  "linen",
  [0, 0.542, -0.372],
  [1.95, 0.57, 0.135],
  0.056,
  undefined,
  0.004,
  0,
  false,
);
for (const s of [-1, 1]) {
  for (const z of [-0.32, 0.32])
    leg([s * 0.87, 0.002, z], [s * 0.837, 0.107, z * 0.94], 0.036, 0.025);
  pad(
    "linen",
    [s * 0.905, 0.435, -0.005],
    [0.176, 0.505, 0.866],
    0.075,
    undefined,
    0.006,
    0,
    false,
  );
  pad(
    "linen",
    [s * 0.408, 0.366, 0.056],
    [0.818, 0.764, 0.195],
    0.067,
    [-PI / 2, 0, 0],
    0.014,
  );
  pad(
    "linen",
    [s * 0.402, 0.695, -0.194],
    [0.807, 0.543, 0.224],
    0.096,
    [-0.193, 0.018 * s, 0.024 * s],
    0.021,
  );
  pad(
    s === 1 ? "terracotta" : "moss",
    [s * 0.598, 0.65, 0.045],
    [0.405, 0.405, 0.159],
    0.076,
    [-0.26, -s * 0.25, -s * 0.22],
    0.032,
    0,
    false,
  );
}
pad(
  "cream",
  [-0.35, 0.565, 0.189],
  [0.46, 0.21, 0.115],
  0.056,
  [-0.26, 0.085, 0.07],
  0.017,
  0,
  false,
);
await save("cove-sofa");
for (const s of [-1, 1]) {
  for (const z of [-1, 1])
    leg(
      [s * 0.224, 0.002, z * 0.213],
      [s * 0.169, 0.335, z * 0.151],
      0.031,
      0.017,
    );
  leg([s * 0.175, 0.32, -0.176], [s * 0.24, 0.535, -0.063], 0.022, 0.028);
}
pad("walnut", [0, 0.312, 0], [0.5, 0.053, 0.49], 0.026, undefined, 0, 0, false);
pad(
  "terracotta",
  [0, 0.403, 0.028],
  [0.522, 0.518, 0.15],
  0.073,
  [-PI / 2, 0, 0],
  0.012,
);
pad(
  "terracotta",
  [0, 0.577, -0.234],
  [0.852, 0.528, 0.094],
  0.046,
  [-0.065, 0, 0],
  0.011,
  0.249,
);
pad(
  "cream",
  [0, 0.566, -0.094],
  [0.37, 0.204, 0.107],
  0.052,
  [-0.3, 0, -0.045],
  0.016,
);
await save("cove-chair");

import * as T from "three";
import { finish, type Block } from "./architecture";

// Curved fabric panels with pinched edges and stitched perimeter.
function pillow(
  f: T.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  depth: number,
  color: number,
  cloth: T.Texture,
  tilt: number,
  roll: number,
) {
  const g = new T.SphereGeometry(1, 48, 32);
  const pos = g.attributes.position;
  function curve(a: number) {
    return Math.sign(a) * Math.pow(Math.abs(a), 0.44);
  }
  for (let i = 0; i < pos.count; i++) {
    const a = curve(pos.getX(i)),
      b = curve(pos.getY(i)),
      c = curve(pos.getZ(i));
    const crease =
      0.045 * Math.sin(a * 19 + b * 7 + x * 5) * b ** 6 +
      0.036 * Math.sin(b * 23 - a * 4 + x * 6) * a ** 6 +
      0.011 * Math.sin(b * 8 + a * 5 + x * 8);
    pos.setXYZ(
      i,
      (a * w) / 2,
      (b * h) / 2,
      c * depth * (0.55 + crease - 0.12 * Math.pow(Math.abs(a * b), 2)),
    );
  }
  g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ color }));
  m.name = "cushion";
  finish(m, cloth, 6, 4);
  m.material.bumpScale = 0.001;
  m.position.set(x, y, z);
  m.rotation.set(tilt, 0, roll);
  m.castShadow = true;
  m.receiveShadow = true;
  f.add(m);
  const points = Array.from({ length: 64 }, (_, i) => {
    const t = (i * Math.PI) / 32;
    return new T.Vector3(
      curve(Math.cos(t)) * w * 0.5,
      curve(Math.sin(t)) * h * 0.5,
      0,
    );
  });
  const seam = new T.Mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points, true),
      64,
      0.003,
      5,
      true,
    ),
    new T.MeshStandardMaterial({
      color: new T.Color(color).multiplyScalar(0.73),
    }),
  );
  seam.position.copy(m.position);
  seam.rotation.copy(m.rotation);
  f.add(seam);
}

export function lounge(
  f: T.Group,
  block: Block,
  cloth: T.Texture,
  tint?: number,
) {
  const linen = tint ?? 0xbab4a2;
  block(f, 0, 0.19, 0, 1.97, 0.24, 0.89, linen, 0.055);
  block(f, 0, 0.55, -0.37, 1.98, 0.65, 0.16, linen, 0.055);
  for (const s of [-1, 1]) {
    for (const z of [-0.32, 0.32])
      block(f, s * 0.84, 0.055, z, 0.055, 0.11, 0.055, 0x563e28);
    block(f, s * 0.909, 0.43, 0.01, 0.182, 0.53, 0.88, linen, 0.068);
    pillow(
      f,
      s * 0.408,
      0.373,
      0.07,
      0.822,
      0.79,
      0.205,
      linen,
      cloth,
      -Math.PI / 2,
      0,
    );
    pillow(
      f,
      s * 0.407,
      0.693,
      -0.222,
      0.84,
      0.584,
      0.255,
      linen,
      cloth,
      -0.17,
      0,
    );
    pillow(
      f,
      s * 0.6,
      0.646,
      0.007,
      0.425,
      0.416,
      0.177,
      s > 0 ? 0x915238 : 0x56604c,
      cloth,
      -0.23,
      -s * 0.2,
    );
  }
}
export function bedding(
  f: T.Group,
  block: Block,
  cloth: T.Texture,
  tint?: number,
) {
  block(f, 0, 0.18, 0, 1.59, 0.31, 2.09, 0x845d40, 0.045);
  block(f, 0, 0.53, -0.985, 1.6, 1.06, 0.13, 0x92755e, 0.045);
  for (let i = 0; i < 10; i++)
    block(
      f,
      i * 0.154 - 0.694,
      0.719,
      -0.902,
      0.152,
      0.606,
      0.066,
      0xc3ac93,
      0.03,
    );
  block(f, 0, 0.435, 0.048, 1.56, 0.25, 1.96, 0xfffcf6, 0.089);
  for (const s of [-1, 1]) {
    pillow(
      f,
      s * 0.385,
      0.705,
      -0.742,
      0.73,
      0.477,
      0.22,
      0xfff9f0,
      cloth,
      -0.52,
      0,
    );
    pillow(
      f,
      s * 0.386,
      0.636,
      -0.48,
      0.69,
      0.383,
      0.18,
      0xe7daca,
      cloth,
      -1.23,
      s * 0.048,
    );
  }
  // A continuous cloth surface folds around both mattress edges. The runner
  // follows the same height field, including the creases underneath.
  function cover(start: number, end: number, color: number, runner = false) {
    const geometry = new T.PlaneGeometry(1, 1, 92, runner ? 48 : 72);
    const pos = geometry.attributes.position;
    const colors = [];
    const base = new T.Color(color);
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) * 2,
        v = 0.5 - pos.getY(i);
      const z = start + v * (end - start);
      const side = Math.abs(u) ** 10;
      const foot = Math.max(0, (z - 0.85) / 0.24) ** 3;
      const x = u * (0.889 - 0.075 * side);
      const folds =
        0.012 * Math.sin(16 * x + 4 * z) +
        0.009 * Math.cos(21 * z + x * 6) +
        0.006 * Math.sin(38 * x + z * 13) +
        0.003 * Math.cos(58 * x - 24 * z);
      const y =
        0.668 +
        folds -
        0.296 * side -
        0.255 * foot +
        0.18 * side * foot +
        0.035 * Math.exp(-((z + 0.235) ** 2) / 0.004);
      pos.setXYZ(
        i,
        x + Math.sign(x) * side * (folds + (runner ? 0.014 : 0)),
        y + (runner ? 0.016 : 0),
        z - 0.023 * foot + 0.008 * Math.sin(x * 5),
      );
      const stripe = runner && [2, 4, 44, 46].includes(Math.round(v * 48));
      colors.push(...(stripe ? [0.95, 0.83, 0.64] : [base.r, base.g, base.b]));
    }
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const sheet = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        side: T.DoubleSide,
        roughness: 1,
        vertexColors: true,
      }),
    );
    finish(sheet, cloth, 6, runner ? 2 : 5);
    sheet.castShadow = sheet.receiveShadow = true;
    f.add(sheet);
  }
  cover(-0.355, 1.09, tint ?? 0xd4c9b2);
  cover(0.415, 0.91, 0x964f32, true);
  block(f, 0, 0.59, 0.31, 1.47, 0.093, 1.25, tint ?? 0xd4c9b2, 0.04);
  block(f, 0, 0.667, -0.323, 1.56, 0.093, 0.148, 0xf5ebd8, 0.044);
}
export function ceramic(
  f: T.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  color: number,
) {
  const g = new T.LatheGeometry(
    [
      [0, 0],
      [0.069, 0],
      [0.092, 0.05],
      [0.095, 0.116],
      [0.088, 0.159],
      [0.049, 0.195],
      [0.042, 0.225],
      [0.042, 0.254],
      [0.037, 0.254],
      [0.036, 0.19],
    ].map(([r, v]) => new T.Vector2(r, v)),
    40,
  );
  const pot = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ color, roughness: 0.48, side: T.DoubleSide }),
  );
  pot.position.set(x, y, z);
  pot.scale.setScalar(scale);
  pot.castShadow = true;
  pot.receiveShadow = true;
  f.add(pot);
}
export function centerpiece(f: T.Group) {
  ceramic(f, -0.295, 0.765, -0.08, 0.97, 0xe1d6bf);
  for (let j = 0; j < 5; j++) {
    const t = j * 2.4;
    const start = new T.Vector3(-0.295, 0.971, -0.08),
      end = start
        .clone()
        .add(
          new T.Vector3(
            0.169 * Math.cos(t),
            0.27 + j * 0.034,
            0.14 * Math.sin(t),
          ),
        );
    const stem = new T.Mesh(
      new T.CylinderGeometry(0.0018, 0.003, start.distanceTo(end), 6),
      new T.MeshStandardMaterial({ color: 0x6a6541 }),
    );
    stem.position.lerpVectors(start, end, 0.5);
    stem.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      end.clone().sub(start).normalize(),
    );
    f.add(stem);
    for (let k = 0; k < 8; k++) {
      const leaf = new T.Mesh(
        new T.SphereGeometry(1, 10, 6),
        new T.MeshStandardMaterial({
          color: [0x82926a, 0x50684a, 0x657858][k % 3],
        }),
      );
      leaf.position.lerpVectors(start, end, 0.29 + k * 0.103);
      leaf.rotation.order = "YXZ";
      leaf.rotation.y = k * 2.4 + t;
      leaf.rotation.z = 0.81;
      leaf.scale.set(0.018, 0.054, 0.003);
      leaf.translateY(0.041);
      leaf.castShadow = true;
      f.add(leaf);
    }
  }
}

// Indexed leaf blades share one draw call. A central ridge and curled tips
// give each leaf a distinct highlight when seen against a window.
export function foliage(parent: T.Group) {
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (let n = 0; n < 27; n++) {
    const angle = n * 2.4,
      height = 0.46 + (n % 9) * 0.096;
    const spread = 0.36 - height * 0.17;
    const color = new T.Color([0x456331, 0x647937, 0x324d2b, 0x758248][n % 4]);
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const blade = Math.max(0, (t - 0.45) / 0.55);
      const width = 0.003 + 0.067 * Math.sin(Math.PI * blade) ** 0.78;
      const r = 0.02 + spread * (t * 0.48 + t * t * 0.84);
      for (let j = -4; j <= 4; j++) {
        const side = j / 4;
        const x = width * side;
        const y =
          0.42 +
          height * t -
          0.29 * blade ** 3 +
          width *
            (Math.abs(side) * 0.28 + side * 0.3 * Math.sin(n + blade * 6));
        const k = vertices.length / 3;
        vertices.push(
          r * Math.cos(angle) - x * Math.sin(angle),
          y,
          r * Math.sin(angle) + x * Math.cos(angle),
        );
        const light =
          (j === 0 ? 1.38 : 0.9 + 0.12 * Math.sin(i * 3 + side * 4)) *
          (0.6 + t * 0.55);
        colors.push(color.r * light, color.g * light, color.b * light);
        if (i && j > -4) indices.push(k - 10, k - 9, k, k - 10, k, k - 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const leaves = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.51,
    }),
  );
  leaves.castShadow = leaves.receiveShadow = true;
  parent.add(leaves);
}

export function throwBlanket(parent: T.Group, cloth: T.Texture) {
  // Cross section over the right arm, with a folded hem on the outside.
  const path = new T.CatmullRomCurve3(
    [
      [0.71, 0.5],
      [0.8, 0.56],
      [0.85, 0.69],
      [0.93, 0.71],
      [1.005, 0.66],
      [1.024, 0.42],
      [1.04, 0.19],
    ].map(([x, y]) => new T.Vector3(x, y, 0)),
  );
  const geo = new T.PlaneGeometry(1, 1, 48, 64);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) + 0.5,
      v = pos.getY(i);
    const p = path.getPointAt(t),
      dir = path.getTangentAt(t);
    const fold =
      0.018 +
      0.013 * Math.sin(v * 28 + t * 3) +
      0.005 * Math.sin(v * 57 - t * 5);
    pos.setXYZ(
      i,
      p.x - dir.y * fold,
      p.y + dir.x * fold + t ** 8 * 0.019 * Math.cos(v * 10),
      0.094 + v * 0.52 - t * 0.075,
    );
    const stripe = (t > 0.88 && t < 0.92) || (t > 0.95 && t < 0.98);
    colors.push(...(stripe ? [0.26, 0.17, 0.09] : [1, 0.87, 0.68]));
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const blanket = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      roughness: 1,
    }),
  );
  finish(blanket, cloth, 4, 2);
  blanket.castShadow = blanket.receiveShadow = true;
  parent.add(blanket);
}

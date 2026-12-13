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
    const crease = 0.026 * Math.sin(a * 19 + b * 7) * Math.pow(Math.abs(b), 6);
    pos.setXYZ(
      i,
      (a * w) / 2,
      (b * h) / 2,
      c * depth * (0.55 + crease - 0.12 * Math.pow(Math.abs(a * b), 2)),
    );
  }
  g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ color }));
  finish(m, cloth, 4, 2);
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
  const linen = tint ?? 0x899487;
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
      s > 0 ? 0xc0794f : 0xede0c6,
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
  const duvet = block(
    f,
    0,
    0.559,
    0.353,
    1.59,
    0.25,
    1.39,
    tint ?? 0xd4c9b2,
    0.107,
  );
  const position = duvet.geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    position.setY(
      i,
      position.getY(i) +
        0.012 * Math.sin(16 * x + 4 * z) +
        0.007 * Math.cos(23 * z + x * 6) +
        0.008 * Math.sin(36 * x + 7 * z),
    );
  }
  duvet.geometry.computeVertexNormals();
  block(f, 0, 0.686, -0.24, 1.565, 0.079, 0.218, 0xf5ebd8, 0.036);
  const runner = block(f, 0, 0.708, 0.658, 1.6, 0.062, 0.51, 0xa36147, 0.027);
  runner.rotation.y = 0.013;
  for (const z of [0.445, 0.47, 0.845, 0.87])
    block(f, 0, 0.74, z, 1.55, 0.006, 0.009, 0xecdab9);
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

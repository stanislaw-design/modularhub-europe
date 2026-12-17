import * as T from "three";
import {
  edges,
  gap,
  lengthOf,
  level,
  levels,
  type House,
  type Wall,
} from "./model";

export function texture(kind: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#f8f6f1";
  c.fillRect(0, 0, 256, 256);
  let seed = 5;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  if (kind === "oak" || kind === "walnut" || kind === "cedar") {
    for (let i = 0; i < 500; i++) {
      const y = rand() * 256,
        x = rand() * 256;
      c.strokeStyle = "rgba(79,41,20," + rand() * 0.22 + ")";
      c.lineWidth = 0.2 + rand() * 1.3;
      c.beginPath();
      c.moveTo(x - 120, y);
      c.bezierCurveTo(x - 20, y - 5, x + 20, y + rand() * 7, x + 120, y);
      c.stroke();
    }
    if (kind === "cedar") {
      c.translate(256, 0);
      c.rotate(Math.PI / 2);
      c.drawImage(canvas, 0, 0);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = "#755641";
      for (let i = 0; i < 256; i += 32) c.fillRect(i, 0, 2, 256);
    }
  } else if (kind === "brick") {
    c.fillStyle = "#e1cabb";
    c.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 12; j++)
      for (let i = -1; i < 4; i++) {
        c.fillStyle = "hsl(17 42% " + (42 + rand() * 16) + "%)";
        c.fillRect(i * 64 + (j % 2) * 32, (j * 256) / 12, 62, 19);
      }
  } else if (kind === "fabric") {
    for (let i = 0; i < 19000; i++) {
      c.fillStyle = "rgba(75,58,50," + rand() * 0.36 + ")";
      c.fillRect(rand() * 256, rand() * 256, 1, 2);
    }
    c.fillStyle = "#c8c4ba";
    for (let i = 0; i < 256; i += 4) {
      c.fillRect(0, i, 256, 1);
      c.fillRect(i, 0, 1, 256);
    }
  } else {
    for (let i = 0; i < 15000; i++) {
      c.fillStyle = "rgba(57,49,42," + rand() * 0.18 + ")";
      c.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    if (kind === "stone") {
      c.strokeStyle = "#aaa69f";
      c.lineWidth = 3;
      c.strokeRect(0, 0, 256, 256);
    }
  }
  const map = new T.CanvasTexture(canvas);
  // Procedural tiles have no top edge. Keep WebGL's default unpack orientation across modes.
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
export function finish(
  mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
  map: T.Texture,
  x: number,
  y: number,
) {
  mesh.material.map = map;
  mesh.material.bumpMap = map;
  mesh.material.bumpScale = 0.0038;
  const uv = mesh.geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * x, uv.getY(i) * y);
}
export type Block = (
  p: T.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  r?: number,
) => T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
const trim = 0x293737;
export function partition(
  block: Block,
  edge: Wall,
  outer: boolean,
  skin?: T.Texture,
  color = 0xfff9ee,
) {
  const g = new T.Group(),
    l = lengthOf(edge),
    size = gap(edge, outer),
    center = edge.at * l,
    left = center - size / 2,
    right = center + size / 2;
  g.position.set(edge.x, 0, edge.z);
  g.rotation.y = -Math.atan2(edge.v - edge.z, edge.u - edge.x);
  if (outer) g.translateZ(-0.07);
  function panel(x: number, y: number, w: number, h: number) {
    if (w <= 0) return;
    const m = block(g, x, y, 0, w, h, 0.14, color);
    m.name = "plaster";
    if (skin) finish(m, skin, w, h);
  }
  if (!size) {
    panel(l / 2, 1.35, l, 2.7);
    return g;
  }
  panel(left / 2, 1.35, left, 2.7);
  panel((l + right) / 2, 1.35, l - right, 2.7);
  panel(center, 2.475, size, 0.45);
  for (const x of [left, right]) block(g, x, 1.125, 0, 0.065, 2.25, 0.17, trim);
  block(g, center, 2.25, 0, size, 0.06, 0.17, trim);
  if (edge.opening === "window") {
    panel(center, 0.35, size, 0.7);
    block(g, center, 0.7, 0, size, 0.07, 0.22, trim);
    block(g, center, 1.48, 0, 0.045, 1.55, 0.14, trim);
    const glass = block(g, center, 1.48, 0, size, 1.5, 0.018, 0x92bfd1);
    glass.material.transparent = true;
    glass.material.userData.roomReflection = !skin;
    glass.material.opacity = skin ? 0.94 : 0.065;
    if (skin) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const c = canvas.getContext("2d")!,
        gradient = c.createLinearGradient(0, 0, 0, 128);
      gradient.addColorStop(0, "#463e32");
      gradient.addColorStop(0.38, "#263531");
      gradient.addColorStop(0.55, "#83989b");
      gradient.addColorStop(1, "#e1f4fa");
      c.fillStyle = gradient;
      c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 42; i++) {
        c.fillStyle = "#28342fac";
        c.beginPath();
        c.moveTo(i * 3.2 - 6, 43);
        c.lineTo(i * 3.2, 62 + Math.sin(i * 2.7) * 12);
        c.lineTo(i * 3.2 + 6, 43);
        c.fill();
      }
      const reflect = new T.CanvasTexture(canvas);
      reflect.flipY = false;
      reflect.colorSpace = T.SRGBColorSpace;
      glass.material.map = reflect;
      glass.material.color.setHex(0xffffff);
    }
    glass.material.depthWrite = false;
    glass.material.roughness = 0.12;
    glass.material.metalness = 0.22;
    glass.castShadow = false;
  } else if (outer) {
    block(g, center, 1.1, 0, size - 0.07, 2.2, 0.085, 0x865634);
    block(
      g,
      center + Math.max(0, size / 2 - 0.16),
      1,
      0,
      Math.min(0.16, size - 0.08),
      0.04,
      0.16,
      0xd4b474,
    );
  } else {
    const depth = size - 0.06;
    block(g, left + 0.04, 1.09, depth / 2, 0.06, 2.18, depth, 0x9c704b);
    block(
      g,
      left + 0.04,
      1,
      Math.max(depth / 2, depth - 0.09),
      0.15,
      0.045,
      0.04,
      trim,
    );
  }
  return g;
}
export function exterior(h: House, block: Block) {
  const group = new T.Group(),
    w = h.width,
    d = h.depth,
    height = levels(h).length * 2.9;
  const facade = h.facade ?? "cedar",
    color = {
      cedar: 0xc69467,
      white: 0xfffefa,
      charcoal: 0x495053,
      brick: 0xffffff,
    }[facade],
    skin = texture(facade);
  levels(h).forEach((_, i) => {
    const storey = new T.Group();
    storey.position.y = i * 2.9;
    group.add(storey);
    block(storey, 0, -0.1, 0, w + 0.34, 0.2, d + 0.34, trim);
    for (const edge of edges(level(h, i)))
      storey.add(partition(block, edge, true, skin, color));
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        block(
          storey,
          x * (w / 2 + 0.065),
          1.35,
          z * (d / 2 + 0.065),
          0.16,
          2.7,
          0.16,
          trim,
        );
  });
  block(group, 0, height - 0.15, 0, w + 0.52, 0.16, d + 0.52, trim);
  const roof = h.roof ?? "gable";
  if (roof !== "flat") {
    const gable = roof === "gable",
      rise = d * 0.24,
      run = gable ? d / 2 : d;
    const shape = new T.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(gable ? 0 : d / 2, rise);
    shape.lineTo(d / 2, 0);
    shape.closePath();
    const attic = new T.Mesh(
      new T.ExtrudeGeometry(shape, { depth: w + 0.26, bevelEnabled: false }),
      new T.MeshStandardMaterial({ color: 0x485153 }),
    );
    attic.rotation.y = Math.PI / 2;
    attic.position.set(-w / 2 - 0.13, height - 0.1, 0);
    group.add(attic);
    if (gable)
      block(
        group,
        0,
        height + rise + 0.09,
        0,
        w + 0.79,
        0.105,
        0.27,
        0x293535,
        0.03,
      );
    for (const sign of gable ? [-1, 1] : [1]) {
      const angle = Math.atan2(rise, run) * sign;
      const z = gable ? (sign * d) / 4 : 0,
        span = Math.hypot(run, rise) + 0.54;
      block(
        group,
        0,
        height + rise / 2,
        z,
        w + 0.75,
        0.14,
        span,
        0x354347,
      ).rotation.x = angle;
      for (let i = 0; i <= w * 2; i++)
        block(
          group,
          i / 2 - w / 2,
          height + rise / 2 + 0.08,
          z,
          0.025,
          0.04,
          span,
          0x232e32,
        ).rotation.x = angle;
    }
  }
  return { group, walls: [] as T.Group[] };
}

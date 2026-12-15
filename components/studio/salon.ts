import * as T from "three";
import { finish, type Block } from "./architecture";
import { gap, lengthOf, type Wall } from "./model";

// Continuous upholstered back and arms around a round, recessed oak base.
export function clubChair(
  f: T.Group,
  block: Block,
  cloth: T.Texture,
  oak: T.Texture,
  tint?: number,
) {
  const color = tint ?? 0xa7623d;
  const base = new T.Mesh(
    new T.CylinderGeometry(0.232, 0.211, 0.18, 56),
    new T.MeshStandardMaterial({ color: 0x68422b }),
  );
  base.position.y = 0.095;
  finish(base, oak, 2, 0.48);
  base.castShadow = base.receiveShadow = true;
  f.add(base);
  const seat = block(f, 0, 0.285, 0.038, 0.516, 0.23, 0.51, color, 0.112);
  finish(seat, cloth, 2, 2);
  const g = new T.PlaneGeometry(1, 1, 80, 24);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * 2,
      angle = u * 2.08;
    const t = (pos.getY(i) + 0.5) * Math.PI * 2;
    const height = 0.825 - 0.29 * Math.abs(u) ** 2;
    const round = Math.sqrt(Math.min(1, (1 - Math.abs(u)) * 12));
    const r =
      0.25 +
      0.048 * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.61 * round;
    const y =
      0.5 + 0.5 * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.57;
    pos.setXYZ(
      i,
      r * Math.sin(angle),
      0.18 + (height - 0.18) * y,
      -r * Math.cos(angle) - 0.018,
    );
  }
  g.computeVertexNormals();
  const back = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
  );
  finish(back, cloth, 5, 4);
  back.castShadow = back.receiveShadow = true;
  f.add(back);
}

// Recessed plaster artwork in a narrow oak frame. The pattern doubles as a
// height field so its ridges catch the actual window light.
export function wallArt(
  wall: T.Group,
  edge: Wall,
  block: Block,
  wood: T.Texture,
) {
  const length = lengthOf(edge);
  const span = edge.at * length - gap(edge, true) / 2;
  if (span < 2.1) return;
  const x = span * 0.5;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#eadcc5";
  ctx.fillRect(0, 0, 1024, 768);
  function arch(x: number, y: number, r: number, color: string, flip: boolean) {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 2 * Math.PI);
    ctx.lineTo(r, 900);
    ctx.lineTo(-r, 900);
    ctx.fill();
    for (let i = 4; i < r; i += 8) {
      ctx.beginPath();
      ctx.moveTo(-i, 900);
      ctx.arc(0, 0, i, Math.PI, 2 * Math.PI);
      ctx.lineTo(i, 900);
      ctx.strokeStyle = "rgba(45,28,12,.24)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }
  arch(165, 467, 265, "#aa5c37", false);
  arch(770, 171, 275, "#beb198", true);
  arch(841, 700, 390, "#3d473d", false);
  ctx.fillStyle = "#34291e";
  ctx.beginPath();
  ctx.arc(332, 116, 69, 0, Math.PI * 2);
  ctx.fill();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const frame = block(wall, x, 1.64, 0.1, 1.46, 1.1, 0.058, 0x684831, 0.005);
  frame.name = "wall-art";
  finish(frame, wood, 1, 1);
  block(wall, x, 1.64, 0.13, 1.425, 1.066, 0.004, 0x372b20);
  const print = block(wall, x, 1.64, 0.134, 1.398, 1.04, 0.008, 0xffffff);
  finish(print, map, 1, 1);
  print.material.bumpScale = 0.009;
}

// Rolled lip with continuous grain across the top and the bevel.
export function oakTop() {
  const profile = [
    [0, -0.028],
    [0.946, -0.028],
    [0.974, -0.025],
    [0.993, -0.018],
    [1, -0.005],
    [1, 0.016],
    [0.995, 0.023],
    [0.984, 0.027],
    [0.969, 0.028],
    [0, 0.028],
  ];
  const geometry = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    96,
  );
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    uv.setXY(i, 0.5 + 0.48 * x, 0.5 + 0.43 * z + 0.8 * position.getY(i));
  }
  return geometry;
}

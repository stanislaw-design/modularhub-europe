import * as T from "three";
import { edges, gap, sizes, type House } from "./model";

// Low-frequency diffuse daylight and contact occlusion, sampled once in world
// space when a plan is built. The floor and rugs share the same UV projection.
export function bakeFloor(h: House) {
  const windows = edges(h)
    .filter((e) => e.opening === "window")
    .map((e) => ({
      x: e.x + (e.u - e.x) * e.at,
      z: e.z + (e.v - e.z) * e.at,
      width: gap(e, true),
      horizontal: e.v === e.z,
    }));
  const solids = h.items
    .filter((i) => i.kind !== "rug")
    .map((i) => {
      const [w, d] = sizes[i.kind];
      const open = ["chair", "coffee", "desk", "table"].includes(i.kind);
      return {
        x: i.x,
        z: i.z,
        w: (i.turn % 2 ? d : w) * 0.46,
        d: (i.turn % 2 ? w : d) * 0.46,
        strength: open ? 0.28 : 0.76,
      };
    });
  const w = h.width * 32,
    d = h.depth * 32;
  const occlusion = new Uint8Array(w * d);
  const pixels = new Uint8Array(w * d * 4);
  for (let j = 0; j < d; j++)
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5 - w / 2) / 32,
        z = (j + 0.5 - d / 2) / 32;
      const edge = Math.min(
        h.width / 2 - Math.abs(x),
        h.depth / 2 - Math.abs(z),
        h.split && Math.abs(z) > 0.65 ? Math.abs(x - 1) - 0.07 : Infinity,
      );
      let transmission = 1 - 0.7 * Math.exp(-Math.max(0, edge) * 15);
      for (const box of solids) {
        const dx = Math.abs(x - box.x) - box.w,
          dz = Math.abs(z - box.z) - box.d;
        if (dx > 0.8 || dz > 0.8) continue;
        const r = Math.max(dx, 0) ** 2 + Math.max(dz, 0) ** 2;
        transmission *= 1 - box.strength / (1 + 48 * r);
      }
      let sky = 0;
      for (const source of windows) {
        if (h.split && (source.x - 1) * (x - 1) < 0 && Math.abs(z) > 0.65)
          continue;
        const dx = Math.abs(source.x - x),
          dz = Math.abs(source.z - z);
        const side = Math.max(
          0,
          (source.horizontal ? dx : dz) - source.width / 2,
        );
        const depth = source.horizontal ? dz : dx;
        sky +=
          (source.width * depth) / (2 + side * side + depth * depth) ** 1.5;
      }
      const offset = (j * w + i) * 4;
      pixels[offset] = Math.min(255, sky * 255);
      pixels[offset + 1] = Math.min(255, sky * 239);
      pixels[offset + 2] = Math.min(255, sky * 211);
      pixels[offset + 3] = 255;
      // Keep occlusion separate from irradiance: grazing sun stays bright.
      occlusion[offset / 4] = 255 * transmission;
    }
  function map(data: Uint8Array) {
    const t = new T.DataTexture(
      data,
      w,
      d,
      data === occlusion ? T.RedFormat : T.RGBAFormat,
    );
    t.channel = 1;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  const ao = map(occlusion),
    light = map(pixels);
  return (mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) => {
    mesh.updateWorldMatrix(true, false);
    const pos = mesh.geometry.attributes.position;
    const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
    const point = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      uv.setXY(i, point.x / h.width + 0.5, point.z / h.depth + 0.5);
    }
    mesh.geometry.setAttribute("uv1", uv);
    mesh.material.aoMap = ao;
    mesh.material.lightMap = light;
    mesh.material.lightMapIntensity = 1.2;
  };
}

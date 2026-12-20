import * as T from "three";
import { gap, lengthOf, type Wall } from "./model";

// Project one map across all plaster panels, including lintel and sill, so
// the panel seams don't show up as dark lines around an opening.
export function shadeWall(wall: T.Group, edge: Wall) {
  const width = lengthOf(edge);
  const height = 2.7;
  const w = Math.ceil(width * 40),
    h = 108;
  const texels = new Uint8Array(w * h);
  const opening = gap(edge, true) / 2;
  const frame = wall.children.find((o) => o.name === "wall-art");
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) * width) / w,
        y = ((j + 0.5) * height) / h;
      const corner = Math.min(x, width - x);
      const vertical = Math.min(height - y, Math.abs(y - 0.11));
      let light =
        (1 - 0.42 * Math.exp(-corner * 8)) *
        (1 - 0.38 * Math.exp(-vertical * 11));
      if (opening) {
        const offset = Math.abs(x - edge.at * width) - opening;
        const dy = Math.max(
          0,
          y - 2.25,
          edge.opening === "window" ? 0.7 - y : 0,
        );
        light *= 1 - 0.48 * Math.exp(-Math.max(0, offset, dy) * 18);
      }
      if (frame) {
        const dx = Math.abs(x - frame.position.x) - 0.73;
        const dy = Math.abs(y - frame.position.y) - 0.55;
        const distance = Math.sqrt(Math.max(0, dx) ** 2 + Math.max(0, dy) ** 2);
        light *= 1 - 0.72 * Math.exp(-distance * 22);
      }
      texels[j * w + i] = Math.round(255 * light);
    }
  const ao = new T.DataTexture(texels, w, h, T.RedFormat);
  ao.minFilter = ao.magFilter = T.LinearFilter;
  ao.needsUpdate = true;
  for (const panel of wall.children) {
    if (!(panel instanceof T.Mesh) || panel.name !== "plaster") continue;
    const { position, uv } = panel.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(
        i,
        (position.getX(i) + panel.position.x) / width,
        (position.getY(i) + panel.position.y) / height,
      );
    }
    panel.material.aoMap = ao;
  }
}

// Evaluate proximity in the local coordinates of each neighbouring cushion.
// A rounded volume avoids rectangular patches at the corners of soft seats.
export function shadeCushions(group: T.Group) {
  const parts = group.children
    .filter(
      (m): m is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> =>
        m instanceof T.Mesh && m.name === "cushion",
    )
    .map((mesh) => {
      mesh.updateMatrix();
      mesh.geometry.computeBoundingBox();
      const extent = mesh.geometry
        .boundingBox!.getSize(new T.Vector3())
        .multiplyScalar(0.5);
      return { mesh, extent, inverse: mesh.matrix.clone().invert() };
    });
  const point = new T.Vector3();
  const local = new T.Vector3();
  for (const part of parts) {
    const { mesh } = part;
    const pos = mesh.geometry.attributes.position;
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
      let distance = Math.min(
        0.825 - Math.abs(point.x),
        point.y - 0.31,
        point.z + 0.29,
      );
      for (const other of parts) {
        if (part === other) continue;
        local.copy(point).applyMatrix4(other.inverse);
        const size = other.extent;
        const x = Math.abs(local.x) - size.x + 0.065;
        const y = Math.abs(local.y) - size.y + 0.065;
        const z = Math.abs(local.z) - size.z + 0.065;
        distance = Math.min(
          distance,
          Math.sqrt(
            Math.max(0, x) ** 2 + Math.max(0, y) ** 2 + Math.max(0, z) ** 2,
          ) - 0.065,
        );
      }
      const light = 1 - 0.64 * Math.exp(-Math.max(0, distance) * 26);
      colors.setXYZ(i, light, light, light);
    }
    mesh.geometry.setAttribute("color", colors);
    mesh.material.vertexColors = true;
  }
}

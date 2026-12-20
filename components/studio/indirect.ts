import * as T from "three";
import { showroom, snapshot, type House } from "./model";

export function matchesShowroom(h: House) {
  return snapshot(h) === snapshot(showroom);
}

// Retain the original UV mapping on the six sides. Sample the large planes
// more densely than trim, and keep the exact same layout for export and playback.
export function lightGeometry(mesh: T.Mesh, proxy = false) {
  const g = mesh.geometry;
  if (!proxy && g.type === "RoundedBoxGeometry") return g;
  if (!(g instanceof T.BoxGeometry) || mesh.position.y < -0.1) return g;
  const { width: w, height: h, depth: d } = g.parameters;
  if (Math.max(w, h, d) < 0.65) return g;
  const density = Math.min(w, h, d) < 0.025 ? 5 : 12;
  const segments = (x: number) => Math.max(1, Math.round(x * density));
  const result = new T.BoxGeometry(
    w,
    h,
    d,
    segments(w),
    segments(h),
    segments(d),
  );
  for (const name of ["uv", "uv1"]) {
    const src = g.attributes[name];
    if (!src) continue;
    const dest = new T.BufferAttribute(
      new Float32Array(result.attributes.position.count * 2),
      2,
    );
    let offset = 0;
    for (const side of result.groups.keys()) {
      const end =
        offset +
        (segments([d, d, w, w, w, w][side]) + 1) *
          (segments([h, h, d, d, h, h][side]) + 1);
      const n = side * 4;
      for (let i = offset; i < end; i++) {
        const s = result.attributes.uv.getX(i),
          t = 1 - result.attributes.uv.getY(i);
        const value = (c: number) =>
          src.getComponent(n, c) * (1 - s - t) +
          src.getComponent(n + 1, c) * s +
          src.getComponent(n + 2, c) * t;
        dest.setXY(i, value(0), value(1));
      }
      offset = end;
    }
    result.setAttribute(name, dest);
  }
  return result;
}
export function receivers(group: T.Group) {
  const parts: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  group.traverse((o) => {
    if (
      o instanceof T.Mesh &&
      o.material instanceof T.MeshStandardMaterial &&
      !(o.material.transparent && o.material.opacity < 0.2)
    )
      parts.push(o);
  });
  return parts;
}

export async function fetchIndirect() {
  const response = await fetch("/studio/showroom.bin");
  if (!response.ok) throw Error("Missing showroom illumination");
  return response.arrayBuffer();
}

function decode(bytes: ArrayBuffer, h: House) {
  if (bytes.byteLength < 4 || !matchesShowroom(h)) return;
  const length = new DataView(bytes).getUint32(0, true);
  if (length > bytes.byteLength - 4) return;
  try {
    const header = JSON.parse(
      new TextDecoder().decode(new Uint8Array(bytes, 4, length)),
    );
    if (header.plan !== snapshot(h) || !Array.isArray(header.counts)) return;
    return {
      counts: header.counts as number[],
      rgb: new Uint8Array(bytes, 4 + length),
    };
  } catch {
    return;
  }
}

// Only change the scene after validating the entire bake. A missing GLB or
// modified project keeps the live preview, including its original lighting.
export function applyIndirect(group: T.Group, h: House, bytes: ArrayBuffer) {
  const decoded = decode(bytes, h);
  if (!decoded) return false;
  const meshes = receivers(group);
  const { counts, rgb } = decoded;
  if (
    meshes.length !== counts.length ||
    counts.reduce((sum, n) => sum + n * 3, 0) !== rgb.length
  )
    return false;
  const geometry = meshes.map((mesh) => lightGeometry(mesh));
  if (geometry.some((g, i) => g.attributes.position.count !== counts[i]))
    return false;
  const used = new Set<T.BufferGeometry>();
  let offset = 0;
  meshes.forEach((mesh, i) => {
    // Identical instances receive different light at each location.
    const g = used.has(geometry[i]) ? geometry[i].clone() : geometry[i];
    used.add(geometry[i]);
    const end = offset + 3 * counts[i];
    const light = new T.Uint8BufferAttribute(
      rgb.subarray(offset, end),
      3,
      true,
    );
    offset = end;
    g.setAttribute("bounceRGB", light);
    mesh.geometry = g;
    const m = mesh.material;
    m.lightMapIntensity = 0;
    m.aoMapIntensity = 0.38;
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "attribute vec3 bounceRGB; varying vec3 vBounce;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvBounce=bounceRGB*bounceRGB;",
        );
      // Replace the ambient fill, preserving direct lights and specular response.
      shader.fragmentShader =
        "varying vec3 vBounce;\n" +
        shader.fragmentShader.replace(
          "#include <lights_fragment_end>",
          "irradiance = irradiance * 0.26 + vBounce * PI * 1.65;\n#include <lights_fragment_end>",
        );
    };
    m.customProgramCacheKey = () =>
      m.userData.roomReflection ? "cycles-reflected-v1" : "cycles-v1";
  });
  return true;
}

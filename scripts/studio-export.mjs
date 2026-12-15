// Bundle with node scripts/studio-prepare.mjs before running Cycles.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { showroom, snapshot } from "../components/studio/model.ts";
import { build } from "../components/studio/scene.ts";
import { lightGeometry, receivers } from "../components/studio/indirect.ts";

// No WebGL required. Only base material reflectance is used in the bounce pass.
const ctx = new Proxy(
  { createImageData: (w, h) => ({ data: new Uint8Array(w * h * 4) }) },
  { get: (target, key) => target[key] ?? (() => {}) },
);
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const model = async (name) =>
  (
    await new GLTFLoader().parseAsync(
      Uint8Array.from(await readFile("public/studio/cove-" + name + ".glb"))
        .buffer,
      "",
    )
  ).scene;
const { group } = build(showroom, true, -1, false, {
  sofa: await model("sofa"),
  chair: await model("chair"),
  plant: await model("plant"),
  decor: await model("decor"),
  shelf: await model("shelf"),
  curtain: await model("curtain"),
});
group.updateMatrixWorld(true);
const parts = receivers(group);
const meshes = parts.map((mesh) => {
  const proxy = lightGeometry(mesh, true);
  const g = proxy.clone().applyMatrix4(mesh.matrixWorld);
  const position = g.attributes.position;
  return {
    // Resample the simplified bounce surface back onto the rendered bevels.
    bevel:
      proxy !== mesh.geometry && mesh.geometry.type === "RoundedBoxGeometry"
        ? Array.from(
            mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).attributes
              .position.array,
          )
        : undefined,
    rgb: mesh.material.color.toArray(),
    vertices: Array.from(position.array, (v) => +v.toFixed(5)),
    indices: g.index
      ? Array.from(g.index.array)
      : Array.from({ length: position.count }, (_, i) => i),
  };
});
const lights = [];
group.traverse((o) => {
  if (o.isPointLight)
    lights.push({
      xyz: o.getWorldPosition(new T.Vector3()).toArray(),
      rgb: o.color.toArray(),
      power: o.intensity,
    });
});
await mkdir("tmp/cycles", { recursive: true });
console.log(
  "meshes",
  meshes.length,
  "vertices",
  meshes.reduce((s, m) => s + m.vertices.length / 3, 0),
  "lamps",
  lights.length,
);
await writeFile(
  "tmp/cycles/scene.json",
  JSON.stringify({ house: snapshot(showroom), lights, meshes }),
);

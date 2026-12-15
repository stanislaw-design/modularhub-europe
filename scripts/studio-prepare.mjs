import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
await mkdir("tmp/cycles", { recursive: true });
// Keep Three and GLTFLoader in the same ESM bundle as the scene.
await build({
  entryPoints: ["scripts/studio-export.mjs"],
  platform: "node",
  bundle: true,
  format: "esm",
  outfile: "tmp/cycles/export.mjs",
});
await import("../tmp/cycles/export.mjs");

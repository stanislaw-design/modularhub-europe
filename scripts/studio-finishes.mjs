import sharp from "sharp";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
// Usage: node scripts/studio-finishes.mjs <directory containing unpacked
// ambientCG Fabric083_1K-JPG and Wood092_2K-JPG archives, both CC0>.
const source = process.argv[2];
const out = "public/studio";
await mkdir(out, { recursive: true });
const input = (id, kind) => sharp(join(source, id + "_" + kind + ".jpg"));
const save = (tile, name) =>
  tile
    .webp({ quality: 89, smartSubsample: true })
    .toFile(join(out, name + ".webp"));
const fabric = "Fabric083_1K-JPG";
const wood = "Wood092_2K-JPG";
const data = async (image) =>
  image.removeAlpha().toColourspace("srgb").raw().toBuffer();
const rgb = (pixels, size) =>
  sharp(pixels, { raw: { width: size, height: size, channels: 3 } });
const cloth = await data(input(fabric, "Color"));
const mean = await data(input(fabric, "Color").blur(3));
for (let i = 0; i < cloth.length; i += 3) {
  // Separate fibre contrast from the low-frequency plaid dye.
  const value = Math.min(
    255,
    Math.max(108, 222 + (cloth[i + 1] - mean[i + 1]) * 0.69),
  );
  cloth.fill(value, i, i + 3);
}
await save(rgb(cloth, 1024).resize(768), "linen-color");
await save(input(fabric, "NormalGL").resize(768), "linen-normal");
await save(input(fabric, "Roughness").resize(512), "linen-rough");
for (const [kind, suffix] of [
  ["Color", "color"],
  ["NormalGL", "normal"],
  ["Roughness", "rough"],
]) {
  const size = 2048;
  const src = await data(input(wood, kind));
  const result = Buffer.alloc(src.length);
  const plank = Buffer.alloc(src.length);
  const tones = [0.98, 1.055, 0.94, 1.01, 1.04, 0.96, 1.08, 0.99];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const row = y >> 8;
      const px = (x + row * 887) % size;
      const i = (y * size + x) * 3;
      const seam = px === 0 || !(y % 256);
      // Rotate the scan into the grain direction, including tangent-space XY.
      for (const [target, u, v] of [
        [plank, x, y],
        [result, px, (y + row * 512) % size],
      ]) {
        const o = ((size - 1 - u) * size + v) * 3;
        const boards = target === result;
        if (kind === "Color") {
          const gray = src[o] * 0.35 + src[o + 1] * 0.55 + src[o + 2] * 0.1;
          const tone = boards ? tones[row] * (seam ? 0.48 : 1) : 1;
          for (let k = 0; k < 3; k++)
            target[i + k] = Math.min(
              255,
              Math.max(
                30,
                (214 + (gray - 127) * 1.46 + (src[o + k] - gray) * 0.19) * tone,
              ),
            );
        } else if (kind === "NormalGL") {
          target[i] =
            boards && px < 3
              ? 65
              : px === size - 1 && boards
                ? 192
                : src[o + 1];
          target[i + 1] =
            boards && y % 256 < 3
              ? 192
              : boards && y % 256 === 255
                ? 65
                : 255 - src[o];
          target[i + 2] = src[o + 2];
        } else {
          const r =
            boards && seam
              ? 255
              : Math.min(245, Math.max(84, src[o] * 0.86 + 22));
          target.fill(r, i, i + 3);
        }
      }
    }
  await save(
    rgb(result, size).resize(kind === "Color" ? 2048 : 1024),
    "boards-" + suffix,
  );
  await save(rgb(plank, size).resize(768), "oak-" + suffix);
}

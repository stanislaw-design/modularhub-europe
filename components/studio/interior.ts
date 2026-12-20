import { GroundedSkybox } from "three/examples/jsm/objects/GroundedSkybox.js";
import * as T from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { gap, lengthOf, type Wall } from "./model";

let initialized = false;
export function windowLight(wall: T.Group, edge: Wall) {
  if (!initialized) {
    RectAreaLightUniformsLib.init();
    initialized = true;
  }
  const light = new T.RectAreaLight(0xe4f0ff, 3.2, gap(edge, true), 1.5);
  light.position.set(edge.at * lengthOf(edge), 1.48, 0.08);
  light.rotation.y = Math.PI;
  wall.add(light);
}

// A continuous equirectangular photograph projected onto a flat foreground.
// Keep the ground fixed in world space so it moves relative to the tree line.
export function meadow(scene: T.Scene, invalidate: () => void) {
  const photo = new T.TextureLoader().load(
    "/studio/meadow.webp",
    invalidate,
    undefined,
    invalidate,
  );
  photo.colorSpace = T.SRGBColorSpace;
  photo.wrapS = T.RepeatWrapping;
  photo.anisotropy = 4;
  const landscape = new GroundedSkybox(photo, 2.4, 26, 96);
  landscape.position.y = 2.16;
  landscape.rotation.y = 1.09 * Math.PI;
  landscape.material.color.setScalar(2.25);
  landscape.renderOrder = -1;
  scene.add(landscape);
  return () => {
    scene.remove(landscape);
    landscape.geometry.dispose();
    landscape.material.dispose();
    photo.dispose();
  };
}

// A tile of eight staggered planks. Grain bends around knots, with finer
// pores and independent colour variation on each board.
let grainPixels: ReturnType<typeof makeGrain> | undefined;
function makeGrain(size: number) {
  const data = new Uint8ClampedArray(size * size * 4);
  const surface = new Uint8ClampedArray(data.length);
  let seed = 127;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 8; row++) {
    const shift = Math.floor(rand() * size),
      knot = rand() * size,
      center = rand() * 128;
    const tone = rand() * 35;
    const pores = Array.from({ length: 200 }, () => rand() * 17);
    for (let j = 0; j < 128; j++) {
      for (let i = 0; i < size; i++) {
        const x = (i + shift) % size,
          dx = (x - knot) * 0.32,
          dy = j - center;
        const radius = Math.sqrt(dx * dx + dy * dy);
        const wave = dy * 0.63 * Math.exp(-radius / 27);
        const y =
          j +
          20 +
          wave +
          3 * Math.sin(x * 0.008 + row) +
          1.2 * Math.sin(x * 0.024 + j * 0.05);
        const grain = Math.sin(y * 0.69 + Math.sin(y * 0.26) * 2);
        const seam = x === 0 || j === 0;
        const value = seam
          ? 128
          : 216 +
            tone -
            6 * grain -
            11 * grain ** 8 -
            pores[Math.floor(y)] -
            66 * Math.exp(-radius / 5) +
            rand() * 13;
        const offset = ((row * 128 + j) * size + i) * 4;
        // Red stores height, green stores linear roughness. The recessed
        // bevel is matte even where the surrounding oak is polished.
        const bevel = x <= 1 || j <= 1 || j === 127 || x === size - 1;
        const pore = pores[Math.floor(y)] + 15 * grain ** 8;
        surface[offset] = seam ? 24 : bevel ? 112 : 186 - pore + rand() * 12;
        surface[offset + 1] = bevel ? 255 : 105 + pore * 2 + tone + rand() * 13;
        surface[offset + 3] = 255;
        data[offset] = value;
        data[offset + 1] = value - (255 - value) * 0.14;
        data[offset + 2] = value - (255 - value) * 0.3;
        data[offset + 3] = 255;
      }
    }
  }
  return {
    color: new Uint8Array(data.buffer),
    surface: new Uint8Array(surface.buffer),
  };
}
export function parquet() {
  const size = 1024;
  grainPixels ??= makeGrain(size);
  function channel(data: Uint8Array) {
    const map = new T.DataTexture(data, size, size);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.generateMipmaps = true;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.anisotropy = 8;
    map.needsUpdate = true;
    return map;
  }
  const color = channel(grainPixels.color);
  color.colorSpace = T.SRGBColorSpace;
  return { color, surface: channel(grainPixels.surface) };
}

// Weave the stripes into the same mipmapped surface as the pile. Separate
// coplanar meshes flicker at grazing angles on a shallow depth buffer.
export function wovenRug(fabric: T.CanvasTexture) {
  const tile = document.createElement("canvas");
  tile.width = 1120;
  tile.height = 800;
  const ctx = tile.getContext("2d")!;
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = ctx.createPattern(fabric.image, "repeat")!;
  ctx.fillRect(0, 0, 2240, 1600);
  ctx.scale(2, 2);
  ctx.strokeStyle = "#73614e";
  for (const inset of [18, 28, 54]) {
    ctx.lineWidth = inset === 28 ? 5 : 3;
    ctx.strokeRect(
      inset,
      inset,
      tile.width - 2 * inset,
      tile.height - 2 * inset,
    );
  }
  ctx.strokeStyle = "#997d5999";
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const x = 140 + i * 120;
    ctx.beginPath();
    ctx.moveTo(x - 32, 72);
    ctx.lineTo(x + 32, 400);
    ctx.lineTo(x - 32, 728);
    ctx.stroke();
  }
  const rug = new T.CanvasTexture(tile);
  rug.colorSpace = T.SRGBColorSpace;
  rug.anisotropy = 8;
  return rug;
}

// Irregular yarns and alternating warp/weft highlights. Reuse the tile for
// all upholstery, including the weave underneath the rug's border.
let weave: HTMLCanvasElement | undefined;
export function linen() {
  if (!weave) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    const tile = ctx.createImageData(256, 256);
    let seed = 127;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const threads = Array.from({ length: 128 }, () => rand() * 34);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4;
        const warp = x >> 2,
          weft = y >> 2;
        const vertical = (warp + weft) % 2;
        const t = vertical ? x : y;
        const strand = threads[vertical ? warp : 64 + weft];
        const v =
          181 + strand + rand() * 50 + (t % 4 === 1 || t % 4 === 2 ? 21 : -11);
        tile.data.set([v, v - 3, v - 7, 255], i);
      }
    ctx.putImageData(tile, 0, 0);
    weave = c;
  }
  const texture = new T.CanvasTexture(weave);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

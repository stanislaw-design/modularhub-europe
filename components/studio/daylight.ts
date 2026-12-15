import { detail, type WalkAssets } from "./walk-assets";
import * as T from "three";
import type { Block } from "./architecture";
import {
  ceilingLayout,
  lightColors,
  edges,
  gap,
  lengthOf,
  type House,
  type Wall,
  type CeilingLamp,
} from "./model";

// Cylindrical panorama. Generate it once for all floors, independent of network access.
let backdrop: HTMLCanvasElement | undefined;
function lakeside() {
  if (backdrop) return backdrop;
  const canvas = document.createElement("canvas");
  const w = 4096,
    h = 1024;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  let seed = 127;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = ctx.createLinearGradient(0, 0, 0, 528);
  sky.addColorStop(0, "#629bc3");
  sky.addColorStop(0.72, "#c0d8e6");
  sky.addColorStop(1, "#fff4d8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 80; i++) {
    const x = random() * w,
      y = random() * 420;
    for (let j = 0; j < 20; j++) {
      ctx.fillStyle = "rgba(255,255,255,.07)";
      ctx.beginPath();
      ctx.ellipse(
        x + random() * 260,
        y + random() * 17,
        30 + random() * 80,
        random() * 15,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = ["#b3c9cf", "#96b0b9", "#76949b", "#5e7d79"][layer];
    for (let x = 0; x < w; x++) {
      const a = (x * Math.PI * 2) / w + layer * 11;
      const rise =
        (0.57 +
          0.23 * Math.sin(a * 5) +
          0.12 * Math.cos(a * 12) +
          0.06 * Math.sin(a * 29) +
          0.03 * Math.sin(a * 63) +
          0.02 * Math.sin(a * 173)) *
        (250 - layer * 55);
      ctx.fillRect(x, 520 - rise - random() * (layer * 3 + 2), 1, rise + 14);
    }
  }
  function fir(x: number, y: number, size: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x - size * 0.008, y - size, size * 0.016, size);
    for (let j = 0; j < 95; j++) {
      const t = j / 110,
        span = size * (t + 0.08) * (0.09 + random() * 0.19);
      const top = y - size + size * t;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + side * span, top + span * 0.43);
        ctx.lineTo(x, top + 0.036 * size);
        ctx.fill();
        for (let k = 0; k < (size > 120 ? 26 : 3); k++) {
          const dx = span * random(),
            sy = top + dx * 0.42;
          ctx.beginPath();
          ctx.moveTo(x + dx * side, sy + 1);
          ctx.lineTo(
            x + (dx + random() * size * 0.025) * side,
            sy - size * 0.031 * random(),
          );
          ctx.lineTo(x + (dx + size * 0.007) * side, sy + size * 0.006);
          ctx.fill();
        }
      }
    }
  }
  for (let i = 0; i < 590; i++)
    fir(
      random() * w,
      524,
      12 + random() * 41,
      ["#3a5951", "#507061", "#648070"][i % 3],
    );
  const lake = ctx.createLinearGradient(0, 520, 0, 750);
  lake.addColorStop(0, "#8aabae");
  lake.addColorStop(1, "#547d87");
  ctx.fillStyle = lake;
  ctx.fillRect(0, 520, w, 510);
  ctx.globalAlpha = 0.5;
  for (let y = 0; y < 180; y++)
    ctx.drawImage(
      canvas,
      0,
      518 - y,
      w,
      1,
      (random() - 0.5) * y * 0.6,
      520 + y,
      w,
      1,
    );
  ctx.globalAlpha = 1;
  for (let j = 0; j < 14000; j++) {
    ctx.fillStyle = random() > 0.5 ? "#fff6d633" : "#2d566329";
    ctx.fillRect(
      random() * w,
      520 + random() * 260,
      random() * 36,
      random() * 2,
    );
  }
  for (let i = 0; i < 110; i++) {
    const x = random() * w;
    if (Math.cos(((2 * Math.PI * x) / w) * 4) < 0.36) continue;
    fir(
      x,
      670,
      190 + random() * 445,
      ["#314939", "#405340", "#526445", "#2d443a"][i % 4],
    );
  }
  // Pale sunlight reflected into the room from the water.
  const haze = ctx.createLinearGradient(0, 200, 0, 710);
  haze.addColorStop(0, "#ffeecd11");
  haze.addColorStop(0.58, "#fff8dd44");
  haze.addColorStop(1, "#d7e3dd11");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);
  backdrop = canvas;
  return canvas;
}

export function landscape(group: T.Group, brightness = 2.15) {
  const map = new T.CanvasTexture(lakeside());
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  const geometry = new T.CylinderGeometry(33, 33, 51.84, 96, 1, true);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const scenery = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ side: T.BackSide, map, toneMapped: false }),
  );
  scenery.material.color.multiplyScalar(brightness);
  scenery.position.y = 1.6;
  scenery.rotation.y = 0.56;
  group.add(scenery);
}

export function shadeMap() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.filter = "blur(11px)";
  ctx.fillStyle = "#281b13";
  ctx.fillRect(24, 24, 80, 80);
  const t = new T.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
export function shadow(
  p: T.Group,
  map: T.Texture,
  x: number,
  z: number,
  w: number,
  d: number,
  opacity: number,
) {
  const m = new T.Mesh(
    new T.PlaneGeometry(w * 1.6, d * 1.6),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.004, z);
  m.raycast = () => {};
  p.add(m);
}

export function dressWindow(
  wall: T.Group,
  edge: Wall,
  block: Block,
  walk: boolean,
  assets?: WalkAssets,
) {
  const l = lengthOf(edge);
  if (edge.opening !== "door")
    block(wall, l / 2, 0.055, 0.084, l, 0.11, 0.03, 0xe5ddd1);
  if (edge.opening !== "window") return;
  const center = l * edge.at,
    span = gap(edge, true);
  block(wall, center, 0.68, 0.095, span + 0.16, 0.04, 0.24, 0xb99770, 0.009);
  if (!walk && !assets?.curtain) return;
  block(wall, center, 2.63, 0.3, span + 0.32, 0.035, 0.035, 0x444039);
  for (const side of [-1, 1]) {
    const panelWidth = Math.min(0.5, span * 0.35);
    const drape = detail(assets, "curtain");
    if (drape) {
      drape.scale.x = (side * panelWidth) / 0.5;
      drape.position.set(
        center + side * (span / 2 - panelWidth * 0.24),
        0,
        0.3,
      );
      wall.add(drape);
      continue;
    }
    const geometry = new T.PlaneGeometry(panelWidth, 2.58, 64, 16);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i);
      pos.setZ(
        i,
        0.042 * Math.cos(61 * x + 0.28 * Math.sin(y * 2 + x * 7)) +
          0.016 * Math.sin(16 * x + y),
      );
      pos.setX(i, x * (1 - 0.09 * y));
    }
    geometry.computeVertexNormals();
    const curtain = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        color: 0xf5ebda,
        side: T.DoubleSide,
        roughness: 1,
        transparent: true,
        opacity: 0.88,
      }),
    );
    curtain.position.set(
      center + side * (span / 2 - panelWidth * 0.24),
      1.32,
      0.3,
    );
    wall.add(curtain);
  }
}

function fixture(group: T.Group, lamp: CeilingLamp) {
  const mount = new T.Group();
  mount.position.set(lamp.x, 0, lamp.z);
  group.add(mount);
  const color = lightColors[lamp.tone];
  const metal = new T.MeshStandardMaterial({
    color: 0x282727,
    roughness: 0.38,
    metalness: 0.25,
  });
  const diffuser = new T.MeshBasicMaterial({
    color: lamp.power ? color : 0xaaa9a5,
    toneMapped: false,
  });
  if (lamp.power) diffuser.color.multiplyScalar(0.35 + lamp.power / 95);
  function part(geometry: T.BufferGeometry, y: number, material: T.Material) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = y;
    // Keep furniture under a light selectable in the cutaway view.
    mesh.raycast = () => {};
    mount.add(mesh);
    return mesh;
  }
  const spot = lamp.kind === "spot";
  const pendant = lamp.kind === "pendant";
  if (pendant) {
    part(new T.CylinderGeometry(0.065, 0.065, 0.045, 24), 2.675, metal);
    part(new T.CylinderGeometry(0.005, 0.005, 0.42, 8), 2.47, metal);
    part(new T.CylinderGeometry(0.034, 0.034, 0.06, 24), 2.26, metal);
    part(new T.SphereGeometry(0.145, 24, 16), 2.1, diffuser);
  } else {
    const radius = spot ? 0.055 : 0.18;
    const height = spot ? 0.135 : 0.065;
    part(
      new T.CylinderGeometry(radius, radius, height, 32),
      2.7 - height / 2,
      metal,
    );
    part(
      new T.CircleGeometry(radius - 0.009, 32),
      2.699 - height,
      diffuser,
    ).rotation.x = Math.PI / 2;
  }
  if (!lamp.power) return;
  if (spot) {
    const light = new T.SpotLight(
      color,
      lamp.power * 0.075,
      5,
      Math.PI / 5,
      0.62,
      2,
    );
    light.position.y = 2.53;
    mount.add(light, light.target);
  } else {
    const light = new T.PointLight(color, lamp.power * 0.055, 5, 2);
    light.position.y = pendant ? 2.1 : 2.55;
    mount.add(light);
  }
}

export function ceiling(group: T.Group, h: House, block: Block, walk = true) {
  if (walk)
    block(group, 0, 2.77, 0, h.width + 0.22, 0.14, h.depth + 0.22, 0xfffcf6);
  if (h.lights !== undefined) {
    for (const lamp of h.lights) fixture(group, lamp);
    return;
  }
  if (!walk) return;
  const layout = ceilingLayout(h);
  for (const s of [-1, 1]) {
    const x = s * h.width * 0.29;
    block(group, x, 2.675, 0, 0.045, 0.045, h.depth * 0.72, 0x282926);
    const track = layout.filter((lamp) => lamp.x === x);
    for (const { z } of track) {
      const fixture = new T.Mesh(
        new T.CylinderGeometry(0.055, 0.055, 0.115, 24),
        new T.MeshStandardMaterial({ color: 0x282727 }),
      );
      fixture.position.set(x, 2.605, z);
      group.add(fixture);
      const bulb = new T.Mesh(
        new T.CircleGeometry(0.046, 24),
        new T.MeshBasicMaterial({ color: 0xffe6bc, toneMapped: false }),
      );
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(x, 2.546, z);
      group.add(bulb);
    }
    if (!track.length) continue;
    const fill = new T.PointLight(0xffdfb1, (2.2 * track.length) / 3, 5, 2);
    fill.position.set(x, 2.43, 0);
    group.add(fill);
  }
}
// Planting is instanced so the whole garden adds only a few draw calls.
export function garden(
  group: T.Group,
  h: House,
  block: Block,
  shade: T.Texture,
) {
  const lawn = document.createElement("canvas");
  lawn.width = lawn.height = 512;
  const c = lawn.getContext("2d")!;
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = "#8e965f";
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 53000; i++) {
    c.fillStyle = i % 2 ? "#40471d6b" : "#e2db8d65";
    c.fillRect(rand() * 512, rand() * 512, rand() * 2, rand() * 4);
  }
  const map = new T.CanvasTexture(lawn);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(16, 16);
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  const ground = new T.Mesh(
    new T.PlaneGeometry(68, 68),
    new T.MeshStandardMaterial({ map }),
  );
  ground.receiveShadow = true;
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.246;
  group.add(ground);
  landscape(group, 1.08);
  const count = 7500;
  const blades = new T.InstancedMesh(
    new T.ConeGeometry(0.019, 1, 4),
    new T.MeshStandardMaterial({ roughness: 1 }),
    count,
  );
  const dummy = new T.Object3D();
  const sides = edges(h);
  let index = 0;
  for (const edge of sides) {
    const l = lengthOf(edge);
    const bed = new T.Group();
    bed.position.set(edge.x, 0, edge.z);
    bed.rotation.y = -Math.atan2(edge.v - edge.z, edge.u - edge.x);
    group.add(bed);
    const center = edge.at * l,
      door = edge.opening === "door";
    if (door) {
      block(bed, center, -0.097, -0.57, 1.85, 0.19, 1.08, 0xbfb8a9, 0.016);
      for (let i = 0; i < 12; i++)
        block(
          bed,
          center,
          -0.211,
          -1.47 - 0.66 * i,
          1.42,
          0.09,
          0.58,
          0xbeb9ad,
          0.016,
        );
      block(bed, center, 2.4, -0.54, 1.95, 0.072, 1.09, 0x293133);
      block(
        bed,
        center + 0.74,
        1.61,
        -0.18,
        0.108,
        0.32,
        0.11,
        0x222522,
        0.012,
      );
    }
    for (let n = 0; n < 18; n++) {
      const x = 0.14 + rand() * (l - 0.28),
        z = -0.78 - rand() * 0.55;
      if (door && Math.abs(center - x) < 1.17) continue;
      const dark = new T.Group();
      dark.position.y = -0.244;
      bed.add(dark);
      shadow(dark, shade, x, z, 0.84, 0.76, 0.24);
      const size = 0.28 + rand() * 0.63;
      for (let j = 0; j < 100; j++) {
        const angle = rand() * Math.PI * 2,
          k = rand(),
          height = size * (1 - 0.5 * k);
        dummy.position.set(
          x + Math.cos(angle) * k * 0.36,
          height / 2 - 0.28,
          z + Math.sin(angle) * k * 0.36,
        );
        dummy.position
          .applyAxisAngle(new T.Vector3(0, 1, 0), bed.rotation.y)
          .add(bed.position);
        dummy.rotation.set(0, bed.rotation.y - angle, -k * 0.68, "YXZ");
        dummy.scale.set(1, height, 1);
        dummy.updateMatrix();
        blades.setMatrixAt(index, dummy.matrix);
        blades.setColorAt(
          index++,
          new T.Color().setHSL(
            0.16 + rand() * 0.085,
            0.32,
            0.085 + rand() * 0.19,
          ),
        );
      }
    }
  }
  blades.count = index;
  blades.receiveShadow = true;
  group.add(blades);
}

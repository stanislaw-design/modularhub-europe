import {
  loadWalkAssets,
  addSeat,
  detail,
  surface,
  type WalkAssets,
} from "./walk-assets";
import { applyIndirect, fetchIndirect, matchesShowroom } from "./indirect";
import { shadeWall, shadeCushions } from "./contact-shade";
import { roomProbe } from "./room-probe";
import { wallArt, clubChair, oakTop } from "./salon";
import { bakeFloor } from "./bake-floor";
import { walkQuality } from "./walk-quality";
import { furnitureDrag, furnitureParent, pointerRay } from "./furniture-drag";
import { wovenRug, meadow, parquet, windowLight, linen } from "./interior";
import { walkInput } from "./walk-input";
import { garden, shadeMap, shadow, ceiling, dressWindow } from "./daylight";
import {
  foliage,
  throwBlanket,
  lounge,
  bedding,
  ceramic,
  centerpiece,
} from "./furnish";
import { partition, exterior, finish, texture } from "./architecture";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { fits, sizes, edges, levels, type House } from "./model";

export function build(
  h: House,
  walk: boolean,
  selected: number,
  outside: boolean,
  assets?: WalkAssets,
) {
  const group = new T.Group();
  const flooring = h.flooring ?? (h.dark ? "walnut" : "oak");
  const wood = {
      oak: 0xc79a6c,
      walnut: 0x825c43,
      stone: 0xe6ded4,
      concrete: 0x9ea4a3,
    }[flooring],
    trim = 0x323d38,
    plaster = 0xfff9ee;
  function block(
    parent: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    height: number,
    d: number,
    color: number,
    r = 0,
  ) {
    const mesh = new T.Mesh(
      r
        ? new RoundedBoxGeometry(w, height, d, 2, r)
        : new T.BoxGeometry(w, height, d),
      new T.MeshStandardMaterial({
        color,
        roughness: color === trim ? 0.37 : 0.79,
        metalness: color === trim ? 0.34 : 0,
      }),
    );
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    if (walk && (color === plaster || color === 0xfffcf6))
      mesh.material.shadowSide = T.DoubleSide;
    parent.add(mesh);
    return mesh;
  }
  const shade = shadeMap();
  if (outside) {
    const shell = exterior(h, block);
    const base = new T.Group();
    base.position.y = -0.209;
    shadow(base, shade, 0, 0, h.width + 1, h.depth + 1, 0.65);
    shell.group.add(base);
    block(
      base,
      0,
      -0.065,
      0,
      h.width + 1.4,
      0.11,
      h.depth + 1.4,
      0xbfb9aa,
      0.04,
    );
    garden(shell.group, h, block, shade);
    return shell;
  }
  const { width: w, depth: d } = h;
  block(group, 0, -0.15, 0, w + 0.28, 0.24, d + 0.28, trim);
  const projectFloor = walk ? bakeFloor(h) : undefined;
  const boards = walk && (flooring === "oak" || flooring === "walnut");
  const oakMaps = boards && !assets?.boards ? parquet() : undefined;
  const floorMap =
      (boards && assets?.boards?.color) || oakMaps?.color || texture(flooring),
    fabric = walk ? linen() : texture("fabric"),
    timber = texture("oak");
  const rows = boards
    ? 1
    : flooring === "oak" || flooring === "walnut"
      ? d * 4
      : d;
  for (let i = 0; i < rows; i++) {
    const strip = block(
      group,
      0,
      -0.03,
      ((i + 0.5) * d) / rows - d / 2,
      w,
      0.06,
      d / rows - (boards ? 0 : 0.004),
      wood,
    );
    projectFloor?.(strip);
    if (boards && assets?.boards) {
      finish(strip, floorMap, w / 2.16, d / 1.52);
      surface(strip.material, assets.boards, 0.55);
      strip.material.roughness = 0.69;
      strip.material.userData.roomReflection = true;
      continue;
    }
    if (oakMaps) {
      finish(strip, floorMap, w / 1.94, d / 1.52);
      strip.material.bumpMap = strip.material.roughnessMap = oakMaps.surface;
      strip.material.roughness = 0.52;
      strip.material.bumpScale = 0.002;
      strip.material.userData.roomReflection = true;
      continue;
    }
    strip.material.color.multiplyScalar(0.94 + ((i * 7) % 11) * 0.012);
    finish(strip, floorMap, w / (rows === d ? 1 : 1.65), 1);
    strip.material.roughness = rows === d ? 0.48 : 0.55;
    const uv = strip.geometry.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) + i * 0.381966);
    if (rows !== d)
      for (let x = -w / 2 + 0.24 + ((i * 0.69) % 1.81); x < w / 2; x += 1.95) {
        const join = block(
          group,
          x,
          0.0003,
          strip.position.z,
          0.003,
          0.0006,
          0.245,
          0x684528,
        );
        join.castShadow = false;
      }
  }
  const walls = edges(h).map((edge) => partition(block, edge, true));
  group.add(...walls);
  edges(h).forEach((edge, i) => {
    if (walk && edge.opening === "window") windowLight(walls[i], edge);
    if (
      walk &&
      i === 0 &&
      edge.opening === "window" &&
      !h.walls?.length &&
      h.items.some(
        (item) =>
          item.kind === "sofa" &&
          item.turn === 0 &&
          item.z < -d / 2 + 1 &&
          item.x < 0,
      )
    )
      wallArt(walls[i], edge, block, timber);
    if (walk) shadeWall(walls[i], edge);
    dressWindow(walls[i], edge, block, walk, assets);
    if (walk)
      shadow(
        walls[i],
        shade,
        Math.hypot(edge.u - edge.x, edge.v - edge.z) / 2,
        0.072,
        i % 2 ? d : w,
        0.24,
        0.31,
      );
  });
  for (const wall of h.walls ?? []) group.add(partition(block, wall, false));
  if (h.split) {
    // Framed relief on the living-room side of the predefined bedroom partition.
    if (walk) {
      const z = -d * 0.31;
      block(group, 0.899, 1.49, z, 0.056, 1.16, 0.85, 0x423e33, 0.009);
      block(group, 0.868, 1.49, z, 0.013, 1.115, 0.805, 0xede6d9);
      block(group, 0.859, 1.49, z, 0.008, 0.932, 0.635, 0xcfc0a7);
      const sun = new T.Mesh(
        new T.CircleGeometry(0.159, 64),
        new T.MeshStandardMaterial({ color: 0xb25b36 }),
      );
      sun.rotation.y = -Math.PI / 2;
      sun.position.set(0.852, 1.66, z + 0.047);
      group.add(sun);
      for (let i = 0; i < 19; i++)
        block(group, 0.85, 1.15 + i * 0.015, z, 0.006, 0.007, 0.57, 0x45473c);
    }
    for (const side of [-1, 1]) {
      block(
        group,
        1,
        0.057,
        (side * (d + 1.3)) / 4,
        0.17,
        0.114,
        (d - 1.3) / 2,
        0xe5ddd1,
      );
      shadow(
        group,
        shade,
        1,
        (side * (d + 1.3)) / 4,
        0.37,
        (d - 1.3) / 2,
        0.34,
      );
    }
    for (const s of [-1, 1])
      block(
        group,
        1,
        1.35,
        (s * (d + 1.3)) / 4,
        0.14,
        2.7,
        (d - 1.3) / 2,
        plaster,
      );
    if (walk) block(group, 1, 2.45, 0, 0.14, 0.5, 1.3, plaster);
  }
  ceiling(group, h, block, walk);
  let rugMap: T.Texture | undefined;
  h.items.forEach((item, index) => {
    const f = new T.Group();
    group.add(f);
    f.position.set(item.x, 0, item.z);
    f.rotation.y = (-item.turn * Math.PI) / 2;
    f.userData.index = index;
    const [a, b] = sizes[item.kind];
    if (item.kind !== "rug")
      shadow(
        f,
        shade,
        0,
        0,
        a + 0.13,
        b + 0.13,
        item.kind === "table" || item.kind === "coffee" ? 0.22 : 0.51,
      );
    if (index === selected && !walk) {
      const marker = block(f, 0, 0.009, 0, a + 0.16, 0.016, b + 0.16, 0xffa13d);
      marker.name = "selection";
      marker.castShadow = false;
      marker.material.transparent = true;
      marker.material.opacity = 0.56;
      marker.material.depthWrite = false;
    }
    const tint =
      item.finish && item.finish !== "natural"
        ? { graphite: 0x41494b, sage: 0x829584, clay: 0xb76c54 }[item.finish]
        : undefined;
    if (
      assets &&
      (item.kind === "chair" || item.kind === "sofa") &&
      addSeat(f, item.kind, assets, tint)
    ) {
      const [footX, footZ] =
        item.kind === "sofa" ? [0.87, 0.32] : [0.224, 0.213];
      for (const x of [-footX, footX])
        for (const z of [-footZ, footZ])
          shadow(f, shade, x, z, 0.107, 0.107, 0.95);
      if (item.kind === "sofa") throwBlanket(f, fabric);
      return;
    }
    const oak = tint ?? 0x805133;
    const round = (
      y: number,
      r: number,
      top: number,
      height: number,
      color: number,
    ) => {
      const mesh = new T.Mesh(
        new T.CylinderGeometry(top, r, height, 32),
        new T.MeshStandardMaterial({ color }),
      );
      mesh.position.y = y;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      f.add(mesh);
    };
    if (item.kind === "coffee") {
      for (const x of [-0.38, 0.38]) {
        const leg = block(f, x, 0.192, 0, 0.088, 0.384, 0.43, oak, 0.037);
        leg.rotation.z = x * 0.31;
        shadow(f, shade, x * 1.06, 0, 0.17, 0.48, 0.9);
      }
      const slab = new T.Mesh(
        walk ? oakTop() : new T.CylinderGeometry(1, 1, 0.056, 80),
        new T.MeshStandardMaterial({ color: oak }),
      );
      finish(slab, timber, 1, 1);
      slab.material.userData.roomReflection = walk;
      slab.material.roughness = walk ? 0.26 : 0.45;
      slab.material.bumpScale = 0.0006;
      if (assets?.oak) {
        surface(slab.material, assets.oak, 0.43);
        slab.material.roughness = 0.52;
      }
      slab.scale.set(0.59, 1, 0.34);
      slab.position.y = 0.414;
      slab.castShadow = true;
      slab.receiveShadow = true;
      f.add(slab);
      const decor = detail(assets, "decor");
      if (decor) {
        decor.position.y = 0.442;
        f.add(decor);
        return;
      }
      block(f, 0.18, 0.464, 0.03, 0.29, 0.042, 0.19, 0xf5ebd6, 0.006);
      block(
        f,
        0.165,
        0.503,
        0.023,
        0.255,
        0.035,
        0.16,
        0x353934,
        0.006,
      ).rotation.y = 0.15;
      const before = f.children.length;
      centerpiece(f);
      for (const child of f.children.slice(before)) {
        child.position.y -= 0.323;
        child.position.x += 0.075;
        child.position.z += 0.08;
      }
    } else if (item.kind === "rug") {
      const rug = block(f, 0, 0.001, 0, a, 0.004, b, tint ?? 0xd3c5b1);
      finish(rug, (rugMap ??= wovenRug(fabric)), 1, 1);
      rug.material.roughness = 1;
      projectFloor?.(rug);
    } else if (walk && item.kind === "chair") {
      clubChair(f, block, fabric, timber, tint);
    } else if (item.kind === "chair") {
      for (const x of [-0.21, 0.21])
        for (const z of [-0.2, 0.2])
          block(f, x, 0.22, z, 0.045, 0.44, 0.045, oak).rotation.z = x * 0.38;
      for (const side of [-1, 1])
        block(
          f,
          side * 0.206,
          0.59,
          -0.228,
          0.038,
          0.5,
          0.041,
          oak,
          0.009,
        ).rotation.x = -0.08;
      block(f, 0, 0.47, 0, 0.57, 0.11, 0.54, tint ?? 0xc59265, 0.05);
      block(
        f,
        0,
        0.73,
        -0.235,
        0.56,
        0.45,
        0.09,
        tint ?? 0xc59265,
        0.04,
      ).rotation.x = -0.1;
    } else if (item.kind === "kitchen") {
      block(f, 0, 0.45, 0, 2.38, 0.86, 0.61, trim);
      for (let j = 0; j < 4; j++) {
        const x = (j - 1.5) * 0.595;
        block(f, x, 0.46, 0.305, 0.585, 0.795, 0.035, tint ?? 0xe8e4d7, 0.012);
        block(f, x, 0.78, 0.331, 0.24, 0.018, 0.018, trim);
      }
      block(f, 0, 0.91, 0, 2.4, 0.065, 0.65, 0xe0d5c7);
      block(f, -0.68, 0.948, 0, 0.62, 0.018, 0.42, trim, 0.008);
      block(f, -0.68, 1.1, -0.24, 0.035, 0.32, 0.035, trim);
      block(f, -0.68, 1.25, -0.14, 0.035, 0.035, 0.21, trim);
      block(f, 0.63, 0.95, 0, 0.62, 0.025, 0.5, 0x222525);
    } else if (item.kind === "desk") {
      for (const x of [-0.53, 0.53])
        block(f, x, 0.36, 0, 0.05, 0.72, 0.56, trim);
      block(f, 0, 0.75, 0, 1.2, 0.055, 0.65, oak, 0.02);
      block(f, 0, 0.8, -0.12, 0.28, 0.04, 0.18, trim);
      block(f, 0, 0.93, -0.12, 0.04, 0.26, 0.04, trim);
      block(f, 0, 1.13, -0.12, 0.62, 0.36, 0.04, trim, 0.018);
      block(f, 0, 1.13, -0.097, 0.59, 0.33, 0.01, 0x88afba);
    } else if (item.kind === "plant") {
      shadow(f, shade, 0, 0, 0.37, 0.37, 0.93);
      const plant = detail(assets, "plant", tint);
      if (plant) {
        f.add(plant);
        return;
      }
      round(0.21, 0.17, 0.22, 0.42, tint ?? 0xc4835c);
      round(0.42, 0.2, 0.2, 0.02, 0x47372e);
      foliage(f);
    } else if (item.kind === "lamp") {
      shadow(f, shade, 0, 0, 0.4, 0.4, 0.9);
      round(0.025, 0.2, 0.2, 0.05, trim);
      round(0.74, 0.018, 0.018, 1.44, trim);
      round(1.47, 0.24, 0.15, 0.37, tint ?? 0xffdfa0);
      const lampshade = f.children.at(-1) as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >;
      finish(lampshade, fabric, 5, 1);
      lampshade.material.emissive.setHex(0xfca55b);
      lampshade.material.emissiveMap = fabric;
      lampshade.castShadow = false;
      if (walk && index === h.items.findIndex((i) => i.kind === "lamp")) {
        const light = new T.PointLight(0xffbf7c, 3.4, 3.8, 2);
        light.position.y = 1.48;
        f.add(light);
      }
    } else if (item.kind === "wardrobe") {
      block(f, 0, 1.1, 0, 1.6, 2.2, 0.55, oak);
      for (const s of [-1, 1]) {
        block(f, s * 0.4, 1.1, 0.284, 0.79, 2.18, 0.04, oak);
        block(f, s * 0.06, 1.08, 0.31, 0.025, 0.43, 0.037, trim);
      }
    } else if (item.kind === "sofa") {
      lounge(f, block, fabric, tint);
      if (walk) {
        shadeCushions(f);
        throwBlanket(f, fabric);
      }
    } else if (item.kind === "bed") {
      bedding(f, block, fabric, tint);
    } else if (item.kind === "table") {
      const decor = detail(assets, "decor");
      for (const x of [-0.59, 0.59])
        for (const z of [-0.3, 0.3])
          block(f, x, 0.34, z, 0.055, 0.68, 0.055, trim, 0.009);
      block(f, 0, 0.72, 0, 1.4, 0.09, 0.8, oak, 0.04);
      if (decor) {
        decor.position.y = 0.765;
        f.add(decor);
      } else {
        centerpiece(f);
        block(f, 0.28, 0.8, 0.06, 0.35, 0.06, 0.24, 0xdedbc8);
        block(f, 0.31, 0.85, 0.05, 0.29, 0.04, 0.2, 0x445958).rotation.y = 0.24;
      }
    } else {
      for (const s of [-1, 1]) block(f, s * 0.57, 0.9, 0, 0.06, 1.8, 0.45, oak);
      for (let j = 0; j < 5; j++)
        block(f, 0, 0.06 + j * 0.425, 0, 1.14, 0.055, 0.45, oak);
      const shelf = detail(assets, "shelf");
      if (shelf) f.add(shelf);
      else {
        ceramic(f, 0.26, 0.938, 0, 1.3, 0xe8dbc4);
        ceramic(f, 0.04, 0.938, 0, 0.81, 0xb97c56);
        for (let j = 0; j < 12; j++)
          block(
            f,
            (j % 6) * 0.085 - 0.43 + Math.floor(j / 6) * 0.42,
            j < 6 ? 0.66 : 1.51,
            0,
            0.08,
            0.24 + 0.025 * (j % 4),
            0.28,
            [trim, plaster, 0xb56843][j % 3],
          );
      }
    }
    for (const m of f.children) {
      if (!(m instanceof T.Mesh) || m.position.y < 0.03) continue;
      if (m.material.map || m.material.vertexColors) continue;
      if (["sofa", "bed", "chair"].includes(item.kind) && m.position.y > 0.12)
        finish(m, fabric, 3, 2);
      else if (m.material.color.getHex() === oak) finish(m, timber, 1, 1);
    }
  });
  return { group, walls };
}

function dispose(group: T.Group) {
  const maps = new Set<T.Texture>();
  group.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose();
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      for (const map of [
        o.material.map,
        o.material.aoMap,
        o.material.lightMap,
        o.material.bumpMap,
        o.material.normalMap,
        o.material.roughnessMap,
      ])
        if (map) maps.add(map);
      o.material.dispose();
    }
  });
  maps.forEach((map) => map.dispose());
}
export function mount(
  canvas: HTMLCanvasElement,
  h: House,
  walk: boolean,
  selected: number,
  outside: boolean,
  pick: (index: number, x: number, z: number) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  if (!walk) renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = walk ? 0.95 : 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(walk || outside ? 0xcbe4f3 : 0xedece6);
  let assets: WalkAssets | undefined;
  let bounce: ArrayBuffer | undefined;
  let disposed = false;
  let { group, walls } = build(h, walk, selected, outside);
  scene.add(group);
  const sun = new T.DirectionalLight(0xffebce, walk ? 5.3 : 2.9);
  if (walk) sun.position.set(-9, 3.65, 5.85);
  else sun.position.set(6, 11, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = walk ? 2.8 : 3.5;
  sun.shadow.bias = -0.00015;
  Object.assign(sun.shadow.camera, {
    left: -11,
    right: 11,
    top: 11,
    bottom: -11,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = walk ? 0.003 : 0.009;
  scene.add(sun, new T.HemisphereLight(0xe1ecff, 0xffdfbb, walk ? 0.42 : 1.75));
  const camera = new T.PerspectiveCamera(walk ? 56 : 38, 1, 0.025, 150);
  camera.rotation.order = "YXZ";
  const controls = walk ? null : new OrbitControls(camera, canvas);
  if (controls) {
    controls.enablePan = false;
    if (outside) {
      controls.maxDistance = 30;
      controls.minDistance = Math.max(h.width, h.depth) * 0.8;
    }
    controls.maxPolarAngle = 1.38;
    controls.target.set(0, outside ? levels(h).length * 1.45 : 0.65, 0);
  } else {
    if (fits(h, -0.58, 1.92)) camera.position.set(-0.58, 1.58, 1.92);
    else camera.position.set(-1, 1.58, 1.8);
    camera.rotation.y = 0.39;
    camera.rotation.x = -0.2;
  }
  if (walk) {
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }
  let dirty = true;
  let probe = walk ? roomProbe(renderer, scene, group, h) : undefined;
  let landscapeReady = false;
  const disposeMeadow = walk
    ? meadow(scene, () => {
        landscapeReady = true;
        dirty = true;
      })
    : undefined;
  let quality: ReturnType<typeof walkQuality> | undefined;
  let width = 0,
    heightPx = 0;
  let movingLastFrame = false;
  let refineAt = 0;
  function resolution(ratio: number) {
    if (
      renderer.getPixelRatio() !== ratio ||
      canvas.width !== Math.floor(width * ratio) ||
      canvas.height !== Math.floor(heightPx * ratio)
    ) {
      renderer.setDrawingBufferSize(width, heightPx, ratio);
    }
  }
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!w || !height) return;
    if (walk) {
      width = w;
      heightPx = height;
      quality = walkQuality(w, height, window.devicePixelRatio);
      movingLastFrame = false;
    } else renderer.setSize(w, height, false);
    camera.aspect = w / height;
    if (outside) {
      const span = (h.width + h.depth * 0.4) / camera.aspect;
      camera.fov = Math.max(38, T.MathUtils.radToDeg(2 * Math.atan(span / 42)));
    }
    camera.updateProjectionMatrix();
    if (controls) {
      const distance =
        Math.max(
          (h.width + h.depth * 0.24) / camera.aspect,
          h.depth,
          h.width * 0.78,
        ) * 2.16;
      camera.position
        .set(outside ? 0.72 : 0.32, outside ? 0.32 : 0.85, 1)
        .normalize()
        .multiplyScalar(
          outside
            ? Math.max(distance * 1.08, levels(h).length * 6.7)
            : distance,
        )
        .add(controls.target);
      controls.update();
    }
    dirty = true;
  });
  resize.observe(canvas);
  controls?.addEventListener("change", () => {
    dirty = true;
  });
  const velocity = new T.Vector2();
  const desired = new T.Vector2();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let stride = 0;
  function rotate(dx: number, dy: number) {
    camera.rotation.y -= dx;
    camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - dy, -1.25, 1.25);
    dirty = true;
  }
  const input = walk
    ? walkInput(canvas, rotate, () => {
        velocity.set(0, 0);
        camera.position.y = 1.58;
        dirty = true;
      })
    : null;
  let drag: { x: number; z: number; moved: boolean } | undefined;
  let moving: ReturnType<typeof furnitureDrag>;
  function stopMoving() {
    if (!moving) return;
    const result = moving.finish();
    moving = undefined;
    drag = undefined;
    if (controls) controls.enabled = true;
    canvas.style.removeProperty("cursor");
    dirty = true;
    return result;
  }
  function cancelDrag() {
    stopMoving();
    drag = undefined;
  }
  function escapeDrag(e: KeyboardEvent) {
    if (e.key === "Escape" && moving) cancelDrag();
  }
  function pointerDown(e: PointerEvent) {
    if (moving) {
      e.stopImmediatePropagation();
      return;
    }
    canvas.focus({ preventScroll: true });
    if (document.pointerLockElement === canvas) return;
    // Claim a selected item before OrbitControls starts a camera rotation.
    if (
      controls &&
      !outside &&
      selected >= 0 &&
      e.isPrimary &&
      e.button === 0
    ) {
      moving = furnitureDrag(canvas, camera, group, h, selected, e);
      if (moving) {
        controls.enabled = false;
        e.stopImmediatePropagation();
        canvas.style.cursor = "grabbing";
      }
    }
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, z: e.clientY, moved: false };
  }
  canvas.addEventListener("pointerdown", pointerDown, true);
  canvas.addEventListener("keydown", escapeDrag);
  window.addEventListener("blur", cancelDrag);
  canvas.onpointermove = (e) => {
    if (moving && e.pointerId !== moving.pointerId) return;
    if (!drag || document.pointerLockElement === canvas) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.z;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag = { x: e.clientX, z: e.clientY, moved: true };
    if (moving) {
      moving.move(e);
      dirty = true;
      return;
    }
    if (walk) rotate(dx * 0.005, dy * 0.005);
  };
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (!moving || e.pointerId === moving.pointerId) cancelDrag();
  };
  canvas.onpointerup = (e) => {
    if (moving) {
      if (e.pointerId !== moving.pointerId) return;
      if (drag?.moved) moving.move(e);
      const result = stopMoving();
      if (result?.allowed) pick(-1, result.x, result.z);
      return;
    }
    const click = drag && !drag.moved;
    drag = undefined;
    if (!click || walk || outside) return;
    const ray = pointerRay(canvas, camera, e);
    for (const hit of ray.intersectObjects(group.children, true)) {
      const parent = furnitureParent(hit.object, group);
      if (parent?.userData.index !== undefined) {
        if (selected >= 0 && h.items[parent.userData.index].kind === "rug")
          continue;
        pick(parent.userData.index, 0, 0);
        return;
      }
      if (hit.object.parent === group && Math.abs(hit.point.y) < 0.005) {
        pick(-1, hit.point.x, hit.point.z);
        return;
      }
    }
  };

  let last = performance.now(),
    frame = 0;
  function render(now: number) {
    const elapsed = now - last;
    const dt = Math.min(0.05, elapsed / 1000);
    const step = dt * 1.48;
    last = now;
    if (input && (input.look.x || input.look.y)) {
      rotate(input.look.x * dt * 2.64, input.look.y * dt * 1.87);
    }
    if (
      input &&
      (input.keys.size ||
        input.move.x ||
        input.move.y ||
        velocity.lengthSq() > 0.0001)
    ) {
      const { keys, move } = input;
      const yaw = camera.rotation.y;
      const forward =
        Number(keys.has("w") || keys.has("arrowup")) -
        Number(keys.has("s") || keys.has("arrowdown")) -
        move.y;
      const right =
        Number(keys.has("d") || keys.has("arrowright")) -
        Number(keys.has("a") || keys.has("arrowleft")) +
        move.x;
      const p = camera.position;
      desired
        .set(
          right * Math.cos(yaw) - forward * Math.sin(yaw),
          -forward * Math.cos(yaw) - right * Math.sin(yaw),
        )
        .clampLength(0, 1);
      velocity.lerp(desired, 1 - Math.exp(-dt * 13));
      const oldX = p.x,
        oldZ = p.z;
      const x = p.x + step * velocity.x,
        z = p.z + step * velocity.y;
      if (fits(h, x, p.z)) p.x = x;
      if (fits(h, p.x, z)) p.z = z;
      const distance = Math.hypot(p.x - oldX, p.z - oldZ);
      stride += (distance * 2 * Math.PI) / 0.76;
      const lift =
        reducedMotion.matches || !distance
          ? 0
          : 0.011 * Math.sin(stride) * velocity.length();
      if (distance || p.y !== 1.58 + lift) dirty = true;
      p.y = 1.58 + lift;
      if (velocity.lengthSq() < 0.0001) velocity.set(0, 0);
    }
    if (quality) {
      // Only resolution changes on idle. Lighting stays fixed during motion.
      if (dirty) {
        if (landscapeReady && assets) probe?.capture();
        resolution(quality.moving(movingLastFrame ? elapsed : undefined));
        renderer.render(scene, camera);
        refineAt = now + 320;
      } else if (refineAt && now >= refineAt) {
        refineAt = 0;
        if (renderer.getPixelRatio() !== quality.still) {
          resolution(quality.still);
          renderer.render(scene, camera);
        }
      }
      movingLastFrame = dirty;
      dirty = false;
    } else if (dirty && !walk) {
      walls.forEach((wall, i) => {
        wall.visible =
          [
            camera.position.z,
            camera.position.x,
            -camera.position.z,
            -camera.position.x,
          ][i] >= 0;
      });
      renderer.render(scene, camera);
      dirty = false;
    }
    frame = requestAnimationFrame(render);
  }
  frame = requestAnimationFrame(render);
  const engine = {
    update(next: House, index: number) {
      cancelDrag();
      selected = index;
      renderer.shadowMap.needsUpdate = true;
      probe?.dispose();
      scene.remove(group);
      dispose(group);
      h = next;
      ({ group, walls } = build(h, walk, index, outside, assets));
      if (walk)
        canvas.dataset.lighting =
          bounce &&
          assets?.sofa &&
          assets.chair &&
          applyIndirect(group, h, bounce)
            ? "cycles"
            : "preview";
      scene.add(group);
      if (walk) probe = roomProbe(renderer, scene, group, h);
      if (walk && !fits(h, camera.position.x, camera.position.z))
        camera.position.set(-1, 1.58, 1.8);
      dirty = true;
    },
    dispose() {
      disposed = true;
      delete canvas.dataset.lighting;
      cancelAnimationFrame(frame);
      resize.disconnect();
      cancelDrag();
      canvas.removeEventListener("pointerdown", pointerDown, true);
      canvas.removeEventListener("keydown", escapeDrag);
      window.removeEventListener("blur", cancelDrag);
      canvas.onlostpointercapture = null;
      controls?.dispose();
      dispose(group);
      probe?.dispose();
      disposeMeadow?.();
      sun.shadow.dispose();
      renderer.dispose();
      canvas.onpointerdown =
        canvas.onpointerup =
        canvas.onpointermove =
        canvas.onpointercancel =
          null;
      input?.dispose();
    },
  };
  if (!outside)
    void Promise.all([
      loadWalkAssets(walk),
      walk && matchesShowroom(h)
        ? fetchIndirect().catch(() => undefined)
        : undefined,
    ]).then(([loaded, illumination]) => {
      bounce = illumination;
      if (disposed) return;
      assets = loaded;
      engine.update(h, selected);
    });
  return engine;
}

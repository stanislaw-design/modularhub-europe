import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

type Maps = { color: T.Texture; normal: T.Texture; rough: T.Texture };
type Seat = "sofa" | "chair";

async function scanned(
  color: string,
  normal: string,
  rough: string,
): Promise<Maps> {
  const loader = new T.TextureLoader();
  const maps = await Promise.all(
    [color, normal, rough].map((src) => loader.loadAsync(src)),
  );
  for (const map of maps) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
  }
  maps[0].colorSpace = T.SRGBColorSpace;
  return { color: maps[0], normal: maps[1], rough: maps[2] };
}

// A missing asset only falls back for that particular model or finish.
// All textures are local; no asset host is contacted by visitors.
export async function loadWalkAssets(walk = true) {
  const gltf = new GLTFLoader();
  const model = (src: string) =>
    gltf
      .loadAsync(src)
      .then((result) => result.scene)
      .catch(() => undefined);
  const [sofa, chair, plant, decor, shelf, curtain, linen, boards, oak] =
    await Promise.all([
      model("/studio/cove-sofa.glb"),
      model("/studio/cove-chair.glb"),
      model("/studio/cove-plant.glb"),
      model("/studio/cove-decor.glb"),
      model("/studio/cove-shelf.glb"),
      model("/studio/cove-curtain.glb"),
      walk
        ? scanned(
            "/studio/linen-color.webp",
            "/studio/linen-normal.webp",
            "/studio/linen-rough.webp",
          ).catch(() => undefined)
        : undefined,
      walk
        ? scanned(
            "/studio/boards-color.webp",
            "/studio/boards-normal.webp",
            "/studio/boards-rough.webp",
          ).catch(() => undefined)
        : undefined,
      walk
        ? scanned(
            "/studio/oak-color.webp",
            "/studio/oak-normal.webp",
            "/studio/oak-rough.webp",
          ).catch(() => undefined)
        : undefined,
    ]);
  return { sofa, chair, plant, decor, shelf, curtain, linen, boards, oak };
}

export type WalkAssets = Awaited<ReturnType<typeof loadWalkAssets>>;

export function surface(
  material: T.MeshStandardMaterial,
  maps: Maps,
  strength: number,
) {
  material.map = maps.color;
  material.normalMap = maps.normal;
  material.normalScale.setScalar(strength);
  material.roughnessMap = maps.rough;
  material.bumpMap = null;
}

// Exported parts have baked vertex occlusion, metres and a ground-level origin.
// Only the main textile changes with the producer's selected finish.
export function addSeat(
  parent: T.Group,
  kind: Seat,
  assets: WalkAssets,
  tint?: number,
) {
  const model = assets[kind];
  if (!model) return false;
  const primary = kind === "sofa" ? "linen" : "terracotta";
  model.traverse((part) => {
    if (!(part instanceof T.Mesh)) return;
    const material = part.material.clone() as T.MeshStandardMaterial;
    if (material.name === primary && tint !== undefined)
      material.color.setHex(tint);
    const wood = material.name === "walnut";
    const maps = wood ? assets.oak : assets.linen;
    if (maps) surface(material, maps, wood ? 0.45 : 0.54);
    const mesh = new T.Mesh(part.geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = part.name;
    parent.add(mesh);
  });
  return true;
}

export function detail(
  assets: WalkAssets | undefined,
  kind: "plant" | "decor" | "shelf" | "curtain",
  tint?: number,
) {
  const instance = assets?.[kind]?.clone();
  if (!instance) return;
  instance.traverse((part) => {
    if (!(part instanceof T.Mesh)) return;
    const material = part.material.clone() as T.MeshStandardMaterial;
    part.material = material;
    if (material.name === "planter" && tint !== undefined)
      material.color.setHex(tint);
    if (kind === "curtain") {
      if (assets?.linen) surface(material, assets.linen, 0.38);
      material.side = T.DoubleSide;
    }
    part.castShadow = part.receiveShadow = true;
  });
  return instance;
}

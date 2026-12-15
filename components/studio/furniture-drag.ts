import * as T from "three";
import { valid, type House } from "./model";

export function pointerRay(
  canvas: HTMLCanvasElement,
  camera: T.Camera,
  e: PointerEvent,
) {
  const rect = canvas.getBoundingClientRect();
  const ray = new T.Raycaster();
  ray.setFromCamera(
    new T.Vector2(
      ((e.clientX - rect.left) * 2) / rect.width - 1,
      1 - ((e.clientY - rect.top) * 2) / rect.height,
    ),
    camera,
  );
  return ray;
}

// Match the editor's 10 cm grid and validate the entire floor, including
// the walk start point and the clearance around the bedroom entrance.
export function placement(h: House, index: number, x: number, z: number) {
  const item = {
    ...h.items[index],
    x: Math.round(x * 10) / 10,
    z: Math.round(z * 10) / 10,
  };
  const items = h.items.slice();
  items[index] = item;
  return { x: item.x, z: item.z, allowed: valid({ ...h, items }) };
}

// Imported GLBs can nest a mesh several levels below its editor item.
export function furnitureParent(object: T.Object3D, root: T.Group) {
  let parent = object.parent;
  while (parent && parent !== root && parent.userData.index === undefined)
    parent = parent.parent;
  return parent === root ? null : parent;
}

export function furnitureDrag(
  canvas: HTMLCanvasElement,
  camera: T.Camera,
  group: T.Group,
  h: House,
  index: number,
  down: PointerEvent,
) {
  const ray = pointerRay(canvas, camera, down);
  const hit = ray.intersectObjects(
    group.children.filter((child) => child.visible),
    true,
  )[0];
  const parent = hit && furnitureParent(hit.object, group);
  if (!parent || parent.userData.index !== index) return;
  const furniture = parent;
  const selection = furniture.getObjectByName("selection");
  if (!(selection instanceof T.Mesh)) return;
  const marker = selection;

  // Track the point actually grabbed, even on a tall cabinet or after orbiting.
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -hit.point.y);
  const origin = furniture.position.clone();
  const offset = origin.clone().sub(hit.point);
  const ghost = new T.MeshPhongMaterial({
    transparent: true,
    opacity: 0.68,
    side: T.DoubleSide,
    shininess: 8,
    toneMapped: false,
  });
  ghost.forceSinglePass = true;
  const originals = new Map<T.Mesh, T.Material | T.Material[]>();
  // Keep the footprint visible even when the object overlaps another mesh.
  const border = new T.LineSegments(
    new T.EdgesGeometry(marker.geometry),
    new T.LineBasicMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  border.position.copy(marker.position);
  border.renderOrder = 10;
  let candidate: ReturnType<typeof placement> | undefined;
  function move(e: PointerEvent) {
    const point = pointerRay(canvas, camera, e).ray.intersectPlane(
      plane,
      new T.Vector3(),
    );
    if (!point) return;
    if (!candidate) {
      furniture.traverse((mesh) => {
        if (
          mesh instanceof T.Mesh &&
          mesh.material instanceof T.MeshStandardMaterial
        ) {
          originals.set(mesh, mesh.material);
          mesh.material = ghost;
        }
      });
      marker.visible = false;
      furniture.add(border);
    }
    point.add(offset);
    candidate = placement(h, index, point.x, point.z);
    furniture.position.set(candidate.x, 0, candidate.z);
    // Show the silhouette through the obstacle when a drop is blocked.
    ghost.depthTest = candidate.allowed;
    ghost.depthWrite = candidate.allowed;
    const color = candidate.allowed ? 0x16ce74 : 0xff3434;
    ghost.color.setHex(color);
    ghost.emissive.setHex(color).multiplyScalar(0.35);
    border.material.color.setHex(color);
  }
  function finish() {
    furniture.position.copy(origin);
    marker.visible = true;
    border.removeFromParent();
    border.geometry.dispose();
    border.material.dispose();
    originals.forEach((material, mesh) => {
      mesh.material = material;
    });
    ghost.dispose();
    return candidate;
  }
  return { pointerId: down.pointerId, move, finish };
}

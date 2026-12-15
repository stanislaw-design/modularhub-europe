import * as T from "three";
import type { House } from "./model";

// Project reflections onto the room envelope. The cube is fixed in the room,
// so a window stays on its wall when the viewer walks across the floor.
const reflection = `
if (roomPoint.x < roomMax.x + 0.02) {
  vec3 ray = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, normal), viewMatrix);
  vec3 hit = mix(roomMin, roomMax, step(vec3(0.), ray));
  vec3 travel = abs(hit - roomPoint) / max(abs(ray), vec3(0.00001));
  vec3 sampleDir = roomPoint + ray * min(min(travel.x,travel.y),travel.z) - probeCenter;
  float r = material.roughness;
  vec3 reflection = textureLod(roomCube, sampleDir, clamp(1.0 + 10.0*r, 0., 7.)).rgb;
  float fresnel = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal,geometryViewDir)),5.0);
  #ifdef OPAQUE
    outgoingLight += reflection * fresnel * (1.0 - r*r);
  #else
    // Reflection over a clear pane, strongest at grazing incidence.
    outgoingLight = reflection;
    diffuseColor.a = clamp(fresnel * 1.65, 0.065, 0.52);
  #endif
}
`;

export function roomProbe(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  group: T.Group,
  h: House,
) {
  const maxX = h.split ? 0.93 : h.width / 2;
  const center = new T.Vector3((maxX - h.width / 2) / 2, 1.35, 0);
  const target = new T.WebGLCubeRenderTarget(128, {
    type: renderer.extensions.has("EXT_color_buffer_float")
      ? T.HalfFloatType
      : T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const camera = new T.CubeCamera(0.04, 80, target);
  camera.position.copy(center);
  const uniforms = {
    roomCube: { value: null as T.CubeTexture | null },
    roomMin: { value: new T.Vector3(-h.width / 2, 0, -h.depth / 2) },
    roomMax: { value: new T.Vector3(maxX, 2.7, h.depth / 2) },
    probeCenter: { value: center },
  };
  group.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    const m = object.material;
    if (!(m instanceof T.MeshStandardMaterial) || !m.userData.roomReflection)
      return;
    const prepare = m.onBeforeCompile.bind(m);
    m.onBeforeCompile = (shader, webgl) => {
      prepare(shader, webgl);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        "varying vec3 roomPoint;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nroomPoint = (modelMatrix * vec4(transformed,1.)).xyz;",
        );
      shader.fragmentShader =
        "varying vec3 roomPoint; uniform samplerCube roomCube; uniform vec3 roomMin, roomMax, probeCenter;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          reflection + "\n#include <opaque_fragment>",
        );
    };
  });
  return {
    capture() {
      if (uniforms.roomCube.value) return;
      // Bind the texture only after all faces are drawn to avoid feedback.
      camera.update(renderer, scene);
      uniforms.roomCube.value = target.texture;
    },
    dispose() {
      target.dispose();
    },
  };
}

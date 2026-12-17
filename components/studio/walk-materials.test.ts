import { describe, expect, it, vi } from "vitest";
import * as T from "three";
import { edges, showroom } from "./model";
import { roomProbe } from "./room-probe";
import { shadeWall, shadeCushions } from "./contact-shade";
import { oakTop } from "./salon";
import { parquet } from "./interior";

describe("walk materials", () => {
  it("captures the room once across multiple frames and releases its target", () => {
    const update = vi
      .spyOn(T.CubeCamera.prototype, "update")
      .mockImplementation(() => {});
    const dispose = vi.spyOn(T.WebGLCubeRenderTarget.prototype, "dispose");
    try {
      const renderer = {
        extensions: { has: () => false },
      } as unknown as T.WebGLRenderer;
      const probe = roomProbe(renderer, new T.Scene(), new T.Group(), showroom);
      probe.capture();
      probe.capture();
      expect(update).toHaveBeenCalledTimes(1);
      probe.dispose();
      expect(dispose).toHaveBeenCalledTimes(1);
    } finally {
      update.mockRestore();
      dispose.mockRestore();
    }
  });
  it("keeps the floor finish in linear space and the tabletop within its footprint", () => {
    const { color, surface } = parquet();
    expect(color.colorSpace).toBe(T.SRGBColorSpace);
    expect(surface.colorSpace).toBe(T.NoColorSpace);
    expect(surface.image.data).not.toBe(color.image.data);
    const top = oakTop();
    top.computeBoundingBox();
    expect(top.boundingBox!.max.y).toBeCloseTo(0.028);
    expect(top.boundingBox!.max.x).toBeCloseTo(1);
  });
  it("projects one wall map in wall coordinates across separate panels", () => {
    const wall = new T.Group();
    const panels = [1, 3].map((x) => {
      const panel = new T.Mesh(
        new T.BoxGeometry(2, 2.7, 0.14),
        new T.MeshStandardMaterial(),
      );
      panel.name = "plaster";
      panel.position.set(x, 1.35, 0);
      wall.add(panel);
      return panel;
    });
    shadeWall(wall, edges(showroom)[0]);
    expect(panels[0].material.aoMap).toBeTruthy();
    expect(panels[1].material.aoMap).toBe(panels[0].material.aoMap);
    expect(panels[1].geometry.attributes.uv.getX(0)).toBeCloseTo(
      4 / showroom.width,
    );
  });
  it("bakes the seat contact into the cushion rather than the camera", () => {
    const group = new T.Group();
    const seat = new T.Mesh(
      new T.BoxGeometry(0.4, 0.2, 0.4),
      new T.MeshStandardMaterial(),
    );
    seat.name = "cushion";
    seat.position.y = 0.41;
    group.add(seat);
    shadeCushions(group);
    const colors = seat.geometry.attributes.color;
    expect(colors.getX(0)).toBeGreaterThan(colors.getX(2));
  });
});

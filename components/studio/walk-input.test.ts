import { expect, it, vi } from "vitest";
import { stickVector, walkInput } from "./walk-input";

it("ignores small drift and retains partial stick deflection", () => {
  expect(stickVector(2, -2, 32)).toEqual({ x: 0, y: 0 });
  expect(stickVector(0, 0, 0)).toEqual({ x: 0, y: 0 });
  expect(stickVector(0, -16, 32).y).toBeCloseTo(-0.438, 2);
});
it("limits diagonal motion to the same speed as forward movement", () => {
  const { x, y } = stickVector(-60, 80, 30);
  expect(x).toBeCloseTo(-0.6);
  expect(y).toBeCloseTo(0.8);
});
it("only applies mouse motion while locked and clears input on blur and disposal", () => {
  const stage = document.createElement("div");
  stage.innerHTML =
    '<canvas></canvas><div data-stick="move"></div><div data-stick="look"></div>';
  const canvas = stage.querySelector("canvas")!;
  const rotate = vi.fn();
  const input = walkInput(canvas, rotate, vi.fn());
  const mouse = new MouseEvent("mousemove", { movementX: 20, movementY: -10 });
  const lock = Object.getOwnPropertyDescriptor(document, "pointerLockElement");
  try {
    document.dispatchEvent(mouse);
    expect(rotate).not.toHaveBeenCalled();
    Object.defineProperty(document, "pointerLockElement", {
      value: canvas,
      configurable: true,
    });
    document.dispatchEvent(mouse);
    expect(rotate).toHaveBeenCalledWith(0.047, -0.0235);
    Object.defineProperty(document, "pointerLockElement", {
      value: null,
      configurable: true,
    });
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "W" }));
    expect(input.keys.has("w")).toBe(true);
    window.dispatchEvent(new Event("blur"));
    expect(input.keys.size).toBe(0);
    input.dispose();
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(input.keys.size).toBe(0);
  } finally {
    if (lock) Object.defineProperty(document, "pointerLockElement", lock);
    else Reflect.deleteProperty(document, "pointerLockElement");
    input.dispose();
  }
});

export function stickVector(dx: number, dy: number, radius: number) {
  const length = Math.hypot(dx, dy);
  const dead = radius * 0.11;
  if (radius <= 0 || length <= dead) return { x: 0, y: 0 };
  const scale = Math.min(1, (length - dead) / (radius - dead)) / length;
  return { x: dx * scale, y: dy * scale };
}

function bindStick(
  canvas: HTMLCanvasElement,
  kind: "move" | "look",
  signal: AbortSignal,
) {
  const el = canvas.parentElement!.querySelector<HTMLElement>(
    `[data-stick="${kind}"]`,
  )!;
  const vector = { x: 0, y: 0 };
  let pointer: number | undefined;
  function set(x: number, y: number) {
    vector.x = x;
    vector.y = y;
    el.style.setProperty("--dx", x * 75 + "%");
    el.style.setProperty("--dy", y * 75 + "%");
  }
  function reset() {
    if (pointer !== undefined && el.hasPointerCapture(pointer))
      el.releasePointerCapture(pointer);
    pointer = undefined;
    delete el.dataset.active;
    set(0, 0);
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const rect = el.getBoundingClientRect();
    const v = stickVector(
      e.clientX - rect.left - rect.width / 2,
      e.clientY - rect.top - rect.height / 2,
      rect.width * 0.3,
    );
    set(v.x, v.y);
  }
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== undefined || e.button !== 0) return;
      e.preventDefault();
      pointer = e.pointerId;
      el.setPointerCapture(pointer);
      el.dataset.active = "true";
      move(e);
    },
    { signal },
  );
  el.addEventListener("pointermove", move, { signal });
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const) {
    el.addEventListener(
      type,
      (e) => {
        if (pointer === e.pointerId) reset();
      },
      { signal },
    );
  }
  el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  return { vector, reset };
}

export function walkInput(
  canvas: HTMLCanvasElement,
  rotate: (dx: number, dy: number) => void,
  stop: () => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const left = bindStick(canvas, "move", signal),
    right = bindStick(canvas, "look", signal);
  const keys = new Set<string>();
  const locked = () => document.pointerLockElement === canvas;
  const reset = () => {
    keys.clear();
    left.reset();
    right.reset();
    stop();
  };
  function release() {
    reset();
    if (locked()) document.exitPointerLock();
  }
  function sync() {
    canvas.toggleAttribute("data-locked", locked());
    if (locked()) delete canvas.dataset.fallback;
    if (!locked()) reset();
  }
  function fallback() {
    canvas.dataset.fallback = "true";
  }
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || locked()) return;
      if (!canvas.requestPointerLock) {
        fallback();
        return;
      }
      try {
        canvas.requestPointerLock()?.catch(() => {
          if (!signal.aborted) fallback();
        });
      } catch {
        fallback();
      }
    },
    { signal },
  );
  document.addEventListener("pointerlockchange", sync, { signal });
  document.addEventListener("pointerlockerror", fallback, { signal });
  document.addEventListener(
    "mousemove",
    (e) => {
      if (locked()) rotate(e.movementX * 0.00235, e.movementY * 0.00235);
    },
    { signal },
  );
  canvas.addEventListener(
    "keydown",
    (e) => {
      const key = e.key.toLowerCase();
      if (key === "escape") {
        release();
        return;
      }
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
        ].includes(key)
      ) {
        keys.add(key);
        e.preventDefault();
      }
    },
    { signal },
  );
  canvas.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()), {
    signal,
  });
  canvas.addEventListener("blur", release, { signal });
  window.addEventListener("blur", release, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) release();
    },
    { signal },
  );
  return {
    keys,
    move: left.vector,
    look: right.vector,
    dispose() {
      controller.abort();
      release();
      delete canvas.dataset.locked;
      delete canvas.dataset.fallback;
    },
  };
}

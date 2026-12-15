import { Dimensions, Linework, Symbol2D, Sheet } from "./Drawing";
import { useState, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import {
  ceilingLayout,
  validLighting,
  maxLights,
  lampTypes,
  lampTones,
  lightColors,
  type CeilingLamp,
  edges,
  gap,
  lengthOf,
  minOpeningMm,
  point,
  type House,
  type Point,
  type Wall,
} from "./model";
import styles from "./studio.module.css";

const modes = ["wall", "door", "window", "ceiling", "erase"] as const;

function nearestWall(all: Wall[], p: Point, preferred?: number) {
  let best: { w: Wall; i: number; at: number; dist: number } | undefined;
  for (const [i, w] of all.entries()) {
    const l = lengthOf(w);
    const along = ((p.x - w.x) * (w.u - w.x) + (p.z - w.z) * (w.v - w.z)) / l;
    const at = Math.max(0, Math.min(1, along / l));
    const q = point(w, at);
    const dist = Math.hypot(p.x - q.x, p.z - q.z);
    if (
      dist > 0.35 ||
      (best && (dist > best.dist || (dist === best.dist && i !== preferred)))
    )
      continue;
    best = { w, i, at, dist };
  }
  return best;
}

// Keep the same 50 mm end clearance as the saved layout, even at corners.
function windowEndpoint(w: Wall, at: number) {
  return Math.max(
    50,
    Math.min(
      Math.floor(lengthOf(w) * 1000 + 1e-6) - 50,
      Math.round(at * lengthOf(w) * 1000),
    ),
  );
}

function windowSpan(w: Wall, from: number, to: number) {
  return {
    ...w,
    opening: "window" as const,
    at: (from + to) / (2000 * lengthOf(w)),
    widthMm: Math.abs(to - from),
  };
}

export default function Plan({
  house: h,
  update,
}: {
  house: House;
  update: (h: House) => boolean;
}) {
  const t = useTranslations("Studio");
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<(typeof modes)[number]>("wall");
  const [start, setStart] = useState<Point>(),
    [hover, setHover] = useState<Point>();
  const [history, setHistory] = useState<
    Pick<House, "walls" | "sides" | "split" | "lights">[]
  >([]);
  const outer = edges(h),
    walls = h.walls ?? [],
    a = h.width / 2,
    b = h.depth / 2;
  const all = [...outer, ...walls];
  const sizing = mode === "door";
  const [anchor, setAnchor] = useState<{ i: number; at: number }>();
  const target =
    mode === "window" && hover ? nearestWall(all, hover, anchor?.i) : undefined;
  const windowPreview =
    anchor && target?.i === anchor.i
      ? windowSpan(
          target.w,
          windowEndpoint(target.w, anchor.at),
          windowEndpoint(target.w, target.at),
        )
      : undefined;
  const anchorWall = anchor && all[anchor.i];
  const marker =
    anchor && anchorWall
      ? point(
          anchorWall,
          windowEndpoint(anchorWall, anchor.at) / (lengthOf(anchorWall) * 1000),
        )
      : undefined;
  const [widthText, setWidthText] = useState("");
  const [selected, setSelected] = useState<number>();
  const [error, setError] = useState("");
  const widthMm = widthText === "" ? undefined : Number(widthText);
  const invalidWidth =
    widthMm !== undefined &&
    (!Number.isInteger(widthMm) || widthMm < minOpeningMm);
  const [lightIndex, setLightIndex] = useState(-1);
  const [settings, setSettings] = useState<
    Pick<CeilingLamp, "kind" | "tone" | "power">
  >({ kind: "spot", tone: "warm", power: 60 });
  const lights = ceilingLayout(h);
  const current = lights[lightIndex];
  const options = current ?? settings;
  function saveLights(next: CeilingLamp[] | undefined, index: number) {
    const floor = { ...h, lights: next };
    if (!validLighting(floor)) {
      setError(
        t((next?.length ?? 0) > maxLights ? "lightLimit" : "lightBlocked", {
          max: maxLights,
        }),
      );
      return;
    }
    if (commit(floor)) {
      setError("");
      setLightIndex(index);
    }
  }
  function adjustLight(patch: Partial<typeof settings>) {
    if (current)
      saveLights(
        lights.map((lamp, i) =>
          i === lightIndex ? { ...lamp, ...patch } : lamp,
        ),
        lightIndex,
      );
    else setSettings({ ...settings, ...patch });
  }
  function resetOpening() {
    setLightIndex(-1);
    setAnchor(undefined);
    setSelected(undefined);
    setWidthText("");
    setError("");
  }
  const preview =
    start && hover
      ? { ...start, u: hover.x, v: hover.z, opening: "solid" as const, at: 0.5 }
      : null;
  function pos(e: MouseEvent<SVGSVGElement>) {
    const svg = e.currentTarget;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM()!.inverse(),
    );
    const snap = (x: number, bound: number) =>
      Math.min(bound, Math.max(-bound, Math.round(x * 4) / 4));
    return { x: snap(p.x, a), z: snap(p.y, b) };
  }
  function commit(next: House) {
    if (!update(next)) return false;
    setHistory([
      ...history.slice(-39),
      { walls: h.walls, sides: h.sides, split: h.split, lights: h.lights },
    ]);
    return true;
  }
  function click(e: MouseEvent<SVGSVGElement>) {
    const p = pos(e);
    if (mode === "ceiling") {
      const hit = lights.findIndex(
        (l) => Math.hypot(l.x - p.x, l.z - p.z) < 0.2,
      );
      if (hit >= 0) {
        setLightIndex(hit);
        setError("");
      } else if (current) {
        saveLights(
          lights.map((lamp, i) =>
            i === lightIndex ? { ...lamp, ...p } : lamp,
          ),
          lightIndex,
        );
      } else {
        saveLights([...lights, { ...settings, ...p }], -1);
      }
      return;
    }
    if (mode === "wall") {
      if (!start) {
        setStart(p);
        return;
      }
      if (start.x === p.x && start.z === p.z) {
        setStart(undefined);
        return;
      }
      const wall: Wall = {
        ...start,
        u: p.x,
        v: p.z,
        opening: "solid",
        at: 0.5,
      };
      if (commit({ ...h, walls: [...walls, wall] })) setStart(p);
      return;
    }
    const nearest = nearestWall(all, p, anchor?.i);
    if (!nearest || (anchor && nearest.i !== anchor.i)) {
      if (mode === "window") setError(t(anchor ? "windowEnd" : "windowStart"));
      return;
    }
    const { w, i, at } = nearest;
    if (mode === "window") {
      setError("");
      if (!anchor) {
        setSelected(undefined);
        setAnchor({ i, at });
        setHover(p);
        return;
      }
      const next = windowSpan(
        w,
        windowEndpoint(w, anchor.at),
        windowEndpoint(w, at),
      );
      if (next.widthMm < minOpeningMm) {
        setError(t("minWidth", { min: minOpeningMm }));
        return;
      }
      if (saveOpening(i, next)) {
        setAnchor(undefined);
        setSelected(i);
      }
      return;
    }
    if (mode === "erase" && i >= 4 && w.opening === "solid") {
      commit({ ...h, walls: walls.filter((_, k) => k !== i - 4) });
      return;
    }
    const inside =
      sizing &&
      w.opening === mode &&
      Math.abs(at - w.at) * lengthOf(w) <= gap(w, i < 4) / 2;
    if (inside && (selected !== undefined || !widthText)) {
      setSelected(i);
      setError("");
      setWidthText(String(Math.round(gap(w, i < 4) * 1000)));
      return;
    }
    placeOpening(i, inside ? w.at : at);
  }
  function placeOpening(i: number, at: number) {
    if (mode === "wall" || mode === "ceiling" || invalidWidth) return;
    const w = all[i];
    const next: Wall = {
      ...w,
      opening: mode === "erase" ? "solid" : mode,
      at,
      widthMm: mode === "erase" ? undefined : widthMm,
    };
    const margin = (gap(next, i < 4) / 2 + 0.05) / lengthOf(w);
    if (margin > 0.5 + 1e-8) {
      setError(
        t("tooWide", { max: Math.floor(lengthOf(w) * 1000 + 1e-6) - 100 }),
      );
      return;
    }
    setError("");
    next.at = Math.max(margin, Math.min(1 - margin, at));
    if (saveOpening(i, next) && sizing) {
      setSelected(i);
      setWidthText(String(Math.round(gap(next, i < 4) * 1000)));
    }
  }
  function saveOpening(i: number, next: Wall) {
    return i < 4
      ? commit({
          ...h,
          sides: outer.map((edge, k) => {
            const { opening, at, widthMm } = k === i ? next : edge;
            return { opening, at, widthMm };
          }),
        })
      : commit({
          ...h,
          walls: walls.map((edge, k) => (k === i - 4 ? next : edge)),
        });
  }
  return (
    <div className={styles.plan}>
      <div className={styles.tools}>
        {modes.map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            onClick={() => {
              resetOpening();
              setMode(m);
              setStart(undefined);
            }}
          >
            {t(m)}
          </button>
        ))}
        {(mode === "wall" || mode === "window") && (
          <button
            disabled={!start && !anchor}
            onClick={() => {
              setStart(undefined);
              resetOpening();
            }}
          >
            {t("end")}
          </button>
        )}
        <button
          disabled={!history.length && !anchor}
          onClick={() => {
            if (anchor) {
              resetOpening();
              return;
            }
            if (update({ ...h, ...history[history.length - 1] })) {
              setStart(undefined);
              resetOpening();
              setHistory(history.slice(0, -1));
            }
          }}
        >
          {t("undo")}
        </button>
      </div>
      {mode === "ceiling" && (
        <div className={styles.tools}>
          <button
            aria-pressed={!current}
            onClick={() => {
              setLightIndex(-1);
              setError("");
            }}
          >
            + {t("addLight")}
          </button>
          <span>
            {current
              ? "#" + (lightIndex + 1)
              : lights.length + " / " + maxLights}
          </span>
          <select
            className={styles.lightSelect}
            aria-label={t("lightType")}
            value={options.kind}
            onChange={(e) =>
              adjustLight({ kind: e.target.value as CeilingLamp["kind"] })
            }
          >
            {lampTypes.map((kind) => (
              <option key={kind} value={kind}>
                {t(kind)}
              </option>
            ))}
          </select>
          <select
            className={styles.lightSelect}
            aria-label={t("lightTone")}
            value={options.tone}
            onChange={(e) =>
              adjustLight({ tone: e.target.value as CeilingLamp["tone"] })
            }
          >
            {lampTones.map((tone) => (
              <option key={tone} value={tone}>
                {t(tone)}
              </option>
            ))}
          </select>
          <label className={styles.lightPower}>
            {t("lightPower")}
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={options.power}
              onChange={(e) => adjustLight({ power: Number(e.target.value) })}
            />
            <output>{options.power}%</output>
          </label>
          <button
            disabled={!current}
            onClick={() =>
              saveLights(
                lights.filter((_, i) => i !== lightIndex),
                -1,
              )
            }
          >
            {t("remove")}
          </button>
          <button disabled={!lights.length} onClick={() => saveLights([], -1)}>
            {t("clearLights")}
          </button>
          <button
            disabled={!h.lights}
            onClick={() => saveLights(undefined, -1)}
          >
            {t("autoLights")}
          </button>
        </div>
      )}
      {sizing && (
        <div className={styles.tools}>
          <label className={styles.openingSize}>
            {t("openingWidth")}
            <input
              type="number"
              inputMode="numeric"
              min={minOpeningMm}
              step={1}
              placeholder="Auto"
              value={widthText}
              aria-invalid={invalidWidth || !!error}
              onChange={(e) => {
                setWidthText(e.target.value);
                setError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && selected !== undefined)
                  placeOpening(selected, all[selected].at);
              }}
            />
          </label>
          {selected !== undefined && (
            <>
              <button
                disabled={invalidWidth}
                onClick={() => placeOpening(selected, all[selected].at)}
              >
                {t("applyWidth")}
              </button>
              <button onClick={resetOpening}>{t("deselectOpening")}</button>
            </>
          )}
          {(invalidWidth || error) && (
            <span role="alert" className={styles.widthError}>
              {invalidWidth ? t("minWidth", { min: minOpeningMm }) : error}
            </span>
          )}
        </div>
      )}
      <div className={styles.sheet}>
        <div className={styles.sheetHeader}>
          <b>MH  /  {t("plan")}</b>
          <span>250 × 250 mm</span>
          <button onClick={() => setZoom(zoom === 3 ? 1 : zoom + 1)}>
            {zoom * 100}% {zoom === 3 ? "−" : "+"}
          </button>
        </div>
        <div className={styles.viewport}>
          <svg
            style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}
            aria-label={t("plan")}
            viewBox={`${-a - 1.42} ${-b - 1.37} ${h.width + 2.64} ${h.depth + 2.51}`}
            onMouseLeave={() => setHover(undefined)}
            onMouseMove={(e) => setHover(pos(e))}
            onClick={click}
          >
            <Sheet house={h} />
            {outer.slice(0, 2).map((edge, i) => (
              <Dimensions key={i} edge={edge} />
            ))}
            {h.items.map((item, i) => (
              <Symbol2D
                key={i}
                item={item}
                label={t(item.kind) + " " + (i + 1)}
              />
            ))}
            <g transform="translate(-1 1.8)" fill="#007c82" stroke="#007c82">
              <circle r=".21" fill="none" strokeWidth=".015" />
              <path strokeWidth=".01" d="M0 -.15L.105 .11L0 .055L-.105 .11Z" />
            </g>
            {h.split &&
              [-1, 1].map((s) => (
                <line
                  key={s}
                  x1={1}
                  x2={1}
                  y1={s * 0.65}
                  y2={s * b}
                  stroke="#3b5261"
                  strokeWidth=".14"
                />
              ))}
            {all.map((edge, i) => (
              <Linework key={i} edge={edge} outer={i < 4} />
            ))}
            {mode === "ceiling" &&
              lights.map((lamp, i) => {
                const active = i === lightIndex;
                const color = "#" + lightColors[lamp.tone].toString(16);
                return (
                  <g key={i} transform={`translate(${lamp.x} ${lamp.z})`}>
                    <circle
                      r={lamp.kind === "spot" ? 0.53 : 0.77}
                      fill={color}
                      opacity={lamp.power / 240}
                    />
                    <circle
                      r=".185"
                      fill={lamp.power ? color : "#d5d9db"}
                      stroke={active ? "#007c82" : "#263947"}
                      strokeWidth={active ? ".065" : ".025"}
                    />
                    {active && (
                      <circle
                        r=".26"
                        fill="none"
                        stroke="#007c82"
                        strokeWidth=".025"
                      />
                    )}
                    <text
                      fontSize=".18"
                      fontWeight="700"
                      textAnchor="middle"
                      y=".063"
                    >
                      {i + 1}
                    </text>
                  </g>
                );
              })}
            {windowPreview && windowPreview.widthMm >= minOpeningMm && (
              <OpeningMark edge={windowPreview} outer={false} />
            )}
            {marker && (
              <circle cx={marker.x} cy={marker.z} r=".1" fill="#d96836" />
            )}
            {selected !== undefined && (
              <OpeningMark edge={all[selected]} outer={selected < 4} />
            )}
            {hover && mode === "wall" && (
              <g stroke="#198783" strokeWidth=".012" strokeDasharray=".05 .04">
                <path d={`M${-a} ${hover.z}H${a}M${hover.x} ${-b}V${b}`} />
                <circle cx={hover.x} cy={hover.z} r=".065" fill="#148588" />
              </g>
            )}
            {start && (
              <circle cx={start.x} cy={start.z} r=".1" fill="#d96836" />
            )}
            {start && preview && (
              <>
                <line
                  x1={start.x}
                  y1={start.z}
                  x2={preview.u}
                  y2={preview.v}
                  stroke="#d96836"
                  strokeDasharray=".16 .06"
                  strokeWidth=".08"
                />
                <text x="0" y={b + 0.64} fontSize=".27" textAnchor="middle">
                  {lengthOf(preview).toFixed(2)} m
                </text>
              </>
            )}
          </svg>
        </div>
      </div>
      <p aria-live="polite">
        {mode === "ceiling"
          ? error || t(current ? "moveLightHint" : "addLightHint")
          : mode === "window"
            ? error || t(anchor ? "windowEnd" : "windowStart")
            : t(
                mode === "wall"
                  ? "drawHint"
                  : sizing
                    ? "sizeHint"
                    : "openingHint",
              )}
      </p>
    </div>
  );
}

function OpeningMark({ edge, outer }: { edge: Wall; outer: boolean }) {
  const size = gap(edge, outer);
  const p = point(edge, edge.at);
  const angle = (Math.atan2(edge.v - edge.z, edge.u - edge.x) * 180) / Math.PI;
  return (
    <g
      transform={`translate(${p.x} ${p.z}) rotate(${angle})`}
      pointerEvents="none"
    >
      <rect
        x={-size / 2}
        y={-0.15}
        width={size}
        height={0.3}
        stroke="#007c82"
        strokeWidth=".035"
        fill="#007c8220"
      />
      <g
        transform={`translate(0 .31) rotate(${Math.abs(angle) > 90 ? 180 : 0})`}
      >
        <rect x="-.52" y="-.135" width="1.04" height=".27" fill="#007c82" />
        <text
          style={{ fill: "white" }}
          textAnchor="middle"
          fontSize=".18"
          y=".063"
        >
          {Math.round(size * 1000)} mm
        </text>
      </g>
    </g>
  );
}

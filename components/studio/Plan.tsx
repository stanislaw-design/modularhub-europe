import { Dimensions, Linework, Symbol2D, Sheet } from "./Drawing";
import { useState, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import {
  edges,
  gap,
  lengthOf,
  point,
  type House,
  type Point,
  type Wall,
} from "./model";
import styles from "./studio.module.css";

const modes = ["wall", "door", "window", "erase"] as const;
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
    Pick<House, "walls" | "sides" | "split">[]
  >([]);
  const outer = edges(h),
    walls = h.walls ?? [],
    a = h.width / 2,
    b = h.depth / 2;
  const all = [...outer, ...walls];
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
      { walls: h.walls, sides: h.sides, split: h.split },
    ]);
    return true;
  }
  function click(e: MouseEvent<SVGSVGElement>) {
    const p = pos(e);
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
    const nearest = all
      .map((w, i) => {
        const l = lengthOf(w),
          at = Math.max(
            0,
            Math.min(
              1,
              ((p.x - w.x) * (w.u - w.x) + (p.z - w.z) * (w.v - w.z)) / (l * l),
            ),
          );
        const q = point(w, at);
        return { w, i, at, dist: Math.hypot(p.x - q.x, p.z - q.z) };
      })
      .sort((a, b) => a.dist - b.dist)[0];
    const { w, i, at, dist } = nearest;
    if (dist > 0.35) return;
    if (mode === "erase" && i >= 4 && w.opening === "solid") {
      commit({ ...h, walls: walls.filter((_, k) => k !== i - 4) });
      return;
    }
    const next: Wall = { ...w, opening: mode === "erase" ? "solid" : mode, at };
    const margin = (gap(next, i < 4) / 2 + 0.06) / lengthOf(w);
    next.at = Math.max(margin, Math.min(1 - margin, at));
    if (i < 4)
      commit({
        ...h,
        sides: outer.map((edge, k) => {
          const { opening, at } = k === i ? next : edge;
          return { opening, at };
        }),
      });
    else
      commit({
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
              setMode(m);
              setStart(undefined);
            }}
          >
            {t(m)}
          </button>
        ))}
        <button disabled={!start} onClick={() => setStart(undefined)}>
          {t("end")}
        </button>
        <button
          disabled={!history.length}
          onClick={() => {
            if (update({ ...h, ...history[history.length - 1] })) {
              setStart(undefined);
              setHistory(history.slice(0, -1));
            }
          }}
        >
          {t("undo")}
        </button>
      </div>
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
      <p>{t(mode === "wall" ? "drawHint" : "openingHint")}</p>
    </div>
  );
}

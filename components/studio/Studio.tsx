"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Layers,
  House as HomeIcon,
  DraftingCompass,
  Plus,
  Calculator,
  ChevronRight,
  MousePointer2,
  Check,
  X,
  Ruler,
  Move,
  Eye,
  Maximize,
  Armchair,
  CookingPot,
  Monitor,
  Leaf,
  Lamp,
  DoorClosed,
  BedDouble,
  BookOpen,
  Box,
  Footprints,
  Link2,
  RotateCw,
  Sofa,
  Table2,
  Trash2,
} from "lucide-react";
import {
  level,
  levels,
  replaceLevel,
  showroom,
  initialPrices,
  kinds,
  place,
  prices,
  quote,
  readSnapshot,
  schema,
  snapshot,
  valid,
  type House,
  type Item,
} from "./model";
import type { mount } from "./scene";
import Plan from "./Plan";
import styles from "./studio.module.css";

const icons = {
  coffee: Table2,
  rug: Box,
  chair: Armchair,
  kitchen: CookingPot,
  desk: Monitor,
  plant: Leaf,
  lamp: Lamp,
  wardrobe: DoorClosed,
  sofa: Sofa,
  table: Table2,
  bed: BedDouble,
  shelf: BookOpen,
};
export default function Studio({
  owner,
  adminBeta = false,
}: {
  owner?: string;
  adminBeta?: boolean;
}) {
  const t = useTranslations("Studio"),
    locale = useLocale();
  const key = owner
    ? (adminBeta ? "studio-admin-beta-v1:" : "studio-v1:") + owner
    : "";
  const [project, setHouse] = useState<House>(showroom);
  const [tab, setTab] = useState<"homeTab" | "itemsTab" | "costTab">("homeTab");
  const [active, setActive] = useState(0);
  const [mode, setMode] = useState<"plan" | "view" | "outside" | "walk">(
    owner ? "view" : "walk",
  );
  const walk = mode === "walk",
    outside = mode === "outside",
    plan = mode === "plan";
  const floors = levels(project),
    house = level(project, active);
  const items = floors.flatMap((f) => f.items);
  function go(n: number) {
    setActive(n);
    select(-1);
    setStatus("");
    if (outside) setMode("view");
  }
  function store(next: House) {
    setHouse(next);
    save(next, rates);
    setStatus("");
    setUrl("");
  }
  function add() {
    store({
      ...project,
      upper: [
        ...(project.upper ?? []),
        { items: [], dark: false, split: false },
      ],
    });
    go(floors.length);
  }
  function drop() {
    if (!window.confirm(t("confirm"))) return;
    store({ ...project, upper: project.upper?.slice(0, -1) });
    go(floors.length - 2);
  }
  const [rates, setRates] = useState(initialPrices);
  const [ready, setReady] = useState(false),
    [invalid, setInvalid] = useState(false),
    [storageError, setStorageError] = useState(false);
  const [selected, select] = useState(-1);
  const [status, setStatus] = useState(""),
    [url, setUrl] = useState(""),
    [gpu, setGpu] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<ReturnType<typeof mount> | null>(null);
  useEffect(() => {
    function load() {
      try {
        if (key) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const saved = JSON.parse(raw);
            setHouse(schema.parse(saved.house));
            setRates(prices.parse(saved.rates));
          }
        } else setHouse(readSnapshot(location.hash.slice(1)));
        setActive(0);
        setInvalid(false);
      } catch {
        if (key) setStorageError(true);
        else setInvalid(true);
      }
      setReady(true);
    }
    load();
    if (!key) {
      window.addEventListener("hashchange", load);
      return () => window.removeEventListener("hashchange", load);
    }
  }, [key]);
  function save(model: House, costs: typeof rates) {
    if (key && !storageError) {
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ house: model, rates: costs }),
        );
      } catch {
        setStorageError(true);
      }
    }
  }
  function update(next?: House, index = selected) {
    if (
      !next ||
      (next.walls?.length ?? 0) > 32 ||
      !valid(replaceLevel(project, active, next))
    ) {
      setStatus(t("blocked"));
      return false;
    }
    store(replaceLevel(project, active, next));
    select(index);
    return true;
  }
  function change(patch: Partial<Item>) {
    update({
      ...house,
      items: house.items.map((v, i) =>
        i === selected ? { ...v, ...patch } : v,
      ),
    });
  }
  const pick = useEffectEvent((index: number, x: number, z: number) => {
    if (!owner) return;
    if (index >= 0) {
      setTab("itemsTab");
      select(index);
      setStatus("");
    } else if (selected >= 0)
      change({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
  });
  const currentModel = useEffectEvent(() => ({
    house: outside ? project : house,
    selected,
  }));
  useEffect(() => {
    const target = canvas.current;
    if (!target || !ready || invalid || plan) return;
    let active = true;
    import("./scene")
      .then(({ mount }) => {
        if (!active) return;
        const model = currentModel();
        engine.current = mount(
          target,
          model.house,
          walk,
          model.selected,
          outside,
          (i, x, z) => pick(i, x, z),
        );
      })
      .catch(() => {
        if (active) setGpu(true);
      });
    return () => {
      active = false;
      engine.current?.dispose();
      engine.current = null;
    };
  }, [
    walk,
    plan,
    outside,
    active,
    floors.length,
    ready,
    invalid,
    house.width,
    house.depth,
  ]);
  useEffect(() => {
    engine.current?.update(
      outside ? project : level(project, active),
      selected,
    );
  }, [project, active, outside, selected]);
  async function share() {
    const href =
      location.origin + "/" + locale + "/house-tour#" + snapshot(project);
    setUrl("");
    try {
      await navigator.clipboard.writeText(href);
      setStatus(t("copied"));
    } catch {
      setUrl(href);
      setStatus("");
    }
  }
  const item = house.items[selected];
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
  const cost = quote(project, rates);
  if (invalid) return <p role="alert">{t("error")}</p>;
  if (!ready) return <div aria-busy="true">…</div>;

  const area = house.width * house.depth * floors.length;
  const viewIcons = {
    view: Box,
    plan: DraftingCompass,
    outside: HomeIcon,
    walk: Footprints,
  };
  const tabs = { homeTab: HomeIcon, itemsTab: Sofa, costTab: Calculator };
  return (
    <div className={styles.studio} data-editor={!!owner}>
      <header>
        <div className={styles.title}>
          <span className={styles.mark}>
            <Box />
          </span>
          <h1>{t(owner ? "title" : "tour")}</h1>
          {adminBeta && <span className={styles.beta}>Beta testy</span>}
          {owner && (
            <span
              className={styles.draft}
              title={t(storageError ? "storage" : "local")}
            >
              <span />
              {t(storageError ? "storage" : "draft")}
            </span>
          )}
        </div>
        {owner ? (
          <button className={styles.primary} onClick={share} title={t("link")}>
            {status === t("copied") ? <Check /> : <Link2 />}
            {t("share")}
          </button>
        ) : (
          <a className={styles.primary} href={`/${locale}/project-request`}>
            {t("request")} <ChevronRight />
          </a>
        )}
      </header>
      {url && (
        <div className={styles.copy}>
          <input
            aria-label={t("link")}
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button aria-label={t("close")} onClick={() => setUrl("")}>
            <X />
          </button>
        </div>
      )}
      <div className={owner ? styles.grid : undefined}>
        <section className={styles.preview}>
          <div className={styles.modes}>
            {(["plan", "view", "outside", "walk"] as const).map((m) => {
              if (!owner && m === "plan") return null;
              const Icon = viewIcons[m];
              return (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  title={t(m)}
                  onClick={() => {
                    setMode(m);
                    setStatus("");
                    if (m === "walk")
                      requestAnimationFrame(() => {
                        canvas.current?.focus({ preventScroll: true });
                        if (window.matchMedia("(pointer:coarse)").matches)
                          canvas.current?.scrollIntoView({ block: "center" });
                      });
                  }}
                >
                  <Icon />
                  {t(m === "walk" ? "walkTab" : m)}
                </button>
              );
            })}
          </div>
          <div className={styles.levels}>
            <Layers />
            <span>{t("levels")}</span>
            {floors.map((_, n) => (
              <button
                key={n}
                aria-pressed={n === active && !outside}
                onClick={() => go(n)}
              >
                {n ? t("floor") + " " + n : t("ground")}
              </button>
            ))}
            {owner && floors.length < 3 && (
              <button title={t("floor")} onClick={add}>
                <Plus />
                {t("floor")}
              </button>
            )}
            {owner && active > 0 && active === floors.length - 1 && (
              <button
                aria-label={t("remove") + " " + t("floor")}
                title={t("remove") + " " + t("floor")}
                onClick={drop}
              >
                <Trash2 />
              </button>
            )}
            <small>
              {house.width} × {house.depth} m
            </small>
          </div>
          {plan && <Plan key={active} house={house} update={update} />}
          <div className={styles.stage} data-walk={walk} hidden={plan}>
            <canvas
              ref={canvas}
              tabIndex={0}
              aria-label={t(walk ? "look" : "drag")}
            />
            <button
              className={styles.expand}
              aria-label={t("full")}
              title={t("full")}
              onClick={(e) => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void e.currentTarget.parentElement?.requestFullscreen?.();
              }}
            >
              <Maximize />
            </button>
            {gpu && <p role="alert">{t("gpu")}</p>}

            {walk && (
              <>
                <div className={styles.pad}>
                  <div
                    data-stick="move"
                    role="group"
                    aria-label={t("moveStick")}
                  >
                    <span>
                      <Move />
                    </span>
                  </div>
                  <div
                    data-stick="look"
                    role="group"
                    aria-label={t("lookStick")}
                  >
                    <span>
                      <Eye />
                    </span>
                  </div>
                </div>
                <div className={styles.lockPrompt} aria-hidden="true">
                  {t("capture")}
                </div>
                <div className={styles.aim} aria-hidden="true" />
              </>
            )}
          </div>

          <div className={styles.hint}>
            {!plan && (
              <p>
                <MousePointer2 />
                {walk ? (
                  <>
                    <span className={styles.keyboard}>{t("look")}</span>
                    <span className={styles.touch}>{t("sticks")}</span>
                  </>
                ) : (
                  t("drag") +
                  " " +
                  (owner && !outside ? t(item ? "move" : "select") : "")
                )}
              </p>
            )}
            <span title={t("area")}>
              <Ruler />
              {area} m²
            </span>
          </div>
        </section>
        {owner && (
          <aside>
            <div className={styles.tabs}>
              {(["homeTab", "itemsTab", "costTab"] as const).map((k) => {
                const Icon = tabs[k];
                return (
                  <button
                    key={k}
                    aria-pressed={tab === k}
                    onClick={() => {
                      setTab(k);
                      if (k !== "itemsTab") select(-1);
                    }}
                  >
                    <Icon />
                    {t(k)}
                  </button>
                );
              })}
            </div>
            <div key={tab} className={styles.inspector}>
              {tab === "homeTab" && (
                <>
                  <section>
                    <h2>{t("layout")}</h2>
                    <div className={styles.dimensions}>
                      {" "}
                      {(["width", "depth"] as const).map((k) => (
                        <label key={k}>
                          {t(k)}
                          <select
                            value={house[k]}
                            onChange={(e) =>
                              update({ ...house, [k]: Number(e.target.value) })
                            }
                          >
                            {Array.from(
                              { length: k === "width" ? 8 : 6 },
                              (_, i) => i + (k === "width" ? 7 : 5),
                            ).map((n) => (
                              <option key={n} value={n}>
                                {n} m
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                      {(["split"] as const).map((k) => (
                        <label key={k}>
                          {t(k)}
                          <input
                            type="checkbox"
                            checked={house[k]}
                            onChange={() =>
                              update({ ...house, [k]: !house[k] })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </section>
                  <section>
                    <h2>{t("materials")}</h2>
                    {(["flooring", "facade"] as const).map((k) => {
                      const current =
                        house[k] ??
                        (k === "facade"
                          ? "cedar"
                          : house.dark
                            ? "walnut"
                            : "oak");
                      return (
                        <div className={styles.material} key={k}>
                          <div>
                            {t(k)}
                            <b>{t(current)}</b>
                          </div>
                          <div className={styles.swatches}>
                            {(k === "flooring"
                              ? ["oak", "walnut", "stone", "concrete"]
                              : ["cedar", "white", "charcoal", "brick"]
                            ).map((value) => (
                              <button
                                key={value}
                                data-surface={value}
                                title={t(value)}
                                aria-label={t(value)}
                                aria-pressed={current === value}
                                onClick={() => {
                                  update({ ...house, [k]: value });
                                  setMode(
                                    k === "flooring" ? "view" : "outside",
                                  );
                                }}
                              >
                                {current === value && <Check />}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </section>
                  <section>
                    <h2>{t("roof")}</h2>
                    <div className={styles.roofs}>
                      {(["gable", "flat", "shed"] as const).map((value, i) => (
                        <button
                          key={value}
                          aria-pressed={(house.roof ?? "gable") === value}
                          onClick={() => {
                            update({ ...house, roof: value });
                            setMode("outside");
                          }}
                        >
                          <svg
                            viewBox="0 0 42 26"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            aria-hidden="true"
                          >
                            <path d="M5 11V23H37V11" />
                            <path
                              strokeWidth="2.5"
                              d={
                                ["M1 12L21 3L41 12", "M1 11H41", "M1 12L41 4"][
                                  i
                                ]
                              }
                            />
                            {i === 2 && <path d="M37 5V12" />}
                          </svg>
                          {t(value)}
                        </button>
                      ))}
                    </div>
                  </section>
                </>
              )}
              {tab === "itemsTab" && (
                <>
                  <section>
                    <h2>
                      {t("onFloor")} <small>{house.items.length}</small>
                    </h2>
                    <select
                      aria-label={t("furniture")}
                      value={selected}
                      onChange={(e) => {
                        setMode("view");
                        select(Number(e.target.value));
                        setStatus("");
                      }}
                    >
                      <option value="-1">{t("selectItem")}</option>
                      {house.items.map((v, i) => (
                        <option key={i} value={i}>
                          {t(v.kind)} {i + 1}
                        </option>
                      ))}
                    </select>

                    {item && (
                      <div className={styles.row}>
                        <b>
                          {t(item.kind)} {selected + 1}
                        </b>
                        <button
                          aria-label={t("close")}
                          onClick={() => select(-1)}
                        >
                          <X />
                        </button>
                        <label>
                          {t("finish")}
                          <select
                            value={item.finish ?? "natural"}
                            onChange={(e) =>
                              change({
                                finish: e.target.value as Item["finish"],
                              })
                            }
                          >
                            {["natural", "sage", "clay", "graphite"].map(
                              (k) => (
                                <option key={k} value={k}>
                                  {t(k)}
                                </option>
                              ),
                            )}
                          </select>
                        </label>
                        <button
                          onClick={() => change({ turn: (item.turn + 1) % 4 })}
                        >
                          <RotateCw />
                          {t("rotate")}
                        </button>
                        <button
                          onClick={() =>
                            update(
                              {
                                ...house,
                                items: house.items.filter(
                                  (_, i) => i !== selected,
                                ),
                              },
                              -1,
                            )
                          }
                        >
                          <Trash2 />
                          {t("remove")}
                        </button>
                      </div>
                    )}
                  </section>
                  <section>
                    <h2>{t("addItem")}</h2>{" "}
                    <div className={styles.catalog}>
                      {kinds.map((k) => {
                        const Icon = icons[k];
                        return (
                          <button
                            key={k}
                            onClick={() => {
                              setMode("view");
                              update(place(house, k), house.items.length);
                            }}
                          >
                            <Icon />
                            {t(k)}
                            <Plus />
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}
              {tab === "costTab" && (
                <section className={styles.rates}>
                  <h2>{t("rates")}</h2>
                  {(["rate", ...kinds] as const).map((k) => (
                    <label key={k}>
                      {t(k)}
                      {k !== "rate" &&
                        " · € × " + items.filter((v) => v.kind === k).length}
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={rates[k]}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const next = prices.safeParse({
                            ...rates,
                            [k]: Number(e.target.value),
                          });
                          if (next.success) {
                            setRates(next.data);
                            save(project, next.data);
                          }
                        }}
                      />
                    </label>
                  ))}
                  <h2>{t("cost")}</h2>
                  <div>
                    {t("base")}
                    <span>{money.format(cost.base)}</span>
                  </div>
                  <div>
                    {t("furniture")}
                    <span>{money.format(cost.furniture)}</span>
                  </div>
                </section>
              )}
            </div>
            <button
              className={styles.summary}
              onClick={() => {
                select(-1);
                setTab("costTab");
              }}
            >
              <span>
                {t("cost")}
                <b>{money.format(cost.total)}</b>
              </span>
              <ChevronRight />
            </button>
          </aside>
        )}
      </div>
      {owner && (
        <footer>
          <span>{t(storageError ? "storage" : "local")}</span>
          <b>ModularHub Europe</b>
        </footer>
      )}
      <div role="status" className={styles.notice}>
        {status && (
          <>
            <span>{status}</span>
            <button aria-label={t("close")} onClick={() => setStatus("")}>
              <X />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

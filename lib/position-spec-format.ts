import type { SpecValue } from "@/lib/project-request-position-specs";

// Spec 0093: tekst jednej wartości pola pozycji, wspólny dla kreatora (komponent kliencki) i widoku
// zapytania u producenta i w adminie (komponenty serwerowe). Zwykły moduł bez "use client", bo
// funkcji z pliku klienckiego nie da się wywołać w komponencie serwerowym.
// `t` to tłumacz przestrzeni `PositionSpecs`.
export type SpecTranslate = (key: string, values?: Record<string, string | number>) => string;

// Grupa etykiet wartości w `PositionSpecs.values`; `null` znaczy, że wartość jest już tekstem
// (klasa energetyczna „A+”).
export const VALUE_GROUPS: Record<string, string | null> = {
  heatSource: "heatSource",
  ventilation: "ventilation",
  energyClassMin: null,
  heater: "heater",
  antechamber: "yesNo",
  waterHeating: "waterHeating",
  placement: "placement",
  inModule: "inModule",
  kitchenScope: "kitchenScope",
  connections: "connections",
  purpose: "purpose",
  climate: "climate",
  kitchenType: "kitchenType",
  equipment: "equipment",
};

// Listy po przecinku, liczby w zapisie języka strony.
export function formatSpecValue(t: SpecTranslate, key: string, value: SpecValue | undefined, locale?: string): string | null {
  if (value === undefined) return null;
  const label = (one: string) => {
    const group = VALUE_GROUPS[key];
    return group ? t(`values.${group}.${one}`) : one;
  };
  if (Array.isArray(value)) return value.length ? value.map(label).join(", ") : null;
  if (key === "infraredPanels") return value === true ? t("values.yesNo.yes") : null;
  if (key === "lengthM" && typeof value === "number") return t("lengthValue", { value: value.toLocaleString(locale) });
  if (typeof value === "number") return value.toLocaleString(locale);
  if (typeof value === "string") return label(value);
  return null;
}

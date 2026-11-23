import { Clock3, ImageOff, MapPin, Ruler } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { Card, Heading, Text } from "@/components/ui";
import { getDefaultProjectVariant } from "@/lib/data/project-variants";
import type { CountryCode, Project } from "@/lib/data/types";
import { resolveProductHref } from "@/lib/product-family-groups";

interface ResultCardProps {
  project: Project;
  countryName: string;
  /** Do budowy linku do /project/[id] (spec 0020 AC-2). */
  locale: string;
  /** Target delivery country from /results's `country` URL param, carried into
   * the /project/[id] link so the legal compliance section there can
   * resolve it (spec 0015 AC-14). */
  countryCode?: CountryCode;
}

function roomsCountBucket(count: number): "one" | "few" | "many" {
  return count === 1 ? "one" : count >= 2 && count <= 4 ? "few" : "many";
}

export function ResultCard({
  project,
  countryName,
  locale,
  countryCode,
}: ResultCardProps) {
  const t = useTranslations("ResultCard");
  const standardLabel = {
    "surowy-zamkniety": t("completionStandard.surowy-zamkniety"),
    deweloperski: t("completionStandard.deweloperski"),
    "pod-klucz": t("completionStandard.pod-klucz"),
    // "katalogowy" (spec 0056 Follow-up): outdoor-tv products render as
    // generic result cards too (AC-5), so this genuinely can be hit here,
    // unlike the dom-only comparison components.
    katalogowy: t("completionStandard.katalogowy"),
  } as const;
  const roomsLabel = project.rooms !== null ? t(`rooms.${roomsCountBucket(project.rooms)}`) : "";
  const countryQuery = countryCode ? `country=${countryCode}` : "";
  const productHref = resolveProductHref(project.family, project.id, locale, project.slug, project.spaSubcategory);
  const href = `${productHref}${countryQuery ? `?${countryQuery}` : ""}`;
  const defaultVariant = getDefaultProjectVariant(project);
  // Sauny (spec 0061) nie mają metrażu/pokoi/kondygnacji ani pozycji
  // kosztowych "w cenie" w bazie — to samo rozumowanie co outdoor-tv niżej.
  const isSauna = project.spaSubcategory === "sauna";
  // Kuchnie ogrodowe (spec 0086): tak samo bez metrażu, pokoi i pozycji "w cenie".
  const isCatalogItem = isSauna || project.family === "outdoor-kitchen";
  // Dokument bez productVariantId dotyczy każdego wariantu (spec 0041 Feature
  // design); karta pyta tylko o istnienie choćby jednego rzutu w ogóle (spec
  // 0044 AC-3), bez zawężania do wybranego wariantu.
  // Spec 0069 AC-5: karta zawsze pokazuje wersję bazową, więc liczą się tylko
  // rzuty bez przypisanej wersji układu (productOptionId).
  const hasFloorPlan = project.documents.some(
    (doc) => doc.purpose === "product_floor_plan" && doc.productOptionId === undefined,
  );
  const floorPlanHref = `${productHref}?${[countryQuery, "zakladka=rzut"].filter(Boolean).join("&")}`;
  // Harmonogram żyje dziś w dniach na wariancie (spec 0041/0042), ale ta karta
  // zachowuje dawny, tygodniowy zapis czasu produkcji (t("leadTime")) — stąd
  // konwersja z powrotem, zamiast zmiany treści komunikatu w czterech językach.
  const produkcjaStage = defaultVariant?.timelineStages.find((stage) => stage.stageKey === "produkcja");
  const montazStage = defaultVariant?.timelineStages.find((stage) => stage.stageKey === "montaz");
  const productionWeeksMax = produkcjaStage?.durationMaxDays ? Math.round(produkcjaStage.durationMaxDays / 7) : 0;

  return (
    <Card
      as="article"
      padding="none"
      surface="v5"
      className="group relative flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md"
    >
      {href && (
        <Link
          href={href}
          className="focus-ring absolute inset-0 z-0 rounded-v5-card"
          aria-label={t("viewDetails", { name: project.name })}
        />
      )}
      <div className="relative aspect-[3/2] overflow-hidden">
        {project.coverImageUrl ? (
          <Image
            src={project.coverImageUrl}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          // Zdjęcie nieustawione (spec 0023 AC-10): łagodny placeholder zamiast
          // pustego <Image src="">, które rzuciłoby błąd.
          <div className="flex size-full items-center justify-center bg-brand-v5-line/40">
            <ImageOff className="size-8 text-brand-v5-muted/50" aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-brand-2 p-brand-3">
        <div className="flex flex-col gap-1">
          <Heading level="h3" surface="v5" className="text-body-l">
            {project.name}
          </Heading>
          <Text tone="muted" surface="v5" className="flex items-center gap-1 text-data">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{project.producerName} · {countryName}</span>
          </Text>
        </div>
        {/* Metraż/pokoje/kondygnacje i system konstrukcyjny są pojęciami domu
            (spec 0056 AC-3: outdoor-tv nie ma żadnej z tych wartości, więc
            karta pokazywałaby same "do ustalenia"/pusty wiersz zamiast
            realnej treści; sauny tak samo, spec 0061) — ta sama zasada
            "sekcja bez treści znika w całości" co na stronie produktu,
            przeniesiona na kafelek wyników. */}
        {project.family !== "outdoor-tv" && !isCatalogItem && (
          <>
            <Text surface="v5" className="font-medium">
              {t("summary", {
                area: project.floorAreaM2 !== null ? t("areaValue", { area: project.floorAreaM2 }) : t("areaUnknown"),
                rooms:
                  project.rooms !== null && project.rooms > 0
                    ? t("roomsValue", { rooms: project.rooms, roomsLabel })
                    : t("roomsUnknown"),
                storeys:
                  project.storeys !== null && project.storeys > 0
                    ? t("storeysValue", { storeys: project.storeys })
                    : t("storeysUnknown"),
              })}
            </Text>
            {defaultVariant && (
              <Text tone="muted" surface="v5" className="text-data">
                {standardLabel[defaultVariant.completionStandard]}
              </Text>
            )}
          </>
        )}
        {hasFloorPlan && (
          <Link
            href={floorPlanHref}
            className="focus-ring relative z-10 flex w-fit items-center gap-1 rounded-data text-data font-medium text-brand-v5-ink underline underline-offset-2"
            aria-label={t("floorPlanLinkLabel", { name: project.name })}
          >
            <Ruler className="size-3.5 shrink-0" aria-hidden="true" />
            {t("floorPlanAvailable")}
          </Link>
        )}
        {/* Spec 0090 AC-22: karta bez ceny, ulubionych i porównania. */}
        {productionWeeksMax > 0 && (
          <Text tone="muted" surface="v5" className="mt-auto flex items-center gap-1 border-t border-brand-v5-line pt-brand-2 text-data">
            <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
            {t("leadTime", {
              productionMin: produkcjaStage?.durationMinDays ? Math.round(produkcjaStage.durationMinDays / 7) : 0,
              productionMax: productionWeeksMax,
              assemblyMin: montazStage?.durationMinDays ?? 0,
              assemblyMax: montazStage?.durationMaxDays ?? 0,
            })}
          </Text>
        )}
      </div>
    </Card>
  );
}

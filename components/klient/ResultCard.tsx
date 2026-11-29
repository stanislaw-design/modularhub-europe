import { ImageOff } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { Card, Heading, Text } from "@/components/ui";
import type { Project } from "@/lib/data/types";
import { resolveProductHref } from "@/lib/product-family-groups";
import { AddToRequestButton } from "./AddToRequestButton";

interface ResultCardProps {
  project: Project;
  /** Do budowy linku do strony produktu (spec 0020 AC-2). */
  locale: string;
}

type FamilyLabelKey = Project["family"] | "sauna";

// Karta ściany inspiracji (spec 0090 AC-11): zdjęcie, nazwa modelu, rodzina i
// metraż. Bez ceny, producenta, ulubionych i porównania. Kraj z adresu nie
// trafia już do linku (stare parametry /results są ignorowane).
export function ResultCard({ project, locale }: ResultCardProps) {
  const t = useTranslations("ResultCard");
  const href = resolveProductHref(project.family, project.id, locale, project.slug, project.spaSubcategory);
  const isSauna = project.spaSubcategory === "sauna";
  const familyKey: FamilyLabelKey = isSauna ? "sauna" : project.family;

  // Sauna nie ma metrażu, więc jej wielkością jest liczba miejsc (ten sam wymiar
  // co jedyny filtr na /sauna, AC-12). Inne rodziny bez metrażu pokazują samą rodzinę.
  const seating = project.saunaTechnicalSpecs?.seatingCapacity ?? null;
  const size =
    project.floorAreaM2 !== null && project.floorAreaM2 > 0
      ? t("areaShort", { area: project.floorAreaM2 })
      : isSauna && seating !== null && seating > 0
        ? t("seatingValue", { count: seating })
        : null;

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
        {/* Spec 0092 AC-2: „Dodaj do zapytania” na zdjęciu, nad linkiem całej karty. */}
        <AddToRequestButton
          item={{
            key: project.id,
            productId: project.id,
            path: href ?? undefined,
            family: project.family,
            name: project.name,
            imageUrl: project.coverImageUrl || undefined,
          }}
        />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-brand-3">
        <Heading level="h3" surface="v5" className="text-body-l">
          {project.name}
        </Heading>
        <Text tone="muted" surface="v5" className="text-data">
          {t(`familyLabel.${familyKey}`)}
          {size && <> · {size}</>}
        </Text>
      </div>
    </Card>
  );
}

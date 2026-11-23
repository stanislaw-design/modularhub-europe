import { ArrowRight, Images, PencilRuler } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { EntryDoorLocation } from "@/lib/observability/analytics-client";

interface EntryDoorsProps {
  locale: string;
  /** Do zdarzenia `entry_door_selected` (spec 0090 AC-20). */
  location: EntryDoorLocation;
}

// Spec 0090 AC-1: dwoje drzwi zamiast karty wyszukiwania. "Mam projekt" prowadzi
// prosto do zapytania, "Szukam pomysłu" na ścianę inspiracji. Te same drzwi
// zamykają stronę (AC-2), więc komponent stoi zawsze na ciemnym tle (zdjęcie hero
// albo pas v5-night); v5-night, v5-paper i amber nie odwracają się w trybie ciemnym.
// Klik liczy AnalyticsTracker z atrybutów data, bez onClick w komponencie serwerowym.
export async function EntryDoors({ locale, location }: EntryDoorsProps) {
  const t = await getTranslations("EntryDoors");
  const doors = [
    {
      door: "project",
      href: `/${locale}/project-request`,
      icon: PencilRuler,
      className:
        "bg-brand-v5-amber text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong",
      descriptionClass: "text-brand-v5-amber-foreground/80",
    },
    {
      door: "idea",
      href: `/${locale}/results`,
      icon: Images,
      className:
        "border border-brand-v5-paper/30 bg-brand-v5-night/55 text-brand-v5-paper backdrop-blur-md hover:border-brand-v5-paper/60 hover:bg-brand-v5-night/70",
      descriptionClass: "text-brand-v5-paper/75",
    },
  ] as const;

  return (
    <ul className="grid w-full grid-cols-1 gap-brand-2 sm:grid-cols-2 sm:gap-brand-3">
      {doors.map(({ door, href, icon: Icon, className, descriptionClass }) => (
        <li key={door} className="flex">
          <Link
            href={href}
            data-entry-door={door}
            data-entry-location={location}
            className={`focus-ring group flex w-full flex-col gap-brand-2 rounded-v5-panel p-brand-3 text-left transition-colors sm:p-brand-4 ${className}`}
          >
            <span className="flex items-center justify-between gap-brand-2">
              <Icon className="size-6 shrink-0" aria-hidden="true" />
              <ArrowRight
                className="size-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
            <span className="font-display text-h3 leading-tight font-bold tracking-tight">{t(`${door}.title`)}</span>
            <span className={`text-body ${descriptionClass}`}>{t(`${door}.description`)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

import { ArrowRight, ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { Card, Heading, Stack, Text } from "@/components/ui";

export interface DashboardProjectCard {
  id: string;
  href: string;
  name: string;
  // Etykieta „Nowe” przy projekcie, którego ta osoba jeszcze nie otworzyła.
  newLabel?: string;
  // Np. „🇩🇪 Niemcy · 28 domów · Dom, Spa modułowe”.
  meta: string;
  deadline: string;
  // Tekstowe wyróżnienie terminu w ciągu 3 dni („za 2 dni”, „dziś”), nie sam kolor.
  deadlineSoon?: string;
}

interface ProducerDashboardProjectsProps {
  heading: string;
  seeAll: { label: string; href: string };
  projects: DashboardProjectCard[];
  // Stan bez projektów: zdanie i link (tablica albo moce produkcyjne).
  empty: { message: string; linkLabel: string; href: string };
}

const LINK_CLASS =
  "focus-ring inline-flex min-h-11 items-center gap-brand-1 rounded-data text-data font-medium text-brand-foundation-navy hover:underline";

// Sekcja „ModularProjects” na pulpicie producenta (spec 0089 AC-2 do AC-5): najwyżej trzy
// projekty do wyceny jako jedna lista, każdy wiersz jest jednym linkiem do szczegółu. Teksty
// składa strona. Żadnych danych kontaktowych inwestora.
export function ProducerDashboardProjects({ heading, seeAll, projects, empty }: ProducerDashboardProjectsProps) {
  return (
    <section>
      <Stack gap={1}>
        <div className="flex flex-wrap items-center justify-between gap-x-brand-3">
          <Heading level="h2" className="text-body-l">
            {heading}
          </Heading>
          {projects.length > 0 && (
            <Link href={seeAll.href} className={LINK_CLASS}>
              {seeAll.label}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {projects.length === 0 ? (
          <Card padding="md">
            <Text tone="muted">{empty.message}</Text>
            <Link href={empty.href} className={LINK_CLASS}>
              {empty.linkLabel}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Card>
        ) : (
          <Card padding="none" className="overflow-hidden">
            <ul className="flex flex-col divide-y divide-brand-steel/60">
              {projects.map((project) => (
                <li key={project.id}>
                  <Link
                    href={project.href}
                    className="focus-ring group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-steel/20 sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-x-brand-3 gap-y-1 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <Text className="font-medium">
                          <span className="break-words">{project.name}</span>
                          {project.newLabel && (
                            <span className="ml-2 inline-flex items-center rounded-data bg-brand-foundation-navy px-1.5 align-[0.125rem] text-label font-semibold leading-5 text-brand-warm-white">
                              {project.newLabel}
                            </span>
                          )}
                        </Text>
                        <Text tone="muted" className="text-data">
                          {project.meta}
                        </Text>
                      </div>
                      <div className="shrink-0 text-data sm:text-right">
                        <Text tone="muted" className="text-data">
                          {project.deadline}
                        </Text>
                        {project.deadlineSoon && (
                          <Text className="inline-flex items-center gap-1 text-data font-semibold">
                            <Clock className="size-3.5 text-status-conditional" aria-hidden="true" />
                            {project.deadlineSoon}
                          </Text>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-brand-technical-graphite" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Stack>
    </section>
  );
}

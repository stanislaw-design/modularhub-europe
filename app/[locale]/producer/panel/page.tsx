import { getTranslations } from "next-intl/server";
import { ProducerDashboardProjects, type DashboardProjectCard } from "@/components/producent/ProducerDashboardProjects";
import { ProducerProfileChecklist, type ChecklistTask } from "@/components/producent/ProducerProfileChecklist";
import { ProducerReactionList, type ReactionRow } from "@/components/producent/ProducerReactionList";
import { ProducerStatTiles } from "@/components/producent/ProducerStatTiles";
import { Button, Heading, Stack, Text } from "@/components/ui";
import {
  getProducerCertifications,
  getProducerIdForUser,
  getProducerProfile,
  getProducerVolumeVerificationStatus,
} from "@/lib/db/queries";
import { daysUntil } from "@/lib/age-in-days";
import { requirePanelProducerSession } from "@/lib/panel-session";
import {
  getActiveQuotesCount,
  getBoardWithoutQuoteCount,
  getDashboardModularProjects,
  getDeadlineSoonRequests,
  getProductCompleteness,
  getUnopenedBoardCount,
  getUnseenQuoteDecisions,
  summarizeProducts,
} from "@/lib/producer-panel-summary";


// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Termin w ciągu tylu dni dostaje wyróżnienie tekstem na karcie (spec 0089 AC-3).
const DEADLINE_SOON_DAYS = 3;
// Widoczne wiersze listy akcji, reszta pod „Pokaż więcej” (AC-8).
const VISIBLE_ACTIONS = 3;

interface NamedProject {
  isPlatformOwned: boolean;
  title: string | null;
  countryName: string;
  unitCount: number;
}

// Pulpit producenta wokół ModularProjects (spec 0089, wcześniej 0074 AC-3 do AC-6): lista
// „Najważniejsze akcje”, trzy najnowsze projekty do wyceny, kafelki i karta "Dokończ profil".
// Wszystkie odczyty dostają producerId i userId z sesji (AC-13). Zapytania o produkt
// (bulk_product_inquiry) i stare zapytania nie trafiają na pulpit (AC-1, AC-6).
export default async function ProducerPanelPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const selfHref = `/${locale}/producer/panel`;
  const [session, t, tOptions, tHelpTutorials] = await Promise.all([
    requirePanelProducerSession(locale, selfHref),
    getTranslations("ProducerPanelPage"),
    getTranslations("ProjectOptions"),
    getTranslations("HelpTutorials"),
  ]);

  const producerId = await getProducerIdForUser(session.user.id);
  const profile = producerId ? await getProducerProfile(producerId) : null;

  if (!producerId || !profile) {
    return (
      <Stack gap={4}>
        <Heading level="h1">{t("heading")}</Heading>
        <Text tone="muted">{t("noProfile")}</Text>
      </Stack>
    );
  }

  const userId = session.user.id;
  const [
    verificationStatus,
    boardCount,
    unopenedCount,
    dashboardProjects,
    deadlineSoon,
    decisions,
    activeQuotes,
    completeness,
    certifications,
  ] = await Promise.all([
    getProducerVolumeVerificationStatus(producerId),
    getBoardWithoutQuoteCount(producerId),
    getUnopenedBoardCount(producerId, userId),
    getDashboardModularProjects(producerId, userId),
    getDeadlineSoonRequests(producerId),
    getUnseenQuoteDecisions(producerId),
    getActiveQuotesCount(producerId),
    getProductCompleteness(producerId),
    getProducerCertifications(producerId),
  ]);
  const verification = verificationStatus ?? "not_submitted";
  const approved = verification === "approved";

  const base = `/${locale}/producer/panel`;
  const products = summarizeProducts(completeness);
  const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  // Nazwa projektu jak na tablicy: tytuł projektu własnego ModularHub, w innym razie kraj.
  const projectName = (project: NamedProject) =>
    project.isPlatformOwned && project.title ? project.title : project.countryName;
  const units = (project: NamedProject) => t("projectUnits", { count: project.unitCount });
  const projectDetail = (project: NamedProject) => `${projectName(project)} · ${units(project)}`;

  // AC-7: grupy w stałej kolejności: wybrana oferta, termin mija, odrzucona oferta, moce.
  const rows: ReactionRow[] = [];
  for (const decision of decisions) {
    if (decision.outcome !== "accepted") continue;
    rows.push({
      key: `accepted-${decision.requestId}`,
      tone: "decision",
      title: decision.isPlatformOwned ? t("decisionAcceptedPlatformTitle") : t("decisionAcceptedTitle"),
      detail: projectDetail(decision),
      href: `${base}/board/${decision.requestId}`,
      cta: t("reactionCtaWin"),
    });
  }
  for (const project of deadlineSoon) {
    const days = daysUntil(project.deadlineAt);
    rows.push({
      key: `deadline-${project.id}`,
      tone: "action",
      title: days === 0 ? t("deadlineTodayTitle") : t("deadlineDaysTitle", { days }),
      detail: projectDetail(project),
      href: `${base}/board/${project.id}`,
      cta: t("reactionCtaQuote"),
    });
  }
  for (const decision of decisions) {
    if (decision.outcome !== "rejected") continue;
    rows.push({
      key: `rejected-${decision.requestId}`,
      tone: "info",
      title: decision.isPlatformOwned ? t("decisionRejectedPlatformTitle") : t("decisionRejectedTitle"),
      detail: projectDetail(decision),
      href: `${base}/board/${decision.requestId}`,
      cta: t("reactionCtaResult"),
    });
  }
  if (!approved) {
    const capacityTitle = {
      not_submitted: t("capacityNotSubmitted"),
      pending: t("capacityPending"),
      rejected: t("capacityRejected"),
      approved: "",
    }[verification];
    rows.push({ key: "capacity", tone: "warning", title: capacityTitle, href: `${base}/capacity`, cta: t("reactionCtaCapacity") });
  }

  // Kraj w linijce szczegółu, tylko gdy nie jest już nazwą projektu (zapytanie klienta). Bez emoji
  // flagi: Windows rysuje je jako litery („PL”).
  const countryLabel = (project: NamedProject) =>
    projectName(project) === project.countryName ? "" : project.countryName;

  // AC-2, AC-3: karty projektów z nazwą, etykietą „Nowe”, liczbą domów, rodzinami i terminem.
  const projectCards: DashboardProjectCard[] = dashboardProjects.map((project) => {
    const days = daysUntil(project.deadlineAt);
    const families = project.families.map((family) => tOptions(`family.${family}`)).join(", ");
    let deadlineSoonText: string | undefined;
    if (days <= DEADLINE_SOON_DAYS) {
      deadlineSoonText = days === 0 ? t("projectsDeadlineToday") : t("projectsDeadlineDays", { days });
    }
    return {
      id: project.id,
      href: `${base}/board/${project.id}`,
      name: projectName(project),
      newLabel: project.unopened ? t("projectsNew") : undefined,
      meta: [countryLabel(project), units(project), families].filter(Boolean).join(" · "),
      deadline: t("projectsDeadline", { date: dateFormatter.format(project.deadlineAt) }),
      deadlineSoon: deadlineSoonText,
    };
  });
  // AC-4: producent bez zatwierdzonych mocy i bez żadnego projektu dostaje zdanie o mocach.
  const projectsEmpty =
    !approved && boardCount === 0
      ? { message: t("projectsLocked"), linkLabel: t("projectsLockedLink"), href: `${base}/capacity` }
      : { message: t("projectsEmpty"), linkLabel: t("projectsEmptyLink"), href: `${base}/board` };

  const tasks: ChecklistTask[] = [
    { key: "company", label: t("taskCompany"), done: profile.technology !== null, href: `${base}/settings` },
    { key: "capacity", label: t("taskCapacity"), done: approved, href: `${base}/capacity` },
    { key: "certificate", label: t("taskCertificate"), done: certifications.length > 0, href: `${base}/settings` },
    { key: "products", label: t("taskProducts"), done: products.incompleteCount === 0, href: `${base}/products` },
  ];
  const doneCount = tasks.filter((task) => task.done).length;

  return (
    <Stack gap={4}>
      {/* Tytuł „Pulpit” tylko dla czytników ekranu: widoczne powitanie wystarcza, a strona dalej ma
          jeden nagłówek h1. */}
      <Heading level="h1" className="sr-only">
        {t("heading")}
      </Heading>
      <div className="flex flex-wrap items-center justify-between gap-brand-3">
        <Text className="text-body-l font-medium">{t("greeting", { company: profile.name })}</Text>
        <Button as="a" href={`${base}/project`} size="md">
          {t("addProduct")}
        </Button>
      </div>

      <div className="grid items-start gap-brand-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-brand-4">
        <Stack gap={5}>
          <ProducerReactionList
            heading={t("reactionHeading")}
            emptyMessage={t("reactionEmpty")}
            rows={rows}
            visibleCount={VISIBLE_ACTIONS}
            showMoreLabel={t("reactionShowMore", { count: Math.max(0, rows.length - VISIBLE_ACTIONS) })}
          />
          <ProducerDashboardProjects
            heading={t("projectsHeading")}
            seeAll={{ label: t("projectsSeeAll", { count: boardCount }), href: `${base}/board` }}
            projects={projectCards}
            empty={projectsEmpty}
          />
          <ProducerStatTiles
            tiles={[
              {
                key: "board",
                label: t("tileBoard"),
                value: boardCount,
                detail: unopenedCount > 0 ? t("tileBoardNew", { count: unopenedCount }) : undefined,
                href: `${base}/board`,
              },
              {
                key: "quotes",
                label: t("tileQuotes"),
                value: activeQuotes,
                detail: t("tileQuotesDetail"),
                href: `${base}/board-quotes`,
              },
              {
                key: "products",
                label: t("tileProducts"),
                value: products.publishedCount,
                detail: products.incompleteCount > 0 ? t("tileProductsDetail", { count: products.incompleteCount }) : undefined,
                href: `${base}/products`,
              },
            ]}
          />
        </Stack>
        <ProducerProfileChecklist
          heading={t("checklistHeading")}
          progressLabel={t("checklistProgress", { done: doneCount, total: tasks.length })}
          tasks={tasks}
          guide={{ href: `${base}/help/getting-started?src=dashboard`, label: tHelpTutorials("profileGuideLink") }}
        />
      </div>
    </Stack>
  );
}

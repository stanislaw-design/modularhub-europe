import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card, Heading, Stack, Text } from "@/components/ui";

export interface ChecklistTask {
  key: string;
  label: string;
  done: boolean;
  href: string;
}

interface ProducerProfileChecklistProps {
  heading: string;
  progressLabel: string;
  tasks: ChecklistTask[];
  // Spec 0091 AC-18: link do poradnika „Jak uzupełnić profil” pod listą zadań.
  guide?: { href: string; label: string };
}

// Karta "Dokończ profil" (spec 0074 AC-6): pasek postępu i lista zadań.
// Zrobione zadania mają znaczek, są wyciszone (bez przekreślenia, które czyta się jak „anulowane”) i nie są linkami, niezrobione prowadzą do
// właściwego ekranu. Gdy wszystko jest zrobione, karta się nie renderuje.
export function ProducerProfileChecklist({ heading, progressLabel, tasks, guide }: ProducerProfileChecklistProps) {
  const doneCount = tasks.filter((task) => task.done).length;
  if (doneCount === tasks.length) return null;

  return (
    <Card padding="md">
      <Stack gap={2}>
        <Heading level="h2" className="text-body-l">
          {heading}
        </Heading>
        <div>
          <Text tone="muted" className="text-label">
            {progressLabel}
          </Text>
          <div
            role="progressbar"
            aria-label={heading}
            aria-valuemin={0}
            aria-valuemax={tasks.length}
            aria-valuenow={doneCount}
            aria-valuetext={progressLabel}
            className="mt-1 h-2 overflow-hidden rounded-full bg-brand-steel/40"
          >
            <div className="h-full bg-status-approved" style={{ width: `${(doneCount / tasks.length) * 100}%` }} />
          </div>
        </div>
        <ul className="flex flex-col">
          {tasks.map((task) => (
            <li key={task.key}>
              {task.done ? (
                <div className="flex min-h-11 items-center gap-2 text-brand-technical-graphite">
                  <Check className="size-4 shrink-0 text-status-approved" aria-hidden="true" />
                  <span className="text-data">{task.label}</span>
                </div>
              ) : (
                <Link
                  href={task.href}
                  className="focus-ring flex min-h-11 items-center gap-2 rounded-data text-data font-medium text-brand-foundation-navy hover:underline"
                >
                  <span className="size-4 shrink-0 rounded-full border border-brand-technical-graphite" aria-hidden="true" />
                  <span className="flex-1">{task.label}</span>
                  <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ul>
        {guide && (
          <Link
            href={guide.href}
            className="focus-ring flex min-h-11 w-fit items-center gap-1 rounded-data text-data font-medium underline underline-offset-4"
          >
            {guide.label}
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        )}
      </Stack>
    </Card>
  );
}

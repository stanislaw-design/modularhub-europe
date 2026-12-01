"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approveGroup, rejectGroup } from "@/lib/project-request-review-actions";
import { REVIEW_DEADLINE_DAYS, REVIEW_NOTE_MAX_LENGTH, REVIEW_NOTE_MIN_LENGTH } from "@/lib/project-request-statuses";

export interface ReviewGatePosition {
  id: string;
  positionIndex: number;
  label: string;
  unitCount: number;
  matchedCount: number;
  pending: boolean;
}

interface ReviewGateSectionProps {
  groupId: string;
  currentId: string;
  positions: ReviewGatePosition[];
  // Adres listy zapytań; szczegół pozycji (z jej wyjątkami) to `${listHref}/{id}`. Tekst, nie
  // funkcja, bo strona serwerowa nie może przekazać funkcji do komponentu klienckiego.
  listHref: string;
}

// Spec 0094 AC-7, AC-8, AC-10: blok "Zatwierdzenie" przy zapytaniu czekającym na decyzję.
// Decyzja dotyczy całej inwestycji; treści zapytania admin tu nie edytuje.
export function ReviewGateSection({ groupId, currentId, positions, listHref }: ReviewGateSectionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");

  const waiting = positions.filter((position) => position.pending);
  const withoutMatch = waiting.filter((position) => position.matchedCount === 0);
  const noteLength = note.trim().length;
  const noteValid = noteLength >= REVIEW_NOTE_MIN_LENGTH && noteLength <= REVIEW_NOTE_MAX_LENGTH;

  function approve() {
    setError(null);
    startTransition(async () => {
      const result = await approveGroup(groupId);
      if (!result.ok) {
        setError(result.message ?? "Nie udało się zatwierdzić.");
        router.refresh();
        return;
      }
      router.refresh();
    });
  }

  function reject() {
    setError(null);
    startTransition(async () => {
      const result = await rejectGroup(groupId, note);
      if (!result.ok) {
        setError(result.message ?? "Nie udało się odrzucić.");
        router.refresh();
        return;
      }
      setRejecting(false);
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="review-gate-heading" className="flex flex-col gap-brand-3 rounded-card border border-status-conditional p-brand-4">
      <div>
        <h2 id="review-gate-heading" className="text-h3 font-semibold">
          Zatwierdzenie
        </h2>
        <p className="text-data text-brand-technical-graphite">
          Inwestor nie ma zatwierdzonej weryfikacji B2B. Producenci nie widzą tego zapytania, dopóki go nie zatwierdzisz. Po zatwierdzeniu
          wychodzą maile do dopasowanych producentów, a termin ofert to {REVIEW_DEADLINE_DAYS} dni od zatwierdzenia. Decyzja dotyczy całej
          inwestycji.
        </p>
      </div>

      <ul className="flex flex-col gap-brand-1">
        {positions.map((position) => (
          <li key={position.id} className="flex flex-wrap items-baseline gap-brand-2">
            <a
              href={`${listHref}/${position.id}?kind=request`}
              aria-current={position.id === currentId ? "page" : undefined}
              className="focus-ring rounded-data text-brand-passage-blue underline"
            >
              {position.positionIndex}. {position.label}, {position.unitCount} szt.
            </a>
            {position.pending ? (
              <span className={position.matchedCount === 0 ? "font-medium text-status-conditional" : "text-brand-technical-graphite"}>
                {position.matchedCount === 0
                  ? "żaden producent nie widzi tej pozycji"
                  : `dopasowanych producentów: ${position.matchedCount}`}
              </span>
            ) : (
              <span className="text-brand-technical-graphite">już rozpatrzona</span>
            )}
          </li>
        ))}
      </ul>

      {withoutMatch.length > 0 && (
        <p role="status" className="text-data font-medium text-status-conditional">
          Nie zatwierdzisz, dopóki każda czekająca pozycja ma choć jednego producenta. Dodaj producenta wyjątkiem w sekcji poniżej (otwórz
          pozycję) albo odrzuć inwestycję.
        </p>
      )}

      {waiting.length === 0 ? (
        <p role="status" className="text-body">
          Ta inwestycja jest już rozpatrzona.
        </p>
      ) : rejecting ? (
        <div className="flex flex-col gap-brand-2 rounded-card border border-brand-steel p-brand-3">
          <label className="flex flex-col gap-brand-1 text-data font-medium">
            Notatka dla inwestora (obowiązkowa, co najmniej {REVIEW_NOTE_MIN_LENGTH} znaków)
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={REVIEW_NOTE_MAX_LENGTH}
              rows={4}
              className="focus-ring rounded-data border border-brand-steel bg-white px-brand-2 py-brand-1 font-normal"
            />
          </label>
          <p className="text-label text-brand-technical-graphite">
            Notatka trafi do inwestora w mailu i w jego panelu. Nie wpisuj danych innych osób. Producenci jej nie zobaczą.
          </p>
          <div className="flex gap-brand-2">
            <button
              type="button"
              disabled={isPending || !noteValid}
              onClick={reject}
              className="focus-ring rounded-data bg-brand-foundation-navy px-brand-3 py-brand-1 text-data font-medium text-brand-warm-white disabled:opacity-50"
            >
              {isPending ? "Odrzucam…" : "Odrzuć inwestycję"}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setRejecting(false)}
              className="focus-ring rounded-data border border-brand-steel px-brand-3 py-brand-1 text-data font-medium"
            >
              Anuluj
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-brand-2">
          <button
            type="button"
            disabled={isPending || withoutMatch.length > 0}
            onClick={approve}
            className="focus-ring rounded-data bg-brand-foundation-navy px-brand-3 py-brand-1 text-data font-medium text-brand-warm-white disabled:opacity-50"
          >
            {isPending ? "Zatwierdzam…" : "Zatwierdź"}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => setRejecting(true)}
            className="focus-ring rounded-data border border-brand-steel px-brand-3 py-brand-1 text-data font-medium"
          >
            Odrzuć
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-data text-status-error">
          {error}
        </p>
      )}
    </section>
  );
}

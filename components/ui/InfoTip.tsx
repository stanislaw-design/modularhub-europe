"use client";

import { type PointerEvent, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { tv } from "@/lib/tv";

const infoTip = tv({
  slots: {
    root: "inline-flex",
    button:
      "focus-ring inline-flex size-6 items-center justify-center rounded-data text-brand-technical-graphite hover:text-brand-foundation-navy",
    bubble:
      "fixed left-0 top-0 z-50 w-max max-w-[min(20rem,calc(100vw-1rem))] rounded-data border border-brand-steel bg-brand-warm-white p-brand-2 text-left font-sans text-data font-normal normal-case tracking-normal text-brand-foundation-navy shadow-lg",
  },
});

const GAP_PX = 8;
const EDGE_PX = 8;
const HOVER_CLOSE_DELAY_MS = 150;

// Urządzenie z myszką: dymek po najechaniu i fokusie. Pozostałe (dotyk): otwierany stuknięciem.
function hasFinePointer(): boolean {
  return window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;
}

// Spec 0095 AC-19: przycisk ⓘ z krótką pomocą przy polu. `field` to nazwa pola (do nazwy
// przycisku), `fieldId` to element, którego dymek nie może zasłonić: dymek stoi nad przyciskiem,
// a gdy tam brak miejsca, pod tym polem.
export function InfoTip({
  field,
  text,
  fieldId,
  className,
}: {
  field: string;
  text: string;
  fieldId?: string;
  className?: string;
}) {
  const t = useTranslations("InfoTip");
  const styles = infoTip();
  const bubbleId = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  // Fokus przywracany po zamknięciu nie może od razu otworzyć dymka na nowo.
  const restoringFocusRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  }, []);

  const restoreFocus = useCallback(() => {
    restoringFocusRef.current = true;
    buttonRef.current?.focus({ preventScroll: true });
    restoringFocusRef.current = false;
  }, []);

  useEffect(() => cancelClose, [cancelClose]);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const button = buttonRef.current;
      const bubble = bubbleRef.current;
      if (!button || !bubble) return;
      const anchor = button.getBoundingClientRect();
      const { width, height } = bubble.getBoundingClientRect();
      const above = anchor.top - height - GAP_PX;
      const field = fieldId ? document.getElementById(fieldId) : null;
      const top = above >= EDGE_PX ? above : Math.max(anchor.bottom, field?.getBoundingClientRect().bottom ?? 0) + GAP_PX;
      const maxLeft = document.documentElement.clientWidth - width - EDGE_PX;
      const left = Math.max(EDGE_PX, Math.min(anchor.left + anchor.width / 2 - width / 2, maxLeft));
      bubble.style.top = `${top}px`;
      bubble.style.left = `${left}px`;
    }
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, fieldId, text]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      restoreFocus();
    }
    function onClick(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target : null;
      if (target && rootRef.current?.contains(target)) return;
      setOpen(false);
      // Klik w inne pole albo link zostawia fokus tam, gdzie użytkownik kliknął.
      if (!target?.closest("a, button, input, select, textarea, label, [tabindex]")) restoreFocus();
    }
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [open, restoreFocus]);

  function handlePointerEnter(event: PointerEvent) {
    if (event.pointerType !== "mouse" || !hasFinePointer()) return;
    cancelClose();
    setOpen(true);
  }

  // Krótka zwłoka, żeby dało się przejechać myszką z przycisku na dymek.
  function handlePointerLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse" || !hasFinePointer()) return;
    cancelClose();
    closeTimerRef.current = setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY_MS);
  }

  return (
    <span
      ref={rootRef}
      className={styles.root({ className })}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.button()}
        aria-label={t("label", { field })}
        aria-describedby={bubbleId}
        onFocus={() => {
          if (!restoringFocusRef.current && hasFinePointer()) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={() => {
          cancelClose();
          setOpen((current) => (hasFinePointer() ? true : !current));
        }}
      >
        <Info className="size-4" aria-hidden="true" />
      </button>
      <span ref={bubbleRef} id={bubbleId} role="tooltip" className={styles.bubble({ className: open ? "block" : "hidden" })}>
        {text}
      </span>
    </span>
  );
}

"use client";

import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";

interface TutorialScreenshotProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  title: string;
  // Pierwszy zrzut strony ładujemy od razu, reszta leniwie.
  priority?: boolean;
}

// Spec 0091 AC-8: zrzut zmniejsza się do szerokości ekranu, a kliknięcie (albo Enter) otwiera go
// w pełnym rozmiarze w oknie zamykanym przyciskiem, Escape i kliknięciem obok.
export function TutorialScreenshot({ src, alt, width, height, title, priority }: TutorialScreenshotProps) {
  const t = useTranslations("HelpTutorials");
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("zoom", { title })}
        className="focus-ring block w-full cursor-zoom-in overflow-hidden rounded-card border border-brand-steel"
      >
        {/* unoptimized: zrzut jest już gotowym PNG w repo, a limit /_next/image bywa wyczerpany. */}
        <Image src={src} alt={alt} width={width} height={height} unoptimized priority={priority} className="h-auto w-full" />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} transition className="relative z-40" aria-label={t("zoomDialogLabel", { title })}>
        <DialogBackdrop transition className="fixed inset-0 bg-black/80 transition duration-150 ease-out data-[closed]:opacity-0" />
        <div className="fixed inset-0 flex items-center justify-center overflow-auto p-brand-2">
          <DialogPanel transition className="relative max-w-full transition duration-150 ease-out data-[closed]:scale-95 data-[closed]:opacity-0">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("closeZoom")}
              className="focus-ring absolute right-2 top-2 z-10 rounded-data bg-black/70 p-1 text-white hover:bg-black"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            <Image src={src} alt={alt} width={width} height={height} unoptimized className="h-auto max-h-[92vh] w-auto max-w-full rounded-card" />
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}

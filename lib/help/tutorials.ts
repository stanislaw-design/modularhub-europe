// Spec 0091: poradniki krok po kroku w Pomocy producenta. Treść jest w kodzie (decyzja specu),
// dziś tylko po polsku; inny język dostaje polską treść z notką (AC-9). Nazwy przycisków, pól
// i pozycji menu w **pogrubieniu** brzmią dokładnie jak w `messages/pl.json` (AC-7, AC-16).
// Zrzuty robi `npm run help:screenshots` (scripts/help-screenshots.ts) według `step.id`, a plik
// każdego kroku to `public/help/<rola>/<slug>/<NN>.png` (AC-10, AC-13).

export type HelpRole = "producer" | "client";
export type TutorialSlug = "getting-started" | "first-offer";

export const TUTORIAL_SLUGS: readonly TutorialSlug[] = ["getting-started", "first-offer"];
export const TUTORIAL_IMAGE_WIDTH = 1440;
export const TUTORIAL_IMAGE_HEIGHT = 900;

export interface TutorialAction {
  // Jedna czynność; **pogrubienie** oznacza nazwę z panelu.
  text: string;
  // Numer znacznika na zrzucie; brak = czynność bez znacznika.
  marker?: number;
}

export interface TutorialStep {
  // Stabilny identyfikator; z niego plan zrzutów w skrypcie, kolejność daje kotwicę i plik.
  id: string;
  title: string;
  actions: TutorialAction[];
  note?: string;
  image: { src: string; alt: string; width: number; height: number };
}

export interface Tutorial {
  slug: TutorialSlug;
  role: HelpRole;
  title: string;
  summary: string;
  minutes: number;
  intro: string;
  steps: TutorialStep[];
  next: string[];
}

type StepDraft = Omit<TutorialStep, "image"> & { alt: string };
type TutorialDraft = Omit<Tutorial, "steps"> & { steps: StepDraft[] };

export function tutorialImageSrc(role: HelpRole, slug: TutorialSlug, index: number): string {
  return `/help/${role}/${slug}/${String(index + 1).padStart(2, "0")}.png`;
}

export function tutorialStepAnchor(index: number): string {
  return `krok-${index + 1}`;
}

function build(draft: TutorialDraft): Tutorial {
  return {
    ...draft,
    steps: draft.steps.map(({ alt, ...step }, index) => ({
      ...step,
      image: {
        src: tutorialImageSrc(draft.role, draft.slug, index),
        alt,
        width: TUTORIAL_IMAGE_WIDTH,
        height: TUTORIAL_IMAGE_HEIGHT,
      },
    })),
  };
}

const GETTING_STARTED = build({
  slug: "getting-started",
  role: "producer",
  title: "Jak zacząć: uzupełnij profil firmy",
  summary: "Dane firmy, certyfikaty i moce produkcyjne, czyli wszystko, czego potrzebuje zespół ModularHub, żeby Cię zweryfikować.",
  minutes: 10,
  intro:
    "Przygotuj pełną nazwę firmy, listę certyfikatów, kraje, do których dostarczasz, oraz to, ile domów miesięcznie produkujesz. Profil możesz wypełniać na raty, każda sekcja zapisuje się osobno.",
  steps: [
    {
      id: "settings-open",
      title: "Otwórz Ustawienia firmy",
      actions: [
        { text: "Na dole paska po lewej kliknij przycisk z nazwą swojej firmy. Otworzy się menu konta.", marker: 1 },
        { text: "Wybierz **Ustawienia firmy**.", marker: 2 },
      ],
      alt: "Panel producenta z otwartym menu konta na dole paska bocznego. Znacznik 1 wskazuje przycisk z nazwą firmy, znacznik 2 pozycję Ustawienia firmy.",
    },
    {
      id: "company-data",
      title: "Uzupełnij dane firmy",
      actions: [
        { text: "**Nazwa firmy**: pełna nazwa, którą zobaczy zespół ModularHub.", marker: 1 },
        { text: "**Technologia**: wybierz technologię, w której budujesz.", marker: 2 },
        { text: "Kliknij **Zapisz zmiany**. Pod przyciskiem pojawi się **Zapisano.**", marker: 3 },
      ],
      alt: "Strona Ustawienia firmy z sekcją Dane firmy. Znacznik 1 wskazuje pole Nazwa firmy, znacznik 2 listę Technologia, znacznik 3 przycisk Zapisz zmiany.",
    },
    {
      id: "certificate",
      title: "Dodaj certyfikaty",
      actions: [
        { text: "Przewiń do sekcji **Certyfikaty firmy** i wpisz **Nazwa certyfikatu**.", marker: 1 },
        { text: "Jeśli chcesz, podaj wystawcę w polu **Wystawca (opcjonalnie)**.", marker: 2 },
        { text: "Kliknij **Dodaj certyfikat**. Kolejne certyfikaty dodajesz tak samo.", marker: 3 },
      ],
      note: "Certyfikaty są widoczne publicznie. Dopóki platforma ich nie potwierdzi, mają oznaczenie **Deklaracja producenta, niepotwierdzona**.",
      alt: "Sekcja Certyfikaty firmy z formularzem nowego certyfikatu. Znacznik 1 wskazuje pole Nazwa certyfikatu, znacznik 2 pole Wystawca, znacznik 3 przycisk Dodaj certyfikat.",
    },
    {
      id: "capacity-countries",
      title: "Otwórz Moce produkcyjne i wybierz kraje dostawy",
      actions: [
        { text: "W pasku po lewej kliknij **Moce produkcyjne**.", marker: 1 },
        { text: "W sekcji **Kraje dostawy** zaznacz kraje, do których dostarczasz.", marker: 2 },
      ],
      note: "Kraje dostawy to deklaracja informacyjna. Nie decydują o tym, jakie zapytania zobaczysz.",
      alt: "Strona Moce produkcyjne. Znacznik 1 wskazuje pozycję Moce produkcyjne w pasku bocznym, znacznik 2 sekcję Kraje dostawy z polami do zaznaczenia.",
    },
    {
      id: "capacity-fields",
      title: "Opisz swoje moce produkcyjne",
      actions: [
        { text: "**Moc przerobowa: ile domów miesięcznie produkujesz**. To pole jest wymagane, bez niego profilu nie wyślesz.", marker: 1 },
        { text: "Jeśli chcesz, uzupełnij **Linie produkcyjne** i **Maksymalny rozmiar modułu (m²)**.", marker: 2 },
        { text: "W sekcji **Czasy realizacji** kliknij **Dodaj przedział** i podaj liczbę sztuk oraz tygodnie realizacji.", marker: 3 },
        {
          text: "Niżej zaznacz **Obsługiwane standardy wykończenia** i **Usługi**, a na końcu dopisz **Opis zdolności produkcyjnej** i **Referencje (zrealizowane projekty)**, jedną w wierszu.",
        },
      ],
      alt: "Formularz Moce produkcyjne. Znacznik 1 wskazuje pole Moc przerobowa, znacznik 2 pole Linie produkcyjne, znacznik 3 przycisk Dodaj przedział w sekcji Czasy realizacji.",
    },
    {
      id: "submit-review",
      title: "Wyślij profil do weryfikacji",
      actions: [
        { text: "Na dole formularza kliknij **Wyślij do weryfikacji**.", marker: 1 },
        { text: "Sam przycisk **Zapisz profil** zapisuje dane bez wysyłania, przydaje się, gdy wypełniasz profil na raty.", marker: 2 },
      ],
      note: "Status na górze formularza mówi, na jakim etapie jest profil: jeszcze nie wysłany, czeka na weryfikację, zatwierdzony albo odrzucony (wtedy popraw dane i wyślij ponownie).",
      alt: "Dół formularza Moce produkcyjne. Znacznik 1 wskazuje przycisk Wyślij do weryfikacji, znacznik 2 przycisk Zapisz profil.",
    },
  ],
  next: [
    "Zespół ModularHub sprawdza profil ręcznie. Status widzisz na stronie **Moce produkcyjne**.",
    "Projekty ModularHub, do których zostaniesz przypisany, widzisz w **ModularProjects** także przed weryfikacją.",
    "Produkty w katalogu są opcjonalne. Nie są potrzebne do składania ofert.",
  ],
});

const FIRST_OFFER = build({
  slug: "first-offer",
  role: "producer",
  title: "Jak złożyć pierwszą ofertę",
  summary: "Od listy ModularProjects do wysłanego wariantu oferty w projekcie ModularHub.",
  minutes: 15,
  intro:
    "Poradnik dotyczy projektów ModularHub, w których składasz warianty oferty. Przygotuj cenę całkowitą w euro, zakres prac w cenie i poza nią, koszty transportu, montażu i dźwigu (albo informację, że wycenisz je później) oraz datę ważności oferty.",
  steps: [
    {
      id: "board-open",
      title: "Otwórz ModularProjects",
      actions: [
        { text: "W pasku po lewej kliknij **ModularProjects**.", marker: 1 },
        { text: "Zostań w zakładce **Dostępne zapytania**. Są tu projekty, do których możesz złożyć ofertę.", marker: 2 },
        { text: "Etykieta **Nowe** oznacza projekt, którego jeszcze nie otwierano na Twoim koncie.", marker: 3 },
        { text: "Kolumna **Termin ofert** pokazuje, do kiedy możesz składać i poprawiać warianty.", marker: 4 },
      ],
      alt: "Lista ModularProjects w zakładce Dostępne zapytania. Znacznik 1 wskazuje ModularProjects w pasku bocznym, znacznik 2 zakładkę Dostępne zapytania, znacznik 3 etykietę Nowe, znacznik 4 kolumnę Termin ofert.",
    },
    {
      id: "project-open",
      title: "Otwórz projekt",
      actions: [{ text: "Kliknij nazwę projektu na liście. Otworzy się strona ze szczegółami.", marker: 1 }],
      alt: "Lista ModularProjects. Znacznik 1 wskazuje nazwę projektu, którą trzeba kliknąć.",
    },
    {
      id: "project-details",
      title: "Przeczytaj szczegóły projektu",
      actions: [
        { text: "**Kontakt ModularHub**: osoba, z którą wyjaśnisz pytania do projektu.", marker: 1 },
        { text: "**Zakres zamówienia**: kraj, typ przedsięwzięcia, liczba sztuk, rodziny produktu i standard wykończenia.", marker: 2 },
        { text: "**Termin i lokalizacja**: okno startu, okno dostawy i miejsce budowy.", marker: 3 },
        { text: "Jeśli inwestor dodał pliki (rysunki, opis), są niżej na stronie. Pobierz je przed wyceną." },
      ],
      alt: "Strona projektu ModularHub. Znacznik 1 wskazuje sekcję Kontakt ModularHub, znacznik 2 sekcję Zakres zamówienia, znacznik 3 sekcję Termin i lokalizacja.",
    },
    {
      id: "add-variant",
      title: "Dodaj wariant oferty",
      actions: [
        { text: "Przewiń do sekcji **Twoje warianty oferty**.", marker: 1 },
        { text: "Kliknij **Dodaj wariant**. Otworzy się formularz **Twoja wycena**.", marker: 2 },
      ],
      note: "Wariant to jedna wersja Twojej oferty, na przykład stan surowy albo pod klucz. W jednym projekcie możesz złożyć do pięciu wariantów.",
      alt: "Sekcja Twoje warianty oferty na stronie projektu. Znacznik 1 wskazuje nagłówek sekcji, znacznik 2 przycisk Dodaj wariant.",
    },
    {
      id: "variant-form",
      title: "Podaj nazwę wariantu, cenę i zakres",
      actions: [
        { text: "**Nazwa wariantu**, na przykład „Stan surowy” albo „Pod klucz”.", marker: 1 },
        { text: "Wybierz, czy cena jest **Netto** czy **Brutto**.", marker: 2 },
        { text: "**Cena całkowita (EUR)**: sama kwota w euro, same cyfry, na przykład 1 202 900. Obok możesz podać cenę za sztukę.", marker: 3 },
        { text: "**Stawka VAT (%)**: na przykład 23 albo 0.", marker: 4 },
        { text: "**Co jest w cenie** (wymagane) i **Co jest poza ceną**: opisz zakres tak, żeby dało się go porównać z innymi ofertami.", marker: 5 },
      ],
      alt: "Formularz Twoja wycena. Znacznik 1 wskazuje pole Nazwa wariantu, znacznik 2 wybór Netto, znacznik 3 pole Cena całkowita, znacznik 4 pole Stawka VAT, znacznik 5 pole Co jest w cenie.",
    },
    {
      id: "logistics",
      title: "Wyceń logistykę",
      actions: [
        { text: "Dla pozycji **Transport**, **Montaż** i **Dźwig** wybierz jedną z trzech opcji." },
        { text: "**Kwota**: znasz koszt, wpisz jedną kwotę w euro.", marker: 1 },
        { text: "**Widełki**: podaj **Od (EUR)** i **Do (EUR)**.", marker: 2 },
        { text: "**Do późniejszej wyceny**: koszt jeszcze nieznany. Nie jest liczony jako zero.", marker: 3 },
      ],
      alt: "Sekcja Logistyka w formularzu wyceny. Znacznik 1 wskazuje opcję Kwota przy transporcie, znacznik 2 opcję Widełki przy montażu, znacznik 3 opcję Do późniejszej wyceny przy dźwigu.",
    },
    {
      id: "terms",
      title: "Ustal warunki",
      actions: [
        { text: "**Oferta ważna do**: data, do której trzymasz cenę (wymagane).", marker: 1 },
        { text: "Jeśli znasz termin, podaj **Okno dostawy od** i **Okno dostawy do**.", marker: 2 },
        { text: "Jeśli chcesz, opisz **Plan płatności** i **Gwarancja**, a w polu **Notatka** dopisz resztę.", marker: 3 },
      ],
      alt: "Sekcja Warunki w formularzu wyceny. Znacznik 1 wskazuje pole Oferta ważna do, znacznik 2 pole Okno dostawy od, znacznik 3 pole Gwarancja.",
    },
    {
      id: "submit",
      title: "Wyślij wycenę",
      actions: [
        {
          text: "Dopóki czegoś brakuje, nad przyciskiem stoi lista **Aby wysłać ofertę, uzupełnij:**. Kliknij pozycję na liście, a kursor przejdzie do tego pola.",
          marker: 1,
        },
        { text: "Gdy lista zniknie, kliknij **Wyślij wycenę**. Po komunikacie **Wycena wysłana.** zamknij okno.", marker: 2 },
      ],
      note: "Jeśli masz ofertę w PDF, dołącz ją przyciskiem **Wybierz plik** nad listą. To nie jest wymagane.",
      alt: "Dół formularza wyceny. Znacznik 1 wskazuje listę Aby wysłać ofertę uzupełnij z brakującym polem, znacznik 2 przycisk Wyślij wycenę.",
    },
    {
      id: "variants-table",
      title: "Popraw, wycofaj albo dodaj kolejny wariant",
      actions: [
        { text: "Wysłany wariant widać w tabeli **Twoje warianty oferty** z ceną i datą złożenia.", marker: 1 },
        { text: "**Popraw** otwiera formularz z danymi wariantu. Nowa wersja zastępuje poprzednią.", marker: 2 },
        { text: "**Wycofaj** usuwa wariant z Twojej oferty.", marker: 3 },
        { text: "**Dodaj wariant** dodaje kolejną wersję, do pięciu w projekcie.", marker: 4 },
      ],
      alt: "Tabela Twoje warianty oferty z jednym wariantem. Znacznik 1 wskazuje wiersz wariantu, znacznik 2 przycisk Popraw, znacznik 3 przycisk Wycofaj, znacznik 4 przycisk Dodaj wariant.",
    },
  ],
  next: [
    "Warianty możesz poprawiać i wycofywać do terminu ofert.",
    "ModularHub porównuje oferty i daje znać, którą wybrał.",
    "Status oferty widzisz na liście ModularProjects w kolumnie **Twoja oferta** i w zakładce **Moje wyceny**.",
  ],
});

const TUTORIALS_PL: readonly Tutorial[] = [GETTING_STARTED, FIRST_OFFER];

// Wszystkie poradniki (bez względu na język), dla testu plików i skryptu zrzutów.
export function listAllTutorials(): readonly Tutorial[] {
  return TUTORIALS_PL;
}

export function isTutorialSlug(value: string): value is TutorialSlug {
  return (TUTORIAL_SLUGS as readonly string[]).includes(value);
}

// Dziś istnieje tylko `pl`; każdy inny język dostaje polską treść i `isFallbackLocale` (AC-9).
// Asynchroniczne od początku (zasada z AGENTS.md), żeby treść mogła kiedyś przyjść z bazy.
export async function getTutorials(
  role: HelpRole,
  locale: string,
): Promise<{ tutorials: Tutorial[]; isFallbackLocale: boolean }> {
  const tutorials = TUTORIALS_PL.filter((tutorial) => tutorial.role === role);
  return { tutorials, isFallbackLocale: locale !== "pl" && tutorials.length > 0 };
}

export async function getTutorial(
  slug: string,
  locale: string,
): Promise<{ tutorial: Tutorial; isFallbackLocale: boolean } | null> {
  const tutorial = TUTORIALS_PL.find((item) => item.slug === slug);
  if (!tutorial) return null;
  return { tutorial, isFallbackLocale: locale !== "pl" };
}

// Cały tekst poradnika do wyszukiwarki (AC-3): tytuł, opis, wstęp i treść kroków.
export function tutorialSearchText(tutorial: Tutorial): string {
  return [
    tutorial.title,
    tutorial.summary,
    tutorial.intro,
    ...tutorial.steps.flatMap((step) => [step.title, ...step.actions.map((action) => action.text), step.note ?? ""]),
    ...tutorial.next,
  ].join(" ");
}

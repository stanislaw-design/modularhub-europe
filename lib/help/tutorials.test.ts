import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getTutorial,
  getTutorials,
  isTutorialSlug,
  listAllTutorials,
  tutorialImageSrc,
  tutorialSearchText,
} from "./tutorials";

describe("poradniki Pomocy (spec 0091)", () => {
  it("AC-13: każdy zrzut wskazany w treści istnieje w public/", () => {
    for (const tutorial of listAllTutorials()) {
      for (const step of tutorial.steps) {
        const file = path.join(process.cwd(), "public", step.image.src);
        expect(existsSync(file), `${tutorial.slug}/${step.id}: brak ${step.image.src}`).toBe(true);
      }
    }
  });

  it("nazwa pliku wynika z roli, sluga i kolejności kroku", () => {
    expect(tutorialImageSrc("producer", "first-offer", 0)).toBe("/help/producer/first-offer/01.png");
    expect(tutorialImageSrc("producer", "getting-started", 11)).toBe("/help/producer/getting-started/12.png");
  });

  it("id kroków są unikalne w poradniku, a każdy krok ma alt i działania", () => {
    for (const tutorial of listAllTutorials()) {
      const ids = tutorial.steps.map((step) => step.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const step of tutorial.steps) {
        expect(step.image.alt.length).toBeGreaterThan(20);
        expect(step.actions.length).toBeGreaterThan(0);
      }
    }
  });

  it("teksty działań w jednym kroku są unikalne", () => {
    for (const tutorial of listAllTutorials()) {
      for (const step of tutorial.steps) {
        const texts = step.actions.map((action) => action.text);
        expect(new Set(texts).size, `${tutorial.slug}/${step.id}`).toBe(texts.length);
      }
    }
  });

  it("numery znaczników w działaniach tworzą ciąg 1..N bez dziur", () => {
    for (const tutorial of listAllTutorials()) {
      for (const step of tutorial.steps) {
        const markers = step.actions.flatMap((action) => (action.marker ? [action.marker] : []));
        expect(markers, `${tutorial.slug}/${step.id}`).toEqual(markers.map((_, index) => index + 1));
      }
    }
  });

  it("AC-9: inny język niż pl dostaje polską treść z flagą zapasu", async () => {
    expect((await getTutorial("first-offer", "pl"))?.isFallbackLocale).toBe(false);
    const en = await getTutorial("first-offer", "en");
    expect(en?.isFallbackLocale).toBe(true);
    expect(en?.tutorial.title).toBe("Jak złożyć pierwszą ofertę");
    expect((await getTutorials("producer", "de")).isFallbackLocale).toBe(true);
  });

  it("AC-2: rola inwestora nie ma poradników", async () => {
    const client = await getTutorials("client", "pl");
    expect(client.tutorials).toEqual([]);
    expect(client.isFallbackLocale).toBe(false);
  });

  it("nieznany slug daje null", async () => {
    expect(await getTutorial("nieznany", "pl")).toBeNull();
    expect(isTutorialSlug("first-offer")).toBe(true);
    expect(isTutorialSlug("nieznany")).toBe(false);
  });

  it("tekst do wyszukiwarki zawiera tytuł, kroki i „Co dalej”", () => {
    const tutorial = listAllTutorials().find((item) => item.slug === "first-offer")!;
    const text = tutorialSearchText(tutorial);
    expect(text).toContain("Dodaj wariant");
    expect(text).toContain("Termin ofert");
    expect(text).toContain("Moje wyceny");
  });
});

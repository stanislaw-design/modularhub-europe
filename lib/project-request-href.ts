// Spec 0090 AC-8, AC-13: każdy przycisk zapytania na stronie publicznej prowadzi do
// jednego formularza ModularProjects. Ścieżka oglądanej strony jedzie w `inspiration`,
// a formularz wpisuje ją do uwag (useInspirationHint, AC-6).
export function projectRequestHref(locale: string, inspirationPath?: string): string {
  const base = `/${locale}/project-request`;
  return inspirationPath ? `${base}?inspiration=${encodeURIComponent(inspirationPath)}` : base;
}

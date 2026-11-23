import type { Project } from "@/lib/data/types";

export const INSPIRATION_TEASER_SIZE = 4;

// Rodzina na potrzeby różnorodności: sauna liczy się osobno od reszty spa.
function familyKey(project: Project): string {
  return project.spaSubcategory === "sauna" ? "sauna" : project.family;
}

/**
 * Spec 0090 AC-2: zapowiedź inspiracji na stronie głównej. Do czterech produktów ze
 * zdjęciem, najpierw po jednym z każdej rodziny (domy pierwsze), potem kolejne domy.
 * Polecane (`featured`) idą przed resztą w obrębie rodziny. Bez zdjęcia: pomijany.
 */
export function pickInspirationTeaser(projects: Project[], size = INSPIRATION_TEASER_SIZE): Project[] {
  const withPhoto = projects
    .filter((project) => project.coverImageUrl)
    .map((project, index) => ({ project, index }))
    .sort((a, b) => Number(b.project.featured) - Number(a.project.featured) || a.index - b.index)
    .map(({ project }) => project);

  const picked: Project[] = [];
  const seenFamilies = new Set<string>();
  const houses = withPhoto.filter((project) => project.family === "dom");
  const others = withPhoto.filter((project) => project.family !== "dom");

  for (const project of [...houses, ...others]) {
    if (picked.length >= size) break;
    const key = familyKey(project);
    if (seenFamilies.has(key)) continue;
    seenFamilies.add(key);
    picked.push(project);
  }
  for (const project of houses) {
    if (picked.length >= size) break;
    if (!picked.includes(project)) picked.push(project);
  }
  return picked;
}

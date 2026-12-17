import react from "@vitejs/plugin-react";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

const TEST_EXCLUDE = ["node_modules/**", "e2e/**", ".agents/**", ".claude/**", "tmp/**", "outputs/**"];

// Testy, które piszą do prawdziwej bazy dev Neon, rozpoznajemy po osłonie
// `skipIf(!process.env.DATABASE_URL)` (konwencja repo, patrz lib/db/AGENTS.md).
// Nowy test bazodanowy z tą osłoną sam trafia do projektu "db".
const DB_TEST_MARKER = /skipIf\(\s*!process\.env\.DATABASE_URL\s*\)/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx|js|mjs)$/;
// Własne przejście po katalogach zamiast fs.globSync: projekt ma typy @types/node 20,
// w których globSync nie istnieje (build Vercel sprawdza typy tego pliku).
function findTestFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(path.join(__dirname, dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (TEST_EXCLUDE.some((pattern) => path.matchesGlob(`${rel}/`, pattern) || path.matchesGlob(rel, pattern))) continue;
    if (entry.isDirectory()) {
      if (entry.name === ".git" || entry.name === ".next") continue;
      found.push(...findTestFiles(rel));
    } else if (TEST_FILE.test(entry.name)) {
      found.push(rel);
    }
  }
  return found;
}
const dbTestFiles = findTestFiles("")
  .filter((file) => DB_TEST_MARKER.test(readFileSync(path.join(__dirname, file), "utf8")))
  // Ścieżki trafiają do `include`/`exclude` jako wzorce glob, więc nawiasy
  // (np. `app/[locale]/...`) trzeba zabezpieczyć.
  .map((file) => file.replace(/[[\]()]/g, "\\$&"));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "jsdom",
    // Use jsdom storage instead of the Node CLI's file-backed Web Storage.
    execArgv: process.allowedNodeEnvironmentFlags.has("--no-experimental-webstorage")
      ? ["--no-experimental-webstorage"]
      : [],
    setupFiles: ["./vitest.setup.ts"],
    // .agents/.claude: vendored agent skill packages ship their own test
    // fixtures (e.g. bun:test imports Vitest can't bundle); tmp/outputs:
    // gitignored scratch/scraping output that can contain stray
    // node_modules. None of it belongs to this app's test run.
    exclude: TEST_EXCLUDE,
    // next-intl's ESM build re-exports bare, extensionless `next/navigation`
    // imports; Vitest externalizes node_modules to Node's own ESM loader by
    // default, which (unlike Vite's resolver) does not auto-resolve missing
    // extensions and fails to find the module. Inlining next-intl routes it
    // through Vite's resolver instead, where extensionless resolution works.
    server: {
      deps: {
        inline: [/next-intl/],
      },
    },
    // Kreator producenta ma teraz siedem kroków (spec 0016); pełne przejście przez
    // wszystkie w jednym teście bywa wolniejsze niż domyślne 5s pod obciążeniem
    // równoległego uruchomienia całego zestawu.
    testTimeout: 10000,
    // Hooki testów bazodanowych (seed/sprzątanie w dev Neon przez HTTP) pod
    // tym samym obciążeniem potrafią przekroczyć domyślne 10s.
    hookTimeout: 30000,
    // Dwa projekty: "unit" (bez bazy) leci pierwszy na pełnej równoległości, a "db"
    // (prawdziwa baza dev Neon przez HTTP) dopiero po nim i najwyżej 3 pliki naraz.
    // Wcześniej wszystkie ~330 plików szło naraz, baza i procesor były zapchane,
    // a hooki sprzątające losowo przekraczały limit czasu.
    // Jeden projekt: `npx vitest run --project unit` albo `--project db`.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          exclude: [...TEST_EXCLUDE, ...dbTestFiles],
          sequence: { groupOrder: 0 },
          // Domyślnie Vitest bierze prawie wszystkie rdzenie; każdy worker z jsdom
          // to kilkaset MB, więc na 16 GB RAM maszyna zaczynała swapować, a testy
          // komponentów losowo przekraczały 10 s. Połowa rdzeni jest stabilna.
          maxWorkers: "50%",
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: dbTestFiles,
          sequence: { groupOrder: 1 },
          maxWorkers: 3,
        },
      },
    ],
  },
});

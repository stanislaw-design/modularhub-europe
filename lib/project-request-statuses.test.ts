import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  OWNER_ACTIVE_STATUSES,
  OWNER_ACTIVE_STATUSES_SQL_LIST,
  PRODUCER_VISIBLE_STATUSES,
  PRODUCER_VISIBLE_STATUSES_SQL_LIST,
} from "@/lib/project-request-statuses";

// Spec 0094 AC-2: listy statusów zapytania żyją w jednym pliku. Producent nie widzi pending_review.
const ROOT = process.cwd();
const OWN_FILE = join("lib", "project-request-statuses.ts");
const LITERAL_LIST = /(['"])open\1\s*,\s*(['"])quoted\2\s*,\s*(['"])published\3/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      walk(path, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) {
      out.push(path);
    }
  }
  return out;
}

describe("project-request-statuses", () => {
  it("producer lists never contain pending_review", () => {
    expect(PRODUCER_VISIBLE_STATUSES).not.toContain("pending_review");
    expect(PRODUCER_VISIBLE_STATUSES_SQL_LIST).not.toContain("pending_review");
  });

  it("owner list is the producer list plus pending_review", () => {
    expect([...OWNER_ACTIVE_STATUSES].sort()).toEqual([...PRODUCER_VISIBLE_STATUSES, "pending_review"].sort());
    expect(OWNER_ACTIVE_STATUSES_SQL_LIST).toContain("'pending_review'");
  });

  it("no other file in lib/ or app/ spells out the open, quoted, published list", () => {
    const offenders = [...walk(join(ROOT, "lib")), ...walk(join(ROOT, "app"))]
      .filter((file) => relative(ROOT, file) !== OWN_FILE)
      .filter((file) => LITERAL_LIST.test(readFileSync(file, "utf8")))
      .map((file) => relative(ROOT, file));
    expect(offenders).toEqual([]);
  });
});

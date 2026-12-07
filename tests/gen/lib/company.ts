// Which company file a suite runs under, read straight from the file (an independent source for
// expected values). Every suite runs on a company file (stub/company.ts); one with the line
// "// Runs under every company file." runs twice (run.sh): once on Microsoft's file, once on the test company's.
// `without` is the one other way to change the model: for a check that needs this run's file with
// optional parts left out, which no company file on disk is.
import { COMPANY_MODEL, readCompanyFile, runOnCompanyModel } from "@/lib/company-model";
import IN_EFFECT from "company-file-in-effect"; // run.sh points this at Microsoft's file or the test company's
import fs from "node:fs";
import path from "node:path";
import { microsoftNameFinder } from "../../wording/game-words.mjs";

type File = { model: { circlesOfImpact?: { circles: { id: string }[] }; principles: { id: string; label: string; check: string; proficiencies?: { id: string; label: string }[] }[] } };

/** "microsoft" or "test-company". */
export const COMPANY: string = process.env.GEN_COMPANY ?? "microsoft";
export const UNDER_TEST_COMPANY = COMPANY === "test-company";

/** The company file the app runs on in this run. */
export const FILE = IN_EFFECT as unknown as File;
export const PRINCIPLES = FILE.model.principles;
/** The circle ids, in order; none when the file has no Circles of impact. */
export const CIRCLE_IDS = (FILE.model.circlesOfImpact?.circles ?? []).map((c) => c.id);

// Microsoft's names, read from Microsoft's company file by tests/wording/game-words.mjs, as the wording check and
// the e2e smoke read them.
const MICROSOFT: { model: (s: string) => string; parts: (s: string) => string } = microsoftNameFinder(
  fs.readFileSync(path.resolve(process.cwd(), "../../docs/specs/companies/microsoft.company.json"), "utf8"),
);

/** Under the test company, a Microsoft Principle or Proficiency name, or Microsoft's counts ("nine", "three Principles"), or "" when there is none. */
export function foreignWords(s: string): string {
  if (!UNDER_TEST_COMPANY) return "";
  return MICROSOFT.model(s);
}

/** Under the test company, which of Microsoft's optional parts this view model or prose names, or "" when none. */
export function foreignParts(s: string): string {
  if (!UNDER_TEST_COMPANY) return "";
  return MICROSOFT.parts(s);
}

/** A literal per company file: the expected value under Microsoft's file and under the test company's. */
export const literal = <T,>(byCompany: { microsoft: T; "test-company": T }): T => (UNDER_TEST_COMPANY ? byCompany["test-company"] : byCompany.microsoft);

/** Runs `fn` with the app on this run's company file with these optional parts left out, then puts the model back. */
export async function without(parts: string[], fn: () => void | Promise<void>): Promise<void> {
  const raw = IN_EFFECT as unknown as { model: Record<string, unknown> };
  const model = { ...raw.model };
  for (const p of parts) delete model[p];
  const read = readCompanyFile({ ...raw, model });
  if (!read.ok) throw new Error(`The company file doesn't load without ${parts.join(", ")}: ${read.problems.join(" / ")}`);
  const before = COMPANY_MODEL;
  runOnCompanyModel(read.model);
  try {
    await fn();
  } finally {
    runOnCompanyModel(before);
  }
}

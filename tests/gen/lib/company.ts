// Which company file a suite runs under, read straight from the file (an independent source for
// expected values). A suite with the line "// Runs under every company file." runs twice (run.sh):
// once on Microsoft's file, once with the app's company file swapped for the test company's.
import IN_EFFECT from "@/lib/company-model/microsoft.company.json"; // run.sh swaps this for the test company's file
import MICROSOFT from "../../../src/lib/company-model/microsoft.company.json";

type File = { model: { circlesOfImpact?: { circles: { id: string }[] }; principles: { id: string; label: string; check: string; proficiencies?: { id: string; label: string }[] }[] } };

/** "microsoft" or "test-company". */
export const COMPANY: string = process.env.GEN_COMPANY ?? "microsoft";
export const UNDER_TEST_COMPANY = COMPANY === "test-company";

/** The company file the app runs on in this run. */
export const FILE = IN_EFFECT as unknown as File;
export const PRINCIPLES = FILE.model.principles;
/** The circle ids, in order; none when the file has no Circles of impact. */
export const CIRCLE_IDS = (FILE.model.circlesOfImpact?.circles ?? []).map((c) => c.id);

const ms = MICROSOFT as unknown as File;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const msNames = [...ms.model.principles.map((p) => p.label), ...ms.model.principles.flatMap((p) => (p.proficiencies ?? []).map((x) => x.label))];
/** Under the test company: a Microsoft Principle or Proficiency name, or Microsoft's counts ("nine", "three Principles"). */
const FOREIGN = new RegExp(`\\b(${msNames.map(escape).join("|")}|nine|three principles)\\b`, "i");

/** What in this text belongs to another company's model, or "" when nothing does. */
export function foreignWords(s: string): string {
  if (!UNDER_TEST_COMPANY) return "";
  return FOREIGN.exec(s)?.[0] ?? "";
}

/** A literal per company file: the expected value under Microsoft's file and under the test company's. */
export const literal = <T,>(byCompany: { microsoft: T; "test-company": T }): T => (UNDER_TEST_COMPANY ? byCompany["test-company"] : byCompany.microsoft);

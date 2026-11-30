// Running a suite's checks under another company's file: the app's Company model is swapped with
// setCompanyModel for the length of a block, then Microsoft's is put back. Expected values in the
// suites come from the company files themselves, written as literals.
import { COMPANY_MODEL, readCompanyFile, setCompanyModel, type CompanyModel } from "@/lib/company-model";
import MICROSOFT_FILE from "@/lib/company-model/microsoft.company.json";
import TEST_COMPANY_FILE from "../../fixtures/company/test-company.company.json";

type CompanyFileJson = { model: Record<string, unknown> } & Record<string, unknown>;

/** Microsoft's company file, as the app ships it. */
export const MICROSOFT: CompanyFileJson = MICROSOFT_FILE as unknown as CompanyFileJson;

/** The test company's file: 5 Principles, no Manager expectations, no Circles of impact. */
export const TEST_COMPANY: CompanyFileJson = TEST_COMPANY_FILE as CompanyFileJson;

/** A copy of a company file with these optional parts left out. */
export function without(file: CompanyFileJson, ...parts: string[]): CompanyFileJson {
  const model = { ...file.model };
  for (const p of parts) delete model[p];
  return { ...file, model };
}

function modelOf(file: unknown): CompanyModel {
  const read = readCompanyFile(file);
  if (!read.ok) throw new Error(`The company file doesn't load: ${read.problems.join(" / ")}`);
  return read.model;
}

/** Runs `fn` with the app on this company file's model, then puts the previous model back. */
export async function underCompany(file: unknown, fn: () => void | Promise<void>): Promise<void> {
  const before = COMPANY_MODEL;
  setCompanyModel(modelOf(file));
  try {
    await fn();
  } finally {
    setCompanyModel(before);
  }
}

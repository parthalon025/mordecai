import { readCompanyFile } from "@/lib/company-model/company-file";
import type { CompanyModel } from "@/lib/company-model/model";
import MICROSOFT_FILE from "@/lib/company-model/microsoft.company.json";

// The Company model module: one employer's leadership model, read from its company file, answering
// every leadership question. Only this module names Principle, Proficiency or circle ids; every other
// module asks it.

export { COMPANY_FORMAT, readCompanyFile, type CompanyFile, type CompanyFileRead } from "@/lib/company-model/company-file";
export {
  companyModel,
  type Circle,
  type CirclesOfImpact,
  type CompanyModel,
  type CultureAndValues,
  type ManagerExpectation,
  type PerformanceConversation,
  type Principle,
  type Proficiency,
  type PrincipleFit,
  type ProficiencyFit,
  type SupportReferral,
} from "@/lib/company-model/model";
export type { CircleFocus, CompanyModelData } from "@/lib/company-model/types";

function fromFile(raw: unknown): CompanyModel {
  const read = readCompanyFile(raw);
  if (!read.ok) throw new Error(`The company file has problems: ${read.problems.join(" ")}`);
  return read.model;
}

/**
 * The Company model the app runs on: Microsoft's company file, until another is set with
 * `setCompanyModel`. A live binding: read it when it's needed, never copy it into a constant at load.
 */
export let COMPANY_MODEL: CompanyModel = fromFile(MICROSOFT_FILE);

/** Run on this Company model from now on: the logic suites set the test company's, and the app will set the one its company file holds. */
export function setCompanyModel(model: CompanyModel): void {
  COMPANY_MODEL = model;
}

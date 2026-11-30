import { readCompanyFile } from "@/lib/company-model/company-file";
import type { CompanyModel } from "@/lib/company-model/model";
import MICROSOFT_FILE from "@/lib/company-model/microsoft.company.json";

// The Company model module: one employer's leadership model, read from its company file, answering
// every leadership question. Only this module names Principle, Proficiency or circle ids; every other
// module asks it.

export { COMPANY_FORMAT, readCompanyFile, type CompanyFile, type CompanyFileRead } from "@/lib/company-model/company-file";
export {
  SHOWN_FIRST,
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
 * The Company model the app runs on: the company file the Manager's app loaded (company-store), set
 * with runOnCompanyModel before any screen renders. Until then it holds Microsoft's file, which values
 * worked out when a module first loads still read.
 */
export let COMPANY_MODEL: CompanyModel = fromFile(MICROSOFT_FILE);

/** Makes this the model the app runs on. Every later read of COMPANY_MODEL sees it. */
export function runOnCompanyModel(model: CompanyModel): void {
  COMPANY_MODEL = model;
}

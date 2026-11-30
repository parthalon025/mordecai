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
export type { CircleData, CircleFocus, CompanyModelData, ManagerExpectationData, PrincipleData, ProficiencyData } from "@/lib/company-model/types";

function fromFile(raw: unknown): CompanyModel {
  const read = readCompanyFile(raw);
  if (!read.ok) throw new Error(`The company file has problems: ${read.problems.join(" ")}`);
  return read.model;
}

/**
 * The Company model the app runs on: the company file the Manager's app loaded (company-store), set
 * with runOnCompanyModel before any screen renders. Until then it holds Microsoft's file.
 */
export let COMPANY_MODEL: CompanyModel = fromFile(MICROSOFT_FILE);

const listeners: ((model: CompanyModel) => void)[] = [];

/**
 * Works values out from the model now and again whenever the app runs on another one. A module that
 * keeps values built from the model (a list, a sentence) sets them here, so they always follow the
 * loaded company file.
 */
export function onCompanyModel(work: (model: CompanyModel) => void): void {
  listeners.push(work);
  work(COMPANY_MODEL);
}

/** Makes this the model the app runs on. Every later read of COMPANY_MODEL, and every onCompanyModel value, follows it. */
export function runOnCompanyModel(model: CompanyModel): void {
  COMPANY_MODEL = model;
  for (const work of listeners) work(model);
}

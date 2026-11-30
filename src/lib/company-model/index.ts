import { readCompanyFile } from "@/lib/company-model/company-file";
import type { Circle, CompanyModel, PerformanceConversation } from "@/lib/company-model/model";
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
export type { CircleData, CircleFocus, CompanyModelData, ManagerExpectationData, PrincipleData, ProficiencyData } from "@/lib/company-model/types";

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

/** The company's Performance conversation (at Microsoft, Connect), or null when its model has none. */
export function performanceConversation(): PerformanceConversation | null {
  return COMPANY_MODEL.performanceConversation;
}

/** The company's Circles of impact, in order; none when its model has none. */
export function circlesOfImpact(): Circle[] {
  return COMPANY_MODEL.circlesOfImpact?.circles ?? [];
}

/** Makes this the model the app runs on. Every later read of COMPANY_MODEL, or of a name made with fromModel, sees it. */
export function runOnCompanyModel(model: CompanyModel): void {
  COMPANY_MODEL = model;
}

/**
 * A module-level name for a list or record worked out from the model the app runs on, such as every
 * Principle or a colour per Principle id. It reads like the value itself, but each use reads the current
 * model, so it follows runOnCompanyModel; a plain constant would keep the model the module first loaded
 * with. Read-only: writing to it throws.
 */
export function fromModel<T extends object>(read: (model: CompanyModel) => T): T {
  const cache = new WeakMap<CompanyModel, T>();
  const now = (): T => {
    let v = cache.get(COMPANY_MODEL);
    if (!v) cache.set(COMPANY_MODEL, (v = read(COMPANY_MODEL)));
    return v;
  };
  const target = (Array.isArray(now()) ? [] : {}) as T;
  return new Proxy(target, {
    get: (_, key) => {
      const v = now();
      const x: unknown = Reflect.get(v, key, v);
      return typeof x === "function" ? x.bind(v) : x;
    },
    has: (_, key) => Reflect.has(now(), key),
    ownKeys: () => Reflect.ownKeys(now()),
    getOwnPropertyDescriptor: (_, key) => Reflect.getOwnPropertyDescriptor(now(), key),
    set: () => false,
    defineProperty: () => false,
    deleteProperty: () => false,
  });
}

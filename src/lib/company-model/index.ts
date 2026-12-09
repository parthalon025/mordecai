import { follow } from "@/lib/follow";
import { activeSkin } from "@/lib/skin";
import { companyModel, type Circle, type CompanyModel, type PerformanceConversation } from "@/lib/company-model/model";

// The Company model module: one employer's leadership model, read from its company file, answering
// every leadership question. Only this module names Principle, Proficiency or circle ids; every other
// module asks it. The app bundles no company's model: each one comes from its company file, which the
// Manager's app reads from the company's SharePoint location (company-store).

export { COMPANY_FORMAT, readCompanyFile, type CompanyFile, type CompanyFileRead, type LeftOutSkin } from "@/lib/company-model/company-file";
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

/**
 * The Company model the app runs on: the company file the Manager's app loaded (company-store), set
 * with runOnCompanyModel before any screen renders. Until then it is empty: no Principles and no
 * optional parts, so a value worked out when a module first loads must not read it (use fromModel).
 */
export let COMPANY_MODEL: CompanyModel = companyModel({ principles: [] });

/** The company's Performance conversation (at Microsoft, Connect), or null when its model has none. */
export function performanceConversation(): PerformanceConversation | null {
  return COMPANY_MODEL.performanceConversation;
}

/** The company's Circles of impact, in order; none when its model has none. */
export function circlesOfImpact(): Circle[] {
  return COMPANY_MODEL.circlesOfImpact?.circles ?? [];
}

/**
 * The circles' short names ("Solo", "Assist", "Combo"), in order, when the Skin in use shows them; none in a
 * Skin without game words (the plain Skin), whose sentences say "circles of impact" instead, or when the model has no circles.
 * A circle's own name on screen is `Circle.name`.
 */
export function circleShortNames(): string[] {
  const circles = circlesOfImpact();
  return circles.every((c) => c.name !== c.label) ? circles.map((c) => c.name) : [];
}

/** A circle mid-sentence: its short name ("Assist"), or what it means at work in a Skin without game words ("contributing to others' success"). */
export function circleInText(c: Circle): string {
  return c.name !== c.label ? c.name : `${c.label.charAt(0).toLowerCase()}${c.label.slice(1)}`;
}

/** Makes this the model the app runs on. Every later read of COMPANY_MODEL, or of a name made with fromModel, sees it. */
export function runOnCompanyModel(model: CompanyModel): void {
  COMPANY_MODEL = model;
}

/**
 * A module-level name for a list or record worked out from the model the app runs on, such as every
 * Principle or a colour per Principle id. It reads like the value itself, but each use reads the current
 * model, in the Skin in use (the model's text is in the Skin's words), so it follows runOnCompanyModel and
 * runOnSkin; a plain constant would keep the model the module first loaded with. Read-only: writing to it throws.
 */
export function fromModel<T extends object>(read: (model: CompanyModel) => T): T {
  return follow(() => [COMPANY_MODEL, activeSkin()], () => read(COMPANY_MODEL));
}

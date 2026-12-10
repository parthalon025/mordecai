// The Microsoft 365 route's Office 365 Users connector calls, as main makes them (#107, spec #94). Literal data only: each row names its
// scenario and the exported directory function it drives, scripts what each connector operation answers (one list per operation: the nth
// call takes the nth answer, the last repeats), and states the connector calls expected in order, [connector, operation, arguments], and the
// outcome. Nothing here is built by a loop or a helper, so it cannot drift with the code it records. tests/gen/directory-calls.ts runs it.
// The Directory move onto its Interface drives the same functions and passes this file unedited. Every person is invented.
// The eight profile fields every lookup asks for are written out in each row on purpose: a renamed field must fail a row.

export const DIRECTORY_FUNCTIONS = ["fetchMe", "fetchPerson", "fetchManager", "fetchDirectReports", "fetchOrgTree", "fetchPhoto", "searchPeople", "resolvePerson"] as const;
export type DirectoryFunction = (typeof DIRECTORY_FUNCTIONS)[number];
/** Exported functions with no connector call: their own suites (directory-team, for the photo reader) check them. */
export const PURE_EXPORTS = ["photoDataUrl"] as const;

export interface DirectoryCallRow {
  scenario: string;
  /** The exported function of src/lib/directory.ts this row drives. */
  drives: DirectoryFunction;
  /** Its arguments: [id] for the by-id lookups, [root id] for the walk, [term] or [term, limit] for searchPeople, [name] for resolvePerson. */
  input: readonly unknown[];
  /** "<connector>.<operation>" -> what each call to it answers, in call order ({ rejects: value }: the call itself rejects with it). An operation with no entry answers the stand-in's default 404. */
  answers: Readonly<Record<string, readonly unknown[]>>;
  /** Every connector call, in order: [connector, operation, arguments]. */
  calls: readonly (readonly [string, string, readonly unknown[]])[];
  /** What the function returns, throws (the value thrown, as it came), or throws as an Error (its message). */
  ends: { returns: unknown } | { throws: unknown } | { throwsError: string };
  /** The org walk's lookups started together, wave by wave (a wave is every lookup started before any of them had answered). */
  waves?: readonly number[];
}

export const DIRECTORY_CALLS: readonly DirectoryCallRow[] = [
  /* ---------- The Manager's profile ---------- */
  {
    scenario: "my profile: asks for the eight profile fields and returns the Manager",
    drives: "fetchMe",
    input: [],
    answers: { "Office365UsersService.MyProfile_V2": [{ success: true, data: { id: "ngozi", displayName: "Ngozi Adeyemi", givenName: "Ngozi", mail: "ngozi@contoso.com", userPrincipalName: "ngozi@contoso.com", jobTitle: "Director", department: "Operations", officeLocation: "Lagos" } }] },
    calls: [["Office365UsersService", "MyProfile_V2", ["id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: { id: "ngozi", displayName: "Ngozi Adeyemi", givenName: "Ngozi", mail: "ngozi@contoso.com", jobTitle: "Director", department: "Operations", office: "Lagos" } },
  },
  {
    scenario: "my profile: no mail address falls back to the sign-in name",
    drives: "fetchMe",
    input: [],
    answers: { "Office365UsersService.MyProfile_V2": [{ success: true, data: { id: "ngozi", displayName: "Ngozi Adeyemi", givenName: "Ngozi", mail: "", userPrincipalName: "ngozi@contoso.com" } }] },
    calls: [["Office365UsersService", "MyProfile_V2", ["id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: { id: "ngozi", displayName: "Ngozi Adeyemi", givenName: "Ngozi", mail: "ngozi@contoso.com", jobTitle: "", department: "", office: "" } },
  },
  {
    scenario: "my profile: a failed lookup is thrown as it came",
    drives: "fetchMe",
    input: [],
    answers: { "Office365UsersService.MyProfile_V2": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["Office365UsersService", "MyProfile_V2", ["id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { status: 500, message: "boom" } },
  },
  {
    scenario: "my profile: an answer with no id is an unexpected profile",
    drives: "fetchMe",
    input: [],
    answers: { "Office365UsersService.MyProfile_V2": [{ success: true, data: { displayName: "Ngozi Adeyemi" } }] },
    calls: [["Office365UsersService", "MyProfile_V2", ["id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throwsError: "The directory returned an unexpected profile." },
  },

  /* ---------- One person by Entra ID ---------- */
  {
    scenario: "one person by Entra ID: asked for by that id with the eight profile fields",
    drives: "fetchPerson",
    input: ["ama"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: true, data: { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", userPrincipalName: "ama@contoso.com", jobTitle: "Designer", department: "Studio", officeLocation: "Accra" } }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "Designer", department: "Studio", office: "Accra" } },
  },
  {
    scenario: "one person by Entra ID: an id the directory doesn't know (a 404) is nothing",
    drives: "fetchPerson",
    input: ["nobody"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["nobody", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: null },
  },
  {
    scenario: "one person by Entra ID: any other failure is thrown as it came",
    drives: "fetchPerson",
    input: ["ama"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { status: 403, message: "Forbidden" } },
  },
  {
    scenario: "one person by Entra ID: an answer with no id is nothing",
    drives: "fetchPerson",
    input: ["ama"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: true, data: {} }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: null },
  },

  /* ---------- A person's manager ---------- */
  {
    scenario: "a manager: asked for by the person's id with the eight profile fields",
    drives: "fetchManager",
    input: ["ngozi"],
    answers: { "Office365UsersService.Manager_V2": [{ success: true, data: { id: "renee", displayName: "Renée Dubois", givenName: "Renée", mail: "renee@contoso.com", userPrincipalName: "renee@contoso.com", jobTitle: "Vice President", department: "Operations", officeLocation: "Lyon" } }] },
    calls: [["Office365UsersService", "Manager_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: { id: "renee", displayName: "Renée Dubois", givenName: "Renée", mail: "renee@contoso.com", jobTitle: "Vice President", department: "Operations", office: "Lyon" } },
  },
  {
    scenario: "a manager: a missing manager (a 404) is nothing",
    drives: "fetchManager",
    input: ["renee"],
    answers: { "Office365UsersService.Manager_V2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "Manager_V2", ["renee", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: null },
  },
  {
    scenario: "a manager: a refused lookup (a 403) is thrown, not read as no manager",
    drives: "fetchManager",
    input: ["ngozi"],
    answers: { "Office365UsersService.Manager_V2": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [["Office365UsersService", "Manager_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { status: 403, message: "Forbidden" } },
  },
  {
    scenario: "a manager: a failure with no status is thrown as it came",
    drives: "fetchManager",
    input: ["ngozi"],
    answers: { "Office365UsersService.Manager_V2": [{ success: false, error: { message: "The directory did not answer." } }] },
    calls: [["Office365UsersService", "Manager_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { message: "The directory did not answer." } },
  },

  /* ---------- One person's reports ---------- */
  {
    scenario: "reports: asks for at most 200 people with the eight profile fields and lists the value list",
    drives: "fetchDirectReports",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: true, data: { value: [
      { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", userPrincipalName: "ama@contoso.com", jobTitle: "Designer", department: "Studio", officeLocation: "Accra" },
      { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "", userPrincipalName: "bo@contoso.com" },
    ] } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: [
      { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "Designer", department: "Studio", office: "Accra" },
      { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com", jobTitle: "", department: "", office: "" },
    ] },
  },
  {
    scenario: "reports: a plain list answer is read the same",
    drives: "fetchDirectReports",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: true, data: [{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com" }] }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: [{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "", department: "", office: "" }] },
  },
  {
    scenario: "reports: an entry with no id is left out",
    drives: "fetchDirectReports",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: true, data: { value: [{ displayName: "No Id" }, { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com" }] } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: [{ id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com", jobTitle: "", department: "", office: "" }] },
  },
  {
    scenario: "reports: nobody reports to them (an empty list) is an empty list",
    drives: "fetchDirectReports",
    input: ["cy"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: true, data: { value: [] } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["cy", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: [] },
  },
  {
    scenario: "reports: a person the directory doesn't know (a 404) has an empty list",
    drives: "fetchDirectReports",
    input: ["nobody"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["nobody", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: [] },
  },
  {
    scenario: "reports: any other failure is thrown as it came",
    drives: "fetchDirectReports",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: false, error: { status: 429, message: "Too many requests" } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { throws: { status: 429, message: "Too many requests" } },
  },
  {
    scenario: "reports: an answer that is not a list is an unexpected response",
    drives: "fetchDirectReports",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: true, data: "oops" }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { throwsError: "The directory returned an unexpected response." },
  },

  /* ---------- The org walk, in waves of 5 ---------- */
  {
    scenario: "org walk: a root nobody reports to gives no one and no note",
    drives: "fetchOrgTree",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: true, data: { value: [] } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: { members: [], truncated: false } },
    waves: [1],
  },
  {
    scenario: "org walk: a root the directory doesn't know gives no one and no note",
    drives: "fetchOrgTree",
    input: ["nobody"],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["nobody", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: { members: [], truncated: false } },
    waves: [1],
  },
  {
    scenario: "org walk: each level is asked for after the one above, each person under the lead they sit in",
    drives: "fetchOrgTree",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com" }, { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com" }] } },
      { success: true, data: { value: [{ id: "cy", displayName: "Cy Okafor", givenName: "Cy", mail: "cy@contoso.com" }] } },
      { success: true, data: { value: [] } },
      { success: true, data: { value: [] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["bo", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["cy", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { returns: { members: [
      { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "ama" },
      { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "bo" },
      { id: "cy", displayName: "Cy Okafor", givenName: "Cy", mail: "cy@contoso.com", jobTitle: "", department: "", office: "", managerId: "ama", depth: 2, leadId: "ama" },
    ], truncated: false } },
    waves: [1, 2, 1],
  },
  {
    scenario: "org walk: seven people on a level are asked for in a wave of 5, then a wave of 2",
    drives: "fetchOrgTree",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [
        { id: "p1", displayName: "Pia One", givenName: "Pia", mail: "p1@contoso.com" },
        { id: "p2", displayName: "Pio Two", givenName: "Pio", mail: "p2@contoso.com" },
        { id: "p3", displayName: "Pax Three", givenName: "Pax", mail: "p3@contoso.com" },
        { id: "p4", displayName: "Pru Four", givenName: "Pru", mail: "p4@contoso.com" },
        { id: "p5", displayName: "Pim Five", givenName: "Pim", mail: "p5@contoso.com" },
        { id: "p6", displayName: "Poe Six", givenName: "Poe", mail: "p6@contoso.com" },
        { id: "p7", displayName: "Peg Seven", givenName: "Peg", mail: "p7@contoso.com" },
      ] } },
      { success: true, data: { value: [] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p1", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p2", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p3", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p4", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p5", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p6", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p7", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { returns: { members: [
      { id: "p1", displayName: "Pia One", givenName: "Pia", mail: "p1@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "p1" },
      { id: "p2", displayName: "Pio Two", givenName: "Pio", mail: "p2@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "p2" },
      { id: "p3", displayName: "Pax Three", givenName: "Pax", mail: "p3@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "p3" },
      { id: "p4", displayName: "Pru Four", givenName: "Pru", mail: "p4@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "p4" },
      { id: "p5", displayName: "Pim Five", givenName: "Pim", mail: "p5@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "p5" },
      { id: "p6", displayName: "Poe Six", givenName: "Poe", mail: "p6@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "p6" },
      { id: "p7", displayName: "Peg Seven", givenName: "Peg", mail: "p7@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "p7" },
    ], truncated: false } },
    waves: [1, 5, 2],
  },
  {
    scenario: "org walk: a person already listed (or the root) turning up again is left out, so a loop ends",
    drives: "fetchOrgTree",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com" }] } },
      { success: true, data: { value: [{ id: "ngozi", displayName: "Ngozi Adeyemi", givenName: "Ngozi", mail: "ngozi@contoso.com" }, { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com" }] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { returns: { members: [
      { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "ama" },
    ], truncated: false } },
    waves: [1, 1],
  },
  {
    scenario: "org walk: four levels deep ends there with no note",
    drives: "fetchOrgTree",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [{ id: "l1", displayName: "Lia One", givenName: "Lia", mail: "l1@contoso.com" }] } },
      { success: true, data: { value: [{ id: "l2", displayName: "Leo Two", givenName: "Leo", mail: "l2@contoso.com" }] } },
      { success: true, data: { value: [{ id: "l3", displayName: "Lou Three", givenName: "Lou", mail: "l3@contoso.com" }] } },
      { success: true, data: { value: [{ id: "l4", displayName: "Lev Four", givenName: "Lev", mail: "l4@contoso.com" }] } },
      { success: true, data: { value: [] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l1", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l2", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l3", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l4", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { returns: { members: [
      { id: "l1", displayName: "Lia One", givenName: "Lia", mail: "l1@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "l1" },
      { id: "l2", displayName: "Leo Two", givenName: "Leo", mail: "l2@contoso.com", jobTitle: "", department: "", office: "", managerId: "l1", depth: 2, leadId: "l1" },
      { id: "l3", displayName: "Lou Three", givenName: "Lou", mail: "l3@contoso.com", jobTitle: "", department: "", office: "", managerId: "l2", depth: 3, leadId: "l1" },
      { id: "l4", displayName: "Lev Four", givenName: "Lev", mail: "l4@contoso.com", jobTitle: "", department: "", office: "", managerId: "l3", depth: 4, leadId: "l1" },
    ], truncated: false } },
    waves: [1, 1, 1, 1, 1],
  },
  {
    scenario: "org walk: someone at exactly level 5 stops the walk there and shows the note, though nobody sits below them",
    drives: "fetchOrgTree",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [{ id: "l1", displayName: "Lia One", givenName: "Lia", mail: "l1@contoso.com" }] } },
      { success: true, data: { value: [{ id: "l2", displayName: "Leo Two", givenName: "Leo", mail: "l2@contoso.com" }] } },
      { success: true, data: { value: [{ id: "l3", displayName: "Lou Three", givenName: "Lou", mail: "l3@contoso.com" }] } },
      { success: true, data: { value: [{ id: "l4", displayName: "Lev Four", givenName: "Lev", mail: "l4@contoso.com" }] } },
      { success: true, data: { value: [{ id: "l5", displayName: "Lux Five", givenName: "Lux", mail: "l5@contoso.com" }] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l1", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l2", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l3", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["l4", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { returns: { members: [
      { id: "l1", displayName: "Lia One", givenName: "Lia", mail: "l1@contoso.com", jobTitle: "", department: "", office: "", managerId: "ngozi", depth: 1, leadId: "l1" },
      { id: "l2", displayName: "Leo Two", givenName: "Leo", mail: "l2@contoso.com", jobTitle: "", department: "", office: "", managerId: "l1", depth: 2, leadId: "l1" },
      { id: "l3", displayName: "Lou Three", givenName: "Lou", mail: "l3@contoso.com", jobTitle: "", department: "", office: "", managerId: "l2", depth: 3, leadId: "l1" },
      { id: "l4", displayName: "Lev Four", givenName: "Lev", mail: "l4@contoso.com", jobTitle: "", department: "", office: "", managerId: "l3", depth: 4, leadId: "l1" },
      { id: "l5", displayName: "Lux Five", givenName: "Lux", mail: "l5@contoso.com", jobTitle: "", department: "", office: "", managerId: "l4", depth: 5, leadId: "l1" },
    ], truncated: true } },
    waves: [1, 1, 1, 1, 1],
  },
  {
    scenario: "org walk: one level's failed lookup fails the whole walk with that failure",
    drives: "fetchOrgTree",
    input: ["ngozi"],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com" }, { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com" }] } },
      { success: false, error: { status: 500, message: "boom" } },
      { success: true, data: { value: [] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["bo", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { throws: { status: 500, message: "boom" } },
  },

  /* ---------- Search by term, with its limit ---------- */
  {
    scenario: "profile search: asks for the typed term with the limit given, from the directory's name-and-address search",
    drives: "searchPeople",
    input: ["ama", 3],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [
      { Id: "ama", DisplayName: "Ama Mensah", GivenName: "Ama", Mail: "ama@contoso.com", UserPrincipalName: "ama@contoso.com", JobTitle: "Designer", Department: "Studio", OfficeLocation: "Accra" },
      { Id: "amara", DisplayName: "Amara Eze", GivenName: "Amara", Mail: "amara@contoso.com" },
    ] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["ama", 3, true]]],
    ends: { returns: [
      { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "Designer", department: "Studio", office: "Accra" },
      { id: "amara", displayName: "Amara Eze", givenName: "Amara", mail: "amara@contoso.com", jobTitle: "", department: "", office: "" },
    ] },
  },
  {
    scenario: "profile search: with no limit given it asks for 5",
    drives: "searchPeople",
    input: ["ama"],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["ama", 5, true]]],
    ends: { returns: [] },
  },
  {
    scenario: "profile search: more answers than the limit are cut to the limit",
    drives: "searchPeople",
    input: ["a", 2],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: [
      { Id: "ama", DisplayName: "Ama Mensah", GivenName: "Ama", Mail: "ama@contoso.com" },
      { Id: "bo", DisplayName: "Bo Li", GivenName: "Bo", Mail: "bo@contoso.com" },
      { Id: "cy", DisplayName: "Cy Okafor", GivenName: "Cy", Mail: "cy@contoso.com" },
    ] }] },
    calls: [["Office365UsersService", "SearchUserV2", ["a", 2, true]]],
    ends: { returns: [
      { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "", department: "", office: "" },
      { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com", jobTitle: "", department: "", office: "" },
    ] },
  },
  {
    scenario: "profile search: an entry with no id is left out, and no mail falls back to the sign-in name",
    drives: "searchPeople",
    input: ["bo", 5],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [{ DisplayName: "No Id" }, { Id: "bo", DisplayName: "Bo Li", GivenName: "Bo", UserPrincipalName: "bo@contoso.com" }] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["bo", 5, true]]],
    ends: { returns: [{ id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com", jobTitle: "", department: "", office: "" }] },
  },
  {
    scenario: "profile search: a failed search is thrown as it came",
    drives: "searchPeople",
    input: ["ama", 5],
    answers: { "Office365UsersService.SearchUserV2": [{ success: false, error: { status: 503, message: "Service unavailable" } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["ama", 5, true]]],
    ends: { throws: { status: 503, message: "Service unavailable" } },
  },
  {
    scenario: "profile search: an answer that is not a list is an unexpected response",
    drives: "searchPeople",
    input: ["ama", 5],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: "oops" }] },
    calls: [["Office365UsersService", "SearchUserV2", ["ama", 5, true]]],
    ends: { throwsError: "The directory returned an unexpected response." },
  },

  /* ---------- The lookup that confirms a Crawler before removal ---------- */
  {
    scenario: "confirming a Crawler: asks for the name with a limit of 10, and one exact name match among several is found",
    drives: "resolvePerson",
    input: ["Ama Mensah"],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [
      { Id: "ama", DisplayName: "Ama Mensah", GivenName: "Ama", Mail: "ama@contoso.com" },
      { Id: "amara", DisplayName: "Amara Mensah", GivenName: "Amara", Mail: "amara@contoso.com" },
    ] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["Ama Mensah", 10, true]]],
    ends: { returns: { status: "found", person: { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "", department: "", office: "" } } },
  },
  {
    scenario: "confirming a Crawler: a name that differs only in case and spacing is the exact match",
    drives: "resolvePerson",
    input: ["  bo   LI "],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [{ Id: "bo", DisplayName: "Bo Li", GivenName: "Bo", Mail: "bo@contoso.com" }, { Id: "boa", DisplayName: "Boa Lim", GivenName: "Boa", Mail: "boa@contoso.com" }] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["  bo   LI ", 10, true]]],
    ends: { returns: { status: "found", person: { id: "bo", displayName: "Bo Li", givenName: "Bo", mail: "bo@contoso.com", jobTitle: "", department: "", office: "" } } },
  },
  {
    scenario: "confirming a Crawler: two people with the exact name are ambiguous",
    drives: "resolvePerson",
    input: ["Bo Li"],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [{ Id: "bo", DisplayName: "Bo Li", GivenName: "Bo", Mail: "bo@contoso.com" }, { Id: "bo2", DisplayName: "Bo Li", GivenName: "Bo", Mail: "bo.li@contoso.com" }] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["Bo Li", 10, true]]],
    ends: { returns: { status: "ambiguous", candidates: 2 } },
  },
  {
    scenario: "confirming a Crawler: no exact match and one result is found (a single near match)",
    drives: "resolvePerson",
    input: ["Ama M"],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [{ Id: "ama", DisplayName: "Ama Mensah", GivenName: "Ama", Mail: "ama@contoso.com" }] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["Ama M", 10, true]]],
    ends: { returns: { status: "found", person: { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "", department: "", office: "" } } },
  },
  {
    scenario: "confirming a Crawler: no exact match and several results are ambiguous",
    drives: "resolvePerson",
    input: ["Am"],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [{ Id: "ama", DisplayName: "Ama Mensah", GivenName: "Ama", Mail: "ama@contoso.com" }, { Id: "amara", DisplayName: "Amara Eze", GivenName: "Amara", Mail: "amara@contoso.com" }, { Id: "amy", DisplayName: "Amy Ko", GivenName: "Amy", Mail: "amy@contoso.com" }] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["Am", 10, true]]],
    ends: { returns: { status: "ambiguous", candidates: 3 } },
  },
  {
    scenario: "confirming a Crawler: nobody found is not-found",
    drives: "resolvePerson",
    input: ["Zed Nobody"],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["Zed Nobody", 10, true]]],
    ends: { returns: { status: "not-found" } },
  },
  {
    scenario: "confirming a Crawler: a failed search is thrown as it came",
    drives: "resolvePerson",
    input: ["Ama Mensah"],
    answers: { "Office365UsersService.SearchUserV2": [{ success: false, error: { status: 503, message: "Service unavailable" } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["Ama Mensah", 10, true]]],
    ends: { throws: { status: 503, message: "Service unavailable" } },
  },

  /* ---------- A photo ---------- */
  {
    scenario: "photo: asked for by the person's id, base64 text of an image is a data: URL",
    drives: "fetchPhoto",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: "iVBORw0KGgo=" }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/png;base64,iVBORw0KGgo=" },
  },
  {
    scenario: "photo: image bytes are a data: URL",
    drives: "fetchPhoto",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/jpeg;base64,/9j/4A==" },
  },
  {
    scenario: "photo: a person with no photo (a 404) is nothing",
    drives: "fetchPhoto",
    input: ["bo"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["bo"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: any other failure is nothing, never thrown",
    drives: "fetchPhoto",
    input: ["bo"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["bo"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: an answer that is not an image is nothing",
    drives: "fetchPhoto",
    input: ["bo"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: "<html>not a photo</html>" }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["bo"]]],
    ends: { returns: null },
  },
  {
    // Added with the Directory move (#108), recorded from main before it: { rejects } makes the connector call itself reject with
    // that value. Only a failed answer is no photo; a rejected call is thrown (spec #94 makes a photo nothing on any failure only
    // on the On this computer route, #124).
    scenario: "photo: a connector call that rejects is thrown as it came, not read as no photo",
    drives: "fetchPhoto",
    input: ["bo"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ rejects: { message: "The host did not answer." } }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["bo"]]],
    ends: { throws: { message: "The host did not answer." } },
  },
];

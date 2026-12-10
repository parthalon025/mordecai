// The Directory Interface on the Microsoft 365 route: each method of the CMR Directory Adapter (src/lib/directory-cmr.ts), over the
// generated client, with the connector calls it makes in order and what it answers (#108, spec #94). Literal data only, as in
// directory-calls.ts beside it: each row names its scenario and the Interface method it drives, scripts what each connector operation
// answers (one list per operation: the nth call takes the nth answer, the last repeats; an answer { rejects: value } makes the call
// itself reject with that value), and states the calls, [connector, operation, arguments], and the outcome. Nothing here is built by a loop or a helper. tests/gen/directory-calls.ts runs it. These rows were added
// with the Directory move; the rows of directory-calls.ts, recorded from main before it, prove the exported directory functions did not
// change. The photo rows hold every shape the data SDK hands an image back in (they were the photo reader's own cases before the
// reader moved into the Adapter). People are invented.

export const DIRECTORY_METHODS = ["me", "person", "reports", "manager", "search", "photo"] as const;
export type DirectoryMethod = (typeof DIRECTORY_METHODS)[number];

export interface DirectoryMethodRow {
  scenario: string;
  /** The Directory Interface method this row drives, on the CMR Directory Adapter over the generated client. */
  method: DirectoryMethod;
  /** Its arguments: [] for me, [id] for person, manager and photo, [ids] for reports, [term, limit] for search. */
  input: readonly unknown[];
  /** "<connector>.<operation>" -> what each call to it answers, in call order. An operation with no entry answers the stand-in's default 404. */
  answers: Readonly<Record<string, readonly unknown[]>>;
  /** Every connector call, in order: [connector, operation, arguments]. */
  calls: readonly (readonly [string, string, readonly unknown[]])[];
  /** What the method answers, throws (the value thrown), or throws as an Error (its message). */
  ends: { returns: unknown } | { throws: unknown } | { throwsError: string };
  /** Lookups started together, wave by wave (a wave is every lookup started before any of them had answered). */
  waves?: readonly number[];
}

export const DIRECTORY_METHOD_CALLS: readonly DirectoryMethodRow[] = [
  /* ---------- me: the signed-in Manager's profile ---------- */
  {
    scenario: "me: asks for the eight profile fields and answers the Manager",
    method: "me",
    input: [],
    answers: { "Office365UsersService.MyProfile_V2": [{ success: true, data: { id: "ngozi", displayName: "Ngozi Adeyemi", givenName: "Ngozi", mail: "ngozi@contoso.com", userPrincipalName: "ngozi@contoso.com", jobTitle: "Director", department: "Operations", officeLocation: "Lagos" } }] },
    calls: [["Office365UsersService", "MyProfile_V2", ["id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: { id: "ngozi", displayName: "Ngozi Adeyemi", givenName: "Ngozi", mail: "ngozi@contoso.com", jobTitle: "Director", department: "Operations", office: "Lagos" } },
  },
  {
    scenario: "me: a failed lookup is thrown as it came, a 404 included",
    method: "me",
    input: [],
    answers: { "Office365UsersService.MyProfile_V2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "MyProfile_V2", ["id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { status: 404, message: "Resource not found" } },
  },
  {
    scenario: "me: an answer with no id is an unexpected profile",
    method: "me",
    input: [],
    answers: { "Office365UsersService.MyProfile_V2": [{ success: true }] },
    calls: [["Office365UsersService", "MyProfile_V2", ["id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throwsError: "The directory returned an unexpected profile." },
  },

  /* ---------- person: one person by Entra ID, or nothing ---------- */
  {
    scenario: "person: asked for by that id with the eight profile fields",
    method: "person",
    input: ["ama"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: true, data: { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "", userPrincipalName: "ama@contoso.com", jobTitle: "Designer" } }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: { id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "Designer", department: "", office: "" } },
  },
  {
    scenario: "person: an id the directory doesn't know (a 404) is nothing",
    method: "person",
    input: ["nobody"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["nobody", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: null },
  },
  {
    scenario: "person: a message that says not found, with no 404 status, is thrown: only the status means missing here",
    method: "person",
    input: ["ama"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: false, error: { message: "User not found" } }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { message: "User not found" } },
  },
  {
    scenario: "person: a refused lookup (a 403) is thrown as it came",
    method: "person",
    input: ["ama"],
    answers: { "Office365UsersService.UserProfile_V2": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [["Office365UsersService", "UserProfile_V2", ["ama", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { status: 403, message: "Forbidden" } },
  },

  /* ---------- reports: a whole level of people ---------- */
  {
    scenario: "reports: one person's reports are asked for, at most 200, with the eight profile fields",
    method: "reports",
    input: [["ngozi"]],
    answers: { "Office365UsersService.DirectReports_V2": [{ success: true, data: { value: [{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com" }] } }] },
    calls: [["Office365UsersService", "DirectReports_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]]],
    ends: { returns: [[{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "", department: "", office: "" }]] },
    waves: [1],
  },
  {
    scenario: "reports: a level of seven is asked for in a wave of 5, then a wave of 2, one list per person in the order given",
    method: "reports",
    input: [["p1", "p2", "p3", "p4", "p5", "p6", "p7"]],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [{ id: "k1", displayName: "Kai One", givenName: "Kai", mail: "k1@contoso.com" }] } },
      { success: true, data: { value: [] } },
      { success: true, data: [{ id: "k3", displayName: "Kit Three", givenName: "Kit", mail: "k3@contoso.com" }] },
      { success: false, error: { status: 404, message: "Resource not found" } },
      { success: true, data: { value: [] } },
      { success: true, data: { value: [{ id: "k6", displayName: "Kim Six", givenName: "Kim", mail: "k6@contoso.com" }, { id: "k6b", displayName: "Kya Six", givenName: "Kya", mail: "k6b@contoso.com" }] } },
      { success: true, data: { value: [] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["p1", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p2", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p3", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p4", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p5", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p6", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p7", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { returns: [
      [{ id: "k1", displayName: "Kai One", givenName: "Kai", mail: "k1@contoso.com", jobTitle: "", department: "", office: "" }],
      [],
      [{ id: "k3", displayName: "Kit Three", givenName: "Kit", mail: "k3@contoso.com", jobTitle: "", department: "", office: "" }],
      [],
      [],
      [
        { id: "k6", displayName: "Kim Six", givenName: "Kim", mail: "k6@contoso.com", jobTitle: "", department: "", office: "" },
        { id: "k6b", displayName: "Kya Six", givenName: "Kya", mail: "k6b@contoso.com", jobTitle: "", department: "", office: "" },
      ],
      [],
    ] },
    waves: [5, 2],
  },
  {
    scenario: "reports: a failure in the first wave fails the level, and the second wave is never asked",
    method: "reports",
    input: [["p1", "p2", "p3", "p4", "p5", "p6"]],
    answers: { "Office365UsersService.DirectReports_V2": [
      { success: true, data: { value: [] } },
      { success: false, error: { status: 429, message: "Too many requests" } },
      { success: true, data: { value: [] } },
    ] },
    calls: [
      ["Office365UsersService", "DirectReports_V2", ["p1", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p2", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p3", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p4", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
      ["Office365UsersService", "DirectReports_V2", ["p5", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation", 200]],
    ],
    ends: { throws: { status: 429, message: "Too many requests" } },
  },
  {
    scenario: "reports: an empty level asks for nothing and answers no lists",
    method: "reports",
    input: [[]],
    answers: {},
    calls: [],
    ends: { returns: [] },
  },

  /* ---------- manager: a person's manager, or nothing ---------- */
  {
    scenario: "manager: asked for by the person's id with the eight profile fields",
    method: "manager",
    input: ["ngozi"],
    answers: { "Office365UsersService.Manager_V2": [{ success: true, data: { id: "renee", displayName: "Renée Dubois", givenName: "Renée", mail: "renee@contoso.com", officeLocation: "Lyon" } }] },
    calls: [["Office365UsersService", "Manager_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: { id: "renee", displayName: "Renée Dubois", givenName: "Renée", mail: "renee@contoso.com", jobTitle: "", department: "", office: "Lyon" } },
  },
  {
    scenario: "manager: a missing manager (a 404) is nothing",
    method: "manager",
    input: ["renee"],
    answers: { "Office365UsersService.Manager_V2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "Manager_V2", ["renee", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { returns: null },
  },
  {
    scenario: "manager: a refused lookup (a 403) is thrown, not read as no manager",
    method: "manager",
    input: ["ngozi"],
    answers: { "Office365UsersService.Manager_V2": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [["Office365UsersService", "Manager_V2", ["ngozi", "id,displayName,givenName,mail,userPrincipalName,jobTitle,department,officeLocation"]]],
    ends: { throws: { status: 403, message: "Forbidden" } },
  },

  /* ---------- search: by term, asking for at most a limit ---------- */
  {
    scenario: "search: asks for the term with the limit, the term required, and reads the search's own shape",
    method: "search",
    input: ["ama", 3],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: [{ Id: "ama", DisplayName: "Ama Mensah", GivenName: "Ama", Mail: "", UserPrincipalName: "ama@contoso.com", JobTitle: "Designer", Department: "Studio", OfficeLocation: "Accra" }, { DisplayName: "No Id" }] } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["ama", 3, true]]],
    ends: { returns: [{ id: "ama", displayName: "Ama Mensah", givenName: "Ama", mail: "ama@contoso.com", jobTitle: "Designer", department: "Studio", office: "Accra" }] },
  },
  {
    scenario: "search: more answers than the limit are all handed on (the directory Module's profile search cuts them; confirming a Crawler counts them)",
    method: "search",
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
      { id: "cy", displayName: "Cy Okafor", givenName: "Cy", mail: "cy@contoso.com", jobTitle: "", department: "", office: "" },
    ] },
  },
  {
    scenario: "search: a failed search is thrown as it came, a 404 included",
    method: "search",
    input: ["ama", 5],
    answers: { "Office365UsersService.SearchUserV2": [{ success: false, error: { status: 404, message: "Resource not found" } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["ama", 5, true]]],
    ends: { throws: { status: 404, message: "Resource not found" } },
  },
  {
    scenario: "search: an answer that is not a list is an unexpected response",
    method: "search",
    input: ["ama", 5],
    answers: { "Office365UsersService.SearchUserV2": [{ success: true, data: { value: "oops" } }] },
    calls: [["Office365UsersService", "SearchUserV2", ["ama", 5, true]]],
    ends: { throwsError: "The directory returned an unexpected response." },
  },

  /* ---------- photo: a data: URL, or nothing ---------- */
  {
    scenario: "photo: asked for by the person's id; PNG bytes (how cmr-apps 1.1.0 hands an image back) are a PNG data: URL",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/png;base64,iVBORw0KGgo=" },
  },
  {
    scenario: "photo: a view into a larger buffer reads only its own bytes",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([7, 7, 7, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7, 7]).subarray(3, 11) }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/png;base64,iVBORw0KGgo=" },
  },
  {
    scenario: "photo: an ArrayBuffer reads the same",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/png;base64,iVBORw0KGgo=" },
  },
  {
    scenario: "photo: JPEG bytes are a JPEG data: URL",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/jpeg;base64,/9j/4A==" },
  },
  {
    scenario: "photo: base64 text (how earlier SDKs hand an image back), bare, is a data: URL",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: "R0lGODlh" }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/gif;base64,R0lGODlh" },
  },
  {
    scenario: "photo: base64 text as a data: URL reads the same",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: "data:image/png;base64,iVBORw0KGgo=" }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/png;base64,iVBORw0KGgo=" },
  },
  {
    scenario: "photo: base64 text handed back as its bytes (the host did not mark it base64) reads as that text",
    method: "photo",
    input: ["ama"],
    // The bytes of the text "iVBORw0KGgo=".
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([105, 86, 66, 79, 82, 119, 48, 75, 71, 103, 111, 61]) }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/png;base64,iVBORw0KGgo=" },
  },
  {
    scenario: "photo: a data: URL handed back as its bytes, with a line break, reads as that text",
    method: "photo",
    input: ["ama"],
    // The bytes of the text "data:image/png;base64,iVBORw0KGgo=" and a line break.
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([100, 97, 116, 97, 58, 105, 109, 97, 103, 101, 47, 112, 110, 103, 59, 98, 97, 115, 101, 54, 52, 44, 105, 86, 66, 79, 82, 119, 48, 75, 71, 103, 111, 61, 10]) }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: "data:image/png;base64,iVBORw0KGgo=" },
  },
  {
    scenario: "photo: no bytes are nothing",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: new Uint8Array([]) }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: empty text is nothing",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: "" }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: an answer with no data is nothing",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: a number is nothing",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: 42 }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: text that is not base64 is nothing",
    method: "photo",
    input: ["ama"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: true, data: "<html>not a photo</html>" }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["ama"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: a person with no photo (a 404) is nothing",
    method: "photo",
    input: ["bo"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["bo"]]],
    ends: { returns: null },
  },
  {
    scenario: "photo: a refused lookup (a 403) is nothing, never thrown",
    method: "photo",
    input: ["bo"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["bo"]]],
    ends: { returns: null },
  },
  {
    // As on main: only a failed answer is no photo. The On this computer route's Adapter makes a photo nothing on any failure (#124).
    scenario: "photo: a connector call that rejects is thrown as it came",
    method: "photo",
    input: ["bo"],
    answers: { "Office365UsersService.UserPhoto_V2": [{ rejects: { message: "The host did not answer." } }] },
    calls: [["Office365UsersService", "UserPhoto_V2", ["bo"]]],
    ends: { throws: { message: "The host did not answer." } },
  },
];

// The Microsoft 365 route's Forms, Excel and SharePoint connector calls in Boss Rooms, as main makes them (#110, spec #94). Literal data only: each row
// names its scenario and the exported function it drives, scripts what each connector operation answers (one list per operation: the nth call takes
// the nth answer, the last repeats), and states the connector calls expected in order, [connector, operation, arguments], and the outcome. Nothing
// here is built by a loop or a helper, so it cannot drift with the code it records. tests/gen/vote-calls.ts runs it. The Votes move onto its
// Interface drives the same functions and passes this file unedited. People, sites, forms and files are invented.

export const VOTE_FUNCTIONS = ["formDetails", "readResponse", "findWorkbook", "firstTable", "checkWorkbook", "excelRows", "checkList", "listItemsSince", "addShared", "deleteListItems", "readShared", "voteSource"] as const;
export type VoteFunction = (typeof VOTE_FUNCTIONS)[number];
/** Exported functions (and error classes) that reach no connector: the link, column and record readers the deep suites check. */
export const PURE_EXPORTS = [
  "FormsError", "parseFormLink", "isShortFormsLink", "learnMap", "needsNewTestVote", "optionalAnswers", "normalizeForms",
  "SourceError", "normalizeExcelRow", "missingExcelColumns", "checkListColumns", "siteUrl", "normalizeListItem", "sharedItem", "fromSharedItem",
] as const;

export interface VoteCallRow {
  scenario: string;
  /** The exported function this row drives: src/lib/boss-forms.ts, src/lib/boss-sources.ts or src/lib/vote-source.ts. */
  drives: VoteFunction;
  /** Its arguments, as the function takes them. voteSource takes [the saved vote source, the reader method to call, what that method takes]: the Sessions played so far for startCursor, the Session for read, the Sessions for deleteVotes; its read answers the refs found, the cursor and the gaps. */
  input: readonly unknown[];
  /** The two column checks only: the Votes method the move serves the same call through. */
  votesMethod?: "workbook rows (skip 0, take 1)" | "list items (no since, take 1)";
  /** "<connector>.<operation>" -> what each call to it answers, in call order. An operation with no entry answers the stand-in's default 404. */
  answers: Readonly<Record<string, readonly unknown[]>>;
  /** Every connector call, in order: [connector, operation, arguments]. */
  calls: readonly (readonly [string, string, readonly unknown[]])[];
  /** What the function returns, throws as an Error (its message), or only throws an Error (a message with a Skin word in it, kept out of the fixture). */
  ends: { returns: unknown } | { throwsError: string } | { throwsAnError: true };
}

export const VOTE_CALLS: readonly VoteCallRow[] = [
  /* ---------- A form's details ---------- */
  {
    scenario: "form details: the form is read by its id for its title and status",
    drives: "formDetails",
    input: ["form-night-shift"],
    answers: { "MicrosoftFormsService.GetFormDetailsById": [{ success: true, data: { title: "Boss Rooms (Night Shift)", status: "open" } }] },
    calls: [["MicrosoftFormsService", "GetFormDetailsById", ["form-night-shift", "title,status,createdDate,modifiedDate"]]],
    ends: { returns: { title: "Boss Rooms (Night Shift)", status: "open" } },
  },
  {
    scenario: "form details: an answer with no title or status reads as empty text",
    drives: "formDetails",
    input: ["form-night-shift"],
    answers: { "MicrosoftFormsService.GetFormDetailsById": [{ success: true, data: {} }] },
    calls: [["MicrosoftFormsService", "GetFormDetailsById", ["form-night-shift", "title,status,createdDate,modifiedDate"]]],
    ends: { returns: { title: "", status: "" } },
  },
  {
    scenario: "form details: a form that is not found (404) says so in a sentence",
    drives: "formDetails",
    input: ["form-night-shift"],
    answers: { "MicrosoftFormsService.GetFormDetailsById": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["MicrosoftFormsService", "GetFormDetailsById", ["form-night-shift", "title,status,createdDate,modifiedDate"]]],
    ends: { throwsError: "Microsoft Forms couldn't find that form. Check the link, and that you own the form." },
  },
  {
    scenario: "form details: a refusal (403) asks to reconnect Microsoft Forms",
    drives: "formDetails",
    input: ["form-night-shift"],
    answers: { "MicrosoftFormsService.GetFormDetailsById": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [["MicrosoftFormsService", "GetFormDetailsById", ["form-night-shift", "title,status,createdDate,modifiedDate"]]],
    ends: { throwsError: "Microsoft Forms didn't allow access. Reconnect Microsoft Forms, then try again." },
  },
  {
    scenario: "form details: any other failure says Forms didn't respond",
    drives: "formDetails",
    input: ["form-night-shift"],
    answers: { "MicrosoftFormsService.GetFormDetailsById": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["MicrosoftFormsService", "GetFormDetailsById", ["form-night-shift", "title,status,createdDate,modifiedDate"]]],
    ends: { throwsError: "Microsoft Forms didn't respond. Try again in a moment." },
  },

  /* ---------- One Forms response, by its number ---------- */
  {
    scenario: "a Forms response: the response with that number is read as the form answered it",
    drives: "readResponse",
    input: ["form-night-shift", 7],
    answers: { "MicrosoftFormsService.GetFormResponseById": [{ success: true, data: { responder: "ada@example.com", r1: "Empathy", rw: "setup check" } }] },
    calls: [["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 7]]],
    ends: { returns: { responder: "ada@example.com", r1: "Empathy", rw: "setup check" } },
  },
  {
    scenario: "a Forms response: a number that does not exist yet (404) is nothing, not a failure",
    drives: "readResponse",
    input: ["form-night-shift", 8],
    answers: { "MicrosoftFormsService.GetFormResponseById": [{ success: false, error: { status: 404, message: "ResponseNotFound" } }] },
    calls: [["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 8]]],
    ends: { returns: null },
  },
  {
    scenario: "a Forms response: a missing number named only in the message is nothing too",
    drives: "readResponse",
    input: ["form-night-shift", 8],
    answers: { "MicrosoftFormsService.GetFormResponseById": [{ success: false, error: { message: "The response does not exist." } }] },
    calls: [["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 8]]],
    ends: { returns: null },
  },
  {
    scenario: "a Forms response: an answer with no response body is nothing",
    drives: "readResponse",
    input: ["form-night-shift", 8],
    answers: { "MicrosoftFormsService.GetFormResponseById": [{ success: true, data: null }] },
    calls: [["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 8]]],
    ends: { returns: null },
  },
  {
    scenario: "a Forms response: a refusal (401) asks to reconnect Microsoft Forms",
    drives: "readResponse",
    input: ["form-night-shift", 7],
    answers: { "MicrosoftFormsService.GetFormResponseById": [{ success: false, error: { status: 401, message: "Unauthorized" } }] },
    calls: [["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 7]]],
    ends: { throwsError: "Microsoft Forms didn't allow access to responses. Reconnect Microsoft Forms." },
  },
  {
    scenario: "a Forms response: any other failure says Forms didn't respond",
    drives: "readResponse",
    input: ["form-night-shift", 7],
    answers: { "MicrosoftFormsService.GetFormResponseById": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 7]]],
    ends: { throwsError: "Microsoft Forms didn't respond." },
  },

  /* ---------- Finding the form's workbook in OneDrive ---------- */
  {
    scenario: "finding the workbook: the path is looked up, the drive comes from the file locator, then its one table is read",
    drives: "findWorkbook",
    input: ["/Boss Rooms votes.xlsx"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01ABCDEF", FileLocator: "b!NightShiftDrive0123456789" } }],
      "ExcelOnline_Business_Service.GetTables": [{ success: true, data: { value: [{ name: "Table1" }] } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]],
      ["ExcelOnline_Business_Service", "GetTables", ["me", "b!NightShiftDrive0123456789", "01ABCDEF"]],
    ],
    ends: { returns: { file: "01ABCDEF", drive: "b!NightShiftDrive0123456789", table: "Table1" } },
  },
  {
    scenario: "finding the workbook: a path with no leading slash gets one, and a drive typed in by the Manager wins over the locator",
    drives: "findWorkbook",
    input: ["Boss Rooms votes.xlsx", "b!TypedDrive0123456789012"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01ABCDEF", FileLocator: "b!NightShiftDrive0123456789" } }],
      "ExcelOnline_Business_Service.GetTables": [{ success: true, data: { value: [{ name: "Table1" }] } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]],
      ["ExcelOnline_Business_Service", "GetTables", ["me", "b!TypedDrive0123456789012", "01ABCDEF"]],
    ],
    ends: { returns: { file: "01ABCDEF", drive: "b!TypedDrive0123456789012", table: "Table1" } },
  },
  {
    scenario: "finding the workbook: a path OneDrive cannot find stops before any Excel call, with a sentence about the path",
    drives: "findWorkbook",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { throwsError: "OneDrive couldn't find that workbook. Check the path, like /Boss Rooms votes.xlsx." },
  },

  /* ---------- The workbook's tables ---------- */
  {
    scenario: "workbook tables: the tables of the file are asked for as the Manager, and the one table's name is read from a value list",
    drives: "firstTable",
    input: ["b!NightShiftDrive0123456789", "01ABCDEF"],
    answers: { "ExcelOnline_Business_Service.GetTables": [{ success: true, data: { value: [{ name: "Table1" }] } }] },
    calls: [["ExcelOnline_Business_Service", "GetTables", ["me", "b!NightShiftDrive0123456789", "01ABCDEF"]]],
    ends: { returns: "Table1" },
  },
  {
    scenario: "workbook tables: a plain list of tables is read too, by a capitalised Name",
    drives: "firstTable",
    input: ["b!NightShiftDrive0123456789", "01ABCDEF"],
    answers: { "ExcelOnline_Business_Service.GetTables": [{ success: true, data: [{ Name: "Responses" }] }] },
    calls: [["ExcelOnline_Business_Service", "GetTables", ["me", "b!NightShiftDrive0123456789", "01ABCDEF"]]],
    ends: { returns: "Responses" },
  },
  {
    scenario: "workbook tables: more than one table is refused with a sentence",
    drives: "firstTable",
    input: ["b!NightShiftDrive0123456789", "01ABCDEF"],
    answers: { "ExcelOnline_Business_Service.GetTables": [{ success: true, data: { value: [{ name: "Table1" }, { name: "Table2" }] } }] },
    calls: [["ExcelOnline_Business_Service", "GetTables", ["me", "b!NightShiftDrive0123456789", "01ABCDEF"]]],
    ends: { throwsError: "The workbook has more than one table. Keep only the form's responses table." },
  },
  {
    scenario: "workbook tables: no table is refused with a sentence about opening the responses once",
    drives: "firstTable",
    input: ["b!NightShiftDrive0123456789", "01ABCDEF"],
    answers: { "ExcelOnline_Business_Service.GetTables": [{ success: true, data: { value: [] } }] },
    calls: [["ExcelOnline_Business_Service", "GetTables", ["me", "b!NightShiftDrive0123456789", "01ABCDEF"]]],
    ends: { throwsError: "The workbook has no table. Open the form's responses in Excel once so Forms creates it." },
  },
  {
    scenario: "workbook tables: a failed call says Excel couldn't open the workbook",
    drives: "firstTable",
    input: ["b!NightShiftDrive0123456789", "01ABCDEF"],
    answers: { "ExcelOnline_Business_Service.GetTables": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [["ExcelOnline_Business_Service", "GetTables", ["me", "b!NightShiftDrive0123456789", "01ABCDEF"]]],
    ends: { throwsError: "Excel couldn't open the workbook. Check that you can edit it, then reconnect Excel Online (Business)." },
  },
  {
    scenario: "workbook tables: an answer that is no list is an unexpected response",
    drives: "firstTable",
    input: ["b!NightShiftDrive0123456789", "01ABCDEF"],
    answers: { "ExcelOnline_Business_Service.GetTables": [{ success: true, data: "nope" }] },
    calls: [["ExcelOnline_Business_Service", "GetTables", ["me", "b!NightShiftDrive0123456789", "01ABCDEF"]]],
    ends: { throwsError: "Unexpected rows response." },
  },

  /* ---------- The workbook column check: one row from the start ---------- */
  {
    scenario: "workbook column check: one row from the start (skip 0, take 1) with every required column has nothing missing",
    drives: "checkWorkbook",
    votesMethod: "workbook rows (skip 0, take 1)",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }],
    answers: {
      "ExcelOnline_Business_Service.GetItems": [{
        success: true,
        data: { value: [{ ID: 1, "Completion time": 46100.5, Email: "ada@example.com", "Strength #1": "Empathy", "Strength #2": "Achiever", "Strength #3": "Learner", "Why? (one line)": "setup check" }] },
      }],
    },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 1, 0, undefined, undefined, "ISO 8601"]]],
    ends: { returns: { rows: 1, missing: [] } },
  },
  {
    scenario: "workbook column check: columns the connector nests under dynamicProperties count as present",
    drives: "checkWorkbook",
    votesMethod: "workbook rows (skip 0, take 1)",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }],
    answers: {
      "ExcelOnline_Business_Service.GetItems": [{
        success: true,
        data: { value: [{ __PowerAppsId__: "r1", dynamicProperties: { ID: 1, "Completion time": 46100.5, Email: "ada@example.com", "Strength #1": "Empathy", "Strength #2": "Achiever", "Strength #3": "Learner", "Why? (one line)": "setup check" } }] },
      }],
    },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 1, 0, undefined, undefined, "ISO 8601"]]],
    ends: { returns: { rows: 1, missing: [] } },
  },
  {
    scenario: "workbook column check: a row without the completion time and the why column lists both, in the template's order",
    drives: "checkWorkbook",
    votesMethod: "workbook rows (skip 0, take 1)",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }],
    answers: {
      "ExcelOnline_Business_Service.GetItems": [{
        success: true,
        data: { value: [{ ID: 1, Email: "ada@example.com", "Strength #1": "Empathy", "Strength #2": "Achiever", "Strength #3": "Learner" }] },
      }],
    },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 1, 0, undefined, undefined, "ISO 8601"]]],
    ends: { returns: { rows: 1, missing: ["Completion time", "Why? (one line)"] } },
  },
  {
    scenario: "workbook column check: a workbook with no rows yet has none missing",
    drives: "checkWorkbook",
    votesMethod: "workbook rows (skip 0, take 1)",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: true, data: { value: [] } }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 1, 0, undefined, undefined, "ISO 8601"]]],
    ends: { returns: { rows: 0, missing: [] } },
  },
  {
    scenario: "workbook column check: a failed call says Excel didn't return the rows",
    drives: "checkWorkbook",
    votesMethod: "workbook rows (skip 0, take 1)",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 1, 0, undefined, undefined, "ISO 8601"]]],
    ends: { throwsError: "Excel didn't return the form's rows. Reconnect Excel Online (Business), or check the workbook." },
  },

  /* ---------- Workbook rows from a skip, 500 at a time ---------- */
  {
    scenario: "workbook rows: from the start (skip 0), a page of up to 500 comes back in table order",
    drives: "excelRows",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }, 0],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: true, data: { value: [{ ID: 1, Email: "ada@example.com" }, { ID: 2, Email: "grace@example.com" }] } }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 500, 0, undefined, undefined, "ISO 8601"]]],
    ends: { returns: [{ ID: 1, Email: "ada@example.com" }, { ID: 2, Email: "grace@example.com" }] },
  },
  {
    scenario: "workbook rows: from a skip of 500, the next page is asked for after the first 500 rows",
    drives: "excelRows",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }, 500],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: true, data: [{ ID: 501, Email: "ada@example.com" }] }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 500, 500, undefined, undefined, "ISO 8601"]]],
    ends: { returns: [{ ID: 501, Email: "ada@example.com" }] },
  },
  {
    scenario: "workbook rows: columns the connector nests under dynamicProperties are lifted beside the row's own, and the row's own win",
    drives: "excelRows",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }, 0],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: true, data: { value: [{ ID: 3, dynamicProperties: { ID: 99, Email: "ada@example.com" } }] } }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 500, 0, undefined, undefined, "ISO 8601"]]],
    ends: { returns: [{ ID: 3, Email: "ada@example.com", dynamicProperties: { ID: 99, Email: "ada@example.com" } }] },
  },
  {
    scenario: "workbook rows: a failed call says Excel didn't return the rows",
    drives: "excelRows",
    input: [{ drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" }, 0],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: false, error: { status: 429, message: "Too many requests" } }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 500, 0, undefined, undefined, "ISO 8601"]]],
    ends: { throwsError: "Excel didn't return the form's rows. Reconnect Excel Online (Business), or check the workbook." },
  },

  /* ---------- The list column check: one item, with no filter and no order ---------- */
  {
    scenario: "list column check: one item with no filter and no order (no since, take 1) with every required column has nothing missing",
    drives: "checkList",
    votesMethod: "list items (no since, take 1)",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts"],
    answers: {
      "SharePointService.GetItems": [{
        success: true,
        data: { value: [{ ID: 1, Strength1: "Empathy", Strength2: "Achiever", Strength3: "Learner", Why: "setup check", WantToLead: 1, MostLikely: "A", LeastLikely: "B" }] },
      }],
    },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", undefined, undefined, 1]]],
    ends: { returns: { missing: [], empty: false } },
  },
  {
    scenario: "list column check: an item without the want-to-lead and least-likely columns lists both, in the template's order",
    drives: "checkList",
    votesMethod: "list items (no since, take 1)",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts"],
    answers: {
      "SharePointService.GetItems": [{
        success: true,
        data: { value: [{ ID: 1, Strength1: "Empathy", Strength2: "Achiever", Strength3: "Learner", Why: "setup check", MostLikely: "A" }] },
      }],
    },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", undefined, undefined, 1]]],
    ends: { returns: { missing: ["WantToLead", "LeastLikely"], empty: false } },
  },
  {
    scenario: "list column check: a list with no items yet is empty, with nothing missing",
    drives: "checkList",
    votesMethod: "list items (no since, take 1)",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts"],
    answers: { "SharePointService.GetItems": [{ success: true, data: { value: [] } }] },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", undefined, undefined, 1]]],
    ends: { returns: { missing: [], empty: true } },
  },
  {
    scenario: "list column check: a failed call says SharePoint couldn't open the list",
    drives: "checkList",
    votesMethod: "list items (no since, take 1)",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts"],
    answers: { "SharePointService.GetItems": [{ success: false, error: { status: 404, message: "List not found" } }] },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", undefined, undefined, 1]]],
    ends: { throwsError: "SharePoint couldn't open that list. Check the site link and the list name, and that you own the list." },
  },

  /* ---------- List items since a time, oldest first ---------- */
  {
    scenario: "list items since: items created at or after the time are asked for oldest first, at most 500, and come back as the list gave them",
    drives: "listItemsSince",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts", "2026-03-02T14:59:00.000Z"],
    answers: { "SharePointService.GetItems": [{ success: true, data: { value: [{ ID: 7, Strength1: "Empathy" }, { ID: 8, Strength1: "Achiever" }] } }] },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", "Created ge '2026-03-02T14:59:00.000Z'", "ID asc", 500]]],
    ends: { returns: [{ ID: 7, Strength1: "Empathy" }, { ID: 8, Strength1: "Achiever" }] },
  },
  {
    scenario: "list items since: no items since that time is an empty list",
    drives: "listItemsSince",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts", "2026-03-02T14:59:00.000Z"],
    answers: { "SharePointService.GetItems": [{ success: true, data: { value: [] } }] },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", "Created ge '2026-03-02T14:59:00.000Z'", "ID asc", 500]]],
    ends: { returns: [] },
  },
  {
    scenario: "list items since: a failed call says SharePoint didn't return the votes",
    drives: "listItemsSince",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts", "2026-03-02T14:59:00.000Z"],
    answers: { "SharePointService.GetItems": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", "Created ge '2026-03-02T14:59:00.000Z'", "ID asc", 500]]],
    ends: { throwsError: "SharePoint didn't return the votes. Reconnect SharePoint, or check the list." },
  },

  /* ---------- Adding a shared Bestiary row ---------- */
  {
    scenario: "adding shared rows: one totals row is posted as a list item without names or why lines, and its new id comes back",
    drives: "addShared",
    input: [
      "https://example.sharepoint.com/sites/night-shift",
      "Shared totals",
      [{
        key: "tk-1", roomKey: "escalation-1", title: "Escalation: the night shift", category: "customer-escalation", role: "customer-success", date: "2026-03-02", voters: 4, move: "action",
        points: { Empathy: 3, Achiever: 2 }, split: { "Strategic Thinking": 0, Executing: 2, "Relationship Building": 3, Influencing: 0 }, agreement: 0.75, shift: null, contested: false, referenceType: "judgment",
      }],
      "Night Shift",
    ],
    answers: { "SharePointService.PostItem": [{ success: true, data: { ID: 41 } }] },
    calls: [[
      "SharePointService",
      "PostItem",
      [
        "https://example.sharepoint.com/sites/night-shift",
        "Shared totals",
        {
          Title: "Escalation: the night shift", RoomKey: "escalation-1", Category: "customer-escalation", Role: "customer-success", SessionDate: "2026-03-02", Voters: 4, Move: "action", Party: "Night Shift",
          Points: '{"Empathy":3,"Achiever":2}', Agreement: 0.75, Shift: null, Contested: false, ReferenceType: "judgment", TotalsKey: "tk-1",
        },
      ],
    ]],
    ends: { returns: [41] },
  },
  {
    scenario: "adding shared rows: two rows are posted one after the other, each taking the next id",
    drives: "addShared",
    input: [
      "https://example.sharepoint.com/sites/night-shift",
      "Shared totals",
      [
        {
          key: "tk-1", roomKey: "escalation-1", title: "Escalation: the night shift", category: "customer-escalation", role: "customer-success", date: "2026-03-02", voters: 4, move: "action",
          points: { Empathy: 3 }, split: { "Strategic Thinking": 0, Executing: 0, "Relationship Building": 3, Influencing: 0 }, agreement: null, shift: 0.5, contested: true, referenceType: "none",
        },
        {
          key: "tk-2", roomKey: "escalation-2", title: "Escalation: the weekend handover", category: "customer-escalation", role: "customer-success", date: "2026-03-09", voters: 3, move: "counter",
          points: { Achiever: 2 }, split: { "Strategic Thinking": 0, Executing: 2, "Relationship Building": 0, Influencing: 0 }, agreement: 1, shift: null, contested: false, referenceType: "consensus",
        },
      ],
      "Night Shift",
    ],
    answers: { "SharePointService.PostItem": [{ success: true, data: { ID: 41 } }, { success: true, data: { Id: 42 } }] },
    calls: [
      [
        "SharePointService",
        "PostItem",
        [
          "https://example.sharepoint.com/sites/night-shift",
          "Shared totals",
          {
            Title: "Escalation: the night shift", RoomKey: "escalation-1", Category: "customer-escalation", Role: "customer-success", SessionDate: "2026-03-02", Voters: 4, Move: "action", Party: "Night Shift",
            Points: '{"Empathy":3}', Agreement: null, Shift: 0.5, Contested: true, ReferenceType: "none", TotalsKey: "tk-1",
          },
        ],
      ],
      [
        "SharePointService",
        "PostItem",
        [
          "https://example.sharepoint.com/sites/night-shift",
          "Shared totals",
          {
            Title: "Escalation: the weekend handover", RoomKey: "escalation-2", Category: "customer-escalation", Role: "customer-success", SessionDate: "2026-03-09", Voters: 3, Move: "counter", Party: "Night Shift",
            Points: '{"Achiever":2}', Agreement: 1, Shift: null, Contested: false, ReferenceType: "consensus", TotalsKey: "tk-2",
          },
        ],
      ],
    ],
    ends: { returns: [41, 42] },
  },
  {
    scenario: "adding shared rows: a refused post stops the rest and says the list didn't accept the row",
    drives: "addShared",
    input: [
      "https://example.sharepoint.com/sites/night-shift",
      "Shared totals",
      [
        {
          key: "tk-1", roomKey: "escalation-1", title: "Escalation: the night shift", category: "customer-escalation", role: "customer-success", date: "2026-03-02", voters: 4, move: "action",
          points: { Empathy: 3 }, split: { "Strategic Thinking": 0, Executing: 0, "Relationship Building": 3, Influencing: 0 }, agreement: null, shift: null, contested: false, referenceType: "none",
        },
        {
          key: "tk-2", roomKey: "escalation-2", title: "Escalation: the weekend handover", category: "customer-escalation", role: "customer-success", date: "2026-03-09", voters: 3, move: "counter",
          points: { Achiever: 2 }, split: { "Strategic Thinking": 0, Executing: 2, "Relationship Building": 0, Influencing: 0 }, agreement: 1, shift: null, contested: false, referenceType: "consensus",
        },
      ],
      "Night Shift",
    ],
    answers: { "SharePointService.PostItem": [{ success: false, error: { status: 403, message: "Forbidden" } }] },
    calls: [
      [
        "SharePointService",
        "PostItem",
        [
          "https://example.sharepoint.com/sites/night-shift",
          "Shared totals",
          {
            Title: "Escalation: the night shift", RoomKey: "escalation-1", Category: "customer-escalation", Role: "customer-success", SessionDate: "2026-03-02", Voters: 4, Move: "action", Party: "Night Shift",
            Points: '{"Empathy":3}', Agreement: null, Shift: null, Contested: false, ReferenceType: "none", TotalsKey: "tk-1",
          },
        ],
      ],
    ],
    ends: { throwsError: "SharePoint didn't accept the totals row. Check you can add items to the shared list." },
  },

  /* ---------- Deleting list items ---------- */
  {
    scenario: "deleting list items: each id is deleted by itself, in the order given, and the number that went comes back",
    drives: "deleteListItems",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts", ["12", "15"]],
    answers: { "SharePointService.DeleteItem": [{ success: true, data: null }] },
    calls: [
      ["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 12]],
      ["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 15]],
    ],
    ends: { returns: 2 },
  },
  {
    scenario: "deleting list items: a delete that fails is not counted and the rest still go",
    drives: "deleteListItems",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts", ["12", "15"]],
    answers: { "SharePointService.DeleteItem": [{ success: false, error: { status: 404, message: "Gone" } }, { success: true, data: null }] },
    calls: [
      ["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 12]],
      ["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 15]],
    ],
    ends: { returns: 1 },
  },
  {
    scenario: "deleting list items: an id that is no whole number is skipped without a call",
    drives: "deleteListItems",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts", ["abc", "12", "1.5"]],
    answers: { "SharePointService.DeleteItem": [{ success: true, data: null }] },
    calls: [["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 12]]],
    ends: { returns: 1 },
  },
  {
    scenario: "deleting list items: no ids means no calls and none gone",
    drives: "deleteListItems",
    input: ["https://example.sharepoint.com/sites/night-shift", "Loadouts", []],
    answers: {},
    calls: [],
    ends: { returns: 0 },
  },

  /* ---------- Reading the shared list: no since, oldest first, at most 5000 ---------- */
  {
    scenario: "reading the shared list: no since, oldest first, at most 5000 (take 5000), and each item read as a totals row with its item id",
    drives: "readShared",
    input: ["https://example.sharepoint.com/sites/night-shift", "Shared totals"],
    answers: {
      "SharePointService.GetItems": [{
        success: true,
        data: {
          value: [{
            ID: 41, Title: "Escalation: the night shift", RoomKey: "escalation-1", Category: "customer-escalation", Role: "customer-success", SessionDate: "2026-03-02", Voters: 4, Move: "action", Party: "Night Shift",
            Points: '{"Empathy":3,"Achiever":2}', Agreement: 0.75, Shift: null, Contested: false, ReferenceType: "judgment", TotalsKey: "tk-1",
          }],
        },
      }],
    },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Shared totals", undefined, "ID asc", 5000]]],
    ends: {
      returns: [{
        key: "tk-1", roomKey: "escalation-1", title: "Escalation: the night shift", category: "customer-escalation", role: "customer-success", date: "2026-03-02", voters: 4, move: "action",
        points: {
        Analytical: 0, Context: 0, Futuristic: 0, Ideation: 0, Input: 0, Intellection: 0, Learner: 0, Strategic: 0,
        Achiever: 2, Arranger: 0, Belief: 0, Consistency: 0, Deliberative: 0, Discipline: 0, Focus: 0, Responsibility: 0, Restorative: 0,
        Adaptability: 0, Connectedness: 0, Developer: 0, Empathy: 3, Harmony: 0, Includer: 0, Individualization: 0, Positivity: 0, Relator: 0,
        Activator: 0, Command: 0, Communication: 0, Competition: 0, Maximizer: 0, "Self-Assurance": 0, Significance: 0, Woo: 0,
        },
        split: { "Strategic Thinking": 0, Executing: 0, "Relationship Building": 0, Influencing: 0 },
        agreement: 0.75, shift: null, contested: false, referenceType: "judgment", party: "Night Shift", itemId: 41,
      }],
    },
  },
  {
    scenario: "reading the shared list: an item with no room key, and one whose points do not parse, are left out",
    drives: "readShared",
    input: ["https://example.sharepoint.com/sites/night-shift", "Shared totals"],
    answers: {
      "SharePointService.GetItems": [{
        success: true,
        data: { value: [{ ID: 42, Title: "No room", Points: "{}", TotalsKey: "tk-2" }, { ID: 43, RoomKey: "escalation-3", Points: "{oops", TotalsKey: "tk-3" }] },
      }],
    },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Shared totals", undefined, "ID asc", 5000]]],
    ends: { returns: [] },
  },
  {
    // Added after the recording, from main before the Votes move: the sentence names the shared list in Skin words, so only the throw is kept.
    scenario: "reading the shared list: a failed read makes the one call and throws",
    drives: "readShared",
    input: ["https://example.sharepoint.com/sites/night-shift", "Shared totals"],
    answers: { "SharePointService.GetItems": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Shared totals", undefined, "ID asc", 5000]]],
    ends: { throwsAnError: true },
  },

  /* ---------- The vote source over its default connector Adapters ---------- */
  {
    scenario: "the Forms vote source, where a new Session starts: probes each response number after the calibration vote until four in a row are missing",
    drives: "voteSource",
    input: [
      { kind: "forms", formId: "form-night-shift", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=form-night-shift", title: "Boss Rooms (Night Shift)", map: null, calibratedRef: 2, sequential: "yes" },
      "startCursor",
      [],
    ],
    answers: {
      "MicrosoftFormsService.GetFormResponseById": [
        { success: true, data: { responder: "ada@example.com" } },
        { success: false, error: { status: 404, message: "ResponseNotFound" } },
      ],
    },
    calls: [
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 3]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 4]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 5]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 6]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 7]],
    ],
    ends: { returns: 3 },
  },
  {
    scenario: "the Forms vote source, one read: asks for the next response number and looks ahead of the first missing one before it stops",
    drives: "voteSource",
    input: [
      {
        kind: "forms", formId: "form-night-shift", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=form-night-shift", title: "Boss Rooms (Night Shift)",
        map: { first: "r1", second: "r2", third: "r3", why: "rw", want: "", most: "", least: "" }, calibratedRef: 2, sequential: "yes",
      },
      "read",
      { source: "forms", startRef: 2, cursor: 2, windows: [] },
    ],
    answers: {
      "MicrosoftFormsService.GetFormResponseById": [
        { success: true, data: { responder: "ada@example.com", r1: "Empathy", r2: "Achiever", r3: "Learner", rw: "setup check" } },
        { success: false, error: { status: 404, message: "ResponseNotFound" } },
      ],
    },
    calls: [
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 3]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 4]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 5]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 6]],
      ["MicrosoftFormsService", "GetFormResponseById", ["form-night-shift", 7]],
    ],
    ends: { returns: { refs: ["3"], cursor: 3, gaps: [] } },
  },
  {
    scenario: "the Excel vote source, where a new Session starts: counts the rows already in the workbook, a page of 500 at a time, from skip 0",
    drives: "voteSource",
    input: [
      { kind: "excel", formId: "form-night-shift", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=form-night-shift", title: "", drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" },
      "startCursor",
      [],
    ],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: true, data: { value: [{ ID: 1 }, { ID: 2 }, { ID: 3 }] } }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 500, 0, undefined, undefined, "ISO 8601"]]],
    ends: { returns: 3 },
  },
  {
    scenario: "the Excel vote source, one read: asks for the rows after the Session's first rows (skip) and reads their ids as refs",
    drives: "voteSource",
    input: [
      { kind: "excel", formId: "form-night-shift", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=form-night-shift", title: "", drive: "b!NightShiftDrive0123456789", file: "01ABCDEF", table: "Table1" },
      "read",
      { source: "excel", startRef: 2, cursor: 2, windows: [] },
    ],
    answers: { "ExcelOnline_Business_Service.GetItems": [{ success: true, data: { value: [{ ID: 3, Email: "Ada@Example.com" }, { ID: 4, Email: "grace@example.com" }] } }] },
    calls: [["ExcelOnline_Business_Service", "GetItems", ["me", "b!NightShiftDrive0123456789", "01ABCDEF", "Table1", undefined, undefined, 500, 2, undefined, undefined, "ISO 8601"]]],
    ends: { returns: { refs: ["3", "4"], cursor: 4, gaps: [] } },
  },
  {
    scenario: "the SharePoint list vote source, where a new Session starts: from 0, with no call",
    drives: "voteSource",
    input: [{ kind: "list", site: "https://example.sharepoint.com/sites/night-shift", list: "Loadouts", confirmed: [] }, "startCursor", []],
    answers: {},
    calls: [],
    ends: { returns: 0 },
  },
  {
    scenario: "the SharePoint list vote source, one read: asks for the items created since a minute before the first window opened, oldest first",
    drives: "voteSource",
    input: [
      { kind: "list", site: "https://example.sharepoint.com/sites/night-shift", list: "Loadouts", confirmed: [] },
      "read",
      { source: "list", startRef: 0, cursor: 5, windows: [{ open: "2026-03-02T15:00:00.000Z" }] },
    ],
    answers: {
      "SharePointService.GetItems": [{
        success: true,
        data: { value: [{ ID: 7, Author: { Email: "Ada@Example.com" }, Created: "2026-03-02T15:01:00Z" }, { ID: 8, Author: { Email: "grace@example.com" }, Created: "2026-03-02T15:02:00Z" }] },
      }],
    },
    calls: [["SharePointService", "GetItems", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", "Created ge '2026-03-02T14:59:00.000Z'", "ID asc", 500]]],
    ends: { returns: { refs: ["7", "8"], cursor: 8, gaps: [] } },
  },
  {
    scenario: "the SharePoint list vote source, deleting votes: every counted and held vote of the list Sessions goes once, by its id, and other Sessions' votes stay",
    drives: "voteSource",
    input: [
      { kind: "list", site: "https://example.sharepoint.com/sites/night-shift", list: "Loadouts", confirmed: [] },
      "deleteVotes",
      [
        { source: "list", loadouts: [{ ref: "7" }, { ref: "8" }], held: [{ ref: "9" }, { ref: "8" }] },
        { source: "forms", loadouts: [{ ref: "3" }], held: [] },
      ],
    ],
    answers: { "SharePointService.DeleteItem": [{ success: true, data: null }] },
    calls: [
      ["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 7]],
      ["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 8]],
      ["SharePointService", "DeleteItem", ["https://example.sharepoint.com/sites/night-shift", "Loadouts", 9]],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "the SharePoint list vote source, deleting votes: Sessions with no list votes make no call",
    drives: "voteSource",
    input: [
      { kind: "list", site: "https://example.sharepoint.com/sites/night-shift", list: "Loadouts", confirmed: [] },
      "deleteVotes",
      [{ source: "forms", loadouts: [{ ref: "3" }], held: [] }],
    ],
    answers: {},
    calls: [],
    ends: { returns: undefined },
  },
  {
    scenario: "the Forms vote source, deleting votes: nothing is deleted, Forms responses are the Manager's to delete in Forms",
    drives: "voteSource",
    input: [
      { kind: "forms", formId: "form-night-shift", link: "https://forms.office.com/Pages/ResponsePage.aspx?id=form-night-shift", title: "Boss Rooms (Night Shift)", map: null, calibratedRef: 2, sequential: "yes" },
      "deleteVotes",
      [{ source: "forms", loadouts: [{ ref: "3" }], held: [] }],
    ],
    answers: {},
    calls: [],
    ends: { returns: undefined },
  },
];

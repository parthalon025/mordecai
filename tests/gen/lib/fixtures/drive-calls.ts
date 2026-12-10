// The Microsoft 365 route's OneDrive and SharePoint connector calls, as main makes them (#105, spec #94). Literal data only: each row
// names its scenario and the exported Drive function it drives, scripts what each connector operation answers (one list per operation:
// the nth call takes the nth answer, the last repeats), and states the connector calls expected in order, [connector, operation, arguments],
// and the outcome. Nothing here is built by a loop or a helper, so it cannot drift with the code it records. tests/gen/drive-calls.ts runs it.
// The Files move onto its Interface drives the same functions and passes this file unedited. People and files are invented.

export const DRIVE_FUNCTIONS = ["readJson", "readFile", "mutateFile", "mutateJson", "writeText", "deleteFile", "lookupFile", "readSharePointFile", "writeSharePointFile"] as const;
export type DriveFunction = (typeof DRIVE_FUNCTIONS)[number];
/** Exported functions that reach no connector themselves: the setters and memory doubles the logic suites use, and the result reader. */
export const PURE_EXPORTS = ["setDriveAdapter", "setFilesAdapter", "createMemoryDrive", "setSharePointAdapter", "createMemorySharePoint", "isNotFound"] as const;

export interface DriveCallRow {
  scenario: string;
  /** The exported function of src/lib/drive.ts this row drives. */
  drives: DriveFunction;
  /** Its arguments, without the change a mutate takes: [path, fallback] for readJson and mutateJson, [site, path, text] for writeSharePointFile. */
  input: readonly unknown[];
  /** mutateFile with the roster files' options ({ label: "roster ", roster: true }), as src/lib/roster-write.ts calls it. */
  rosterRule?: true;
  /** What the mutate's change returns: the new text for mutateFile, the new value for mutateJson. */
  writes?: string | object;
  /** "<connector>.<operation>" -> what each call to it answers, in call order. An operation with no entry answers the stand-in's default 404. */
  answers: Readonly<Record<string, readonly unknown[]>>;
  /** Every connector call, in order: [connector, operation, arguments]. */
  calls: readonly (readonly [string, string, readonly unknown[]])[];
  /** What the function returns, throws (the value thrown), or throws as an Error (its message). */
  ends: { returns: unknown } | { throws: unknown } | { throwsError: string };
  /** What the change was handed, one entry per call to it: the raw file (mutateFile) or the current value (mutateJson). */
  saw?: readonly unknown[];
}

export const DRIVE_CALLS: readonly DriveCallRow[] = [
  /* ---------- Reading JSON ---------- */
  {
    scenario: "reading JSON: an existing file is read by its path and parsed",
    drives: "readJson",
    input: ["/Team Strengths Tracker/ada.json", { name: "fallback" }],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: '{"name":"Ada"}' }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: { name: "Ada" } },
  },
  {
    scenario: "reading JSON: a missing file (a 404 status) reads as its fallback",
    drives: "readJson",
    input: ["/Team Strengths Tracker/ada.json", { name: "fallback" }],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: { name: "fallback" } },
  },
  {
    scenario: "reading JSON: a missing file named only in the message (no status) reads as its fallback",
    drives: "readJson",
    input: ["/Team Strengths Tracker/ada.json", { name: "fallback" }],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { message: "The file was Not Found." } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: { name: "fallback" } },
  },
  {
    scenario: "reading JSON: any other failure is thrown as it came",
    drives: "readJson",
    input: ["/Team Strengths Tracker/ada.json", { name: "fallback" }],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { throws: { status: 500, message: "boom" } },
  },
  {
    scenario: "reading JSON: a file that does not parse throws the saved-file sentence",
    drives: "readJson",
    input: ["/Team Strengths Tracker/ada.json", { name: "fallback" }],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: "{oops" }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { throwsError: "A saved file could not be read." },
  },

  /* ---------- A raw read ---------- */
  {
    scenario: "a raw read: the connector's result comes back as it came",
    drives: "readFile",
    input: ["/Team Strengths Tracker/ada.json"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: '{"name":"Ada"}' }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: { success: true, data: '{"name":"Ada"}' } },
  },
  {
    scenario: "a raw read: a failure comes back as it came, nothing is thrown",
    drives: "readFile",
    input: ["/Team Strengths Tracker/ada.json"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { status: 403, message: "Blocked" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: { success: false, error: { status: 403, message: "Blocked" } } },
  },

  /* ---------- Looking up a file's drive and id (the workbook lookup) ---------- */
  {
    scenario: "looking up a file: its metadata (item id and file locator) comes back as it came",
    drives: "lookupFile",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01ABCDEF", FileLocator: "b!drive-one" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { returns: { success: true, data: { Id: "01ABCDEF", FileLocator: "b!drive-one" } } },
  },
  {
    scenario: "looking up a file: a missing file comes back as the failure it came as",
    drives: "lookupFile",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { returns: { success: false, error: { status: 404, message: "Not found" } } },
  },

  /* ---------- Mutating a file that exists: its item id reads it and updates it ---------- */
  {
    scenario: "mutating a file: an existing file is looked up, read by its item id and updated by the same id",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: asked about the plan.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01NOTES", FileLocator: "" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "Ada: started." }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01NOTES" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: asked about the plan."]],
    ],
    ends: { returns: undefined },
    saw: ["Ada: started."],
  },
  {
    scenario: "mutating JSON: an existing file's parsed value goes to the change and comes back as pretty JSON through an update by item id",
    drives: "mutateJson",
    input: ["/Team Strengths Tracker/guilds.json", { list: [] }],
    writes: { list: ["Ada", "Bo"] },
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01GUILDS", FileLocator: "" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: '{"list":["Ada"]}' }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01GUILDS" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/guilds.json"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01GUILDS", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01GUILDS", '{\n  "list": [\n    "Ada",\n    "Bo"\n  ]\n}']],
    ],
    ends: { returns: undefined },
    saw: [{ list: ["Ada"] }],
  },
  {
    scenario: "mutating a file: a lookup that fails other than as missing is thrown, with no read and no write",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "unused",
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]]],
    ends: { throws: { status: 500, message: "boom" } },
    saw: [],
  },
  {
    scenario: "mutating a file: a read by item id that fails is thrown, with no write",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "unused",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01NOTES", FileLocator: "" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: false, error: { status: 503, message: "busy" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
    ],
    ends: { throws: { status: 503, message: "busy" } },
    saw: [],
  },
  {
    scenario: "mutating a file: an update that fails is thrown as it came",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: asked about the plan.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01NOTES", FileLocator: "" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "Ada: started." }],
      "OneDriveforBusinessService.UpdateFile": [{ success: false, error: { status: 423, message: "Locked" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: asked about the plan."]],
    ],
    ends: { throws: { status: 423, message: "Locked" } },
    saw: ["Ada: started."],
  },

  /* ---------- Creating a missing file ---------- */
  {
    scenario: "creating a file: a missing file is created in its folder, from what the change makes of nothing",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: started.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: true, data: { Id: "01NOTES" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]],
    ],
    ends: { returns: undefined },
    saw: [undefined],
  },
  {
    scenario: "creating a file: mutating JSON on a missing file hands the change its fallback and creates the file as pretty JSON",
    drives: "mutateJson",
    input: ["/Team Strengths Tracker/guilds.json", { list: [] }],
    writes: { list: ["Bo"] },
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: true, data: { Id: "01GUILDS" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/guilds.json"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "guilds.json", '{\n  "list": [\n    "Bo"\n  ]\n}']],
    ],
    ends: { returns: undefined },
    saw: [{ list: [] }],
  },
  {
    scenario: "creating a file: a lookup that is missing only by its message (no status) still creates the file",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: started.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { message: "File not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: true, data: { Id: "01NOTES" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]],
    ],
    ends: { returns: undefined },
    saw: [undefined],
  },

  /* ---------- The create race: the file appears between lookup and create, so it is updated instead ---------- */
  {
    scenario: "the create race: a 409 on create looks the file up again and updates their copy, built on what they wrote",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: started. Bo: joined.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [
        { success: false, error: { status: 404, message: "Not found" } },
        { success: true, data: { Id: "01NOTES", FileLocator: "" } },
      ],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "Ada: started." }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01NOTES" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started. Bo: joined."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: started. Bo: joined."]],
    ],
    ends: { returns: undefined },
    saw: [undefined, "Ada: started."],
  },
  {
    scenario: "the create race: a create refused with the code nameAlreadyExists (no status) is the same race",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: started. Bo: joined.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [
        { success: false, error: { status: 404, message: "Not found" } },
        { success: true, data: { Id: "01NOTES", FileLocator: "" } },
      ],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { code: "nameAlreadyExists", message: "Conflict" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "Ada: started." }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01NOTES" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started. Bo: joined."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: started. Bo: joined."]],
    ],
    ends: { returns: undefined },
    saw: [undefined, "Ada: started."],
  },
  {
    scenario: "the create race: a create refused with nameAlreadyExists in its message is the same race",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: started. Bo: joined.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [
        { success: false, error: { status: 404, message: "Not found" } },
        { success: true, data: { Id: "01NOTES", FileLocator: "" } },
      ],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { message: "Error: nameAlreadyExists" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "Ada: started." }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01NOTES" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started. Bo: joined."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: started. Bo: joined."]],
    ],
    ends: { returns: undefined },
    saw: [undefined, "Ada: started."],
  },

  /* ---------- A conflict that does not go away: one retry, then the conflict is thrown ---------- */
  {
    scenario: "a conflict that does not go away: the file still missing on the retry throws the conflict, with no second create",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: started.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
    ],
    ends: { throws: { status: 409, message: "A file with that name already exists." } },
    saw: [undefined],
  },
  {
    scenario: "a conflict that does not go away: an update refused after the retry is thrown as it came, with no third attempt",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/notes.md"],
    writes: "Ada: started. Bo: joined.",
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [
        { success: false, error: { status: 404, message: "Not found" } },
        { success: true, data: { Id: "01NOTES", FileLocator: "" } },
      ],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "Ada: started." }],
      "OneDriveforBusinessService.UpdateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started. Bo: joined."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: started. Bo: joined."]],
    ],
    ends: { throws: { status: 409, message: "A file with that name already exists." } },
    saw: [undefined, "Ada: started."],
  },

  /* ---------- The roster files: "missing" is only a 404 status ---------- */
  {
    scenario: "the roster rule: a 404 status on lookup is missing, so the file is created",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/roster.json"],
    rosterRule: true,
    writes: '{"people":[]}',
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: true, data: { Id: "01ROSTER" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/roster.json"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "roster.json", '{"people":[]}']],
    ],
    ends: { returns: undefined },
    saw: [undefined],
  },
  {
    scenario: "the roster rule: a lookup failure that only says \"not found\" in its message is not missing, so it is thrown and nothing is created",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/roster.json"],
    rosterRule: true,
    writes: "unused",
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { message: "File not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/roster.json"]]],
    ends: { throws: { message: "File not found" } },
    saw: [],
  },
  {
    scenario: "the roster rule: a missing roster that was created in the meantime is still updated, built on their copy",
    drives: "mutateFile",
    input: ["/Team Strengths Tracker/roster.json"],
    rosterRule: true,
    writes: '{"people":["Ada"]}',
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [
        { success: false, error: { status: 404, message: "Not found" } },
        { success: true, data: { Id: "01ROSTER", FileLocator: "" } },
      ],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: '{"people":[]}' }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01ROSTER" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/roster.json"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "roster.json", '{"people":["Ada"]}']],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/roster.json"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01ROSTER", false]],
      ["OneDriveforBusinessService", "UpdateFile", ["01ROSTER", '{"people":["Ada"]}']],
    ],
    ends: { returns: undefined },
    saw: [undefined, '{"people":[]}'],
  },

  /* ---------- Writing text ---------- */
  {
    scenario: "writing text: an existing file is looked up and replaced by its item id, with no read",
    drives: "writeText",
    input: ["/Team Strengths Tracker/report.md", "Ada leads."],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01REPORT", FileLocator: "" } }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01REPORT" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "UpdateFile", ["01REPORT", "Ada leads."]],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "writing text: a missing file is created in its folder",
    drives: "writeText",
    input: ["/Team Strengths Tracker/report.md", "Ada leads."],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: true, data: { Id: "01REPORT" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "report.md", "Ada leads."]],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "writing text: a file that appears between lookup and create is replaced by its item id instead",
    drives: "writeText",
    input: ["/Team Strengths Tracker/report.md", "Ada leads."],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [
        { success: false, error: { status: 404, message: "Not found" } },
        { success: true, data: { Id: "01REPORT", FileLocator: "" } },
      ],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01REPORT" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "report.md", "Ada leads."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "UpdateFile", ["01REPORT", "Ada leads."]],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "writing text: a conflict that does not go away throws the conflict after one new lookup",
    drives: "writeText",
    input: ["/Team Strengths Tracker/report.md", "Ada leads."],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "report.md", "Ada leads."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
    ],
    ends: { throws: { status: 409, message: "A file with that name already exists." } },
  },
  {
    scenario: "writing text: a lookup that fails other than as missing is thrown, with no write",
    drives: "writeText",
    input: ["/Team Strengths Tracker/report.md", "Ada leads."],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]]],
    ends: { throws: { status: 500, message: "boom" } },
  },
  {
    scenario: "writing text: a write that fails is thrown as it came",
    drives: "writeText",
    input: ["/Team Strengths Tracker/report.md", "Ada leads."],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01REPORT", FileLocator: "" } }],
      "OneDriveforBusinessService.UpdateFile": [{ success: false, error: { status: 423, message: "Locked" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "UpdateFile", ["01REPORT", "Ada leads."]],
    ],
    ends: { throws: { status: 423, message: "Locked" } },
  },

  /* ---------- Deleting: a missing file counts as done ---------- */
  {
    scenario: "deleting: an existing file is looked up and deleted by its item id",
    drives: "deleteFile",
    input: ["/Team Strengths Tracker/report.md"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01REPORT", FileLocator: "" } }],
      "OneDriveforBusinessService.DeleteFile": [{ success: true }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "DeleteFile", ["01REPORT"]],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "deleting: a file that is already missing counts as done, with no delete",
    drives: "deleteFile",
    input: ["/Team Strengths Tracker/report.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]]],
    ends: { returns: undefined },
  },
  {
    scenario: "deleting: a file that is gone by the time of the delete counts as done",
    drives: "deleteFile",
    input: ["/Team Strengths Tracker/report.md"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01REPORT", FileLocator: "" } }],
      "OneDriveforBusinessService.DeleteFile": [{ success: false, error: { status: 404, message: "Not found" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "DeleteFile", ["01REPORT"]],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "deleting: a lookup that fails other than as missing is not thrown, and nothing is deleted",
    drives: "deleteFile",
    input: ["/Team Strengths Tracker/report.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]]],
    ends: { returns: undefined },
  },
  {
    scenario: "deleting: a delete that fails other than as missing is not thrown",
    drives: "deleteFile",
    input: ["/Team Strengths Tracker/report.md"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01REPORT", FileLocator: "" } }],
      "OneDriveforBusinessService.DeleteFile": [{ success: false, error: { status: 423, message: "Locked" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "DeleteFile", ["01REPORT"]],
    ],
    ends: { returns: undefined },
  },

  /* ---------- A SharePoint file by site and path ---------- */
  {
    scenario: "reading a SharePoint file: read by site and path, the result coming back as it came",
    drives: "readSharePointFile",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"],
    answers: { "SharePointService.GetFileContentByPath": [{ success: true, data: '{"name":"Studio"}' }] },
    calls: [["SharePointService", "GetFileContentByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", false]]],
    ends: { returns: { success: true, data: '{"name":"Studio"}' } },
  },
  {
    scenario: "reading a SharePoint file: a failure comes back as it came, nothing is thrown",
    drives: "readSharePointFile",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"],
    answers: { "SharePointService.GetFileContentByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["SharePointService", "GetFileContentByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", false]]],
    ends: { returns: { success: false, error: { status: 404, message: "Not found" } } },
  },
  {
    scenario: "writing a SharePoint file: an existing file is looked up by site and path, then updated by site and item id",
    drives: "writeSharePointFile",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: {
      "SharePointService.GetFileMetadataByPath": [{ success: true, data: { Id: "42" } }],
      "SharePointService.UpdateFile": [{ success: true }],
    },
    calls: [
      ["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]],
      ["SharePointService", "UpdateFile", ["https://example.sharepoint.com/sites/Studio", "42", '{"name":"Studio"}']],
    ],
    ends: { returns: { success: true } },
  },
  {
    scenario: "writing a SharePoint file: a missing file is created in its folder, by site",
    drives: "writeSharePointFile",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: {
      "SharePointService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "SharePointService.CreateFile": [{ success: true }],
    },
    calls: [
      ["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]],
      ["SharePointService", "CreateFile", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company", "company.json", '{"name":"Studio"}']],
    ],
    ends: { returns: { success: true } },
  },
  {
    scenario: "writing a SharePoint file: a lookup that fails other than as missing comes back as that failure, with no create",
    drives: "writeSharePointFile",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: { "SharePointService.GetFileMetadataByPath": [{ success: false, error: { status: 403, message: "Blocked" } }] },
    calls: [["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]]],
    ends: { returns: { success: false, error: { status: 403, message: "Blocked" } } },
  },
  {
    scenario: "writing a SharePoint file: a lookup that succeeds with no item id comes back as a failure with no error, with no create",
    drives: "writeSharePointFile",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: { "SharePointService.GetFileMetadataByPath": [{ success: true, data: {} }] },
    calls: [["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]]],
    ends: { returns: { success: false, error: undefined } },
  },
  {
    scenario: "writing a SharePoint file: a create that fails comes back as it came, with no second attempt",
    drives: "writeSharePointFile",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: {
      "SharePointService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "SharePointService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
    },
    calls: [
      ["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]],
      ["SharePointService", "CreateFile", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company", "company.json", '{"name":"Studio"}']],
    ],
    ends: { returns: { success: false, error: { status: 409, message: "A file with that name already exists." } } },
  },
];

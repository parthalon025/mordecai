// The Files Interface on the Microsoft 365 route: each method of the CMR Files Adapter (src/lib/files-cmr.ts), over the generated
// clients, with the connector calls it makes in order and what it answers (#106, spec #94). Literal data only, as in drive-calls.ts
// beside it: each row names its scenario and the Interface method it drives, scripts what each connector operation answers (one
// list per operation: the nth call takes the nth answer, the last repeats), and states the calls, [connector, operation, arguments],
// and the outcome. Nothing here is built by a loop or a helper. tests/gen/drive-calls.ts runs it. These rows were added with the
// Files move; the rows of drive-calls.ts, recorded from main before it, prove the exported Drive functions did not change.
// People and files are invented.

export const FILES_METHODS = ["read", "open", "write", "remove", "locate", "readSharePoint", "writeSharePoint"] as const;
export type FilesMethod = (typeof FILES_METHODS)[number];

export interface FilesCallRow {
  scenario: string;
  /** The Files Interface method this row drives, on the CMR Files Adapter over the generated clients. */
  method: FilesMethod;
  /** Its arguments: [path, options?] for read and open, [path, text, expect] for write, [path] for remove and locate, [site, path, text?] for SharePoint. */
  input: readonly unknown[];
  /** "<connector>.<operation>" -> what each call to it answers, in call order. An operation with no entry answers the stand-in's default 404. */
  answers: Readonly<Record<string, readonly unknown[]>>;
  /** Every connector call, in order: [connector, operation, arguments]. */
  calls: readonly (readonly [string, string, readonly unknown[]])[];
  /** What the method answers, or the value it throws. */
  ends: { returns: unknown } | { throws: unknown };
}

export const FILES_CALLS: readonly FilesCallRow[] = [
  /* ---------- read: a file's text by its path, or nothing ---------- */
  {
    scenario: "read: a file's text, by its path",
    method: "read",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: "Ada: asked about the plan." }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/notes.md", false]]],
    ends: { returns: "Ada: asked about the plan." },
  },
  {
    scenario: "read: a file the connector hands back as bytes is UTF-8 text",
    method: "read",
    input: ["/Team Strengths Tracker/ada.json"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: new Uint8Array([123, 34, 110, 97, 109, 101, 34, 58, 34, 90, 111, 195, 171, 34, 125]) }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: '{"name":"Zoë"}' },
  },
  {
    scenario: "read: a file the connector hands back as base64 is its decoded text",
    method: "read",
    input: ["/Team Strengths Tracker/ada.json"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: "eyJuYW1lIjoiQWRhIn0=" }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: '{"name":"Ada"}' },
  },
  {
    scenario: "read: a file the connector hands back in a content envelope is the envelope's decoded text",
    method: "read",
    input: ["/Team Strengths Tracker/ada.json"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: { "$content-type": "application/octet-stream", $content: "eyJuYW1lIjoiQWRhIn0=" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: '{"name":"Ada"}' },
  },
  {
    scenario: "read: a JSON file the connector hands back already parsed is its text, as pretty JSON",
    method: "read",
    input: ["/Team Strengths Tracker/ada.json"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: true, data: { name: "Ada" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/ada.json", false]]],
    ends: { returns: '{\n  "name": "Ada"\n}' },
  },
  {
    scenario: "read: a missing file (a 404 status) is nothing",
    method: "read",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/notes.md", false]]],
    ends: { returns: null },
  },
  {
    scenario: "read: a missing file named only in the message (no status) is nothing",
    method: "read",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { message: "The file was Not Found." } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/notes.md", false]]],
    ends: { returns: null },
  },
  {
    scenario: "read: any other failure is thrown as it came",
    method: "read",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/notes.md", false]]],
    ends: { throws: { status: 500, message: "boom" } },
  },
  {
    scenario: "read with the roster option: a 404 status is nothing",
    method: "read",
    input: ["/Team Strengths Tracker/roster.json", { roster: true }],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/roster.json", false]]],
    ends: { returns: null },
  },
  {
    scenario: "read with the roster option: a failure that says \"not found\" only in its message is thrown",
    method: "read",
    input: ["/Team Strengths Tracker/roster.json", { roster: true }],
    answers: { "OneDriveforBusinessService.GetFileContentByPath": [{ success: false, error: { status: 400, message: "not found-ish" } }] },
    calls: [["OneDriveforBusinessService", "GetFileContentByPath", ["/Team Strengths Tracker/roster.json", false]]],
    ends: { throws: { status: 400, message: "not found-ish" } },
  },

  /* ---------- open: a file's text and its version (the item id), or nothing ---------- */
  {
    scenario: "open: a file is looked up by its path and read by its item id, and the item id is its version",
    method: "open",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01NOTES", FileLocator: "" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "Ada: started." }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
    ],
    ends: { returns: { text: "Ada: started.", version: "01NOTES" } },
  },
  {
    scenario: "open: a file's content is decoded as read does it",
    method: "open",
    input: ["/Team Strengths Tracker/ada.json"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01ADA", FileLocator: "" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: true, data: "eyJuYW1lIjoiQWRhIn0=" }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/ada.json"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01ADA", false]],
    ],
    ends: { returns: { text: '{"name":"Ada"}', version: "01ADA" } },
  },
  {
    scenario: "open: a missing file (a 404 status on the lookup) is nothing, with no read",
    method: "open",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]]],
    ends: { returns: null },
  },
  {
    scenario: "open: a missing file named only in the lookup's message is nothing",
    method: "open",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { message: "File not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]]],
    ends: { returns: null },
  },
  {
    scenario: "open: a lookup that answers with no item id is nothing, with no read",
    method: "open",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: {} }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]]],
    ends: { returns: null },
  },
  {
    scenario: "open: a lookup that fails other than as missing is thrown, with no read",
    method: "open",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]]],
    ends: { throws: { status: 500, message: "boom" } },
  },
  {
    scenario: "open: a read by item id that fails is thrown as it came, a 404 too (the lookup found the file)",
    method: "open",
    input: ["/Team Strengths Tracker/notes.md"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01NOTES", FileLocator: "" } }],
      "OneDriveforBusinessService.GetFileContent": [{ success: false, error: { status: 404, message: "Not found" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/notes.md"]],
      ["OneDriveforBusinessService", "GetFileContent", ["01NOTES", false]],
    ],
    ends: { throws: { status: 404, message: "Not found" } },
  },
  {
    scenario: "open with the roster option: a 404 status on the lookup is nothing",
    method: "open",
    input: ["/Team Strengths Tracker/roster.json", { roster: true }],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/roster.json"]]],
    ends: { returns: null },
  },
  {
    scenario: "open with the roster option: a lookup failure that says \"not found\" only in its message is thrown",
    method: "open",
    input: ["/Team Strengths Tracker/roster.json", { roster: true }],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { message: "File not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/roster.json"]]],
    ends: { throws: { message: "File not found" } },
  },

  /* ---------- write: "absent" creates, a version updates by that item id, "any" creates or replaces ---------- */
  {
    scenario: "write expecting absent: the file is created in its folder, with no lookup",
    method: "write",
    input: ["/Team Strengths Tracker/notes.md", "Ada: started.", "absent"],
    answers: { "OneDriveforBusinessService.CreateFile": [{ success: true, data: { Id: "01NOTES" } }] },
    calls: [["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]]],
    ends: { returns: "done" },
  },
  {
    scenario: "write expecting absent: a 409 on create answers exists",
    method: "write",
    input: ["/Team Strengths Tracker/notes.md", "Ada: started.", "absent"],
    answers: { "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }] },
    calls: [["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]]],
    ends: { returns: "exists" },
  },
  {
    scenario: "write expecting absent: a create refused with the code nameAlreadyExists (no status) answers exists",
    method: "write",
    input: ["/Team Strengths Tracker/notes.md", "Ada: started.", "absent"],
    answers: { "OneDriveforBusinessService.CreateFile": [{ success: false, error: { code: "nameAlreadyExists", message: "Conflict" } }] },
    calls: [["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]]],
    ends: { returns: "exists" },
  },
  {
    scenario: "write expecting absent: a create refused with nameAlreadyExists in its message answers exists",
    method: "write",
    input: ["/Team Strengths Tracker/notes.md", "Ada: started.", "absent"],
    answers: { "OneDriveforBusinessService.CreateFile": [{ success: false, error: { message: "Error: nameAlreadyExists" } }] },
    calls: [["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]]],
    ends: { returns: "exists" },
  },
  {
    scenario: "write expecting absent: any other create failure is thrown as it came",
    method: "write",
    input: ["/Team Strengths Tracker/notes.md", "Ada: started.", "absent"],
    answers: { "OneDriveforBusinessService.CreateFile": [{ success: false, error: { status: 507, message: "Insufficient storage" } }] },
    calls: [["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "notes.md", "Ada: started."]]],
    ends: { throws: { status: 507, message: "Insufficient storage" } },
  },
  {
    scenario: "write with a version: the file is updated by that item id, with no lookup, and the last writer wins",
    method: "write",
    input: ["/Team Strengths Tracker/notes.md", "Ada: started. Bo: joined.", { version: "01NOTES" }],
    answers: { "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01NOTES" } }] },
    calls: [["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: started. Bo: joined."]]],
    ends: { returns: "done" },
  },
  {
    scenario: "write with a version: an update that fails is thrown as it came, a 409 too (no version is checked, so nothing answers changed)",
    method: "write",
    input: ["/Team Strengths Tracker/notes.md", "Ada: started. Bo: joined.", { version: "01NOTES" }],
    answers: { "OneDriveforBusinessService.UpdateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }] },
    calls: [["OneDriveforBusinessService", "UpdateFile", ["01NOTES", "Ada: started. Bo: joined."]]],
    ends: { throws: { status: 409, message: "A file with that name already exists." } },
  },
  {
    scenario: "write expecting any: a file that is there is looked up and replaced by its item id",
    method: "write",
    input: ["/Team Strengths Tracker/report.md", "Ada leads.", "any"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01REPORT", FileLocator: "" } }],
      "OneDriveforBusinessService.UpdateFile": [{ success: true, data: { Id: "01REPORT" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "UpdateFile", ["01REPORT", "Ada leads."]],
    ],
    ends: { returns: "done" },
  },
  {
    scenario: "write expecting any: a missing file is created in its folder",
    method: "write",
    input: ["/Team Strengths Tracker/report.md", "Ada leads.", "any"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: true, data: { Id: "01REPORT" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "report.md", "Ada leads."]],
    ],
    ends: { returns: "done" },
  },
  {
    scenario: "write expecting any: a file that appears between lookup and create is replaced by its item id instead",
    method: "write",
    input: ["/Team Strengths Tracker/report.md", "Ada leads.", "any"],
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
    ends: { returns: "done" },
  },
  {
    scenario: "write expecting any: a conflict that does not go away throws the create's failure after one new lookup",
    method: "write",
    input: ["/Team Strengths Tracker/report.md", "Ada leads.", "any"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "OneDriveforBusinessService.CreateFile": [{ success: false, error: { code: "nameAlreadyExists", message: "Conflict" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "CreateFile", ["/Team Strengths Tracker", "report.md", "Ada leads."]],
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
    ],
    ends: { throws: { code: "nameAlreadyExists", message: "Conflict" } },
  },
  {
    scenario: "write expecting any: a lookup that fails other than as missing is thrown, with no write",
    method: "write",
    input: ["/Team Strengths Tracker/report.md", "Ada leads.", "any"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]]],
    ends: { throws: { status: 500, message: "boom" } },
  },
  {
    scenario: "write expecting any: a replace that fails is thrown as it came",
    method: "write",
    input: ["/Team Strengths Tracker/report.md", "Ada leads.", "any"],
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

  /* ---------- remove: a missing file counts as done ---------- */
  {
    scenario: "remove: a file is looked up and deleted by its item id",
    method: "remove",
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
    scenario: "remove: a missing file counts as done, with no delete",
    method: "remove",
    input: ["/Team Strengths Tracker/report.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]]],
    ends: { returns: undefined },
  },
  {
    scenario: "remove: a file missing only by the lookup's message counts as done",
    method: "remove",
    input: ["/Team Strengths Tracker/report.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { message: "File not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]]],
    ends: { returns: undefined },
  },
  {
    scenario: "remove: a file gone by the time of the delete counts as done",
    method: "remove",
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
    scenario: "remove: a lookup that fails other than as missing is thrown, with no delete",
    method: "remove",
    input: ["/Team Strengths Tracker/report.md"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]]],
    ends: { throws: { status: 500, message: "boom" } },
  },
  {
    scenario: "remove: a delete that fails other than as missing is thrown as it came",
    method: "remove",
    input: ["/Team Strengths Tracker/report.md"],
    answers: {
      "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01REPORT", FileLocator: "" } }],
      "OneDriveforBusinessService.DeleteFile": [{ success: false, error: { status: 423, message: "Locked" } }],
    },
    calls: [
      ["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Team Strengths Tracker/report.md"]],
      ["OneDriveforBusinessService", "DeleteFile", ["01REPORT"]],
    ],
    ends: { throws: { status: 423, message: "Locked" } },
  },

  /* ---------- locate: a file's item id and its drive, or nothing ---------- */
  {
    scenario: "locate: a file's item id, and the connector's file locator as its drive",
    method: "locate",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01ABCDEF", FileLocator: "b!drive-one" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { returns: { id: "01ABCDEF", drive: "b!drive-one" } },
  },
  {
    scenario: "locate: a file the connector gives no file locator has an empty drive",
    method: "locate",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: { Id: "01ABCDEF" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { returns: { id: "01ABCDEF", drive: "" } },
  },
  {
    scenario: "locate: a missing file is nothing",
    method: "locate",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { returns: null },
  },
  {
    scenario: "locate: a lookup that answers with no item id is nothing",
    method: "locate",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: true, data: {} }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { returns: null },
  },
  {
    scenario: "locate: any other failure is thrown as it came",
    method: "locate",
    input: ["/Boss Rooms votes.xlsx"],
    answers: { "OneDriveforBusinessService.GetFileMetadataByPath": [{ success: false, error: { status: 403, message: "Blocked" } }] },
    calls: [["OneDriveforBusinessService", "GetFileMetadataByPath", ["/Boss Rooms votes.xlsx"]]],
    ends: { throws: { status: 403, message: "Blocked" } },
  },

  /* ---------- readSharePoint: a file's text by site and path, or nothing ---------- */
  {
    scenario: "readSharePoint: a file's text, by site and path",
    method: "readSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"],
    answers: { "SharePointService.GetFileContentByPath": [{ success: true, data: '{"name":"Studio"}' }] },
    calls: [["SharePointService", "GetFileContentByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", false]]],
    ends: { returns: '{"name":"Studio"}' },
  },
  {
    scenario: "readSharePoint: a file the connector hands back as bytes is UTF-8 text",
    method: "readSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"],
    answers: { "SharePointService.GetFileContentByPath": [{ success: true, data: new Uint8Array([123, 34, 110, 97, 109, 101, 34, 58, 34, 90, 111, 195, 171, 34, 125]) }] },
    calls: [["SharePointService", "GetFileContentByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", false]]],
    ends: { returns: '{"name":"Zoë"}' },
  },
  {
    scenario: "readSharePoint: a missing file is nothing",
    method: "readSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"],
    answers: { "SharePointService.GetFileContentByPath": [{ success: false, error: { status: 404, message: "Not found" } }] },
    calls: [["SharePointService", "GetFileContentByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", false]]],
    ends: { returns: null },
  },
  {
    scenario: "readSharePoint: any other failure is thrown as it came",
    method: "readSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"],
    answers: { "SharePointService.GetFileContentByPath": [{ success: false, error: { status: 503, message: "Unavailable" } }] },
    calls: [["SharePointService", "GetFileContentByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", false]]],
    ends: { throws: { status: 503, message: "Unavailable" } },
  },

  /* ---------- writeSharePoint: replaces a file by site and path, creating it when it is missing ---------- */
  {
    scenario: "writeSharePoint: a file that is there is looked up by site and path, then updated by site and item id",
    method: "writeSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: {
      "SharePointService.GetFileMetadataByPath": [{ success: true, data: { Id: "42" } }],
      "SharePointService.UpdateFile": [{ success: true }],
    },
    calls: [
      ["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]],
      ["SharePointService", "UpdateFile", ["https://example.sharepoint.com/sites/Studio", "42", '{"name":"Studio"}']],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "writeSharePoint: a missing file is created in its folder, by site",
    method: "writeSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: {
      "SharePointService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "SharePointService.CreateFile": [{ success: true }],
    },
    calls: [
      ["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]],
      ["SharePointService", "CreateFile", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company", "company.json", '{"name":"Studio"}']],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "writeSharePoint: a lookup that fails other than as missing is thrown as it came, with no create",
    method: "writeSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: { "SharePointService.GetFileMetadataByPath": [{ success: false, error: { status: 403, message: "Blocked" } }] },
    calls: [["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]]],
    ends: { throws: { status: 403, message: "Blocked" } },
  },
  {
    scenario: "writeSharePoint: a lookup that succeeds with no item id throws the lookup's empty failure, with no create",
    method: "writeSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: { "SharePointService.GetFileMetadataByPath": [{ success: true, data: {} }] },
    calls: [["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]]],
    ends: { throws: undefined },
  },
  {
    scenario: "writeSharePoint: a create that fails is thrown as it came, with no second attempt",
    method: "writeSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: {
      "SharePointService.GetFileMetadataByPath": [{ success: false, error: { status: 404, message: "Not found" } }],
      "SharePointService.CreateFile": [{ success: false, error: { status: 409, message: "A file with that name already exists." } }],
    },
    calls: [
      ["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]],
      ["SharePointService", "CreateFile", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company", "company.json", '{"name":"Studio"}']],
    ],
    ends: { throws: { status: 409, message: "A file with that name already exists." } },
  },
  {
    scenario: "writeSharePoint: an update that fails is thrown as it came",
    method: "writeSharePoint",
    input: ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json", '{"name":"Studio"}'],
    answers: {
      "SharePointService.GetFileMetadataByPath": [{ success: true, data: { Id: "42" } }],
      "SharePointService.UpdateFile": [{ success: false, error: { status: 423, message: "Locked" } }],
    },
    calls: [
      ["SharePointService", "GetFileMetadataByPath", ["https://example.sharepoint.com/sites/Studio", "/Shared Documents/Company/company.json"]],
      ["SharePointService", "UpdateFile", ["https://example.sharepoint.com/sites/Studio", "42", '{"name":"Studio"}']],
    ],
    ends: { throws: { status: 423, message: "Locked" } },
  },
];

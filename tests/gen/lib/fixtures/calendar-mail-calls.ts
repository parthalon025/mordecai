// The Microsoft 365 route's Outlook connector calls, as main makes them (#112, spec #94). Literal data only: each row names its
// scenario and the exported function it drives, scripts what each connector operation answers (one list per operation: the nth call
// takes the nth answer, the last repeats), and states the connector calls expected in order, [connector, operation, arguments], and
// the outcome. Nothing here is built by a loop or a helper, so it cannot drift with the code it records; the one exception is
// PDF_OVER_3_MB, a literal repeated past 3 MB. tests/gen/calendar-mail-calls.ts runs it. The Calendar and mail move onto its
// Interface drives the same functions and passes this file unedited. People are invented.
//
// Order matters. The calendar-id cache lives in the Module for the whole run, so the rows run top to bottom: the lookup rows come
// first, while the cache is empty, the first lookup that finds a calendar fills it, and every row after it finds the id kept.
// A row that adds a lookup scenario goes above "finding the calendar id", one that needs the id kept goes below it. A second way of
// finding the id can only be recorded with the cache empty again: a row marked freshProcess runs in a process of its own.

export const CALENDAR_MAIL_FUNCTIONS = ["primaryCalendarId", "createCheckIn", "fetchCalendarWindow", "sendEmail"] as const;
export type CalendarMailFunction = (typeof CALENDAR_MAIL_FUNCTIONS)[number];
/** Exported functions with no connector call: the deep suite checks them. */
export const PURE_EXPORTS = [
  "matchDuels", "cadencePhrase",
  "parseRecipients", "escapeHtml", "blobToBase64", "personEmailHtml", "teamEmailHtml", "inviteEmailHtml", "pairEmailHtml", "all34EmailHtml", "prepEmailHtml", "noteEmailHtml", "sheetEmailHtml",
] as const;

/** A PDF's base64 text of 3,150,000 bytes, past the 3 MB that the On this computer route refuses to attach; Microsoft 365 sends it. */
const PDF_OVER_3_MB = "JVBERi0xLjQK".repeat(350_000);

export interface CalendarMailCallRow {
  scenario: string;
  /** The exported function this row drives (src/lib/calendar.ts, src/lib/duels.ts or src/lib/email.ts). */
  drives: CalendarMailFunction;
  /** Its argument, in a literal's terms: none for primaryCalendarId; the event for createCheckIn with its start as ISO text; "now" as ISO text for fetchCalendarWindow; the outgoing email for sendEmail. */
  input: readonly unknown[];
  /** "<connector>.<operation>" -> what each call to it answers, in call order. An operation with no entry answers the stand-in's default 404. */
  answers: Readonly<Record<string, readonly unknown[]>>;
  /** Every connector call, in order: [connector, operation, arguments]. */
  calls: readonly (readonly [string, string, readonly unknown[]])[];
  /** What the function returns, throws (the value thrown), or throws as an Error (its message). */
  ends: { returns: unknown } | { throws: unknown } | { throwsError: string };
  /** Runs in a new process, where the calendar-id cache starts empty (calendar-mail-calls runs these rows in a second run of itself). */
  freshProcess?: true;
}

export const CALENDAR_MAIL_CALLS: readonly CalendarMailCallRow[] = [
  /* ---------- Finding the calendar id: it is looked up until one is found, then kept (the calendar-id cache) ---------- */
  {
    scenario: "finding the calendar id: a failed calendar list is thrown as it came, and nothing is kept",
    drives: "primaryCalendarId",
    input: [],
    answers: { "Office365OutlookService.CalendarGetTables": [{ success: false, error: { status: 403, message: "Blocked" } }] },
    calls: [["Office365OutlookService", "CalendarGetTables", []]],
    ends: { throws: { status: 403, message: "Blocked" } },
  },
  {
    scenario: "finding the calendar id: an account with no calendars throws the no-calendar sentence, and nothing is kept",
    drives: "primaryCalendarId",
    input: [],
    answers: { "Office365OutlookService.CalendarGetTables": [{ success: true, data: { value: [] } }] },
    calls: [["Office365OutlookService", "CalendarGetTables", []]],
    ends: { throwsError: "No Outlook calendar was found for your account." },
  },
  {
    scenario: "finding the calendar id: the table named Calendar (any case) wins over an earlier one, and its name is the id",
    drives: "primaryCalendarId",
    input: [],
    answers: {
      "Office365OutlookService.CalendarGetTables": [{ success: true, data: { value: [{ DisplayName: "Birthdays", Name: "id-birthdays" }, { DisplayName: "calendar", Name: "id-main" }] } }],
    },
    calls: [["Office365OutlookService", "CalendarGetTables", []]],
    ends: { returns: "id-main" },
  },
  {
    scenario: "finding the calendar id: with no table named Calendar, the first table's name is the id",
    drives: "primaryCalendarId",
    freshProcess: true,
    input: [],
    answers: {
      "Office365OutlookService.CalendarGetTables": [{ success: true, data: { value: [{ DisplayName: "Birthdays", Name: "id-birthdays" }, { DisplayName: "Work", Name: "id-work" }] } }],
    },
    calls: [["Office365OutlookService", "CalendarGetTables", []]],
    ends: { returns: "id-birthdays" },
  },
  {
    scenario: "finding the calendar id: once found it is reused, and the connector is not asked again",
    drives: "primaryCalendarId",
    input: [],
    answers: {
      "Office365OutlookService.CalendarGetTables": [{ success: true, data: { value: [{ DisplayName: "Calendar", Name: "id-other" }] } }],
    },
    calls: [],
    ends: { returns: "id-main" },
  },

  /* ---------- Creating a check-in event: it goes to the kept calendar id, with the reminder and response settings the app sets ---------- */
  {
    scenario: "creating a check-in: the Crawler is invited, the times go out in UTC, today's reminder and response settings are set, and the id and link come back",
    drives: "createCheckIn",
    input: [{ subject: "Check-in with Ada", start: "2026-12-14T15:30:00.000Z", minutes: 30, attendees: ["ada@example.com"], body: "Our monthly check-in." }],
    answers: { "Office365OutlookService.V4CalendarPostItem": [{ success: true, data: { id: "event-1", webLink: "https://outlook.example/event-1" } }] },
    calls: [
      [
        "Office365OutlookService",
        "V4CalendarPostItem",
        [
          "id-main",
          {
            subject: "Check-in with Ada",
            start: "2026-12-14T15:30:00",
            end: "2026-12-14T16:00:00",
            timeZone: "(UTC) Coordinated Universal Time",
            requiredAttendees: "ada@example.com",
            body: "Our monthly check-in.",
            importance: "normal",
            showAs: "busy",
            isReminderOn: true,
            reminderMinutesBeforeStart: 15,
            responseRequested: true,
          },
        ],
      ],
    ],
    ends: { returns: { id: "event-1", webLink: "https://outlook.example/event-1" } },
  },
  {
    scenario: "creating a check-in: several invited are joined with semicolons, and the end is the start plus the minutes",
    drives: "createCheckIn",
    input: [{ subject: "Check-in with Ada and Grace", start: "2026-12-15T09:00:00.000Z", minutes: 90, attendees: ["ada@example.com", "grace@example.com"], body: "Planning together." }],
    answers: { "Office365OutlookService.V4CalendarPostItem": [{ success: true, data: { id: "event-2", webLink: "https://outlook.example/event-2" } }] },
    calls: [
      [
        "Office365OutlookService",
        "V4CalendarPostItem",
        [
          "id-main",
          {
            subject: "Check-in with Ada and Grace",
            start: "2026-12-15T09:00:00",
            end: "2026-12-15T10:30:00",
            timeZone: "(UTC) Coordinated Universal Time",
            requiredAttendees: "ada@example.com;grace@example.com",
            body: "Planning together.",
            importance: "normal",
            showAs: "busy",
            isReminderOn: true,
            reminderMinutesBeforeStart: 15,
            responseRequested: true,
          },
        ],
      ],
    ],
    ends: { returns: { id: "event-2", webLink: "https://outlook.example/event-2" } },
  },
  {
    scenario: "creating a check-in: with no one invited there are no attendees and no response is requested",
    drives: "createCheckIn",
    input: [{ subject: "Time to think", start: "2026-12-16T13:00:00.000Z", minutes: 15, attendees: [], body: "" }],
    answers: { "Office365OutlookService.V4CalendarPostItem": [{ success: true, data: { id: "event-3", webLink: "https://outlook.example/event-3" } }] },
    calls: [
      [
        "Office365OutlookService",
        "V4CalendarPostItem",
        [
          "id-main",
          {
            subject: "Time to think",
            start: "2026-12-16T13:00:00",
            end: "2026-12-16T13:15:00",
            timeZone: "(UTC) Coordinated Universal Time",
            requiredAttendees: undefined,
            body: "",
            importance: "normal",
            showAs: "busy",
            isReminderOn: true,
            reminderMinutesBeforeStart: 15,
            responseRequested: false,
          },
        ],
      ],
    ],
    ends: { returns: { id: "event-3", webLink: "https://outlook.example/event-3" } },
  },
  {
    scenario: "creating a check-in: an answer with no id or link comes back as empty text",
    drives: "createCheckIn",
    input: [{ subject: "Check-in with Ada", start: "2026-12-14T15:30:00.000Z", minutes: 30, attendees: ["ada@example.com"], body: "Our monthly check-in." }],
    answers: { "Office365OutlookService.V4CalendarPostItem": [{ success: true }] },
    calls: [
      [
        "Office365OutlookService",
        "V4CalendarPostItem",
        [
          "id-main",
          {
            subject: "Check-in with Ada",
            start: "2026-12-14T15:30:00",
            end: "2026-12-14T16:00:00",
            timeZone: "(UTC) Coordinated Universal Time",
            requiredAttendees: "ada@example.com",
            body: "Our monthly check-in.",
            importance: "normal",
            showAs: "busy",
            isReminderOn: true,
            reminderMinutesBeforeStart: 15,
            responseRequested: true,
          },
        ],
      ],
    ],
    ends: { returns: { id: "", webLink: "" } },
  },
  {
    scenario: "creating a check-in: a failed create is thrown as it came",
    drives: "createCheckIn",
    input: [{ subject: "Check-in with Ada", start: "2026-12-14T15:30:00.000Z", minutes: 30, attendees: ["ada@example.com"], body: "Our monthly check-in." }],
    answers: { "Office365OutlookService.V4CalendarPostItem": [{ success: false, error: { status: 500, message: "boom" } }] },
    calls: [
      [
        "Office365OutlookService",
        "V4CalendarPostItem",
        [
          "id-main",
          {
            subject: "Check-in with Ada",
            start: "2026-12-14T15:30:00",
            end: "2026-12-14T16:00:00",
            timeZone: "(UTC) Coordinated Universal Time",
            requiredAttendees: "ada@example.com",
            body: "Our monthly check-in.",
            importance: "normal",
            showAs: "busy",
            isReminderOn: true,
            reminderMinutesBeforeStart: 15,
            responseRequested: true,
          },
        ],
      ],
    ],
    ends: { throws: { status: 500, message: "boom" } },
  },

  /* ---------- Reading events for Duel prep: 60 days back to 14 days ahead of now, at most 500, from the kept calendar id ---------- */
  {
    scenario: "reading events: the window runs from 60 days before now to 14 days after it, in UTC, asking for at most 500",
    drives: "fetchCalendarWindow",
    input: ["2026-12-10T12:00:00.000Z"],
    answers: { "Office365OutlookService.GetEventsCalendarViewV3": [{ success: true, data: { value: [] } }] },
    calls: [["Office365OutlookService", "GetEventsCalendarViewV3", ["id-main", "2026-10-11T12:00:00.000Z", "2026-12-24T12:00:00.000Z", undefined, undefined, 500]]],
    ends: { returns: [] },
  },
  {
    scenario: "reading events: each event comes back with its start in UTC, everyone invited once and lowercased, and its all-day, cancelled and link flags",
    drives: "fetchCalendarWindow",
    input: ["2026-12-10T12:00:00.000Z"],
    answers: {
      "Office365OutlookService.GetEventsCalendarViewV3": [
        {
          success: true,
          data: {
            value: [
              { start: "2026-12-03T15:00:00.0000000", subject: "1:1 Ada", organizer: "Boss@Example.com", requiredAttendees: "Ada@Example.com;", optionalAttendees: "ada@example.com;grace@example.com", isAllDay: false, webLink: "https://outlook.example/e1" },
              { start: "2026-12-04T09:00:00Z", subject: "Canceled: Sync with Grace", organizer: "boss@example.com", requiredAttendees: "grace@example.com", isAllDay: false, webLink: "https://outlook.example/e2" },
              { start: "2026-12-05T00:00:00.0000000", subject: "Offsite", isAllDay: true },
              { subject: "No start yet" },
            ],
          },
        },
      ],
    },
    calls: [["Office365OutlookService", "GetEventsCalendarViewV3", ["id-main", "2026-10-11T12:00:00.000Z", "2026-12-24T12:00:00.000Z", undefined, undefined, 500]]],
    ends: {
      returns: [
        { start: "2026-12-03T15:00:00.0000000Z", subject: "1:1 Ada", people: ["boss@example.com", "ada@example.com", "grace@example.com"], allDay: false, cancelled: false, webLink: "https://outlook.example/e1" },
        { start: "2026-12-04T09:00:00Z", subject: "Canceled: Sync with Grace", people: ["boss@example.com", "grace@example.com"], allDay: false, cancelled: true, webLink: "https://outlook.example/e2" },
        { start: "2026-12-05T00:00:00.0000000Z", subject: "Offsite", people: [], allDay: true, cancelled: false, webLink: "" },
        { start: "", subject: "No start yet", people: [], allDay: false, cancelled: false, webLink: "" },
      ],
    },
  },
  {
    scenario: "reading events: an answer with no events reads as none",
    drives: "fetchCalendarWindow",
    input: ["2026-12-10T12:00:00.000Z"],
    answers: { "Office365OutlookService.GetEventsCalendarViewV3": [{ success: true }] },
    calls: [["Office365OutlookService", "GetEventsCalendarViewV3", ["id-main", "2026-10-11T12:00:00.000Z", "2026-12-24T12:00:00.000Z", undefined, undefined, 500]]],
    ends: { returns: [] },
  },
  {
    scenario: "reading events: a failed read is thrown as it came",
    drives: "fetchCalendarWindow",
    input: ["2026-12-10T12:00:00.000Z"],
    answers: { "Office365OutlookService.GetEventsCalendarViewV3": [{ success: false, error: { status: 429, message: "Slow down" } }] },
    calls: [["Office365OutlookService", "GetEventsCalendarViewV3", ["id-main", "2026-10-11T12:00:00.000Z", "2026-12-24T12:00:00.000Z", undefined, undefined, 500]]],
    ends: { throws: { status: 429, message: "Slow down" } },
  },

  /* ---------- Sending an email: from the Manager's own mailbox, with the exported PDF attached when there is one ---------- */
  {
    scenario: "sending an email: the exported PDF goes as the one attachment, by name and base64 content",
    drives: "sendEmail",
    input: [{ to: ["ada@example.com"], cc: [], subject: "Your strengths summary", html: "<p>Hello Ada</p>", attachment: { name: "ada-strengths.pdf", base64: "JVBERi0xLjQK" } }],
    answers: { "Office365OutlookService.SendEmailV2": [{ success: true }] },
    calls: [
      [
        "Office365OutlookService",
        "SendEmailV2",
        [{ To: "ada@example.com", Cc: undefined, Subject: "Your strengths summary", Body: "<p>Hello Ada</p>", Importance: "Normal", Attachments: [{ Name: "ada-strengths.pdf", ContentBytes: "JVBERi0xLjQK" }] }],
      ],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "sending an email: with no PDF there are no attachments",
    drives: "sendEmail",
    input: [{ to: ["ada@example.com"], cc: [], subject: "A note", html: "<p>Hello Ada</p>" }],
    answers: { "Office365OutlookService.SendEmailV2": [{ success: true }] },
    calls: [
      ["Office365OutlookService", "SendEmailV2", [{ To: "ada@example.com", Cc: undefined, Subject: "A note", Body: "<p>Hello Ada</p>", Importance: "Normal", Attachments: undefined }]],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "sending an email: a PDF over 3 MB is sent as it is (Microsoft 365 has no cap)",
    drives: "sendEmail",
    input: [{ to: ["ada@example.com"], cc: [], subject: "Your strengths summary", html: "<p>Hello Ada</p>", attachment: { name: "ada-strengths.pdf", base64: PDF_OVER_3_MB } }],
    answers: { "Office365OutlookService.SendEmailV2": [{ success: true }] },
    calls: [
      [
        "Office365OutlookService",
        "SendEmailV2",
        [{ To: "ada@example.com", Cc: undefined, Subject: "Your strengths summary", Body: "<p>Hello Ada</p>", Importance: "Normal", Attachments: [{ Name: "ada-strengths.pdf", ContentBytes: PDF_OVER_3_MB }] }],
      ],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "sending an email: several recipients and copies are joined with semicolons",
    drives: "sendEmail",
    input: [{ to: ["ada@example.com", "bo@example.com"], cc: ["boss@example.com", "ngozi@example.com"], subject: "Party summary", html: "<p>Hello</p>", attachment: { name: "party.pdf", base64: "JVBERi0xLjQK" } }],
    answers: { "Office365OutlookService.SendEmailV2": [{ success: true }] },
    calls: [
      [
        "Office365OutlookService",
        "SendEmailV2",
        [{ To: "ada@example.com;bo@example.com", Cc: "boss@example.com;ngozi@example.com", Subject: "Party summary", Body: "<p>Hello</p>", Importance: "Normal", Attachments: [{ Name: "party.pdf", ContentBytes: "JVBERi0xLjQK" }] }],
      ],
    ],
    ends: { returns: undefined },
  },
  {
    scenario: "sending an email: a failed send is thrown as it came, and the send is not tried again",
    drives: "sendEmail",
    input: [{ to: ["ada@example.com"], cc: [], subject: "Your strengths summary", html: "<p>Hello Ada</p>", attachment: { name: "ada-strengths.pdf", base64: "JVBERi0xLjQK" } }],
    answers: { "Office365OutlookService.SendEmailV2": [{ success: false, error: { status: 429, message: "Slow down" } }] },
    calls: [
      [
        "Office365OutlookService",
        "SendEmailV2",
        [{ To: "ada@example.com", Cc: undefined, Subject: "Your strengths summary", Body: "<p>Hello Ada</p>", Importance: "Normal", Attachments: [{ Name: "ada-strengths.pdf", ContentBytes: "JVBERi0xLjQK" }] }],
      ],
    ],
    ends: { throws: { status: 429, message: "Slow down" } },
  },
];

import { Office365OutlookService } from "../../generated";

// Creates check-in meetings on the signed-in user's own Outlook calendar.

let calendarIdCache: string | null = null;

export async function primaryCalendarId(): Promise<string> {
  if (calendarIdCache) return calendarIdCache;
  const result = await Office365OutlookService.CalendarGetTables();
  if (!result.success) {
    console.error("calendar list failed", result.error);
    throw result.error;
  }
  const tables = result.data?.value ?? [];
  const id =
    tables.find((t) => (t.DisplayName ?? "").toLowerCase() === "calendar")?.Name ?? tables[0]?.Name ?? "";
  if (!id) throw new Error("No Outlook calendar was found for your account.");
  calendarIdCache = id;
  return id;
}

export interface CheckInEvent {
  subject: string;
  start: Date; // local time picked by the user
  minutes: number;
  attendees: string[];
  body: string;
}

export interface CreatedEvent {
  id: string;
  webLink: string;
}

const utc = (d: Date) => d.toISOString().slice(0, 19); // "YYYY-MM-DDTHH:mm:ss" in UTC

export async function createCheckIn(ev: CheckInEvent): Promise<CreatedEvent> {
  const calendarId = await primaryCalendarId();
  const end = new Date(ev.start.getTime() + ev.minutes * 60_000);
  const result = await Office365OutlookService.V4CalendarPostItem(calendarId, {
    subject: ev.subject,
    start: utc(ev.start),
    end: utc(end),
    timeZone: "(UTC) Coordinated Universal Time",
    requiredAttendees: ev.attendees.length ? ev.attendees.join(";") : undefined,
    body: ev.body,
    importance: "normal",
    showAs: "busy",
    isReminderOn: true,
    reminderMinutesBeforeStart: 15,
    responseRequested: ev.attendees.length > 0,
  });
  if (!result.success) {
    console.error("calendar create failed", result.error);
    throw result.error;
  }
  return { id: result.data?.id ?? "", webLink: result.data?.webLink ?? "" };
}

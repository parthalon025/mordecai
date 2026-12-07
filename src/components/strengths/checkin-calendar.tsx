import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CalendarCheck2, CalendarPlus, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSavePlan } from "@/hooks/use-team-data";
import { createCheckIn } from "@/lib/calendar";
import { connectorErrorMessage } from "@/lib/connector-error";
import { formatDate, type DevelopmentPlan } from "@/lib/development";
import { firstName } from "@/lib/roster";
import { safeUrl } from "@/lib/safe-url";
import { say } from "@/lib/skin";

const TIMES = Array.from({ length: 21 }, (_, i) => {
  const mins = 8 * 60 + i * 30; // 8:00 to 18:00
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  const label = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  return { value, label };
});
const LENGTHS = [15, 30, 45, 60];

function CalendarForm({ plan, email, onDone }: { plan: DevelopmentPlan; email: string; onDone: () => void }) {
  const save = useSavePlan();
  const [time, setTime] = useState("10:00");
  const [minutes, setMinutes] = useState("30");
  const [invite, setInvite] = useState(!!email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = firstName(plan.person);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const [h, m] = time.split(":").map(Number);
      const [y, mo, d] = plan.checkIn.split("-").map(Number);
      const start = new Date(y!, mo! - 1, d!, h, m);
      const body = [
        say(`{Quest} check-in with ${plan.person}.`),
        plan.goal ? `Goal: ${plan.goal}` : "",
        plan.leadTheme ? `Leading with: ${plan.leadTheme}` : "",
        plan.keyResult ? `Key result: ${plan.keyResult}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      const ev = await createCheckIn({
        subject: say(`{Quest} check-in: ${plan.person}`),
        start,
        minutes: Number(minutes),
        attendees: invite && email ? [email] : [],
        body,
      });
      await save.mutateAsync({
        ...plan,
        calendarEventId: ev.id,
        calendarFor: plan.checkIn,
        calendarLink: ev.webLink,
        updatedAt: new Date().toISOString(),
      });
      toast.success("Check-in scheduled", {
        description: `${formatDate(plan.checkIn, "EEE, MMM d")} at ${TIMES.find((t) => t.value === time)?.label}${invite && email ? ` · invite sent to ${first}` : ""}`,
      });
      onDone();
    } catch (err) {
      console.error("schedule check-in failed", err);
      setError(connectorErrorMessage(err, "Outlook").replace("load data from", "add this to"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="checkin-time">Start time</Label>
          <Select value={time} onValueChange={setTime}>
            <SelectTrigger id="checkin-time" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="checkin-length">Length</Label>
          <Select value={minutes} onValueChange={setMinutes}>
            <SelectTrigger id="checkin-length" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LENGTHS.map((l) => (
                <SelectItem key={l} value={String(l)}>
                  {l} minutes
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {email ? (
        <div className="flex items-center gap-2">
          <Checkbox id="checkin-invite" checked={invite} onCheckedChange={(v) => setInvite(v === true)} />
          <Label htmlFor="checkin-invite" className="font-normal">
            Invite {first} ({email})
          </Label>
        </div>
      ) : (
        <p className="text-sm">No email on file for {first}, so this goes on your calendar only.</p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          <CalendarPlus aria-hidden="true" className="size-4" />
          {busy ? "Scheduling…" : invite && email ? "Schedule and invite" : "Add to my calendar"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Shows "On your calendar" when the check-in is scheduled, otherwise a button to schedule it. */
export function CheckInCalendar({ plan, email }: { plan: DevelopmentPlan; email: string }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  if (!plan.checkIn || plan.status === "done") return null;
  const scheduled = plan.calendarEventId && plan.calendarFor === plan.checkIn;
  if (scheduled) {
    const href = safeUrl(plan.calendarLink);
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-900 dark:bg-green-950 dark:text-green-100">
        <CalendarCheck2 aria-hidden="true" className="size-3.5" />
        On your calendar
        {href && (
          <a href={href} target="_blank" rel="noreferrer noopener" className="ml-1 inline-flex items-center gap-0.5 underline underline-offset-2">
            Open
            <ExternalLink aria-hidden="true" className="size-3" />
            <span className="sr-only">the event in Outlook (opens in a new tab)</span>
          </a>
        )}
      </span>
    );
  }
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-pdf-exclude
        onClick={() => {
          setSession((s) => s + 1);
          setOpen(true);
        }}
      >
        <CalendarPlus aria-hidden="true" className="size-4" />
        {plan.calendarEventId ? "Reschedule on calendar" : "Add check-in to calendar"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule the check-in</DialogTitle>
            <DialogDescription>
              {plan.person} · {formatDate(plan.checkIn, "EEEE, MMMM d, yyyy")} · your Outlook calendar
            </DialogDescription>
          </DialogHeader>
          <CalendarForm key={session} plan={plan} email={email} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

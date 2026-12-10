---
status: proposed (issue #80) — amends ADR 0013
---

# Remove replaces a leaver's name with "[person]" in why lines other Crawlers wrote; debrief free text is not covered

ADR 0013 deletes everything that names a Crawler who leaves, their own why text included, and replaces their name with "[person]" in the text the Manager wrote into a Session. Why lines other Crawlers wrote can name them too, and those saved lines leave the Manager's private file: as quotes without voter names on the shared screen during a live Session's round robin, and in the Private export when the Manager opts in to why text (ADR 0004, 0006, 0010). They also show as quotes in the Manager's Thinking map. Remove kept them word for word and didn't count them, while its done message says everything that named the leaver is gone.

## Decision

- **Other Crawlers' saved why lines keep their words, with the leaver's name replaced by "[person]".** At Remove, in every Session, every saved why line of a Crawler who stays is rewritten by the rule Remove uses for the Manager's text: `removeNames` with everyone still on the roster kept. The full name goes, in any case and spacing. The first name of a name of two words or more goes as written or in capitals, unless someone who stays has that first name. A staying Crawler's full name is never rewritten, even where it holds the leaver's name. Every other character of the line stays.
- **Reason tags stay as they were.** Tags and their `matches` value describe the line the Crawler wrote and are never worked out again from the rewritten text ("[person]" alone would read as a people reason).
- **Counted first.** A Session where the leaver's name appears only in such a line counts in Remove's existing "Their name in the text of N … (the … stays)" line, once per Session however many lines name them. The leaver's own lines go with their answers and don't count there.
- **Clear leftovers does the same** for the former Crawlers it already finds, since the Sessions file is one of its files.
- **It stays rewritten.** A line whose reason tags are saved is never saved again, so a later read of the original answers in the vote source can't bring the name back.
- **The why-text module owns it.** `src/lib/boss-why.ts` stays the only module that reads or writes `Session.whyText`: the check and the rewrite sit behind its interface (`whyAfterLeaving`), and the Session module calls it.

## Debrief free text is not covered

Debrief "one thing to change" answers that name a leaver stay as written. Nothing shows or exports them, so they never leave the Sessions file, and a rewrite there would not stick: each read of a Session's votes rebuilds the debrief answers from the vote source while the Form still holds them. A follow-up can take this on with its own design (#207).

## Considered options

- **Keep other Crawlers' lines as written.** What the app did until now. Rejected: those lines can still show on the shared screen and in an opted-in Private export, against Remove's promise that everything naming the leaver is gone.
- **Delete every line that names the leaver.** Rejected: it throws away a staying Crawler's reasoning to take out one name.
- **Work the reason tags out again from the rewritten line.** Rejected: the tags describe what the Crawler wrote, and the placeholder would add a people tag no one gave.

## Consequences

- Lines saved after Remove ran, such as a held answer the Manager assigns later or answers read later in a Session that is still open, are not covered: Remove keeps no record of the name (ADR 0013).
- The original answers in the Form, workbook or SharePoint list stay as written; the app can't edit them.
- A stale copy of a Session saved over the file after Remove brings back everything Remove changed in that Session, not only this text.
- ADR 0013 is accepted and not edited; this ADR adds to what goes.

# Spec: Boss Rooms feeds each Crawler's picture (Mordecai v1.5.0, part 2)

Status: done (built 2026-10-28) · Owner: Justin McFarland · Ships with v1.5.0 (not yet published)
Vocabulary: see GLOSSARY.md (Crawler, Loadout, Session, Matchup, Lead, Support, Stretch, Mentor, Learner, Path, Leader, Readiness, Adventure log, Duel, Private). Respects ADR 0004 (only totals leave the Manager's view).

## Problem Statement

Boss Rooms already turn votes into Party-level views (the Bestiary, the gap map, the growth plan) and into evidence for a single Matchup. But a Manager who opens one Crawler can't see that Crawler's own pattern across Sessions: which strengths they tend to see in a situation, whether discussion changes their mind, whether they lean on their own Top 5, which approaches they gravitate toward, or whether their wish to lead is growing. The richest per-Crawler signal Mordecai collects goes unused. Meanwhile Duel prep, the Adventure log, Matchup and Readiness don't know that Boss Rooms happened, so the Crawler's picture stays incomplete and generic.

## Solution

Five private additions, all visible only to the Manager and hidden while Presenting:

1. **Boss Rooms record** on each Crawler's character sheet (Duel section): their picks compared with the Party, how often they change their Loadout after discussion, how often their #1 is in their own Top 5, the approach Domains they lean toward, and their "want to lead" over time, labelled "early read" until there are three Sessions.
2. **Duel prep questions** from their votes, such as "The room picked Command for "Down for three hours"; you picked Deliberative. What did you see?"
3. **Adventure log entries** for Boss Rooms moments: chosen as Lead, Support or Stretch; outcomes logged; Mentoring started.
4. **Path fit in Matchup:** evidence that a Lead or Stretch fits the Path the Crawler said they want.
5. **Readiness nudges:** a poor outcome prompts the Manager to check the Crawler's Readiness and coach before the next Stretch, in the Outcome log, This week and on the Stretch pick.

## User Stories

### Boss Rooms record
1. As a Manager, I want a Boss Rooms record on each Crawler's sheet, so that I see how they read situations, not just what the Party picked.
2. As a Manager, I want to see the strengths a Crawler picks most, compared with how much the Party picks them, so that I see their distinctive lens.
3. As a Manager, I want the strengths a Crawler weights more than the Party called out, so that I know what perspective they bring to discussions.
4. As a Manager, I want the strengths the Party weights that a Crawler rarely picks, so that I know what they may overlook.
5. As a Manager, I want to see how often a Crawler changes their Loadout after the discussion, so that I can tell an open mind from a firm view.
6. As a Manager, I want to see how often a Crawler's #1 is in their own Top 5, so that I can tell "the work needs it" from "I'd do it my way".
7. As a Manager, I want to see which approach Domains a Crawler most often says they'd take, so that I know how they tend to act.
8. As a Manager, I want to see a Crawler's "want to lead" ratings over time, room by room, so that I can see growing appetite for leading.
9. As a Manager, I want to see how often a Crawler's #1 matched the room's #1, so that I can see how closely they read rooms the way the Party does, without judging either.
10. As a Manager, I want the record labelled "early read" until there are three Sessions, so that I don't over-read one vote.
11. As a Manager, I want the record to count only Sessions where the Crawler cast a counted Vote 2, so that held, late and duplicate responses don't distort it.
12. As a Manager, I want guest votes, Panel votes and my own vote never to appear in anyone's record, so that records are only about Crawlers.
13. As a Manager, I want the record to say plainly when there's nothing yet, so that an empty section isn't confusing.
14. As a Manager, I want the record to work for Crawlers with only a Top 5 profile, so that partial profiles still get a record.
15. As a Manager, I want the record closed by default with a one-line summary, so that the sheet stays scannable.
16. As a Manager, I want the record hidden while Presenting, so that a shared screen never shows how someone voted.
17. As a Manager, I want the record never in the character sheet email, PDFs, the handoff guide or Gestalt's files, so that individual votes stay private.
18. As a Manager, I want the record to follow the Crawler's sign-in address, so that it works whichever Guild a Session was run for.

### Duel prep questions
19. As a Manager, I want Duel prep to suggest up to three questions from a Crawler's recent Boss Rooms, so that our next Duel builds on what they saw.
20. As a Manager, I want a question when a Crawler's #1 differed from the room's #1, so that I can learn what they saw that others didn't.
21. As a Manager, I want a question when a Crawler changed their Loadout after the discussion, so that I can learn what moved them.
22. As a Manager, I want a question when a Crawler said they want to lead a kind of work, so that I can explore what they'd own first.
23. As a Manager, I want the questions to name the room, not the votes of others, so that they're specific without exposing anyone.
24. As a Manager, I want the questions to come from the newest Sessions first, so that they're timely.
25. As a Manager, I want the questions in a private block of Duel prep, never in the prep PDF or email, so that votes stay private.
26. As a Manager, I want the questions hidden while Presenting.

### Adventure log
27. As a Manager, I want "Chosen as Lead" (or Support, or Stretch) with the room's title in a Crawler's Adventure log, so that Connect prep sees the work they took on.
28. As a Manager, I want each logged outcome in the Adventure log, so that the log shows how the work went.
29. As a Manager, I want "Mentoring started" in the Mentor's log and "Stretch with a Mentor" in the Learner's log, so that both sides of a growth pairing show up.
30. As a Manager, I want Boss Rooms entries dated by the decision or the outcome, so that they fall in the right Connect period.
31. As a Manager, I want Boss Rooms entries never to show votes, so that the log stays about what happened, not who picked what.

### Path fit in Matchup
32. As a Manager, I want a Lead candidate whose Path is Leader to show "fits their Path (Leader)", so that I can give leading to someone who wants it.
33. As a Manager, I want a Stretch pick to show how it fits the Crawler's Path, so that stretches serve what they want next.
34. As a Manager, I want a Crawler on the Specialist Path to show "deepens expertise" when the room's top strengths are in their Top 5, so that the evidence respects that Path.
35. As a Manager, I want a Crawler on the Guide Path to show that mentoring or Support fits their Path, so that Guides get people-focused roles.
36. As a Manager, I want a Crawler at the Crossroads to show "a chance to try leading", so that exploring is framed positively.
37. As a Manager, I want Path fit to be evidence, never a requirement or a score, so that Crawlers without a Path aren't penalised.
38. As a Manager, I want a Path older than its refresh window marked "may be out of date", so that I confirm it in a Duel.

### Readiness nudges
39. As a Manager, I want logging a "poor" outcome to prompt me to check the Crawler's Readiness, so that I coach before handing them more.
40. As a Manager, I want a This week item to check Readiness after a poor outcome until I update their Readiness, so that the prompt doesn't get lost.
41. As a Manager, I want a Stretch pick to note when the Crawler's last outcome was poor or their Readiness is "finding it hard", so that I don't stretch someone who's struggling.
42. As a Manager, I want the nudge to link to the Crawler's Readiness, so that acting on it is one click.
43. As a Manager, I want a "mixed" outcome to suggest a Duel question about what to change, so that mixed results lead to coaching too.

### Across Mordecai
44. As a Manager, I want all of this built for any Party size, any Profile shape and any names, so that it works for every Manager.
45. As a Manager, I want guidance in plain, unsourced words that describe how people tend to work, never performance, so that the record isn't a rating.
46. As a Manager, I want the handbook, What's new and Gestalt's rulebook to mention the record without exposing it, so that the feature is discoverable and Gestalt knows the files it may not open.
47. As a Manager using a keyboard or screen reader, I want every new section and control operable and labelled.
48. As a Manager on a phone, I want the record and questions to fit at 390 px.

## Implementation Decisions

- **One new pure module in the Boss Rooms engine family**, the Crawler record, with a small interface over plain data (no connector or UI code):
  - record of (a Crawler's sign-in address, the Manager's Sessions, the Crawler's Profile) → Sessions played, picked strengths with their share against the Party's share in the same Sessions, "brings" and "rarely picks" lists, change-after-discussion rate, own-Top-5 #1 rate, approach-Domain counts, want-to-lead series, #1-matched-the-room rate, and an early-read flag below three Sessions.
  - Duel questions of (the record's Sessions, newest first) → up to three plain questions.
  - Boss Rooms log items of (a Crawler's name, Sessions) → Adventure log items for decisions, outcomes and Mentoring.
  - Readiness nudges of (Sessions, notes) → Crawlers whose latest outcome is poor with no Readiness update since.
- **Counting rules:** a Session counts for a Crawler when they have a counted Vote 2 in the Session's demand window (a Single room's Vote 2, a Raid's action Vote 2). Panel, guest and Manager votes never count. "Changed after discussion" means their Vote 1 and Vote 2 picks differ in any position, counted only where both exist. Party share in a Session uses the room's Vote 2 points. "Brings" = strengths whose share in the Crawler's picks exceeds the Party's share by 10 points or more; "rarely picks" = the Party's top three strengths the Crawler picked in fewer than a quarter of their Sessions.
- **Approach Domain** comes from the room's hidden approach Domain for their "most likely" pick, after undoing the per-Session letter shuffle (already stored as real approach IDs).
- **Adventure log:** the log gains a Boss Rooms kind; items are merged into the existing log and stay inside its private section. Titles: "Chosen as Lead · {room}", "Support · {room}", "Stretch · {room} (Mentor: {name})" for the Learner, "Mentoring {name} · {room}" for the Mentor, and "Outcome: went well/mixed/poor · {room}".
- **Matchup:** the Matchup input gains a Path lookup per Crawler (Path and the day it was set). Lead candidates gain a "path" evidence kind; Stretch picks gain a path note and a readiness note. Path never changes who is listed, only what evidence shows.
- **Readiness nudge:** This week gains a "check readiness" item kind, priority "this week", for a poor outcome newer than the Crawler's last Readiness update. The Outcome log shows the nudge inline after a poor or mixed outcome is logged, linking to the Crawler's Lead section.
- **UI placement:** the record is a private, collapsible section in the Duel group of the character sheet, closed by default with a one-line summary, excluded from PDFs and email. Duel questions render inside Duel prep's private, PDF-excluded block. Both use the shared Private mechanism so Presenting hides them.
- **Docs:** handbook glossary gains "Boss Rooms record"; What's new's v1.5.0 entry mentions it; the rulebook says the record is private and built from boss-sessions.json, which Gestalt must never open.
- **No new files or connectors.** Everything derives from boss-sessions.json, manager-notes.json and the roster.

## Testing Decisions

- Good tests assert external behaviour at the highest seam: given Sessions and Profiles, assert the record, questions, log items and evidence. No internal state.
- **Seam 1 (main): the Boss Rooms engine generator suite** (prior art: the existing Boss Rooms engine suite with the worked example). New checks over generated Parties (Top 5 and All 34 profiles, Unicode names, any size):
  - every rate lies between 0 and 1; counts never exceed Sessions played;
  - guest, Panel and Manager votes never appear in any record;
  - the worked example: the Crawler who voted (Restorative, Communication, Strategic) then (Restorative, Communication, Command) shows one change after discussion, a #1 that matched the room, and "brings" includes Restorative;
  - Duel questions number at most three, name only the room, never other Crawlers;
  - log items carry no picks; Path fit never adds or removes a candidate; a poor outcome with no later Readiness produces exactly one nudge.
- **Seam 2: the existing end-to-end harness** with connector mocks: after the full Session step, Priya's sheet shows the record and Duel prep questions; Presenting hides both; the prep email body never contains them; the Adventure log shows "Chosen as Lead"; logging a poor outcome shows the nudge and a This week item.
- **Seam 3: copy checks** (prior art: prose and voice suites): no "team", no undefined values, no "score".

## Out of Scope

- Sharing any of the record with the Crawler, Gestalt, other managers or the shared Bestiary.
- Using the record for ratings, rankings, reviews, hiring, promotion or pay.
- Showing why lines in the record (they're never saved).
- Trend charts beyond the want-to-lead series.

## Further Notes

- Ships inside v1.5.0 because v1.5.0 isn't published yet; What's new lists it under Boss Rooms.
- Thresholds (10 points for "brings", a quarter for "rarely picks", three Sessions for an early read) are defaults and can move later without data changes.

---
status: rejected (owner, 2026-10-29: C7b off). Kept for the record; the privacy model of ADR 0004/0006 is unchanged.
---

# A Crawler may see their own Boss Rooms record and add a note, for use together in Duels

Today individual Boss Rooms answers are private to the manager (ADR 0004/0006), and the Boss Rooms record and thinking map are Private. Option C7 lets the manager show one Crawler their own record during a Duel, and lets the Crawler add a note. It would make the thinking map something done with people, not about them. It changes the privacy model: a Private view becomes visible to its subject, and a Crawler's note becomes new stored data.

## Decision (as proposed, not adopted)

- Off by default; per-Crawler, manager-opened, inside a Duel only. Nothing is sent to the Crawler.
- The Crawler sees only their own record: no other names, no Party comparisons that identify others, no other Crawlers' why text.
- The note is saved in `boss-sessions.json`, is deleted with the why text (manual delete or Session delete), and never goes to Gestalt or any export.

## Consequences

- Presenting mode and the "Private" definition in GLOSSARY.md need a "shared with its subject" state.
- The form's privacy wording must say a Crawler may see their own record.

---
status: accepted (owner, 2026-12-09; first decided 2026-10-31 in the v1.7.0 workspace)
---

# Removing a Crawler deletes everything that names them, counted first, with no archive

A Crawler consented to being in the Party, not to being kept after they leave, and Gestalt reads the files that would still name them. So Remove deletes everything that names the leaver, shows the Manager what will go with counts before anything is removed, and keeps no archive; a returning person is added again with their consent.

## What goes

- Their Profile, report text, private notes, Guild places and Quest.
- Every Alliance that names them, ended ones too. The other Crawler loses that partnership from their history.
- Their name as partner on other Crawlers' Quests (the Quest stays).
- Loot boxes and Matchup decisions or results that name them. A Matchup hand-over before deletion is separate work.
- In Boss Rooms, their held responses, debrief answers and why text. Their counted votes stay only in each Session's anonymous totals, under a label that means one leaver in that Session, so their Vote 1 and Vote 2 still pair and two leavers count as two (ADR 0004 is unchanged).

## Considered options

- **Keep the history and drop only the Profile.** What the app did until now ("Past pairings stay in the history"). Rejected: it leaves Alliances and a Quest naming the leaver in files Gestalt reads, "Check in on A + B" rows for someone gone, and data nothing in the app can reach.
- **Archive the leaver's data.** Rejected: it keeps a person's data with no consent behind it, and adds a second store to protect.
- **Delete their Boss Room votes outright.** Rejected: it changes closed Sessions' totals.

## Consequences

- The roster, with the Profile, is written last and only once every other file succeeded. A failed file is named to the Manager, not only logged, and running Remove again finishes it.
- A leftovers sweep clears what earlier removals left behind (a Quest, Alliance, Loot box or Matchup decision for someone no longer on the roster) under the same rule: counts first, then the Manager confirms. It covers their Boss Room answers too when the directory finds their sign-in address.
- The deletion is final. Copies the Manager already exported or emailed are outside the app.

---
status: accepted (owner, 2026-12-10; issue #77)
---

# The app's own example Raid is added locked, through the same lock and names check as a Manager's lock

A Manager who has never run a Raid can add the spec's example Raid, "Outage at a top account", from the Raids tab on Encounters in one click. It arrives as their own room with its tree locked as a new version, so it can run straight away. This is the one exception to ADR 0007's "an import is always an unlocked draft; nothing is auto-locked".

## Context

- No Raid ships with the app and no starter room is a Raid. Running a first Raid meant setting a room's type, building or pasting a tree, locking it and finding the Sessions form. Most Managers never got there.
- ADR 0007 makes every import an unlocked draft so a Manager reads a tree before a Session plays it, and so the lock's checks (tree rules, wording, the names of the Party) run on the Manager's say-so.
- The example is the app's own text, written and reviewed with the specs. It is not pasted, drafted by Copilot or Gestalt, or shared by another Manager.

## Decision

- The app holds its own copy of the spec's example in `mordecai.raid/1`, next to the Raid tree Module. It matches `docs/specs/examples/example-raid-escalation-x1.0.json` except that What's happening ends "What would you do in the next hour?", so the room passes the authoring check. The spec's file doesn't change.
- The example has a fixed room key that generated keys can never produce. That key is what makes a room the example; a duplicate gets a new key and is the Manager's separate room.
- Adding it reads the copy with the same import function as any import and appends it to the key's history as a new version (numbered after any history a deleted example left). It then locks that version with the same lock function, against every Crawler's name, that the room editor uses. The room and its tree history are one write to the library file.
- If the names check finds a Crawler's name in the text, the version stays unlocked and the room isn't marked as checked for names. The Raids tab tells the Manager to check and lock it in the Room library, as for any import.
- The action adds at most one example: nothing while it is an active room, a restore (the archived flag cleared, nothing else) while it is archived, a fresh locked version after a delete.
- After it arrives, nothing treats the example specially: an edit to its locked version becomes a new unlocked version, as for any room.

## Considered options

- **Add it unlocked, as ADR 0007 says.** Rejected: the Manager would still have to open the room editor and lock it before the first run, which is the step most never reached.
- **Ship it as a starter room.** Rejected: starter rooms belong to a pack and other checks select them by key and title; a Raid every Manager owns from day one is out of scope.

## Consequences

- ADR 0007 still holds for every import from outside the app: pasted, Copilot or Gestalt drafts, and shared Raids arrive unlocked.
- The lock can't be skipped: an example that would carry a Crawler's name arrives unlocked, exactly as a Manager's own lock would refuse it.
- Sessions played on the example record its tree version, so a re-added example stays comparable with earlier runs.

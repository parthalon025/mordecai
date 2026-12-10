---
status: accepted (owner, 2026-10-29)
---

# Raids travel as versioned JSON formats through a manual Copilot round trip; the app never calls AI

Managers want Copilot or Gestalt to draft Raids, but the app can't call Gestalt (ADR 0002) and must not send Party data to an AI. So Mordecai defines three formats: `mordecai.raid/1` (a Raid tree), `mordecai.importerrors/1` (validator output) and `mordecai.partyread/1` (totals for one Session, see ADR 0008). The JSON Schema files in `docs/specs/schemas/` are the contract and the Copilot Studio structured-output input; they use basic keywords only. The manager copies a filled brief (`docs/specs/briefs/`) to Copilot, pastes the reply back, and Mordecai imports it with a native, tolerant parser: it strips code fences, a byte-order mark, smart quotes and trailing commas, rejects unknown fields, enforces every length limit, and treats all text as data. The same validator runs on the canvas and on imports, and reports rule IDs from `mordecai.importerrors/1`. "Copy errors for Copilot" closes the loop. An import is always an unlocked draft and makes a new tree version; nothing is auto-locked or overwritten.

## Consequences

- No new packages: the parser and validator are hand-written pure functions with generator tests.
- Briefs never carry names, votes or why text, so they are safe on a work account.
- The schema states shape only; tree meaning (one line out, forward only, neglected domain) lives in the validator.
- The same format serves single rooms, starter packs, Gestalt loot-box Raids and sharing locked Raids between managers, with no Party data inside.
- Schema and brief files carry their version in the file name; a breaking change means `mordecai.raid/2`.
- The v1.5.0 `RaidPlan` (one approach map, one shared counteraction set, likely/dangerous sets, free-text source) must be migrated to the new tree; v1.5.0 Raids import as tree version 1.

Amended by ADR 0019: the app's own example Raid is added locked, through the same lock and names check as a Manager's lock; every import from outside the app still arrives unlocked.

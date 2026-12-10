---
status: accepted (owner, 2026-12-10; issue #81)
---

# A Crawler's name comes only from Entra ID, and the roster stores who they are there

A Manager adds a Crawler by picking a person in Entra ID; typing alone never saves. The roster keeps who that person is in Entra ID next to their name, in one `identity` object whose `source` names where it came from. For now Entra ID is the only source; the field leaves room for another one later.

## Context

- Until now the Add dialog saved any typed text two letters or longer. A typo, a nickname or a name two colleagues share became a Crawler no other screen could tie to a person.
- The roster kept only the name, so every screen searched Entra ID by name again, on its own. When that search found no one or several people, the Crawler's page couldn't fill in their email, Boss Rooms couldn't tie their votes to them, and Remove couldn't find their Boss Room answers (#79 made Remove say so; the answers still stayed).
- The name lookup takes a single search result even when its name isn't the Crawler's, so a Crawler could carry a colleague's job title and sign-in address. Clear leftovers already refused that near-miss.
- `roster.json` is shared with Gestalt (ADR 0001). Fields may be added, never renamed or dropped.

## Decision

- **Picking.** The Add dialog's Name box searches Entra ID (by name or sign-in address) and only a picked person names the Crawler. A Gallup report import picks the one person whose name matches the report's exactly; none or several leave the pick to the Manager. Callers that already hold the person (the walkthrough's "Add me" and party rows, the overview's missing rows, "Add my profile", "Import report" on a linked Crawler's page) open the dialog with them picked.
- **The stored shape.** Each roster entry gains one optional object: `"identity": {"source": "entra-id", "id": "<Entra object ID>", "mail": "<sign-in address>"}`. `name` stays the key every other file uses, and `schemaVersion` stays 1.
  - No `identity`, or an `entra-id` one missing its id or address, reads as not linked.
  - An unknown `source` reads as linked elsewhere: it is kept exactly as written and never matched to Entra ID. A later source adds its own id and fields; Entra-sourced entries don't change.
- **Writes.** A Profile save adds the identity only where the entry has none; it never clears or replaces one. The link write re-reads the roster (ADR 0001), and refuses, writing nothing, when the entry is already linked or another entry holds the same Entra ID. Neither ever renames a Crawler: Quests, notes, Guilds, Loot boxes and Boss Room Sessions all key by name.
- **Crawlers saved before this.** Once per app load, after the roster and the name lookups have answered, the app links each unlinked Crawler that exactly one person matches by the names module's rule (case and spacing ignored, accents kept), unless that person is already another Crawler's or matches two Crawlers. No match writes nothing, and the Crawler's page offers "Pick in Entra ID". A failure is logged without the name and tried on a later load. Crawlers Gestalt adds by name are matched the same way.
- **Reading.** A linked Crawler is looked up by their stored Entra ID and is never searched by name. If that lookup fails, the stored ID and address stand in. Every screen that shows a Crawler's details, email or Boss Room address uses this, so a rename in Entra ID keeps them matched. Remove uses the stored address with no lookup. For a Crawler not yet linked, Remove takes a looked-up address only on an exact name match, as Clear leftovers does. A linked Crawler's avatar uses the stored Entra ID and is never searched by name; so does the avatar of anyone loaded from Entra ID, which is given their ID. Only an avatar with no Entra ID behind it still searches by name, and it shows a photo only when the one person found has that name by the names module's rule (case and spacing ignored, accents kept).
- **Gestalt.** The rulebook describes `identity`, tells Gestalt to keep it as written and never write one, and says an update keeps every field it wasn't asked to change.
- **Privacy.** The Entra ID and sign-in address are work contact details, not Private (ADR 0004): Gestalt already reads the roster, and the address already fills an email's To line. No email body, PDF for others, handoff guide, Party read or Copilot brief reads the identity.

## Considered options

- **Keep typed names, with suggestions.** Rejected: that is the gap this decision closes.
- **Store only the sign-in address.** Rejected: addresses change more often than the Entra object ID, and the profile and photo lookups need the ID.
- **A typed fallback flagged "not in directory".** Deferred: the owner chose Entra ID only for now, with room to add a source later.

## Consequences

- When Entra ID can't be reached, or finds no one, nobody can be added; the dialog and the setup screen say which.
- Two Crawlers with the same name who are different people can't both be saved. Supporting them needs keys other than names in every file.
- If Gestalt rewrites `roster.json` without the field, the app links the Crawler again on the next load (one exact match) or offers the pick again. Nothing is lost.
- A linked Crawler is not checked against Entra ID again (for example after they leave the company): the stored identity is kept as is.
- The leftovers sweep still looks people up by name, since they are off the roster.

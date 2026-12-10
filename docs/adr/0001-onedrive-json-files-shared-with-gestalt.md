# Each manager's data lives as JSON files in their own OneDrive, shared with Gestalt

Mordecai stores everything (roster, guilds, quests, notes, loot, Boss Rooms) as small JSON files in one OneDrive folder per manager, rather than in Dataverse or a shared database. That folder is also how Gestalt, the companion agent, reads the party and writes loot, so both sides use one source with no sync service. Each manager's data stays in their own storage, and the app runs with no admin setup in any tenant.

## Consequences

- Writes re-read the file first and merge, because Mordecai and Gestalt can both write some files.
- The folder name "Team Strengths Tracker" can't be renamed without migrating every manager and Gestalt's instructions, even though the app avoids the word "team".
- There is no cross-manager query; anything shared across Parties (the combined Bestiary) needs its own opt-in store.

Amended by ADR 0012: company setup (the company file) is the one org-wide setup, kept in SharePoint by the Company admin.

Amended by ADR 0017, for the On this computer route only: Mordecai has one app registration, and IT approves Mordecai's registration once, in each organization, before Managers sign in. The Microsoft 365 route still needs no admin setup.

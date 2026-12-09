---
status: proposed (spec #6, from recommendations the owner hasn't confirmed yet)
---

# Company setup lives in one org-wide company file

ADR 0001 says Mordecai runs "with no admin setup in any tenant": everything a Manager needs lives in their own OneDrive folder. A company's leadership model (ADR 0011) can't live there. It is the same for every Manager at a company, the company decides it, and a Manager must not be able to change it. So company setup is one org-wide company file, and that file is the only admin setup Mordecai has. This amends ADR 0001.

## Decision

- **One company file per company**, in the documented format (`docs/specs/schemas/README.md`), kept in a SharePoint location the Company admin owns. Managers have Read on it, not Edit or Contribute; the Company admin is its only owner.
- **Setup is guided, not automated** (ADR 0005). Data policy blocks apps from creating sites and setting permissions, so the Company admin follows steps the setup screen shows (and can copy). Mordecai never creates the location or checks its permissions.
- **Only the Company admin's editor writes the file.** The company file screen (`/company`, linked from the footer and the setup screen) opens the file from its location, checks every edit with the same reader every app runs on load (`readCompanyFile`), and saves it back with the SharePoint connector's file actions (update, or create when the file isn't there yet), as the Company admin who owns the location. A file with problems is never saved. Managers' apps only ever read it; a Manager without Edit on the file who tries to save gets a plain-words refusal from SharePoint.
- **Each Manager records the location once**, in their settings file (`team-settings.json`, key `company`: the site's link and the file's path).
- **The last good copy** is kept in the Manager's own folder (`company-file.json`). Every app start reads SharePoint's copy; when it can't be read or has problems, the app starts from the last good copy, and a file with problems never replaces it. When neither copy reads whole but one's only problems are in the company's own Skins, the app starts from it without those Skins (ADR 0011). A change on SharePoint reaches each Manager on their next start, with no redeploy.
- **Never loaded means setup**: with no location, or no readable file and no last good copy, no screen of the app shows; the setup screen says what's missing, in plain words.
- **Microsoft first**: Managers who used the app before company files (they have settings or a Party) are Microsoft's, so their first run after the update records Microsoft's location for them, with Dungeon as the default Skin. Nothing changes for them.

## Consequences

- Every app start makes one SharePoint read before any screen shows.
- Mordecai still has no backend and no database: the company file is a file, read with the SharePoint connector the app already uses.
- A Manager's own data never leaves their folder; the company file holds no Manager's or Crawler's data.
- Microsoft's location is set once in `src/lib/company-store.ts` (`MICROSOFT_LOCATION`).
- **The app bundles no company's model**, Microsoft's included. Microsoft's company file is data (`docs/specs/companies/microsoft.company.json`) that Microsoft keeps at its location; until a company file loads, the app's model is empty.
- Modules load before the company file does, so any value a module builds from the Company model (a list, a sentence) is made with `fromModel`, or worked out where it's used; a value built when a module loads would read the empty model and stay empty.
- If data policy changes, the Company admin's steps could become automatic; until then, don't add code that creates the location or sets its permissions.

---
status: accepted (owner, 2026-10-29) — amends ADR 0006
---

# Why text is kept until the manager deletes it, and the Private export leaves why text out unless the manager opts in

ADR 0006 keeps why text for one quarter and allows it in the Private export. The owner decided against a time-based purge: why text is only useful as long as the manager chooses, and a timed purge did not delete the original Form responses anyway, so the promise was only partly true.

## Decision

- **Retention (decided):** why text stays in `boss-sessions.json` until the manager deletes it, per Session or with "Delete all saved why text", or deletes the Session. There is no timed purge and no 30/90-day choice. This replaces ADR 0006's one-quarter period; everything else in 0006 stands.
- **Deletion covers the Form (decided):** every delete shows a guided "Clear Form responses" step with exact steps, so the original form responses and workbook go too.
- **Form wording (decided):** "the manager keeps these answers until they delete them, including the original form responses".
- **Private export (decided):** why text is excluded by default. The manager can opt in per export; the file is marked Confidential and states that deleting in Mordecai does not delete the export.

## Consequences

- Why text can build up without limit; the manager is the only control. Mordecai shows how many Sessions hold saved why text beside "Delete all saved why text".
- Reason tags outlive deleted text; tag-based patterns stay and quotes go.
- ADR 0006's consequence "kept for up to a quarter" no longer holds. ADR 0006 is accepted and not edited; this ADR supersedes that part.
- The owner's earlier default (why text always in the Private export, Confidential) is replaced by opt-in per export.

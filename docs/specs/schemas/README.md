# Boss Rooms v1.6.0 schemas and briefs

- `x1.0` files are the owner's package, saved verbatim (partyread from "Pasted text (3).txt"; importerrors and raid from the owner's chat paste).
- `mordecai-raid-1.x1.1` and `mordecai-partyread-1.x1.1`: the only change is `category`, now an enum of the 8 `RoomCategory` IDs in `src/lib/boss-types.ts` (labels in `src/lib/boss-content.ts`). GLOSSARY.md does not list the 8 categories, so the code is the source.
- Briefs (`../briefs/`): `x1.0` verbatim. Accepted `x1.1`:
  - next-vignette step 5: "the group's most likely approach" becomes "the approach the group is expected to pick" (banned term, section 8.2).
  - draft-raid: adds "optimal" to the banned-word list (section 8.2 lists it; x1.0 omits it).
- x1.1 is accepted (owner, 2026-10-29). The importer maps category labels and the alias "Critical escalation" to `customer-escalation`. See the spec appendix.

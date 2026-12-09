# Boss Rooms v1.6.0 schemas and briefs

- `x1.0` files are the owner's package, saved verbatim (partyread from "Pasted text (3).txt"; importerrors and raid from the owner's chat paste).
- `mordecai-raid-1.x1.1` and `mordecai-partyread-1.x1.1`: the only change is `category`, now an enum of the 8 `RoomCategory` IDs in `src/lib/boss-types.ts` (labels in `src/lib/boss-content.ts`). GLOSSARY.md does not list the 8 categories, so the code is the source.
- Briefs (`../briefs/`): `x1.0` verbatim. Accepted `x1.1`:
  - next-vignette step 5: "the group's most likely approach" becomes "the approach the group is expected to pick" (banned term, section 8.2).
  - draft-raid: adds "optimal" to the banned-word list (section 8.2 lists it; x1.0 omits it).
- x1.1 is accepted (owner, 2026-10-29). The importer maps category labels and the alias "Critical escalation" to `customer-escalation`. See the spec appendix.

# Company file

`company-1.x1.0.schema.json` is the company file format, `<product>.company/1` (`<product>` stands in for the product's new name until it is chosen). One org-wide, read-only file per company holds:

- `format`: always `<product>.company/1`.
- `allowedSkins`: the Skin ids the company's Managers may pick, built into the app or the company's own (`skins`). Plain (`plain`) is always allowed as well. An id the app has no Skin for is never offered.
- `defaultSkin`: one of `allowedSkins`, or `plain`.
- `skins` (optional): the company's own Skins, in `skin-1.x1.0.schema.json` (below).
- `model`: the Company model.
  - `principles` (required, at least one, any number): each has `id`, `label`, `light`, `personAsk`, `check`, and either `proficiencies` (the practices behind it, each with `id`, `label`, `how`, `themes`, `ask`, `habit`) or, for a flat Principle, its own `themes`. At most two levels: a Proficiency has no Proficiencies of its own.
  - Optional parts, each left out when the company has none: `managerExpectations`, `performanceConversation` (`name`, `season`, `seasonWeeks`, and `perYear`: how many times a year it happens, one of 1, 2, 3, 4, 6 or 12; at Microsoft, Connect twice a year with a six-week Connect season), `circlesOfImpact` (`circles`, `mentoring`), `supportReferral` (`program`, `line`), `cultureAndValues` (`lenses`, and optionally the `culture` and `values` it states, each a list of names), and `callsOn`.
  - `callsOn`: which Proficiencies each activity in the app calls on, most important first, as an object from an activity key to a list of Proficiency ids. The app asks for these keys: `coop.<phase>` (who could lead each Co-op phase: `align`, `act`, `adapt`), `exercise` and `exercise.<id>` (who could facilitate a Battle (meeting) exercise; `exercise` is the fallback), and `path.<path>.<n>` (the nth move of a Path: `specialist`, `lead`, `guide`, `crossroads`). A key the app doesn't ask for is ignored; an activity with no key calls on none. Every id must be a Proficiency's. A flat model (no Proficiencies) leaves it out, and so does a Copilot draft.

Limits: ids up to 40 characters, names up to 80, sentences up to 300. Themes are the 34 CliftonStrengths Themes, spelled as Gallup spells them.

Text may name a glossary term with a `{term}` placeholder, so a company's sentences follow the Manager's Skin like the app's own: "Could each {crawler} say the outcome?" reads "each crawler" in Dungeon and "each person" in Plain. The placeholders are the ones the app's own text uses (`fill` in `src/lib/skin.ts`): `{crawler}` mid-sentence, `{Crawler}` to start one; after a colon, `many` (plural), `plain` (the plain word in parentheses: `{battle:plain}` is "battle (meeting)" in Dungeon and "meeting" in Plain), `a` (with its article) and `own` (possessive), combined with commas (`{crawler:a,own}`). Ids and Themes hold none. A circle's `game` is its short name, shown in a Skin with game words; a Skin without them (Plain) shows its `label`.

The schema states shape only. The reader (`src/lib/company-model/company-file.ts`, `readCompanyFile`) runs on every load and lists every problem in plain words: missing parts, unknown fields, duplicate ids, more than two levels, a Theme that isn't one of the 34, a Principle with no carrier Theme (its own or through its Proficiencies), over-long text, a placeholder that names no glossary term (or any placeholder in an id), and references that don't resolve (the default Skin, the mentoring circle, a circle's focus, the Proficiencies in `callsOn`), and a Performance season longer than the time between conversations. A file with any problem gives no model.

## A company's own Skins

`skin-1.x1.0.schema.json` is the shape of one Skin, the same shape as the Skins built into the app (`src/lib/skins/<id>/`), so a company can copy one and change it. A company file lists its own in `skins`, and offers one by naming its `id` in `allowedSkins` (and `defaultSkin`); the Skin picker lists it, and a Manager's choice of it is kept in their settings file like any other. A Skin holds:

- `id` (lower-case letters, digits and hyphens; never the id of a Skin built into the app, never another of the file's), `name` (what the picker lists; never the name of a Skin built into the app, never another of the file's, whatever its case or spaces) and `product` (the app's name in it).
- `words`: a word for every glossary term, by its id (`one`, `many`, and `proper: true` for a word that keeps its capital mid-sentence). The plain Skin's words (`src/lib/skins/plain-words.ts`) are a starting point.
- `labels`: the names of the fixed sets screens show (`paths`, `rapport`, `stages`, `teaming`, `ruleStack`, `lootKinds`, `rarities`, `branch`, `rarityCount`).
- `look`: `scheme` (`light` or `dark`), a value for every colour token the app defines (`tokens`, each an oklch colour such as `oklch(0.62 0.13 230)`, with an opacity after a slash if needed), the announcer's type style (`font` `mono` or `sans`, `caps`) and an icon for each navigation place from the allow-list (`src/lib/skin-icons.ts`).
- Optional: `flourishes` (the extras a game layer offers: classes, achievements, quips, twenty dice lines, the announcer's lines, the Boss Rooms host's lines, one-off lines), `voice` (Gestalt's voice in it) and `wording`.

Every Skin, built in or a company's, goes through one check (`src/lib/skin-check.ts`, `readSkin`): the company file's reader runs it on each of the file's Skins and lists every problem in plain words, naming the place by its path in the Skin (`"labels.branch" of the Skin "Harbor" has a link in it.`). It refuses a missing or unknown field, text that isn't text or is over its limit (ids 40 characters, names 80, lines 300), a placeholder in a word or label, a placeholder in a line that names no glossary term, a count (`rarityCount`) that doesn't say `{n}` or holds any brace but `{n}`, `{name}` and `{lower}`, a colour that isn't an oklch colour in range (lightness 0 to 1 or 0% to 100%, chroma 0 to 0.5, hue 0 to 360, opacity 0 to 1 or 0% to 100%), an icon off the allow-list and a list without its lines. A company Skin with any problem makes the whole file one with problems, so it never replaces the last good copy, and the company file screen lists its problems like any other.

All of a Skin's text is untrusted and shown as text, never as markup, and holds none of a link, markup or code: an angle bracket, a web address (`https://…`, `www.…`) or a script or data address (`javascript:…`, `data:…`) is a problem. The look reaches the page only as the allow-listed colour tokens holding those oklch colours, the two schemes, the two type styles and the allow-listed icons; no other field, style or value does. A placeholder names a glossary term by the glossary's own ids only, so `{constructor}` and the like are problems too.

Where it lives (ADR 0012): a SharePoint location the Company admin owns, Read for Managers. Each Manager's `team-settings.json` records it once as `company: { site, path }`, and `src/lib/company-store.ts` (`loadCompany`) reads it on every app start, keeping the last good copy as `company-file.json` in the Manager's folder. A file with problems never replaces that copy.

Three ways to make it, all giving the same file: by hand in this format; the Company admin's company file screen (`/company`, `src/components/strengths/company-file-editor.tsx`), which opens the file from its location (`openCompanyFile`), lists every problem as the reader words it while you edit, and saves it back only when it has none (`saveCompanyFile`); and an AI draft through the Copilot round trip (ADR 0007): on the same screen, "Draft with Copilot" copies `../briefs/copilot-brief-draft-company-file-x1.0.md` filled with the company's own leadership documents and this schema (`fillCompanyFileBrief`), and Copilot's pasted draft is read tolerantly (code fences, smart quotes, trailing commas) and checked by the same reader (`readCompanyDraft`). A draft with a model opens in the screen for review, its problems listed; one with no model doesn't open. Saving writes it to the location in the screen, and never while it has problems. Mordecai calls no AI itself.

Files:

- Microsoft's company file: `docs/specs/companies/microsoft.company.json`. Data, not part of the app: Microsoft keeps it at its SharePoint location (`MICROSOFT_LOCATION` in `src/lib/company-store.ts`), and the logic suites and the e2e's mocked SharePoint read it from here. The app bundles no company's model.
- Test only, never in a product build: the invented test company (`tests/fixtures/company/test-company.company.json`: 5 Principles with 3, 2, 1, no and 4 Proficiencies, no Manager expectations, a Growth review once a year with four weeks of Review prep, no Circles of impact, a generic Support referral, Plain only) and sixteen flat Principles for layout (`tests/fixtures/company/sixteen-principles.company.json`).

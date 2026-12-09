---
status: proposed (spec #6, from recommendations the owner hasn't confirmed yet)
---

# Company models and Skins are data, chosen per company

Mordecai was built for one company and one fiction: Microsoft's leadership model and the dungeon crawl were written into types, layouts, prose and Gestalt's rulebook. Offered to other companies, it can't serve a leadership model with a different shape or different names, or a Manager who doesn't want the game. So both become data, chosen per company in its company file.

## Decision

- **Company model is data.** One employer's leadership framework (its Principles, the Proficiencies behind each, the Themes that carry them, and the optional parts: Manager expectations, Performance conversation, Circles of impact, Support referral, Culture and values) lives in the company file, in the documented, versioned format `<product>.company/1` (`docs/specs/schemas/company-1.x1.0.schema.json`). Any number of Principles; each with any number of Proficiencies, including none; at most two levels. Every optional part may be left out.
- **One module reads it.** The Company model module (`src/lib/company-model/`) loads and validates a company file and answers every leadership question. No other module names a Principle, Proficiency or circle id, or assumes a count.
- **Validation runs on every load** and lists every problem in plain words; a file with any problem gives no model and never replaces a good one.
- **Skin is data.** The fiction a Manager sees (words, look, flourishes) is a Skin. The company file names the Skins its Managers may use and the default; Plain is always allowed.
- **Skins are modular (issue #33).** Each built-in Skin is one folder, `src/lib/skins/<id>/`, whose `index.ts` exports one `skin`. The registry (`src/lib/skins/index.ts`) lists them (`SKINS`) and gives two of them a role: the plain Skin (`PLAIN`: always allowed, the fallback when a Manager's Skin isn't offered, and the Skin that text leaving the app is read on) and the start Skin (`START_SKIN`: the one the app shows until the company file says otherwise). Plain's words (`src/lib/skins/plain-words.ts`) are the reference vocabulary every Skin's words are glossed with. No code, comment or test helper outside `src/lib/skins/` names a particular Skin: `src/lib/skin.ts`, the screens, the company file's reader and editor, and the tests read the Skins from the registry or the company file. The wording check enforces it in `src/`: it fails an import from a Skin's folder anywhere but the registry, a re-export of the registry's members, a registered Skin's id used as a Skin id (compared with a Skin's id, passed to a Skin lookup, given as `defaultSkin` or in `allowedSkins`), and a Skin's own words anywhere but its folder. One conformance suite (`tests/gen/skin.ts`) runs over every registered Skin.
- **Microsoft is one company file among others.** Microsoft's model is Microsoft's company file, with Dungeon as the default Skin, so nothing changes for its Managers. An invented test company, used only in tests, keeps the code honest about shape.
- **Names are Skin data too (owner, 2026-12-08).** The Dungeon Skin keeps the original book names: the product's name Mordecai, Crawlers, The System, the Bronze, Silver, Gold and Legendary grades, safe rooms, and the nod to *Dungeon Crawler Carl* in its footer. They live in the Dungeon Skin's folder (`src/lib/skins/dungeon/`) and nowhere else in `src/`; the wording check treats them like any other Dungeon word. Business terms live in additional Skins: Plain is that Skin, its product name is Leader's Playbook (`Skin.product`), and it shows no Dungeon word and no book name. This replaces the 2026-12-07 proposals (Lanternkeep, Adventurer, the Herald, Trinket to Relic), which were never confirmed. Saved ids, file names, format ids and the Copilot contract files keep "mordecai" and "crawler".

## Consequences

- A new company needs a file, not code. A new fiction needs one Skin folder and its line in the registry, and no change anywhere else (see "Add a Skin").
- Every logic suite can run under more than one company file; the test company differs from Microsoft everywhere (5 Principles with uneven Proficiencies, one flat; no Manager expectations; no Circles of impact; a generic Support referral).
- Saved ids (Principle ids in Loot boxes, circle ids on notes) come from the company file. Microsoft's stay as they are.
- The format id carries a placeholder (`<product>`) until the product's new name is chosen; changing it is a one-line change in the reader and the schema.
- "Company admin", "Company model" and "Skin" are working names; they go into `GLOSSARY.md` only once confirmed.
- Where the company file lives (an org-wide, read-only SharePoint location) amends ADR 0001's "no admin setup"; that is its own ADR.

## Add a Skin

1. Make a folder `src/lib/skins/<id>/` with an `index.ts` that exports one `skin: Skin` (copy `plain/` for a Skin in plain words, `dungeon/` for one with a game layer and flourishes). The id is saved in settings and company files, so choose it once. Outside `src/lib/skins/` the wording check fails it wherever it's used as a Skin id (`builtInSkin("<id>")`, `skin.id === "<id>"`, `defaultSkin: "<id>"`); the same letters in another role pass. Give it a word for every glossary term, every label, every colour token, an icon for every slot in `ICON_SLOTS` from the allow-list `ICONS`, and a product name. (An icon the allow-list lacks is added to `ICONS` in `src/lib/skin.ts` and `SKIN_ICONS` in `src/components/strengths/skin-frame.tsx`; that adds an icon any Skin may pick, and names no Skin.) Its files import only `@/lib/skin` types, the plain words and their own folder, never another Skin's.
2. Add its import and its entry in `SKINS` in `src/lib/skins/index.ts`. Change `PLAIN` or `START_SKIN` only to give it a role.
3. In `skin.wording`, list its words that are ordinary English in lower case (`capitalOnly`) and its fiction's other words and names (`fiction`). The wording check, the logic suites' leak checks and the e2e smoke read a Skin's own words from the registry, so a word it lists can't leak into another Skin, and none of the other Skins' words can leak into it.
4. Run `bash scripts/verify.sh`. The conformance suite, the company-store suite (a company file can offer it, start on it and keep a Manager's choice of it), the rulebook suite and every suite's leak check take it in with no change.
5. A company offers it by listing its id in `allowedSkins` (and `defaultSkin`) in its company file.

Optional: to run the Boss Rooms e2e specs in it too, add its literal expected words to the table in `tests/e2e/specs/_boss.mjs`; those specs run on the Skins that table holds.

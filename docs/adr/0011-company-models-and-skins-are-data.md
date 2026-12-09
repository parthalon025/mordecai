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
- **Microsoft is one company file among others.** Microsoft's model is Microsoft's company file, with Dungeon as the default Skin, so nothing changes for its Managers. An invented test company, used only in tests, keeps the code honest about shape.
- **Names are Skin data too (owner, 2026-12-08).** The Dungeon Skin keeps the original book names: the product's name Mordecai, Crawlers, The System, the Bronze, Silver, Gold and Legendary grades, safe rooms, and the nod to *Dungeon Crawler Carl* in its footer. They live in the Dungeon Skin's data (`src/lib/skins/dungeon*.ts`) and nowhere else in `src/`; the wording check treats them like any other Dungeon word. Business terms live in additional Skins: Plain is that Skin, its product name is Leader's Playbook (`Skin.product`), and it shows no Dungeon word and no book name. This replaces the 2026-12-07 proposals (Lanternkeep, Adventurer, the Herald, Trinket to Relic), which were never confirmed. Saved ids, file names, format ids and the Copilot contract files keep "mordecai" and "crawler".

## Consequences

- A new company or a new fiction needs a file, not code.
- Every logic suite can run under more than one company file; the test company differs from Microsoft everywhere (5 Principles with uneven Proficiencies, one flat; no Manager expectations; no Circles of impact; a generic Support referral).
- Saved ids (Principle ids in Loot boxes, circle ids on notes) come from the company file. Microsoft's stay as they are.
- The format id carries a placeholder (`<product>`) until the product's new name is chosen; changing it is a one-line change in the reader and the schema.
- "Company admin", "Company model" and "Skin" are working names; they go into `GLOSSARY.md` only once confirmed.
- Where the company file lives (an org-wide, read-only SharePoint location) amends ADR 0001's "no admin setup"; that is its own ADR.

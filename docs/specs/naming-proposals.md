# Naming proposals: the Dungeon Skin's own names

Ticket #24 (spec #6). The Dungeon Skin borrowed names from the book *Dungeon Crawler Carl*. These are the replacements now shipped. They are **proposals**: the owner confirms them, or picks an alternate, before release. Every name below sits in one place in the Skin, so a change is a one-line edit plus the test literals that pin it.

The proposals are original, generic dungeon words. None is a known game's or book's coined term. Checking names for trademarks is the owner's call, not something this list settles.

## Old name to proposed name

| Where it shows | Old name (the book's) | Proposed | Alternates for the owner | Changed in |
|---|---|---|---|---|
| The product's name: top bar, page title, What's new, welcome, help text, download names, the rulebook | Mordecai | **Lanternkeep** | Torchwarden, Delvebook, Waymark | `DUNGEON_ABOUT.product` in `src/lib/skins/dungeon.ts` (Plain reuses it) |
| The people a manager leads (`crawler` term) | Crawler, Crawlers | **Adventurer, Adventurers** | Delver, Wayfarer | `DUNGEON_WORDS.crawler` in `src/lib/skins/dungeon.ts` |
| The announcer who hosts Loot boxes and Boss Rooms (`theSystem` term) | The System | **The Herald** | The Narrator, The Keeper | `DUNGEON_WORDS.theSystem` in `src/lib/skins/dungeon.ts` |
| Loot box grade, saved id `bronze` | Bronze | **Trinket** | Bauble | `DUNGEON_LABELS.rarities` in `src/lib/skins/dungeon.ts` |
| Loot box grade, saved id `silver` | Silver | **Curio** | Keepsake | same |
| Loot box grade, saved id `gold` | Gold | **Treasure** | Hoard | same |
| Loot box grade, saved id `legendary` | Legendary | **Relic** | Artifact | same |
| The Skin's voice, in the rulebook Gestalt reads | "a Dungeon Crawler Carl / D&D voice" | **"a tongue-in-cheek dungeon-crawl voice"** | | `DUNGEON_ABOUT.voice` |
| The place to rest, in quips and achievements | safe room | **campfire** | | `src/lib/skins/dungeon-flourishes.ts` |
| Achievement rewards named after grades the book uses | Platinum, Celestial (and the four grade names) | **dropped**: rewards are named for what they are ("Recruitment Box", "Pillow Box") | | `src/lib/skins/dungeon-flourishes.ts` |
| The footer's story | "a nod to *Dungeon Crawler Carl* and tabletop RPGs" | **"a nod to tabletop RPGs and old dungeon crawls"** | | `src/components/strengths/site-footer.tsx` |

The announcer's lines name the grade through `{RARITY}`, filled from the Skin's rarity labels when the line is said, so renaming a grade changes every line with it.

## What stays

- The repo name, file names and folders: `mordecai-rulebook.md`, the "Team Strengths Tracker" OneDrive folder, `src/lib/crawler-*.ts`.
- Saved ids: the term ids `crawler` and `theSystem`, the rarity ids `bronze` to `legendary`, achievement ids, `localStorage` keys (`mordecai.*`).
- Format ids: `mordecai.company/1`, `mordecai.raid/1`, `mordecai.partyread/1`, `mordecai.importerrors/1`.
- The Gestalt agent's id (`Default_Gestalt_for_Mordecail_…`).
- The Copilot contract files in `docs/specs/briefs` and `docs/specs/schemas` and their copies in `src/lib/copilot-brief-text.ts`. Each is a frozen contract version and names the repo, as its format id does. A new contract version can drop the name.

## How the names are kept out

- The wording check (`tests/wording/check.mjs`, rule `"finder": "book"` in `tests/wording/banned.json`) flags the old names in every UI string in `src/`, the Skin word lists included. `// wording-ok` doesn't waive it. Only an allow pattern (ids, file names, format ids, a SharePoint address) or the contract copies pass.
- `tests/gen/skin.ts` checks every Dungeon word, label and flourish holds none of them. `tests/gen/voice.ts` checks every announcer line.
- The e2e smoke opens every top-bar page under Dungeon and checks none shows them.

## Questions for the owner

1. Confirm or replace each proposed name above.
2. Plain shows the same product name, Lanternkeep. Should Plain show a plainer name instead, such as "Strengths Explorer"? It is one field: `PLAIN.product` in `src/lib/skin.ts`.

## Changing a name later

1. Edit the field in `src/lib/skins/dungeon.ts` (or `PLAIN` in `src/lib/skin.ts`).
2. Update `GLOSSARY.md`, keeping the old name under _Avoid_.
3. If a grade or a fiction word changes, update `FICTION` in `tests/wording/game-words.mjs` and `GRADE` in `tests/gen/voice.ts`.
4. Update the literals that pin it: `tests/gen/*.ts` (search for the old name) and `tests/e2e/specs/*.mjs`.
5. Run `bash scripts/verify.sh` and the e2e.

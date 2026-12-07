import { fill, glossed, word, type TermId } from "@/lib/skin";

// Boss Rooms text in the Skin's words: short forms of word() for the sentences Boss Rooms, Raids,
// Sessions, the Reveal, the Bestiary, the gap map, Matchups and the Battle kit build. Read them when the
// text is built, never when a module loads (the Skin can switch while the app runs). A gloss goes through
// skin.ts's glossed ("Boss Rooms (scenario voting)" in Dungeon, "Work scenarios" in Plain).

/** Mid-sentence: "loadout", "Boss Room", "work scenarios". */
export const w = (term: TermId, many = false) => word(term, { lower: true, many });
/** Starting a sentence or a label: "Loadout", "Boss Rooms", "Top-3 votes". */
export const W = (term: TermId, many = false) => word(term, { many });
/** Mid-sentence, all lower case even where the Skin's word keeps its capitals: "vote 1", "first vote". */
export const lw = (term: TermId, many = false) => word(term, { many }).toLowerCase();
/** "1 crawler", "3 crawlers", "3 people". */
export const count = (n: number, term: TermId) => `${n} ${w(term, n !== 1)}`;

/** The Battle kit's name: "Battle kit (meetings)" in Dungeon, "Meeting kit" in Plain. */
export const battleKitName = () => glossed("battle", fill("{Battle} kit"), "meetings");

import { fill, glossed } from "@/lib/skin";

// Boss Rooms text in the Skin's words. The short forms of word() every screen uses (midWord, labelWord,
// lowerWord, termCount) live in skin.ts; a gloss goes through skin.ts's glossed ("Boss Rooms (scenario
// voting)" where the Skin's word is a game word, "Work scenarios" where it's the plain word).

/** The Battle kit's name: "Battle kit (meetings)" with a game word for battle, "Meeting kit" with the plain word. */
export const battleKitName = () => glossed("battle", fill("{Battle} kit"), "meetings");

// Runs a logic suite in the Skin run.sh names (injected after stub/company.ts, ahead of the suite's own
// imports): Dungeon, as the app starts, or Plain for "<suite>@plain" (a suite with the line
// "// Runs under every Skin."). The suite reads which one with tests/gen/lib/skins.ts.
import { PLAIN, runOnSkin } from "@/lib/skin";

if (process.env.GEN_SKIN === "plain") runOnSkin(PLAIN);

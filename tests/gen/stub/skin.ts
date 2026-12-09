// Runs a logic suite in the Skin run.sh names (injected after stub/company.ts, ahead of the suite's own
// imports): the registry's start Skin, as the app starts, or the plain Skin for "<suite>@plain" (a suite with the line
// "// Runs under every Skin."). The suite reads which one with tests/gen/lib/skin.ts.
import { runOnSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";

if (process.env.GEN_SKIN === "plain") runOnSkin(PLAIN);

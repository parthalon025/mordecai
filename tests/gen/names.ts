// The one way a person's name is compared to a roster name (#57): spacing and case never matter, accents are kept as written.
import { nameKey, namesMatch } from "@/lib/names";
import { done, ok } from "./lib/shapes";

ok(nameKey("Avery Brooks") === "avery brooks", "a name key is lower case");
ok(nameKey("  Avery Brooks  ") === "avery brooks", "leading and trailing spaces do not count");
ok(nameKey("Avery   Brooks") === "avery brooks", "inner spaces collapse to one");
ok(nameKey("Avery\t\u00a0Brooks\n") === "avery brooks", "tabs, non-breaking and line-break spaces count as spaces");
ok(nameKey("AVERY BROOKS") === nameKey("avery brooks"), "case does not count");
ok(nameKey("Zoë Nguyễn") === "zoë nguyễn", "accents are kept as written");
ok(nameKey("Zoe Nguyen") !== nameKey("Zoë Nguyễn"), "an unaccented name is another name");
ok(nameKey("") === "" && nameKey("   ") === "", "an empty name has an empty key");

ok(namesMatch("Avery Brooks", " avery  BROOKS "), "the same name in another spacing and case matches");
ok(namesMatch(" avery  BROOKS ", "Avery Brooks"), "matching is symmetric");
ok(!namesMatch("Avery Brooks", "Avery Brook"), "a different name does not match");
ok(!namesMatch("Avery", "Avery Brooks"), "a first name alone is not the full name");
ok(!namesMatch("Zoe", "Zoë"), "accents are not folded");
ok(!namesMatch("", "   "), "two blank names are nobody");
ok(!namesMatch(undefined, "Avery"), "a missing name matches nothing");
ok(!namesMatch(42, "Avery"), "a non-text name matches nothing");

done("names");

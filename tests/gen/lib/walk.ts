// The logic suites' walk over a view model's text: skin.ts's mapStrings, the app's one walk over prose.
import { mapStrings } from "@/lib/skin";

/**
 * Calls `each` on every string in a list or record (any depth) with where it sits (".a[2].b"), leaving out
 * what sits under a key in `skip` (people, fits and other records that aren't text).
 */
export function eachString(o: unknown, each: (s: string, where: string) => void, where = "", skip: readonly string[] = []): void {
  const skipped = (at: string) => skip.length > 0 && [...at.slice(where.length).matchAll(/\.([^.[]+)/g)].some(([, k]) => skip.includes(k!));
  mapStrings(o, (s, at) => {
    if (!skipped(at)) each(s, at);
    return s;
  }, where);
}

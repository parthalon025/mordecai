/** "1 crawler", "3 crawlers"; pass the plural for irregular nouns ("person", "people"). */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "today", "tomorrow", "in 3 days". */
export function dueIn(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** "two", "nine", "16": a count in words up to twelve, then in digits. */
export function countWord(n: number): string {
  return WORDS[n] ?? String(n);
}

/** "a, b and c", or "a, b or c". */
export function listOf(items: readonly string[], conj: "and" | "or" = "and"): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${conj} ${items[items.length - 1]}`;
}

/** The text with its first letter in upper case, to start a sentence. */
export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

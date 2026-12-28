const LETTERS: Record<string, string> = { ي: "ی", ى: "ی", ك: "ک", ة: "ه", ۀ: "ه", آ: "ا", أ: "ا", إ: "ا", ؤ: "و", ı: "i", ø: "o", ł: "l", ß: "ss" };

/** One form for the many ways a name can be typed in Persian and Latin script. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[يىكةۀآأإؤıøłß]/g, (letter) => LETTERS[letter]!)
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u0655]/g, "")
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/[\s\u200c'’‘ʻ\-_.]+/g, "");
}

/** Items whose keys contain the query; those that start with it come first, otherwise the order is kept. */
export function searchItems<T>(items: readonly T[], keys: (item: T) => string[], query: string, limit: number): T[] {
  const wanted = normalize(query);
  if (!wanted) return items.slice(0, limit);
  const exact: T[] = [];
  const starting: T[] = [];
  const containing: T[] = [];
  for (const item of items) {
    const found = keys(item);
    if (found.includes(wanted)) exact.push(item);
    else if (found.some((key) => key.startsWith(wanted))) starting.push(item);
    else if (found.some((key) => key.includes(wanted))) containing.push(item);
  }
  return [...exact, ...starting, ...containing].slice(0, limit);
}

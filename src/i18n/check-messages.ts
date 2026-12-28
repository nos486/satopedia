import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

type Messages = { [key: string]: Messages | string };

function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const flat = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    const fullKey = prefix + key;
    if (typeof value === "string") flat.set(fullKey, value);
    else for (const [k, v] of flatten(value, `${fullKey}.`)) flat.set(k, v);
  }
  return flat;
}

/** Lists every key that is missing or empty in any of the given locales. */
export function findMessageProblems(locales: Record<string, Messages>): string[] {
  const flat = Object.entries(locales).map(([locale, m]) => [locale, flatten(m)] as const);
  const allKeys = new Set(flat.flatMap(([, m]) => [...m.keys()]));

  return flat.flatMap(([locale, m]) =>
    [...allKeys].flatMap((key) => {
      const value = m.get(key);
      if (value === undefined) return [`${locale}: missing "${key}"`];
      if (value.trim() === "") return [`${locale}: empty "${key}"`];
      return [];
    }),
  );
}

export function assertMessagesComplete(dir = path.join(process.cwd(), "messages")): void {
  const locales = Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith(".json"))
      .map((file) => [
        path.basename(file, ".json"),
        JSON.parse(readFileSync(path.join(dir, file), "utf8")) as Messages,
      ]),
  );
  const problems = findMessageProblems(locales);
  if (problems.length > 0) {
    throw new Error(`Incomplete translations:\n  ${problems.join("\n  ")}`);
  }
}

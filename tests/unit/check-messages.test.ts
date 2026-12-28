import { expect, test } from "vitest";
import { assertMessagesComplete, findMessageProblems } from "../../src/i18n/check-messages";

test("reports a key missing from either language", () => {
  expect(findMessageProblems({ fa: { nav: { a: "الف" } }, en: { nav: { a: "A", b: "B" } } })).toEqual([
    'fa: missing "nav.b"',
  ]);
  expect(findMessageProblems({ fa: { nav: { a: "الف", b: "ب" } }, en: { nav: { a: "A" } } })).toEqual([
    'en: missing "nav.b"',
  ]);
});

test("reports empty text", () => {
  expect(findMessageProblems({ fa: { a: " " }, en: { a: "A" } })).toEqual(['fa: empty "a"']);
});

test("reports a key that is text in one language and a group in the other", () => {
  expect(findMessageProblems({ fa: { a: "الف" }, en: { a: { b: "B" } } })).toEqual([
    'fa: missing "a.b"',
    'en: missing "a"',
  ]);
});

test("the site's own messages are complete", () => {
  expect(() => assertMessagesComplete()).not.toThrow();
});

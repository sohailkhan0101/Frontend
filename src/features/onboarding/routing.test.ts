import { expect, it } from "vitest";
import { hasSelectedLanguage } from "./routing";

it.each([
  [null, false], ["", false], ["fr", false], ["ar", true], ["en", true],
] as const)("recognizes the visitor's stored language %s", (value, expected) => {
  expect(hasSelectedLanguage(value)).toBe(expected);
});

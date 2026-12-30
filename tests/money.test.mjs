import test from "node:test";
import assert from "node:assert/strict";
import { toPaise, fromPaise } from "../src/domain/money.ts";
test("Exact decimal conversion", () => {
  for (const [input, paise, output] of [
    ["0.01", "1", "0.01"],
    ["2", "200", "2.00"],
    ["2.5", "250", "2.50"],
    ["99999999.99", "9999999999", "99999999.99"],
  ]) {
    assert.equal(toPaise(input), paise);
    assert.equal(fromPaise(paise), output);
  }
  for (const value of [
    ".3",
    "1.",
    "-1",
    " 2",
    "02",
    "0.00",
    "1e3",
    "1.002",
    "0",
    "100000000",
  ])
    assert.equal(toPaise(value), null);
});

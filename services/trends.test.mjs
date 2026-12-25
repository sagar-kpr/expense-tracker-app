import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

registerHooks({ resolve: (specifier, context, next) => specifier.startsWith("@/") ? { shortCircuit: true, url: pathToFileURL(path.resolve(`${specifier.slice(2)}.ts`)).href } : next(specifier, context) });
const { getCategoryChanges, getPeriodDays, getRunningTotals, pickSlices, upToDay } = await import("./trends.ts");
const start = new Date(2026, 11, 1);
const item = (day, amount, category = "Food", type = "expense") => ({ amount, category, type, createdAt: new Date(2026, 11, day, 23, 30).toISOString() });

test("running totals add up by day and ignore income and other periods", () => {
  assert.deepEqual(getRunningTotals([item(1, 0.1), item(1, 0.2), item(3, 5), item(2, 99, "Bonus", "income"), item(9, 50)], start, 4), [0.3, 0.3, 5.3, 5.3]);
});

test("period length covers calendar months and cycles that start mid-day", () => {
  assert.equal(getPeriodDays(start, new Date(2027, 0, 1)), 31);
  assert.equal(getPeriodDays(new Date(2026, 11, 5, 14), new Date(2026, 11, 7, 9)), 3);
});

test("comparisons stop at the same day and rank the biggest change first", () => {
  const previous = upToDay([item(1, 100), item(2, 700, "Travel"), item(20, 9000, "Bills")], start, 9);
  assert.equal(previous.length, 2);
  assert.deepEqual(getCategoryChanges([item(1, 400), item(2, 700, "Travel")], previous), [{ category: "Food", current: 400, previous: 100, difference: 300 }]);
});

test("subscriptions and loans always get their own slice, in size order", () => {
  const list = (...keys) => keys.map((key) => ({ key }));
  assert.deepEqual(pickSlices(list("Food", "Bills", "Other", "Travel", "Health", "Loans", "Subscriptions"), 5).map(({ key }) => key), ["Food", "Bills", "Other", "Loans", "Subscriptions"]);
  assert.deepEqual(pickSlices(list("A", "B", "C", "D", "E", "F", "G"), 5).map(({ key }) => key), ["A", "B", "C", "D", "E"]);
  assert.equal(pickSlices(list("A", "B", "C", "D", "E", "F"), 5).length, 6);
});

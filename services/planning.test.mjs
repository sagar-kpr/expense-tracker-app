import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

registerHooks({ resolve: (specifier, context, next) => specifier.startsWith("@/") ? { shortCircuit: true, url: pathToFileURL(path.resolve(`${specifier.slice(2)}.ts`)).href } : next(specifier, context) });
const { createBill, forecastSpending, getBudgetStatus, getDaysUntil, getMonthKey, getNextDueDate, markBillPaid, parsePlanning } = await import("./planning.ts");

const bill = { id: "b", name: "Rent", amount: 100, category: "Bills", dueDay: 31 };

test("bills use the last day of short months and roll over the year when paid", () => {
  const february = new Date(2027, 1, 10);
  assert.equal(getNextDueDate(bill, february).getDate(), 28);
  const december = new Date(2026, 11, 25);
  const paid = markBillPaid(bill, december);
  assert.equal(paid.paidThrough, "2026-12");
  assert.equal(getMonthKey(getNextDueDate(paid, december)), "2027-01");
  assert.equal(markBillPaid(paid, december).paidThrough, "2027-01");
});

test("overdue bills stay visible, but a newly added past due day starts next month", () => {
  const now = new Date(2026, 11, 25, 18);
  assert.equal(getDaysUntil(getNextDueDate({ ...bill, dueDay: 20 }, now), now), -5);
  assert.equal(getMonthKey(getNextDueDate(createBill({ ...bill, dueDay: 20 }, now), now)), "2027-01");
  assert.equal(createBill({ ...bill, dueDay: 25 }, now).paidThrough, undefined);
});

test("forecast needs enough days and never projects a finished period", () => {
  const start = new Date(2026, 11, 1);
  const end = new Date(2026, 11, 31);
  assert.equal(forecastSpending(100, start, end, new Date(2026, 11, 2)), null);
  assert.equal(forecastSpending(1000, start, end, new Date(2026, 11, 10, 23)).projected, 3000);
  assert.equal(forecastSpending(1000, start, end, new Date(2027, 0, 5)), null);
});

test("budget states and damaged saved data are handled", () => {
  assert.deepEqual([79, 80, 100, 101].map((spent) => getBudgetStatus(spent, 100).state), ["ok", "near", "near", "over"]);
  assert.deepEqual(parsePlanning("not json"), { budgets: {}, goals: [], bills: [], receivables: [] });
  assert.deepEqual(parsePlanning('{"goals":5}').goals, []);
});

const { getBillReminders } = await import("./planning.ts");

test("bill reminders cover three due dates, skip past times and paid months, and stay within the limit", () => {
  const now = new Date(2026, 11, 25, 12);
  const dates = (item) => getBillReminders([item], now).map((r) => `${getMonthKey(r.date)}-${r.date.getDate()}`);
  assert.deepEqual(dates({ ...bill, dueDay: 26 }), ["2026-12-26", "2027-01-25", "2027-01-26", "2027-02-25", "2027-02-26"]);
  assert.equal(dates({ ...bill, dueDay: 26, paidThrough: "2026-12" })[0], "2027-01-25");
  const many = getBillReminders(Array.from({ length: 30 }, (_, index) => ({ ...bill, id: `b${index}` })), now);
  assert.equal(many.length, 60);
  assert.equal(new Set(many.map((r) => r.id)).size, 60);
});

test("the reminder setting survives saving and is off by default", () => {
  assert.equal(parsePlanning('{"billReminders":true}').billReminders, true);
  assert.equal("billReminders" in parsePlanning("{}"), false);
});

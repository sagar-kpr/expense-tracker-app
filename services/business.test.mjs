import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

registerHooks({ resolve: (specifier, context, next) => specifier.startsWith("@/") ? { shortCircuit: true, url: pathToFileURL(path.resolve(`${specifier.slice(2)}.ts`)).href } : next(specifier, context) });
const { describeReceivable, fromDateKey, getClientTotals, getExpectedIncome, receivePayment, toDateKey } = await import("./business.ts");
const { getPlanReminders, parsePlanning } = await import("./planning.ts");
const paid = (description, amount, type = "income") => ({ description, amount, type, createdAt: "2026-12-05T10:00:00Z" });

test("payments from one client are grouped across bank messages, notes and capitals", () => {
  const clients = getClientTotals([
    paid("Dear Customer, Acct XX123 is credited with Rs 500.00 on 02-Dec-26 from RAVI KAPOOR. UPI:1234-ICICI Bank.", 500),
    paid("ravi kapoor", 250), paid(describeReceivable({ client: "Ravi Kapoor", note: "Logo" }), 250), paid("Studio B", 1000), paid("Rent", 9000, "expense"), paid("", 0),
  ]);
  assert.equal(getClientTotals([paid("ravi kapoor", 1), paid("Ravi Kapoor", 1)])[0].name, "Ravi Kapoor");
  assert.deepEqual(clients.map(({ key, amount, payments, share }) => [key, amount, payments, share]), [["ravi kapoor", 1000, 3, 0.5], ["studio b", 1000, 1, 0.5]]);
});

test("part payments keep the rest, and full or extra payments close the amount", () => {
  const owed = [{ id: "a", client: "X", amount: 100.3, dueDate: "2026-12-30" }, { id: "b", client: "Y", amount: 5, dueDate: "2026-12-30" }];
  assert.equal(receivePayment(owed, "a", 0.3)[0].amount, 100);
  assert.deepEqual(receivePayment(owed, "a", 100.3).map((item) => item.id), ["b"]);
  assert.deepEqual(receivePayment(owed, "a", 200).map((item) => item.id), ["b"]);
});

test("expected income uses recent months until this month is higher", () => {
  assert.equal(getExpectedIncome(0, [90000, 1000, 0, 3000]), 2000);
  assert.equal(getExpectedIncome(5000, [1000, 1000, 1000]), 5000);
  assert.equal(getExpectedIncome(0, []), 0);
});

test("payment reminders follow the due date, respect the setting and survive saving", () => {
  const now = new Date(2026, 11, 25, 12);
  const plan = { budgets: {}, goals: [], bills: [], receivables: [{ id: "r", client: "Studio B", amount: 10, dueDate: "2026-12-28" }], billReminders: true };
  assert.deepEqual(getPlanReminders(plan, now).map((item) => toDateKey(item.date)), ["2026-12-28", "2026-12-31"]);
  assert.deepEqual(getPlanReminders({ ...plan, billReminders: undefined }, now), []);
  assert.equal(parsePlanning(JSON.stringify(plan)).receivables[0].client, "Studio B");
  assert.deepEqual(parsePlanning('{"receivables":3}').receivables, []);
  assert.equal(toDateKey(fromDateKey("2026-03-01")), "2026-03-01");
});

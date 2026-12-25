import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

registerHooks({ resolve: (specifier, context, next) => specifier.startsWith("@/") ? { shortCircuit: true, url: pathToFileURL(path.resolve(`${specifier.slice(2)}.ts`)).href } : next(specifier, context) });
const { applyPayments, cancelBill, findAutoApproval, findRecurring, getCategoryMoves, getChargeAfterCancel, getListedCategory, mayBeCancelled, restartBill, getLastInstalment, getParty, getPartyLabel, getPaymentHistory, getPriceChange, getRecurringSpending, isSameParty, payDueMonth } = await import("./recurring.ts");
const { createBill, emptyPlanning, getBillReminders, getMonthKey, getMonthlyCost, getNextDueDate, getYearlyCost, getUpcoming, isFinished, markBillPaid, parsePlanning } = await import("./planning.ts");

const now = new Date(2026, 11, 26, 12);
const day = (month, date) => new Date(2026, month - 1, date, 10).toISOString();
const paid = (name, amount, month, date) => ({ amount, type: "expense", createdAt: day(month, date), description: `ICICI Bank Acct XX123 debited for Rs ${amount}.00 on 06-Dec-26; ${name} credited. UPI:123456789012.` });
const bill = (extra) => ({ id: "b", name: "Netflix", amount: 649, category: "Bills", dueDay: 5, ...extra });
const find = (payments, planning = {}) => findRecurring(payments, { ...emptyPlanning(), ...planning }, now).map(({ name, kind, amount, dueDay }) => [name, kind, amount, dueDay]);

test("clear words and known names are found from one payment", () => {
  assert.deepEqual(find([
    { amount: 4850, createdAt: day(12, 5), description: "Rs.4,850.00 debited from A/c XX9012 on 05-Dec-26 for BAJAJ FINANCE LTD EMI via NACH. Avl Bal Rs.12,340" },
    { amount: 649, createdAt: day(12, 7), description: "INR 649.00 debited from Axis Bank A/c no. XX4321 on 05-12-26 towards NETFLIX COM e-mandate. Not you?" },
    { amount: 119, createdAt: day(12, 3), description: "Spotify" },
  ]), [["BAJAJ FINANCE LTD", "loan", 4850, 5], ["Netflix COM", "subscription", 649, 7], ["Spotify", "subscription", 119, 3]]);
});

test("other names must repeat monthly for about the same amount", () => {
  assert.deepEqual(find([paid("ASHA PG", 8000, 12, 2), paid("ASHA PG", 8000, 11, 2), paid("ASHA PG", 7800, 10, 3)]), [["Asha PG", "subscription", 8000, 2]]);
  assert.deepEqual(find([paid("ASHA PG", 8000, 12, 2), paid("ASHA PG", 8000, 11, 2)]), []);
  assert.deepEqual(find([10, 14, 16, 18, 22].map((date) => paid("BHUWAN KUMAR", 76, 12, date))), []);
  assert.deepEqual(find([paid("SHARMA STORE", 900, 12, 2), paid("SHARMA STORE", 300, 11, 2), paid("SHARMA STORE", 1500, 10, 3)]), []);
});

test("stopped, refused, listed and incoming payments are not suggested", () => {
  const netflix = { amount: 649, createdAt: day(12, 7), description: "Netflix" };
  assert.deepEqual(find([{ ...netflix, createdAt: day(10, 7) }]), []);
  assert.deepEqual(find([netflix], { notRecurring: ["netflix"] }), []);
  assert.deepEqual(find([netflix], { bills: [bill()] }), []);
  assert.deepEqual(find([{ ...netflix, type: "income" }]), []);
});

test("names match only as whole words", () => {
  assert.equal(isSameParty("Netflix", "NETFLIX COM"), true);
  assert.equal(isSameParty("Asha", "Ashapura Store"), false);
  assert.equal(isSameParty("", ""), false);
  assert.equal(getParty("ICICI Bank Acct XX123 debited for Rs 240.00 on 06-Dec-26; SOME VE..."), "");
});

test("a matching payment marks the month as paid once", () => {
  const due = bill({ dueDay: 24 });
  const payments = [{ amount: 649, createdAt: day(12, 24), description: "NETFLIX COM" }];
  const once = applyPayments([due], payments, now);
  assert.equal(once[0].paidThrough, "2026-12");
  assert.equal(applyPayments(once, payments, now), once);
  assert.equal(applyPayments([due], [{ ...payments[0], amount: 5000 }], now)[0].paidThrough, undefined);
  assert.equal(applyPayments([due], [{ ...payments[0], createdAt: day(11, 24) }], now)[0].paidThrough, undefined);
  assert.equal(payDueMonth(once[0], "2026-12", now), once[0]);
  assert.equal(payDueMonth(due, "2026-12", now).paidThrough, "2026-12");
});

test("yearly plans come once a year and count as a twelfth each month", () => {
  const prime = createBill({ id: "p", name: "Prime", amount: 1200, category: "Bills", dueDay: 10, dueMonth: 3, kind: "subscription" }, now);
  assert.equal(getMonthKey(getNextDueDate(prime, now)), "2027-03");
  assert.equal(getMonthKey(getNextDueDate(markBillPaid(prime, now), now)), "2028-03");
  assert.equal(getMonthlyCost([prime, bill()]), 749);
});

test("loans count instalments and stop when finished", () => {
  const loan = bill({ kind: "loan", name: "Bike", dueDay: 28, instalments: 12, instalmentsPaid: 11 });
  assert.equal(getBillReminders([loan], now).length, 2);
  const done = markBillPaid(loan, now);
  assert.equal(done.instalmentsPaid, 12);
  assert.equal(isFinished(done), true);
  assert.deepEqual([getUpcoming([done], now).length, getMonthlyCost([done]), getBillReminders([done], now).length], [0, 0, 0]);
});

test("new fields survive saving, along with hidden budgets and goals", () => {
  const planning = { ...emptyPlanning(), budgets: { Food: 5000 }, goals: [{ id: "g", name: "Trip", target: 10, saved: 1 }], bills: [bill({ kind: "loan", instalments: 3 })], notRecurring: ["asha"] };
  assert.deepEqual(parsePlanning(JSON.stringify(planning)), planning);
});

test("spending is split between subscriptions and loans", () => {
  const bills = [bill({ kind: "subscription" }), bill({ id: "l", name: "Bajaj Finance", kind: "loan" }), bill({ id: "r", name: "House rent" })];
  const payments = [{ amount: 649, createdAt: day(12, 5), description: "Netflix com" }, { amount: 4850.5, createdAt: day(12, 5), description: "Bajaj Finance" }, { amount: 9000, createdAt: day(12, 1), description: "House rent" }, { amount: 50, createdAt: day(12, 1), description: "Netflix com", type: "income" }];
  assert.deepEqual(getRecurringSpending(payments, bills), { subscription: 649, loan: 4850.5 });
  assert.deepEqual(getRecurringSpending(payments, []), { subscription: 0, loan: 0 });
});

test("names are tidied and yearly cost has no rounding error", () => {
  assert.deepEqual(["BAJAJ FINANCE LTD", "Netflix COM", "ACME PVT LTD", "Asha PG", "Com"].map(getPartyLabel), ["Bajaj Finance", "Netflix", "Acme", "Asha PG", "Com"]);
  assert.equal(isSameParty(getPartyLabel("BAJAJ FINANCE LTD"), "BAJAJ FINANCE LTD"), true);
  assert.equal(getYearlyCost([bill({ amount: 99 }), bill({ amount: 1499, dueMonth: 3 })]), 2687);
});

test("history, price change and last instalment", () => {
  const pay = (amount, month, description = "NETFLIX COM", type = "expense") => ({ amount, description, type, createdAt: day(month, 5) });
  const history = getPaymentHistory(bill(), [pay(499, 10), pay(649, 12), pay(499, 11), pay(80, 12, "Netfix cafe"), pay(649, 12, "Netflix", "income")]);
  assert.deepEqual(history.map((item) => item.amount), [649, 499, 499]);
  assert.deepEqual(getPriceChange(history), { before: 499, now: 649 });
  assert.equal(getPriceChange(history.slice(1)), null);
  assert.equal(getPriceChange(history.slice(0, 1)), null);
  const last = getLastInstalment(bill({ kind: "loan", dueDay: 31, instalments: 12, instalmentsPaid: 9 }), now);
  assert.deepEqual([last.getFullYear(), last.getMonth() + 1, last.getDate()], [2027, 2, 28]);
  assert.equal(getLastInstalment(bill(), now), null);
});

test("only the expected payment is approved without asking", () => {
  const netflix = bill({ kind: "subscription", dueDay: 24, party: "NETFLIX COM" });
  const sms = (extra) => ({ id: "s", type: "expense", amount: 649, createdAt: day(12, 25), description: "INR 649.00 debited from Axis Bank A/c no. XX4321 on 25-12-26 towards NETFLIX COM e-mandate. Not you?", ...extra });
  const match = findAutoApproval([netflix], [sms()], now);
  assert.deepEqual([match.bill.id, match.dueMonth, match.payment.id], ["b", "2026-12", "s"]);
  for (const [bills, item] of [
    [[netflix], sms({ amount: 799 })],
    [[netflix], sms({ createdAt: day(12, 10) })],
    [[netflix], sms({ type: "income" })],
    [[netflix], sms({ description: "Netfix cafe" })],
    [[{ ...netflix, kind: undefined }], sms()],
    [[markBillPaid(netflix, now)], sms()],
    [[cancelBill(netflix, now)], sms()],
  ]) assert.equal(findAutoApproval(bills, [item], now), null);
});

test("cancelled items leave the list, are not suggested again, and later charges are noticed", () => {
  const cancelled = cancelBill(bill({ kind: "subscription", dueDay: 10 }), now);
  const before = { amount: 649, createdAt: day(12, 7), description: "Netflix", type: "expense" };
  const after = { ...before, createdAt: new Date(2027, 0, 7).toISOString() };
  assert.deepEqual([getUpcoming([cancelled], now).length, getMonthlyCost([cancelled]), getBillReminders([cancelled], now).length], [0, 0, 0]);
  assert.deepEqual(find([before], { bills: [cancelled] }), []);
  assert.equal(getChargeAfterCancel(cancelled, [before]), null);
  assert.equal(getChargeAfterCancel(cancelled, [before, after]), after);
  const restarted = restartBill(cancelled, now);
  assert.equal("cancelledAt" in restarted, false);
  assert.equal(getMonthKey(getNextDueDate(restarted, now)), "2027-01");
});

test("a week late asks once for each due month", () => {
  const late = bill({ kind: "subscription", dueDay: 19 });
  assert.equal(mayBeCancelled(late, now), true);
  assert.equal(mayBeCancelled({ ...late, dueDay: 20 }, now), false);
  assert.equal(mayBeCancelled({ ...late, stillActive: "2026-12" }, now), false);
  assert.equal(mayBeCancelled({ ...late, kind: "loan" }, now), false);
  assert.equal(parsePlanning('{"autoApprove":true}').autoApprove, true);
  assert.equal("autoApprove" in parsePlanning("{}"), false);
});

test("listed payments get their own category, but a chosen one is kept", () => {
  const bills = [bill({ kind: "subscription" }), bill({ id: "l", name: "Bajaj Finance", kind: "loan" }), bill({ id: "r", name: "House rent" })];
  const item = (id, description, category, type = "expense") => ({ id, description, category, type, amount: 1, createdAt: day(12, 5) });
  assert.equal(getListedCategory(item("a", "Netflix com", "Other"), bills), "Subscriptions");
  assert.equal(getListedCategory(item("a", "Bajaj Finance", "Bills"), bills), "Loans");
  for (const other of [item("a", "Netflix", "Shopping"), item("a", "House rent", "Bills"), item("a", "Zomato", "Other"), item("a", "Netflix", "Other", "income")]) assert.equal(getListedCategory(other, bills), null);
  const saved = [item("1", "Netflix", "Other"), item("2", "Netflix", "Subscriptions"), item("3", "Netflix", "Food"), item("4", "Bajaj Finance", undefined)];
  const moves = (planning) => getCategoryMoves({ ...emptyPlanning(), bills, ...planning }, saved).map(({ category, ids }) => [category, ids]);
  assert.deepEqual(moves(), [["Subscriptions", ["1"]], ["Loans", ["4"]]]);
  assert.deepEqual(moves({ keptCategories: ["b"] }), [["Loans", ["4"]]]);
});

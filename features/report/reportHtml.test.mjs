import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

registerHooks({ resolve: (specifier, context, next) => specifier.startsWith("@/") ? { shortCircuit: true, url: pathToFileURL(path.resolve(`${specifier.slice(2)}.ts`)).href } : next(specifier, context) });
const { buildReportHtml } = await import("./reportHtml.ts");
const data = {
  isSalary: true, current: false, name: "Asha <b>", period: "1 Nov – 30 Nov", generated: new Date(2026, 11, 1), available: 71234, spent: 900, income: 1234, remaining: 70334, carryForward: 5000, baseSalary: 65000, extraFunds: 1234,
  categories: [{ name: "Food", amount: 900, share: 1, color: "#159665" }], clients: [{ name: "Hidden client", amount: 1234, share: 1 }], changes: [], daily: [900, 0], startDate: new Date(2026, 10, 1),
  transactions: [{ date: new Date(2026, 10, 1), title: "<script>alert(1)</script>", category: "Food", amount: 900, income: false }, { date: new Date(2026, 10, 2), title: "Secret bonus", category: "Bonus", amount: 1234, income: true }],
};

test("the full report includes balances and escapes user text", () => {
  const html = buildReportHtml(data, { showIncome: true, showTransactions: true });
  for (const text of ["71,234", "65,000", "Secret bonus", "Asha &lt;b&gt;"]) assert.ok(html.includes(text), text);
  assert.ok(!html.includes("<script>"));
});

test("business reports talk about profit", () => {
  const html = buildReportHtml({ ...data, isSalary: false, available: 2000, remaining: 1100 }, { showIncome: true, showTransactions: false });
  assert.ok(html.includes("Profit was 55% of income."));
  assert.ok(html.includes("Income by client"));
  assert.ok(!html.includes("available money"));
});

test("hiding the salary removes every income figure", () => {
  const html = buildReportHtml(data, { showIncome: false, showTransactions: true });
  for (const text of ["71,234", "70,334", "65,000", "5,000", "1,234", "Secret bonus", "Hidden client", "available money"]) assert.ok(!html.includes(text), text);
  assert.ok(html.includes("₹900"));
  assert.ok(!buildReportHtml(data, { showIncome: false, showTransactions: false }).includes("alert(1)"));
});

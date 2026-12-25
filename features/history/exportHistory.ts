import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { getTransactionTotals } from "@/services/financialMetrics";
import { getTransactionTitle } from "@/services/transactionTitle";
import { sharePdf } from "@/services/shareDocument";
import { toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

export const exportHistory = async (items: ExpenseRecord[], label: string) => {
  const totals = getTransactionTotals(items);
  const rows = items
    .map((item) => {
      const date = toDate(item.createdAt)?.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) || "Unknown date";
      const amount = `${item.type === "income" ? "+" : "-"}${formatMoney(Number(item.amount || 0))}`;

      return `<tr><td>${escapeHtml(date)}</td><td>${escapeHtml(getTransactionTitle(item.description, item.category))}</td><td>${escapeHtml(item.category || "Other")}</td><td class="amount">${escapeHtml(amount)}</td></tr>`;
    })
    .join("");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><style>
    @page { margin: 28px; }
    body { color: #10201b; font-family: Arial, sans-serif; }
    h1 { font-size: 26px; margin: 0 0 4px; }
    p { color: #5f6e68; margin: 0 0 22px; }
    .summary { background: #ddf1ea; border-radius: 12px; display: flex; gap: 40px; margin-bottom: 22px; padding: 16px; }
    .summary strong { display: block; font-size: 20px; margin-top: 4px; }
    table { border-collapse: collapse; width: 100%; }
    th { background: #0a2e26; color: white; font-size: 12px; padding: 10px; text-align: left; }
    td { border-bottom: 1px solid #e1e7e2; font-size: 12px; padding: 10px; }
    .amount { text-align: right; white-space: nowrap; }
  </style></head><body>
    <h1>Transaction history</h1><p>${escapeHtml(label)} · ${items.length} transactions</p>
    <div class="summary"><div>Spent<strong>${escapeHtml(formatMoney(totals.expense))}</strong></div><div>Received<strong>${escapeHtml(formatMoney(totals.income))}</strong></div></div>
    <table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amount">Amount</th></tr></thead><tbody>${rows}</tbody></table>
  </body></html>`;

  await sharePdf(html, "Export transaction history");
};

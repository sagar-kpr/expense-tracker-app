import type { CategoryChange } from "@/services/trends";
import { formatMoney } from "@/utils/money";

export type ReportCategory = { name: string; amount: number; share: number; color: string };
export type ReportTransaction = { date: Date | null; title: string; category: string; amount: number; income: boolean };
export type ReportData = {
  isSalary: boolean;
  /** The period is still running. */
  current: boolean;
  name: string;
  period: string;
  generated: Date;
  available: number;
  spent: number;
  income: number;
  remaining: number;
  carryForward: number;
  baseSalary: number;
  extraFunds: number;
  categories: ReportCategory[];
  /** Business accounts only. */
  clients: { name: string; amount: number; share: number }[];
  changes: CategoryChange[];
  /** Spending on each day of the period. */
  daily: number[];
  startDate: Date;
  transactions: ReportTransaction[];
};
export type ReportOptions = { showIncome: boolean; showTransactions: boolean };

const escapeHtml = (value: unknown) =>
  String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
const money = (value: number) => escapeHtml(formatMoney(value));
const percent = (value: number) => `${Math.round(value * 100)}%`;
const day = (date: Date) => date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const donut = (categories: ReportCategory[], total: string) => {
  const r = 62;
  const length = 2 * Math.PI * r;
  let start = 0;
  const arcs = categories.map(({ share, color }) => {
    const arc = `<circle cx="80" cy="80" r="${r}" fill="none" stroke="${color}" stroke-width="22" stroke-dasharray="${Math.max(share * length - 2, 0.5).toFixed(2)} ${length.toFixed(2)}" stroke-dashoffset="${(-start * length).toFixed(2)}" transform="rotate(-90 80 80)"/>`;
    start += share;
    return arc;
  });

  return `<svg width="190" height="190" viewBox="0 0 160 160"><circle cx="80" cy="80" r="${r}" fill="none" stroke="#e8edea" stroke-width="22"/>${arcs.join("")}<text x="80" y="76" text-anchor="middle" font-size="10" fill="#5f6e68">Spent</text><text x="80" y="93" text-anchor="middle" font-size="${total.length > 9 ? 12 : 15}" font-weight="800" fill="#10201b">${total}</text></svg>`;
};

const dailyChart = (daily: number[], startDate: Date) => {
  const width = 640;
  const height = 120;
  const max = Math.max(...daily, 1);
  const slot = width / daily.length;
  const top = daily.indexOf(Math.max(...daily));
  const bars = daily.map((value, index) => {
    const bar = Math.max((value / max) * (height - 8), value > 0 ? 3 : 1.5);
    return `<rect x="${(index * slot + slot * 0.14).toFixed(1)}" y="${(height - bar).toFixed(1)}" width="${(slot * 0.72).toFixed(1)}" height="${bar.toFixed(1)}" rx="3" fill="${index === top && value > 0 ? "#0f7d63" : "#b9d9ce"}"/>`;
  });
  const label = (index: number, anchor: string, x: number) => {
    const date = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + index);
    return `<text x="${x}" y="${height + 16}" text-anchor="${anchor}" font-size="11" fill="#5f6e68">${escapeHtml(day(date))}</text>`;
  };

  return `<svg width="100%" viewBox="0 0 ${width} ${height + 20}">${bars.join("")}${label(0, "start", 2)}${label(Math.floor((daily.length - 1) / 2), "middle", width / 2)}${label(daily.length - 1, "end", width - 2)}</svg>`;
};

/** Facts worth reading first. Amounts that reveal income are left out when it is hidden. */
export const getHighlights = (data: ReportData, { showIncome }: ReportOptions) => {
  const highlights: string[] = [];
  const biggest = data.transactions.filter((item) => !item.income).sort((left, right) => right.amount - left.amount)[0];
  // "Other" says nothing useful about where spending changed.
  const change = data.changes.find((item) => item.category !== "Other");
  const [top] = data.categories;

  if (top) highlights.push(top.name === "Other" ? `${percent(top.share)} of spending has no category yet.` : `${top.name} was the largest category, at ${percent(top.share)} of spending.`);
  if (biggest) highlights.push(`The largest payment was ${formatMoney(biggest.amount)}${biggest.date ? ` on ${day(biggest.date)}` : ""} (${biggest.category}).`);
  if (change) highlights.push(`${change.category} ${change.difference > 0 ? "rose" : "fell"} by ${formatMoney(Math.abs(change.difference))} compared with ${data.current ? "this point last" : "the previous"} ${data.isSalary ? "cycle" : "month"}.`);
  if (showIncome && !data.isSalary && data.available > 0) highlights.push(data.remaining >= 0 ? `Profit was ${percent(data.remaining / data.available)} of income.` : `Expenses were ${formatMoney(-data.remaining)} more than income.`);
  if (showIncome && data.isSalary && data.available > 0) highlights.push(data.remaining >= 0 ? `${percent(data.remaining / data.available)} of the available money ${data.current ? "is still left" : "was left at the end"}.` : `Spending went ${formatMoney(-data.remaining)} over the available money.`);

  return highlights;
};

export const buildReportHtml = (data: ReportData, options: ReportOptions) => {
  const { showIncome, showTransactions } = options;
  const activeDays = data.daily.filter((value) => value > 0).length;
  const payments = data.transactions.filter((item) => !item.income).length;
  const cards: [string, string][] = showIncome
    ? [
        [data.isSalary ? "Available" : "Income", money(data.available)],
        ["Spent", money(data.spent)],
        [data.remaining >= 0 ? (data.isSalary ? "Left over" : "Profit") : data.isSalary ? "Overspent" : "Loss", money(Math.abs(data.remaining))],
      ]
    : [
        ["Spent", money(data.spent)],
        ["Payments", String(payments)],
        ["Average a day", money(data.spent / Math.max(data.daily.length, 1))],
      ];
  const breakdown: [string, number][] = showIncome && data.isSalary ? [["Salary", data.baseSalary], ["Carried over", data.carryForward], ["Extra funds", data.extraFunds]] : [];
  const transactions = data.transactions.filter((item) => showIncome || !item.income);

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${escapeHtml(`Expense report ${data.period}`)}</title><style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { color: #10201b; font-family: -apple-system, "Segoe UI", Roboto, "Noto Sans", Arial, sans-serif; font-size: 13px; line-height: 1.5; margin: 0 auto; max-width: 760px; }
h1 { font-size: 30px; letter-spacing: -1px; line-height: 1.15; margin: 26px 0 4px; }
h2 { font-size: 17px; letter-spacing: -.3px; margin: 0 0 14px; }
.hero { background: #0a2e26; border-radius: 22px; color: #fff; padding: 26px 28px; }
.brand { align-items: center; display: flex; font-weight: 800; justify-content: space-between; }
.brand span:last-child { color: #a9c9be; font-size: 11px; font-weight: 600; }
.mark { align-items: center; display: flex; gap: 9px; }
.sub { color: #bcd6cd; font-size: 14px; }
.cards { display: flex; gap: 10px; margin-top: 24px; }
.card { background: rgba(255,255,255,.09); border-radius: 14px; flex: 1; padding: 13px 15px; }
.card small { color: #bcd6cd; display: block; font-size: 12px; }
.card b { display: block; font-size: 20px; font-variant-numeric: tabular-nums; letter-spacing: -.4px; margin-top: 2px; }
.card:nth-child(2) b { color: #c9f26b; }
section { break-inside: avoid; margin-top: 30px; }
.line { display: flex; gap: 26px; }
.line div { border-left: 3px solid #0f7d63; padding-left: 12px; }
.line small { color: #5f6e68; display: block; }
.line b { font-size: 16px; font-variant-numeric: tabular-nums; }
.split { align-items: center; display: flex; gap: 30px; }
.split table { flex: 1; }
ul { margin: 0; padding-left: 18px; }
li { margin-bottom: 6px; }
table { border-collapse: collapse; width: 100%; }
td, th { border-bottom: 1px solid #e1e7e2; padding: 9px 6px; text-align: left; vertical-align: top; }
th { color: #5f6e68; font-size: 12px; font-weight: 600; }
tr { break-inside: avoid; }
thead { display: table-header-group; }
.num { font-variant-numeric: tabular-nums; font-weight: 700; text-align: right; white-space: nowrap; }
.in { color: #0f7d63; }
.dot { border-radius: 4px; display: inline-block; height: 10px; margin-right: 9px; width: 10px; }
.muted { color: #5f6e68; }
.wrap { overflow-wrap: anywhere; }
.long { break-inside: auto; }
footer { border-top: 1px solid #e1e7e2; color: #5f6e68; font-size: 11px; margin-top: 34px; padding-top: 12px; }
</style></head><body>
<div class="hero">
  <div class="brand"><span class="mark"><svg width="26" height="26" viewBox="88 102 226 226" fill="none" stroke-linecap="round" stroke-width="32"><path d="M218 126 H146 Q112 126 112 160 V239 Q112 273 146 273 H220 M112 196 H176" stroke="#fff"/><circle cx="204" cy="196" r="23" fill="#0a2e26" stroke="none"/><path d="M289 297 V214 Q289 196 271 196 H204" stroke="#3ee0b0"/></svg>Expense Tracker</span><span>Created ${escapeHtml(data.generated.toLocaleDateString("en-IN", { dateStyle: "medium" }))}</span></div>
  <h1>${data.isSalary ? "Salary cycle report" : "Monthly business report"}</h1>
  <div class="sub">${escapeHtml(data.period)}${data.name ? ` · ${escapeHtml(data.name)}` : ""}</div>
  <div class="cards">${cards.map(([label, value]) => `<div class="card"><small>${label}</small><b>${value}</b></div>`).join("")}</div>
</div>
${breakdown.length ? `<section><h2>Where the money came from</h2><div class="line">${breakdown.map(([label, value]) => `<div><small>${label}</small><b>${money(value)}</b></div>`).join("")}</div></section>` : ""}
${data.spent > 0 ? `<section><h2>Highlights</h2><ul>${getHighlights(data, options).map((text) => `<li>${escapeHtml(text)}</li>`).join("")}</ul></section>
<section><h2>Spending by category</h2><div class="split">${donut(data.categories, money(data.spent))}<table>${data.categories.map((item) => `<tr><td><i class="dot" style="background:${item.color}"></i>${escapeHtml(item.name)}</td><td class="num muted">${percent(item.share)}</td><td class="num">${money(item.amount)}</td></tr>`).join("")}</table></div></section>
<section><h2>Spending by day</h2>${dailyChart(data.daily, data.startDate)}<div class="muted">Money was spent on ${activeDays} of ${data.daily.length} days.</div></section>` : `<section><p class="muted">Nothing was spent in this period.</p></section>`}
${showIncome && data.clients.length ? `<section><h2>Income by client</h2><table>${data.clients.map((item) => `<tr><td class="wrap">${escapeHtml(item.name)}</td><td class="num muted">${percent(item.share)}</td><td class="num">${money(item.amount)}</td></tr>`).join("")}</table></section>` : ""}
${showTransactions && transactions.length ? `<section class="long"><h2>Transactions (${transactions.length})</h2><table><thead><tr><th>Date</th><th>Details</th><th>Category</th><th class="num">Amount</th></tr></thead><tbody>${transactions.map((item) => `<tr><td style="white-space:nowrap">${item.date ? escapeHtml(day(item.date)) : "Unknown"}</td><td class="wrap">${escapeHtml(item.title)}</td><td>${escapeHtml(item.category)}</td><td class="num ${item.income ? "in" : ""}">${item.income ? "+" : ""}${money(item.amount)}</td></tr>`).join("")}</tbody></table></section>` : ""}
<footer>Made with Expense Tracker from transactions recorded in the app. This is not a bank statement.</footer>
</body></html>`;
};

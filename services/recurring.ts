import { type Bill, createBill, getDaysUntil, getMonthKey, getNextDueDate, isActive, markBillPaid, type Planning } from "@/services/planning";
import { addMoney } from "@/services/salaryMath";
import { getMerchant } from "@/services/transactionTitle";
import { toDate } from "@/utils/dates";

type Payment = { amount?: number; description?: string; type?: string; createdAt?: unknown };
export type RecurringSuggestion = { key: string; name: string; amount: number; dueDay: number; kind: "subscription" | "loan"; lastPaid: Date };

const DAY_MS = 86_400_000;
const getDate = (payment: Payment) => toDate(payment.createdAt as Parameters<typeof toDate>[0]);
const BANK_MESSAGE = /\b(?:debited|credited|a\/?c|acct|upi)\b/i;
const LOAN_TEXT = /\b(?:emi|nach|ecs|loan (?:a\/?c|account|repayment|instal?lment))\b/i;
const LOAN_NAME = /\b(?:finance|finserv|fincorp|loans?|lending|housing)\b/i;
const SUBSCRIPTION_TEXT = /\b(?:auto-?\s?pay|e-?mandate|mandate|subscription|standing instruction)\b/i;
const SUBSCRIPTION_NAME = /\b(?:netflix|spotify|hotstar|jiohotstar|youtube|apple media|icloud|google (?:play|one)|prime video|amazon prime|zee5|sonyliv|chatgpt|openai|claude|anthropic|adobe|canva|microsoft|audible|linkedin)\b/i;
/** "debited for BAJAJ FINANCE LTD EMI via NACH" */
const INSTALMENT_PARTY = /\b(?:for|towards|by)\s+([a-z][^,.;:]{2,50}?)\s+(?:emi|loan emi)\b/i;

/** Who a payment went to, without the banking words around the name. */
export const getParty = (description?: string) => {
  const text = description?.trim() || "";
  const name = text.match(INSTALMENT_PARTY)?.[1] || getMerchant(text) || (BANK_MESSAGE.test(text) || text.length > 40 ? "" : text);

  return name
    .replace(/\b(?:e-?mandate|auto-?\s?pay|upi|emi|subscription)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
};

/** "BAJAJ FINANCE LTD" becomes "Bajaj Finance". */
export const getPartyLabel = (party: string) =>
  party
    .replace(/(?:\s+(?:ltd|limited|pvt|private|com|inc|llp))+\.?$/i, "")
    .split(" ")
    .map((word) => (word.length > 3 && word === word.toUpperCase() ? word[0] + word.slice(1).toLowerCase() : word))
    .join(" ");

const toKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** True for the same name, or when one is the start of the other: "Netflix" and "Netflix Com". */
export const isSameParty = (left: string, right: string) => {
  const [short, long] = [toKey(left), toKey(right)].sort((a, b) => a.length - b.length);

  return short === long ? short.length > 0 : short.length >= 4 && long.startsWith(`${short} `);
};

const readPayments = (payments: Payment[]) =>
  payments.flatMap((payment) => {
    const date = getDate(payment);
    const name = payment.type === "income" ? "" : getParty(payment.description);
    const amount = Number(payment.amount || 0);

    return date && name && amount > 0 ? [{ amount, date, name, text: payment.description || "" }] : [];
  });

/**
 * Payments that look like subscriptions or loans. A clear word or a known name
 * is enough. Anything else must repeat about once a month, for nearly the same amount.
 */
export const findRecurring = (payments: Payment[], planning: Planning, now = new Date()): RecurringSuggestion[] => {
  const groups = new Map<string, ReturnType<typeof readPayments>>();

  for (const payment of readPayments(payments)) {
    const key = toKey(payment.name);
    if (key) groups.set(key, [...(groups.get(key) || []), payment]);
  }

  return [...groups]
    .flatMap(([key, group]) => {
      const sorted = group.sort((left, right) => right.date.getTime() - left.date.getTime());
      const [last] = sorted;

      // Stopped long ago, already on the list, or refused before.
      if (now.getTime() - last.date.getTime() > 45 * DAY_MS) return [];
      if (planning.notRecurring?.includes(key) || planning.bills.some((bill) => isSameParty(bill.party || bill.name, last.name))) return [];

      const isLoan = LOAN_TEXT.test(last.text) || LOAN_NAME.test(last.name);
      const isSubscription = SUBSCRIPTION_TEXT.test(last.text) || SUBSCRIPTION_NAME.test(last.name);
      const gaps = sorted.slice(1).map((payment, index) => (sorted[index].date.getTime() - payment.date.getTime()) / DAY_MS);
      const recent = sorted.slice(0, 3);
      const repeats =
        recent.length === 3 &&
        gaps.every((gap) => gap >= 24) &&
        gaps.slice(0, 2).every((gap) => gap <= 37) &&
        recent.every((payment) => Math.abs(payment.amount - last.amount) <= last.amount * 0.1);

      if (!isLoan && !isSubscription && !repeats) return [];

      return [{ key, name: last.name, amount: last.amount, dueDay: last.date.getDate(), kind: isLoan ? ("loan" as const) : ("subscription" as const), lastPaid: last.date }];
    })
    .sort((left, right) => right.amount - left.amount);
};

/** Marks a due payment as paid when a matching expense exists. Returns the same list when nothing changed. */
export const applyPayments = (bills: Bill[], payments: Payment[], now = new Date()): Bill[] => {
  if (bills.length === 0) return bills;

  const recent = readPayments(payments).filter((payment) => now.getTime() - payment.date.getTime() < 40 * DAY_MS);
  let changed = false;

  const next = bills.map((bill) => {
    if (!isActive(bill)) return bill;
    const due = getNextDueDate(bill, now);
    const paid = recent.some((payment) => {
      const daysEarly = getDaysUntil(due, payment.date);

      return daysEarly <= 7 && daysEarly >= -20 && payment.amount >= bill.amount * 0.5 && payment.amount <= bill.amount * 1.5 && isSameParty(bill.party || bill.name, payment.name);
    });

    if (!paid) return bill;
    changed = true;
    return markBillPaid(bill, now);
  });

  return changed ? next : bills;
};

/** Marks one due month as paid. Does nothing if that month was already marked. */
export const payDueMonth = (bill: Bill, dueMonth: string, now = new Date()): Bill =>
  getMonthKey(getNextDueDate(bill, now)) === dueMonth ? markBillPaid(bill, now) : bill;

/** Money that went to listed subscriptions and loans. */
export const getRecurringSpending = (payments: Payment[], bills: Bill[]) => {
  const totals = { subscription: 0, loan: 0 };
  if (!bills.some((bill) => bill.kind)) return totals;

  for (const payment of readPayments(payments)) {
    const kind = bills.find((bill) => bill.kind && isSameParty(bill.party || bill.name, payment.name))?.kind;
    if (kind) totals[kind] = addMoney(totals[kind], payment.amount);
  }

  return totals;
};

/** Every saved payment of one subscription, loan or bill, newest first. */
export const getPaymentHistory = <T extends Payment>(bill: Bill, payments: T[]): T[] =>
  payments
    .filter((payment) => payment.type !== "income" && isSameParty(bill.party || bill.name, getParty(payment.description)))
    .sort((left, right) => (getDate(right)?.getTime() || 0) - (getDate(left)?.getTime() || 0));

/** The latest change of price, or null when the last two payments were equal. Takes the newest payment first. */
export const getPriceChange = (history: Payment[]) => {
  const [now, before] = history.map((payment) => Number(payment.amount || 0));

  return before > 0 && now > 0 && now !== before ? { before, now } : null;
};

/** Due date of the last instalment, when the number of instalments is known. */
export const getLastInstalment = (bill: Bill, now = new Date()) => {
  if (!bill.instalments || !isActive(bill)) return null;
  const due = getNextDueDate(bill, now);
  const month = new Date(due.getFullYear(), due.getMonth() + bill.instalments - (bill.instalmentsPaid || 0) - 1, 1);
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();

  return new Date(month.getFullYear(), month.getMonth(), Math.min(bill.dueDay, lastDay));
};

const LATE_DAYS = 7;

/** A listed payment that is a week late may have been cancelled. */
export const mayBeCancelled = (bill: Bill, now = new Date()) => {
  if (bill.kind !== "subscription" || !isActive(bill)) return false;
  const due = getNextDueDate(bill, now);

  return getDaysUntil(due, now) <= -LATE_DAYS && bill.stillActive !== getMonthKey(due);
};

export const cancelBill = (bill: Bill, now = new Date()): Bill => ({ ...bill, cancelledAt: now.toISOString() });

/** Active again. A due day that has passed this month starts next month. */
export const restartBill = ({ cancelledAt: _cancelledAt, stillActive: _stillActive, ...bill }: Bill, now = new Date()): Bill => createBill(bill, now);

/** The newest payment made after the user cancelled, or null. */
export const getChargeAfterCancel = <T extends Payment>(bill: Bill, payments: T[]): T | null => {
  if (!bill.cancelledAt) return null;
  const cancelledAt = new Date(bill.cancelledAt).getTime();

  return getPaymentHistory(bill, payments).find((payment) => (getDate(payment)?.getTime() || 0) > cancelledAt) || null;
};

/**
 * The first waiting payment that is safe to approve without asking: it has the name and
 * the exact amount of an active subscription or loan, within a week of an unpaid due date.
 */
export const findAutoApproval = <T extends Payment>(bills: Bill[], waiting: T[], now = new Date()) => {
  for (const payment of waiting) {
    const date = getDate(payment);
    const name = getParty(payment.description);
    if (payment.type !== "expense" || !date || !name) continue;

    for (const bill of bills) {
      if (!bill.kind || !isActive(bill) || Number(payment.amount) !== bill.amount || !isSameParty(bill.party || bill.name, name)) continue;
      const due = getNextDueDate(bill, now);
      if (Math.abs(getDaysUntil(due, date)) <= LATE_DAYS) return { bill, dueMonth: getMonthKey(due), payment };
    }
  }

  return null;
};

/** Subscriptions and loans have their own categories. */
export const getBillCategory = (bill: Bill) => (bill.kind === "subscription" ? "Subscriptions" : bill.kind === "loan" ? "Loans" : bill.category);

/** Too general to be the user's own choice. Any other category is left alone. */
const isGeneralCategory = (category?: string) => !category || category === "Other" || category === "Bills";

/** The category of a payment to a listed subscription or loan, or null. */
export const getListedCategory = ({ category, description, type }: Payment & { category?: string }, bills: Bill[]) => {
  if (type === "income" || !isGeneralCategory(category)) return null;
  const name = getParty(description);
  const bill = name ? bills.find((item) => item.kind && isSameParty(item.party || item.name, name)) : undefined;

  return bill ? getBillCategory(bill) : null;
};

/** Saved payments of listed subscriptions and loans that still have a general category. */
export const getCategoryMoves = <T extends Payment & { id: string; category?: string }>(planning: Planning, payments: T[]) =>
  planning.bills.flatMap((bill) => {
    if (!bill.kind || planning.keptCategories?.includes(bill.id)) return [];
    const category = getBillCategory(bill);
    const ids = getPaymentHistory(bill, payments).filter((payment) => isGeneralCategory(payment.category)).map((payment) => payment.id);

    return ids.length > 0 ? [{ bill, category, ids }] : [];
  });

import { fromDateKey, type Receivable } from "@/services/business";

export type Goal = { id: string; name: string; target: number; saved: number };
export type Bill = {
  id: string;
  name: string;
  amount: number;
  category: string;
  dueDay: number;
  /** Latest month already paid, as YYYY-MM. */
  paidThrough?: string;
  /** Missing on ordinary bills. */
  kind?: "subscription" | "loan";
  /** Month (1 to 12) of a yearly payment. Missing when it is monthly. */
  dueMonth?: number;
  /** Loans only: number of instalments in total, and how many are paid. */
  instalments?: number;
  instalmentsPaid?: number;
  /** Name used in bank messages, to recognise its payments. */
  party?: string;
  /** When the user cancelled it, as an ISO time. Kept, so a later charge can be noticed. */
  cancelledAt?: string;
  /** Due month (YYYY-MM) the user confirmed as "still active" while late. */
  stillActive?: string;
};
export type Planning = {
  /** Budgets and goals have no screen now. They are kept so nothing saved is lost. */
  budgets: Record<string, number>;
  goals: Goal[];
  bills: Bill[];
  receivables: Receivable[];
  billReminders?: boolean;
  /** Approve expected payments of listed subscriptions and loans without asking. */
  autoApprove?: boolean;
  /** Items whose old payments the user left in their old category. */
  keptCategories?: string[];
  /** Names the user said are not subscriptions or loans. */
  notRecurring?: string[];
};

export const emptyPlanning = (): Planning => ({ budgets: {}, goals: [], bills: [], receivables: [] });

const DAY_MS = 86_400_000;
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const getMonthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

/** Next unpaid due date. Days 29 to 31 move to the last day of short months. */
export const getNextDueDate = (bill: Bill, now = new Date()) => {
  if (bill.dueMonth) {
    const paidYear = bill.paidThrough ? Number(bill.paidThrough.slice(0, 4)) : 0;
    const year = Math.max(now.getFullYear(), paidYear + 1);
    const lastDay = new Date(year, bill.dueMonth, 0).getDate();

    return new Date(year, bill.dueMonth - 1, Math.min(bill.dueDay, lastDay));
  }

  let month = new Date(now.getFullYear(), now.getMonth(), 1);

  if (bill.paidThrough && bill.paidThrough >= getMonthKey(month)) {
    const [year, paidMonth] = bill.paidThrough.split("-").map(Number);
    month = new Date(year, paidMonth, 1);
  }

  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();

  return new Date(month.getFullYear(), month.getMonth(), Math.min(bill.dueDay, lastDay));
};

export const getDaysUntil = (date: Date, now = new Date()) =>
  Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / DAY_MS);

export const markBillPaid = (bill: Bill, now = new Date()): Bill => ({
  ...bill,
  paidThrough: getMonthKey(getNextDueDate(bill, now)),
  ...(bill.instalments ? { instalmentsPaid: Math.min((bill.instalmentsPaid || 0) + 1, bill.instalments) } : {}),
});

/** A loan with every instalment paid. */
export const isFinished = (bill: Bill) => Boolean(bill.instalments && (bill.instalmentsPaid || 0) >= bill.instalments);

/** Still being paid: not finished and not cancelled. */
export const isActive = (bill: Bill) => !isFinished(bill) && !bill.cancelledAt;

/** Cost per month. Yearly payments are spread over twelve months. */
export const getMonthlyCost = (bills: Bill[]) =>
  Math.round(bills.filter(isActive).reduce((sum, bill) => sum + (bill.dueMonth ? bill.amount / 12 : bill.amount), 0) * 100) / 100;

/** Cost of a full year of these payments. */
export const getYearlyCost = (bills: Bill[]) =>
  Math.round(bills.filter(isActive).reduce((sum, bill) => sum + (bill.dueMonth ? bill.amount : bill.amount * 12), 0) * 100) / 100;

/** Active payments, soonest first. */
export const getUpcoming = (bills: Bill[], now = new Date()) =>
  bills
    .filter(isActive)
    .map((bill) => {
      const due = getNextDueDate(bill, now);
      return { bill, due, days: getDaysUntil(due, now) };
    })
    .sort((left, right) => left.days - right.days);

/** A bill added after its due day starts next month instead of showing as overdue. */
export const createBill = (bill: Omit<Bill, "paidThrough">, now = new Date()): Bill =>
  getDaysUntil(getNextDueDate(bill, now), now) < 0
    ? { ...bill, paidThrough: bill.dueMonth ? getMonthKey(getNextDueDate(bill, now)) : getMonthKey(now) }
    : bill;

export type Forecast = { projected: number; daysElapsed: number; totalDays: number };

/** Straight-line estimate. Returns null until three days of data exist. */
export const forecastSpending = (spent: number, start: Date, end: Date, now = new Date()): Forecast | null => {
  const totalDays = Math.max(1, Math.round((startOfDay(end).getTime() - startOfDay(start).getTime()) / DAY_MS));
  const daysElapsed = Math.floor((startOfDay(now).getTime() - startOfDay(start).getTime()) / DAY_MS) + 1;

  if (spent <= 0 || daysElapsed < 3 || daysElapsed > totalDays) {
    return null;
  }

  return { projected: Math.round((spent / daysElapsed) * totalDays), daysElapsed, totalDays };
};

export const getBudgetStatus = (spent: number, limit: number) => {
  const ratio = limit > 0 ? spent / limit : 0;

  return { ratio, state: ratio > 1 ? ("over" as const) : ratio >= 0.8 ? ("near" as const) : ("ok" as const) };
};

export const parsePlanning = (value: unknown): Planning => {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : null;

    return {
      budgets: parsed?.budgets && typeof parsed.budgets === "object" ? parsed.budgets : {},
      goals: Array.isArray(parsed?.goals) ? parsed.goals : [],
      bills: Array.isArray(parsed?.bills) ? parsed.bills : [],
      receivables: Array.isArray(parsed?.receivables) ? parsed.receivables : [],
      ...(parsed?.billReminders === true ? { billReminders: true } : {}),
      ...(parsed?.autoApprove === true ? { autoApprove: true } : {}),
      ...(Array.isArray(parsed?.keptCategories) ? { keptCategories: parsed.keptCategories } : {}),
      ...(Array.isArray(parsed?.notRecurring) ? { notRecurring: parsed.notRecurring } : {}),
    };
  } catch {
    return emptyPlanning();
  }
};

export type PlanReminder = { id: string; date: Date; title: string; body: string };

const REMINDER_HOUR = 9;
/** iOS keeps at most 64 scheduled notifications for each app. */
const MAX_REMINDERS = 60;

/** Reminders for the day before and the due day, covering the next three due dates. */
export const getBillReminders = (bills: Bill[], now = new Date()): PlanReminder[] =>
  bills
    .flatMap((bill) => {
      const reminders: PlanReminder[] = [];
      let next = bill;

      for (let index = 0; index < 3 && isActive(next); index += 1) {
        const due = getNextDueDate(next, now);

        for (const daysBefore of [1, 0]) {
          const date = new Date(due.getFullYear(), due.getMonth(), due.getDate() - daysBefore, REMINDER_HOUR);
          // Amounts are left out because notifications show on the lock screen.
          reminders.push({
            id: `bill:${bill.id}:${getMonthKey(due)}:${daysBefore}`,
            date,
            title: daysBefore ? `${bill.name} is due tomorrow` : `${bill.name} is due today`,
            body: "Open Subs & loans to see the details.",
          });
        }

        next = { ...markBillPaid(next, now), paidThrough: getMonthKey(due) };
      }

      return reminders;
    })
    .filter((reminder) => reminder.date > now)
    .sort((left, right) => left.date.getTime() - right.date.getTime())
    .slice(0, MAX_REMINDERS);

/** Reminders on the due day, and once more three days later if it is still unpaid. */
const getPaymentReminders = (receivables: Receivable[], now: Date): PlanReminder[] =>
  receivables.flatMap((item) => {
    const due = fromDateKey(item.dueDate);

    return [0, 3]
      .map((daysLate) => ({
        id: `payment:${item.id}:${daysLate}`,
        date: new Date(due.getFullYear(), due.getMonth(), due.getDate() + daysLate, REMINDER_HOUR),
        title: daysLate ? `${item.client} is ${daysLate} days late` : `${item.client} should pay you today`,
        body: "Open Clients to record the payment.",
      }))
      .filter((reminder) => reminder.date > now);
  });

export const getPlanReminders = (planning: Planning, now = new Date()): PlanReminder[] =>
  planning.billReminders
    ? [...getBillReminders(planning.bills, now), ...getPaymentReminders(planning.receivables, now)]
        .sort((left, right) => left.date.getTime() - right.date.getTime())
        .slice(0, MAX_REMINDERS)
    : [];

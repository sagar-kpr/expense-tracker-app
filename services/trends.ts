import { addMoney } from "@/services/salaryMath";

export type DatedAmount = { amount?: number | string | null; category?: string; createdAt?: unknown; type?: string };

const DAY_MS = 86_400_000;

const readDate = (value: unknown) => {
  const raw = value as { toDate?: () => Date } | string | number | Date | null | undefined;
  const date = raw && typeof raw === "object" && "toDate" in raw && raw.toDate ? raw.toDate() : new Date(raw as string);

  return Number.isNaN(date.getTime()) ? null : date;
};

/** Calendar days from start. Rounding keeps daylight-saving days correct. */
export const getDayIndex = (start: Date, date: Date) =>
  Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
      new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()) /
      DAY_MS,
  );

/** Days in a period, counting the day it ends on when it ends after midnight. */
export const getPeriodDays = (start: Date, end: Date) => Math.max(getDayIndex(start, new Date(end.getTime() - 1)) + 1, 1);

export const onlySpending = <T extends DatedAmount>(items: T[]) => items.filter((item) => (item.type || "expense") === "expense");

/** Running total of spending at the end of each day. */
export const getRunningTotals = (items: DatedAmount[], start: Date, days: number) => {
  const daily = Array.from({ length: Math.max(days, 1) }, () => 0);

  for (const item of onlySpending(items)) {
    const date = readDate(item.createdAt);
    const index = date ? getDayIndex(start, date) : -1;
    if (index >= 0 && index < daily.length) daily[index] = addMoney(daily[index], Number(item.amount || 0));
  }

  let total = 0;
  return daily.map((value) => (total = addMoney(total, value)));
};

/** Keeps only what had happened by the same day, for a fair comparison. */
export const upToDay = <T extends DatedAmount>(items: T[], start: Date, lastDay: number) =>
  items.filter((item) => {
    const date = readDate(item.createdAt);
    return Boolean(date && getDayIndex(start, date) <= lastDay);
  });

export type CategoryChange = { category: string; current: number; previous: number; difference: number };

export const getCategoryChanges = (current: DatedAmount[], previous: DatedAmount[]): CategoryChange[] => {
  const totals = new Map<string, { current: number; previous: number }>();
  const add = (items: DatedAmount[], key: "current" | "previous") => {
    for (const item of onlySpending(items)) {
      const category = item.category || "Other";
      const total = totals.get(category) || { current: 0, previous: 0 };
      total[key] = addMoney(total[key], Number(item.amount || 0));
      totals.set(category, total);
    }
  };

  add(current, "current");
  add(previous, "previous");

  return [...totals]
    .map(([category, total]) => ({ category, ...total, difference: addMoney(total.current, -total.previous) }))
    .filter((change) => Math.abs(change.difference) >= 1)
    .sort((left, right) => Math.abs(right.difference) - Math.abs(left.difference));
};

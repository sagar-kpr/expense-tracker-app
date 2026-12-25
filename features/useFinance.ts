import { useMemo } from "react";

import { getCategoryMeta } from "@/components/categoryMeta";
import { useAuth } from "@/context/AuthContext";
import { useExpense } from "@/context/ExpenseContext";
import { useSalary } from "@/context/SalaryContext";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { getExpectedIncome } from "@/services/business";
import { getBudgetMetrics, getTransactionTotals } from "@/services/financialMetrics";
import { addMoney } from "@/services/salaryMath";
import { getDayIndex, upToDay } from "@/services/trends";
import { formatDay, toDate } from "@/utils/dates";

export type Period = { key: string; start: Date; end: Date; label: string; shortLabel: string; current: boolean; expectedStart?: Date };

const PERIOD_COUNT = 12;
const monthLabel = (date: Date) => date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });

/**
 * One view of money for both account types. Salary accounts use salary cycles,
 * and self-employed accounts use calendar months.
 */
export function useFinance(offset = 0) {
  const { userData } = useAuth();
  const { expenses } = useExpense();
  const salary = useSalary();
  const isSalary = userData?.type !== "self-employed";
  const arrivalStatus = useMemo(() => salary.getCurrentArrivalStatus(), [salary]);

  // Parse each date once; long histories are grouped several times below.
  const dated = useMemo(() => expenses.map((item) => ({ item, time: toDate(item.createdAt)?.getTime() ?? NaN })), [expenses]);

  const periods = useMemo<Period[]>(() => {
    const oldest = dated.reduce((min, { time }) => (time < min ? time : min), Date.now());
    let all: Period[];

    if (isSalary) {
      const toPeriod = (cycle: { start: Date; end: Date; expectedStart: Date }, current: boolean): Period => ({
        key: String(cycle.start.getTime()),
        start: cycle.start,
        end: cycle.end,
        expectedStart: cycle.expectedStart,
        current,
        label: `${formatDay(cycle.start)} – ${formatDay(new Date(cycle.end.getTime() - 1))}`,
        shortLabel: current ? "Now" : cycle.start.toLocaleDateString("en-IN", { month: "short" }),
      });
      all = [
        ...salary
          .getCycleTimeline(PERIOD_COUNT)
          .filter((cycle) => cycle.start < arrivalStatus.start)
          .map((cycle) => toPeriod(cycle, false)),
        toPeriod(arrivalStatus, true),
      ];
    } else {
      const now = new Date();
      all = Array.from({ length: PERIOD_COUNT }, (_, index) => {
        const start = new Date(now.getFullYear(), now.getMonth() - (PERIOD_COUNT - 1 - index), 1);
        const current = index === PERIOD_COUNT - 1;
        return {
          key: String(start.getTime()),
          start,
          end: new Date(start.getFullYear(), start.getMonth() + 1, 1),
          current,
          label: current ? "This month" : monthLabel(start),
          shortLabel: current ? "Now" : start.toLocaleDateString("en-IN", { month: "short" }),
        };
      });
    }

    return all.filter((period) => period.current || period.end.getTime() > oldest);
  }, [arrivalStatus, dated, isSalary, salary]);

  const grouped = useMemo(() => {
    const groups = periods.map((item) => ({ start: item.start.getTime(), end: item.end.getTime(), items: [] as ExpenseRecord[] }));

    for (const { item, time } of dated) {
      groups.find((group) => time >= group.start && time < group.end)?.items.push(item);
    }

    return groups.map((group) => group.items);
  }, [dated, periods]);

  const index = Math.max(periods.length - 1 - offset, 0);
  const period = periods[index];

  const data = useMemo(() => {
    const items = grouped[index];
    const totals = getTransactionTotals(items);
    let carryForward = 0;
    let baseSalary = 0;
    let extraFunds = 0;

    if (isSalary) {
      const summary = salary.getCycleSummary(
        period.start,
        period.current
          ? { preferCurrentProfile: true, referenceDate: new Date() }
          : { expectedCycleStart: period.expectedStart, referenceDate: period.start },
      );
      carryForward = Number(summary.carryForward || 0);
      baseSalary = Number(summary.salary || 0);
      extraFunds = Number(summary.additionalFunds || 0);
    }

    const available = isSalary ? addMoney(addMoney(carryForward, baseSalary), extraFunds) : totals.income;
    const metrics = getBudgetMetrics(available, totals.expense);
    const byCategory = new Map<string, number>();

    for (const item of items) {
      if (item.type === "income") continue;
      const key = item.category || "Other";
      byCategory.set(key, addMoney(byCategory.get(key) || 0, Number(item.amount || 0)));
    }

    const categories = [...byCategory]
      .map(([key, value]) => ({ key, value, share: totals.expense > 0 ? value / totals.expense : 0, meta: getCategoryMeta(key) }))
      .sort((left, right) => right.value - left.value);
    const daysLeft = Math.max(0, Math.ceil((period.end.getTime() - Date.now()) / 86_400_000));

    return { ...totals, ...metrics, items, available, carryForward, baseSalary, extraFunds, categories, daysLeft };
  }, [grouped, index, isSalary, period, salary]);

  const history = useMemo(
    () => periods.map((item, position) => { const { income, expense } = getTransactionTotals(grouped[position]); return { period: item, income, expense }; }),
    [grouped, periods],
  );

  // Salary accounts know their money up front; businesses are judged on usual income.
  const spendingLimit = isSalary ? data.available : getExpectedIncome(data.income, history.slice(0, index).map((item) => item.income));

  // While a period is running, compare with the same point in the one before it.
  const previousItems = useMemo(() => {
    if (index === 0) return null;
    const today = getDayIndex(period.start, new Date());

    return period.current ? upToDay(grouped[index - 1], periods[index - 1].start, today) : grouped[index - 1];
  }, [grouped, index, period, periods]);

  return {
    ...data,
    arrivalStatus,
    grouped,
    previousItems,
    spendingLimit,
    previousPeriod: index > 0 ? periods[index - 1] : null,
    history,
    index,
    isSalary,
    period,
    periods,
    previousExpense: previousItems ? getTransactionTotals(previousItems).expense : null,
  };
}

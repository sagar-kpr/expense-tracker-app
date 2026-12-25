import { useExpense } from "@/context/ExpenseContext";
import { getMonthKey, type getUpcoming } from "@/services/planning";
import { getBillCategory, payDueMonth } from "@/services/recurring";
import { useCelebration } from "@/store/useCelebration";
import { usePlanningStore } from "@/store/usePlanningStore";
import { formatMoney } from "@/utils/money";

export type Upcoming = ReturnType<typeof getUpcoming>[number];

/** Marks a due month as paid, and adds the expense if asked. Returns a message when the user needs to know something. */
export function usePayBill() {
  const { addExpense } = useExpense();
  const update = usePlanningStore((state) => state.update);
  const celebrate = useCelebration((state) => state.show);

  return async ({ bill, due }: Upcoming, withExpense: boolean): Promise<string | null> => {
    if (withExpense) {
      const result = await addExpense(String(bill.amount), bill.name, getBillCategory(bill));

      if (result.status === "insufficient-funds") {
        return `Your balance is ${formatMoney(result.shortfall)} short. Add funds first.`;
      }
    }
    try {
      await update((plan) => ({ ...plan, bills: plan.bills.map((item) => (item.id === bill.id ? payDueMonth(item, getMonthKey(due)) : item)) }));
    } catch (cause) {
      if (!withExpense) throw cause;
      console.log("Mark paid error:", cause);
      return "It was added to your expenses, but could not be marked as paid. Don't add it again.";
    }

    celebrate("saved", withExpense ? `${bill.name} added` : `${bill.name} marked as paid`);
    return null;
  };
}

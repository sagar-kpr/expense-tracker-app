import { useEffect } from "react";

import { useExpense } from "@/context/ExpenseContext";
import { applyPayments } from "@/services/recurring";
import { usePlanningStore } from "@/store/usePlanningStore";

/** Marks subscriptions, loans and bills as paid when their payment is saved. */
export default function PaidSync() {
  const { expenses } = useExpense();
  const { loaded, planning, update } = usePlanningStore();

  useEffect(() => {
    if (!loaded || applyPayments(planning.bills, expenses) === planning.bills) return;

    update((plan) => ({ ...plan, bills: applyPayments(plan.bills, expenses) })).catch((error) => {
      console.log("Mark paid error:", error);
    });
    // A failed save restores the old plan. Only a new payment or a new list should try again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, loaded, planning.bills.length]);

  return null;
}

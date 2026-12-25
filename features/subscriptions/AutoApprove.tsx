import { useEffect, useRef, useState } from "react";

import { useExpense } from "@/context/ExpenseContext";
import { usePendingTransactions } from "@/context/PendingTransactionContext";
import { findAutoApproval, getBillCategory, payDueMonth } from "@/services/recurring";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { useCelebration } from "@/store/useCelebration";
import { usePlanningStore } from "@/store/usePlanningStore";
import { formatMoney } from "@/utils/money";

/** Approves the expected payment of a listed subscription or loan, when the user turned this on. */
export default function AutoApprove() {
  const { loading: loadingExpenses } = useExpense();
  const { approvePendingTransaction, loading, pendingTransactions } = usePendingTransactions();
  const { loaded, planning, update } = usePlanningStore();
  const hidden = useAmountVisibilityStore((state) => state.hidden);
  const show = useCelebration((state) => state.show);
  const running = useRef(false);
  // Looks again after each one, in case more are waiting.
  const [round, setRound] = useState(0);
  // One try for each message and each due month, so nothing repeats or counts twice.
  const tried = useRef(new Set<string>());

  useEffect(() => {
    if (!planning.autoApprove || !loaded || loading || loadingExpenses || running.current) return;

    const getMatch = () => {
      for (;;) {
        const match = findAutoApproval(planning.bills, pendingTransactions.filter((item) => !tried.current.has(item.id)));
        if (!match) return null;
        const monthKey = `${match.bill.id}:${match.dueMonth}`;
        tried.current.add(match.payment.id);
        if (!tried.current.has(monthKey)) {
          tried.current.add(monthKey);
          return match;
        }
      }
    };
    const match = getMatch();
    if (!match) return;

    const { bill, dueMonth, payment } = match;
    running.current = true;

    void (async () => {
      try {
        const result = await approvePendingTransaction({ ...payment, category: getBillCategory(bill) });
        // Without enough balance it stays in Review for the user.
        if (result.status !== "saved") return;
        show("saved", hidden ? `${bill.name} added` : `${bill.name} ${formatMoney(payment.amount)} added`);
        await update((plan) => ({ ...plan, bills: plan.bills.map((item) => (item.id === bill.id ? payDueMonth(item, dueMonth) : item)) }));
      } catch (error) {
        console.log("Auto approve error:", error);
      } finally {
        running.current = false;
        setRound((value) => value + 1);
      }
    })();
  }, [approvePendingTransaction, hidden, loaded, loading, loadingExpenses, pendingTransactions, planning, round, show, update]);

  return null;
}

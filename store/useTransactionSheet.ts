import { create } from "zustand";

import type { ExpenseRecord } from "@/repositories/expenseRepository";

type TransactionSheetStore = {
  visible: boolean;
  editing: ExpenseRecord | null;
  open: (editing?: ExpenseRecord) => void;
  close: () => void;
};

export const useTransactionSheet = create<TransactionSheetStore>((set) => ({
  visible: false,
  editing: null,
  open: (editing) => set({ visible: true, editing: editing ?? null }),
  close: () => set({ visible: false }),
}));

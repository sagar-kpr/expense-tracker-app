import { listExpenses, upsertExpenses } from "@/repositories/expenseRepository";
import { withUserTransactionLock } from "@/services/transactionLock";

/**
 * Changes only the category of saved payments. Amounts and dates are read again and kept,
 * so this is safe for finished salary cycles too. Returns how many changed.
 */
export const changeCategories = (userId: string, categoryById: ReadonlyMap<string, string>) =>
  withUserTransactionLock(userId, async () => {
    const changed = (await listExpenses(userId)).flatMap(({ userId: _userId, ...expense }) => {
      const category = categoryById.get(expense.id);

      return category && category !== expense.category ? [{ ...expense, category, updatedAt: Date.now() }] : [];
    });

    await upsertExpenses(userId, changed);

    return changed.length;
  });

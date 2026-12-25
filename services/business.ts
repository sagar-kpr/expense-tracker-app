import { addMoney } from "@/services/salaryMath";
import { getMerchant } from "@/services/transactionTitle";

/** Money a client still has to pay. */
export type Receivable = { id: string; client: string; amount: number; dueDate: string; note?: string };
export type ClientTotal = { key: string; name: string; amount: number; payments: number; share: number; lastPaidMs: number };

type Payment = { amount?: number | string | null; description?: string; createdAt?: unknown; type?: string };

const NOTE_SEPARATOR = " · ";

const readTime = (value: unknown) => {
  const raw = value as { toDate?: () => Date } | string | undefined;
  const time = raw && typeof raw === "object" && raw.toDate ? raw.toDate().getTime() : new Date(raw as string).getTime();

  return Number.isNaN(time) ? 0 : time;
};

/** Who a payment came from: the name in a bank message, or the user's own note. */
export const getClientName = (description?: string) =>
  getMerchant(description) || description?.split(NOTE_SEPARATOR)[0].replace(/\s+/g, " ").trim() || "No name";

export const getClientKey = (name: string) => name.trim().toLowerCase();

export const getClientTotals = (payments: Payment[]): ClientTotal[] => {
  const clients = new Map<string, Omit<ClientTotal, "share">>();
  let total = 0;

  for (const payment of payments) {
    const amount = Number(payment.amount || 0);
    if (payment.type !== "income" || !(amount > 0)) continue;

    const name = getClientName(payment.description);
    const key = getClientKey(name);
    const client = clients.get(key) || { key, name, amount: 0, payments: 0, lastPaidMs: 0 };
    // "Ravi Kapoor" reads better than a quickly typed "ravi kapoor".
    if (client.name === client.name.toLowerCase()) client.name = name;
    client.amount = addMoney(client.amount, amount);
    client.payments += 1;
    client.lastPaidMs = Math.max(client.lastPaidMs, readTime(payment.createdAt));
    clients.set(key, client);
    total = addMoney(total, amount);
  }

  return [...clients.values()].map((client) => ({ ...client, share: client.amount / total })).sort((left, right) => right.amount - left.amount);
};

export const toDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const fromDateKey = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(year, month - 1, day);
};

export const describeReceivable = ({ client, note }: Pick<Receivable, "client" | "note">) => (note ? `${client}${NOTE_SEPARATOR}${note}` : client);

/** Removes a fully paid amount, or keeps what is still owed. */
export const receivePayment = (receivables: Receivable[], id: string, amount: number) =>
  receivables.flatMap((item) => {
    if (item.id !== id) return [item];
    const left = addMoney(item.amount, -amount);

    return left > 0 ? [{ ...item, amount: left }] : [];
  });

/**
 * Income to judge spending against. Clients often pay late in the month, so use
 * the usual income of earlier months until this month goes above it.
 */
export const getExpectedIncome = (income: number, earlierMonths: number[]) => {
  const recent = earlierMonths.slice(-3).filter((value) => value > 0);
  const usual = recent.length ? recent.reduce((sum, value) => sum + value, 0) / recent.length : 0;

  return Math.max(income, usual);
};

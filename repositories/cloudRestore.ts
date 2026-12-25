import { collection, getDocsFromServer } from "firebase/firestore";

import { getLocalDatabase } from "@/database/localDb";
import { db } from "@/firebase";
import {
  getRemotePlanning,
  saveLocalPlanning,
} from "@/repositories/planningRepository";
import {
  cloudRestoreKey,
  getLocalProfile,
  upsertLocalProfile,
} from "@/repositories/profileRepository";
import { nowMs, toJson } from "@/repositories/shared";

type RemoteRecord = Record<string, any> & { id: string };

const toIsoDate = (value: any) => {
  if (value && typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }

  return value ? String(value) : new Date().toISOString();
};

const TABLES: {
  collection: string;
  table: string;
  toRow: (item: RemoteRecord, timestamp: number) => Record<string, any>;
}[] = [
  {
    collection: "expenses",
    table: "expenses",
    toRow: (item, timestamp) => ({
      amount: Number(item.amount || 0),
      description: item.description,
      category: item.category,
      type: item.type || "expense",
      createdAt: toIsoDate(item.createdAt),
      updatedAt: Number(item.updatedAt) || timestamp,
      payload: toJson(item),
    }),
  },
  {
    collection: "pendingTransactions",
    table: "pending_transactions",
    toRow: (item, timestamp) => ({
      amount: Number(item.amount || 0),
      description: item.description,
      category: item.category,
      type: item.type || "expense",
      createdAt: toIsoDate(item.createdAt),
      updatedAt: Number(item.updatedAt) || timestamp,
      senderId: item.senderId,
      duplicateKey: item.duplicateKey,
    }),
  },
  {
    collection: "salaryHistory",
    table: "salary_history",
    toRow: (item, timestamp) => ({
      salary: Number(item.salary || 0),
      salaryDate: Number(item.salaryDate || 1),
      effectiveFromMs: Number(item.effectiveFromMs || 0),
      createdAtMs: Number(item.createdAtMs || 0),
      source: item.source,
      note: item.note,
      updatedAt: timestamp,
      payload: toJson(item),
    }),
  },
  {
    collection: "salaryArrivals",
    table: "salary_arrivals",
    toRow: (item, timestamp) => ({
      arrivedAtMs: Number(item.arrivedAtMs || 0),
      createdAtMs: Number(item.createdAtMs || 0),
      cycleKey: String(item.cycleKey || item.id),
      expectedCycleKey: String(item.expectedCycleKey || item.id),
      salary: Number(item.salary || 0),
      salaryDate: Number(item.salaryDate || 1),
      source: item.source,
      updatedAt: timestamp,
      payload: toJson(item),
    }),
  },
  {
    collection: "salaryCycleSnapshots",
    table: "salary_cycle_snapshots",
    toRow: (item, timestamp) => ({
      cycleKey: String(item.cycleKey || item.id),
      expectedCycleKey: item.expectedCycleKey,
      cycleStartMs: Number(item.cycleStartMs || 0),
      cycleEndMs: Number(item.cycleEndMs || 0),
      carryForward: Number(item.carryForward || 0),
      salary: Number(item.salary || 0),
      salaryDate: Number(item.salaryDate || 1),
      additionalFunds: Number(item.additionalFunds || 0),
      availableTotal: Number(item.availableTotal || 0),
      totalSpent: Number(item.totalSpent || 0),
      remaining: Number(item.remaining || 0),
      usagePercent: Number(item.usagePercent || 0),
      expenseCount: Number(item.expenseCount || 0),
      status: item.status === "closed" ? "closed" : "open",
      closedAtMs: item.closedAtMs,
      schemaVersion: Number(item.schemaVersion || 1),
      source: item.source,
      updatedAtMs: Number(item.updatedAtMs || 0),
      createdAtMs: Number(item.createdAtMs || 0),
      updatedAt: timestamp,
      payload: toJson(item),
    }),
  },
];

/**
 * Downloads the backup after signing in on a new device. It runs only when this
 * device created its profile from a backed-up account, and it never overwrites
 * records that already exist locally.
 */
export const restoreAccountFromCloud = async (userId: string) => {
  const dbx = await getLocalDatabase();
  const key = cloudRestoreKey(userId);
  const flag = await dbx.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ?",
    key,
  );

  if (flag?.value !== "pending") {
    return false;
  }

  // Server reads fail while offline, instead of reporting an empty backup.
  const downloads = await Promise.all(
    TABLES.map(async (definition) => {
      const snapshot = await getDocsFromServer(
        collection(db, "users", userId, definition.collection),
      );

      return {
        definition,
        items: snapshot.docs.map(
          (item) => ({ ...item.data(), id: item.id }) as RemoteRecord,
        ),
      };
    }),
  );
  const planning = await getRemotePlanning(userId);
  const timestamp = nowMs();

  await saveLocalPlanning(userId, planning);
  await dbx.withExclusiveTransactionAsync(async (txn) => {
    for (const { definition, items } of downloads) {
      for (const item of items) {
        const row: Record<string, any> = {
          id: item.id,
          userId,
          ...definition.toRow(item, timestamp),
        };
        const columns = Object.keys(row);

        await txn.runAsync(
          `INSERT OR IGNORE INTO ${definition.table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
          columns.map((column) => row[column] ?? null),
        );
      }
    }

    await txn.runAsync("DELETE FROM app_meta WHERE key = ?", [key]);
  });

  const profile = await getLocalProfile(userId);

  // Older backups did not include the salary on the profile.
  if (profile?.type === "salary" && !(Number(profile.salary) > 0)) {
    const latest = await dbx.getFirstAsync<{
      salary: number;
      salaryDate: number;
    }>(
      "SELECT salary, salaryDate FROM salary_history WHERE userId = ? ORDER BY effectiveFromMs DESC LIMIT 1",
      userId,
    );

    await upsertLocalProfile(userId, {
      ...profile,
      salary: latest?.salary ?? null,
      salaryDate: latest?.salaryDate ?? null,
      onboarding: latest ? profile.onboarding : false,
    });
  }

  return true;
};

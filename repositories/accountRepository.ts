import { buildSalaryCycleSnapshot, getCurrentSalaryCycle } from "@/services/salaryLedger";
import { Platform } from "react-native";
import {
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  writeBatch,
} from "firebase/firestore";

import { db } from "@/firebase";
import { getLocalDatabase } from "@/database/localDb";
import { getLocalProfile } from "@/repositories/profileRepository";
import { listExpenses } from "@/repositories/expenseRepository";
import { backUpPlanning, planningKey } from "@/repositories/planningRepository";
import { listPendingTransactions } from "@/repositories/pendingTransactionRepository";
import {
  listSalaryArrivals,
  listSalaryHistory,
  listSalarySnapshots,
  upsertSalaryHistory,
  upsertSalarySnapshot,
} from "@/repositories/salaryRepository";
import { clearCloudOutbox, queueCloudOperations } from "@/repositories/cloudOutbox";
import { createId } from "@/repositories/shared";

const deleteCollectionInBatches = async (path: string) => {
  const snapshot = await getDocsFromServer(collection(db, path));

  if (snapshot.empty) {
    return;
  }

  let batch = writeBatch(db);
  let operationCount = 0;

  for (const item of snapshot.docs) {
    batch.delete(item.ref);
    operationCount += 1;

    if (operationCount === 450) {
      await batch.commit();
      batch = writeBatch(db);
      operationCount = 0;
    }
  }

  if (operationCount > 0) {
    await batch.commit();
  }
};

export const exportAccountData = async (uid: string) => {
  const [profile, expenses, pending, salaryArrivals, salaryHistory, salaryCycleSnapshots] =
    await Promise.all([
      getLocalProfile(uid),
      listExpenses(uid),
      listPendingTransactions(uid),
      listSalaryArrivals(uid),
      listSalaryHistory(uid),
      listSalarySnapshots(uid),
    ]);

  return {
    expenses,
    pending,
    profile,
    salaryArrivals,
    salaryCycleSnapshots,
    salaryHistory,
  };
};

/** Queues every local record, so enabling backup also works offline. */
export const queueLocalAccountBackup = async (uid: string) => {
  const { expenses, pending, salaryArrivals, salaryCycleSnapshots, salaryHistory } =
    await exportAccountData(uid);
  const toOperations = (
    collectionName: string,
    items: ({ id: string } & object)[],
  ) =>
    items.map((item) => ({
      collection: collectionName,
      id: item.id,
      payload: { ...item, userId: uid } as Record<string, unknown>,
    }));

  void backUpPlanning(uid).catch((error) => {
    console.log("Planning backup will retry later:", error);
  });

  await queueCloudOperations(uid, [
    ...toOperations("expenses", expenses),
    ...toOperations("pendingTransactions", pending),
    ...toOperations("salaryHistory", salaryHistory),
    ...toOperations("salaryArrivals", salaryArrivals),
    ...toOperations("salaryCycleSnapshots", salaryCycleSnapshots),
  ]);
};

export const clearLocalAccountData = async (uid: string, preserveProfile = false) => {
  if (Platform.OS === "web") {
    return;
  }

  const dbx = await getLocalDatabase();
  const profile = preserveProfile ? await getLocalProfile(uid) : null;
  await dbx.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync("DELETE FROM cloud_outbox WHERE userId = ?", uid);
    await txn.runAsync("DELETE FROM salary_cycle_snapshots WHERE userId = ?", uid);
    await txn.runAsync("DELETE FROM salary_arrivals WHERE userId = ?", uid);
    await txn.runAsync("DELETE FROM salary_history WHERE userId = ?", uid);
    await txn.runAsync("DELETE FROM pending_transactions WHERE userId = ?", uid);
    await txn.runAsync("DELETE FROM expenses WHERE userId = ?", uid);
    if (!preserveProfile) {
      await txn.runAsync("DELETE FROM app_meta WHERE key = ?", planningKey(uid));
      await txn.runAsync("DELETE FROM user_profiles WHERE userId = ?", uid);
    }
  });
  // Start a clean baseline, so old savings and confirmation prompts do not
  // survive a transaction reset while the account remains usable.
  if (profile?.type === "salary" && Number(profile.salary || 0) > 0) {
    const now = Date.now();
    await upsertSalaryHistory(uid, {
      id: createId(), salary: Number(profile.salary), salaryDate: Number(profile.salaryDate || 1),
      effectiveFromMs: now, createdAtMs: now, source: "transaction-data-reset",
    });
    const cycle = getCurrentSalaryCycle(Number(profile.salaryDate || 1));
    await upsertSalarySnapshot(uid, {
      ...buildSalaryCycleSnapshot({profile, cycleStart: cycle.start, referenceDate: new Date()}),
      source: "transaction-data-reset",
    });
  }
};

export const deleteRemoteAccountData = async (uid: string, preserveProfile = false) => {
  if (Platform.OS !== "web") {
    // Queued uploads must not recreate records that are being deleted.
    await clearCloudOutbox(uid);
  }

  await Promise.all([
    deleteCollectionInBatches(`users/${uid}/expenses`),
    deleteCollectionInBatches(`users/${uid}/pendingTransactions`),
    deleteCollectionInBatches(`users/${uid}/salaryHistory`),
    deleteCollectionInBatches(`users/${uid}/salaryArrivals`),
    deleteCollectionInBatches(`users/${uid}/salaryCycleSnapshots`),
  ]);

  if (!preserveProfile) {
    await deleteDoc(doc(db, "users", uid));
  }
};

import { doc, writeBatch } from "firebase/firestore";

import { getLocalDatabase } from "@/database/localDb";
import { db } from "@/firebase";
import { fromJson, toJson } from "@/repositories/shared";

/**
 * Cloud backup queue. Local SQLite is the source of truth on native: writes are
 * queued here and uploaded in the background, so saving never waits for the
 * network and nothing is lost if the app closes while offline.
 */
export type CloudOperation = {
  collection: string;
  id: string;
  /** Omit the payload to delete the remote document. */
  payload?: Record<string, unknown>;
};

type OutboxRow = {
  seq: number;
  collection: string;
  docId: string;
  payload: string | null;
};

const BATCH_SIZE = 400;
const activeFlushes = new Map<string, Promise<void>>();

const uploadQueued = async (userId: string) => {
  const dbx = await getLocalDatabase();

  for (;;) {
    const rows = await dbx.getAllAsync<OutboxRow>(
      "SELECT seq, collection, docId, payload FROM cloud_outbox WHERE userId = ? ORDER BY seq ASC LIMIT ?",
      userId,
      BATCH_SIZE,
    );

    if (rows.length === 0) {
      return;
    }

    const batch = writeBatch(db);

    for (const row of rows) {
      const ref = doc(db, "users", userId, row.collection, row.docId);

      if (row.payload == null) {
        batch.delete(ref);
      } else {
        batch.set(ref, fromJson<Record<string, unknown>>(row.payload, {}), {
          merge: true,
        });
      }
    }

    // While offline this stays pending and resolves after reconnecting.
    await batch.commit();

    // A newer edit replaces its row with a new seq, so it is not removed here.
    await dbx.runAsync(
      `DELETE FROM cloud_outbox WHERE seq IN (${rows.map(() => "?").join(",")})`,
      rows.map((row) => row.seq),
    );
  }
};

export const flushCloudOutbox = (userId: string) => {
  const active = activeFlushes.get(userId);

  if (active) {
    return active;
  }

  const flush = uploadQueued(userId)
    .catch((error) => {
      console.log("Cloud backup will retry later:", error);
    })
    .finally(() => {
      activeFlushes.delete(userId);
    });

  activeFlushes.set(userId, flush);

  return flush;
};

export const queueCloudOperations = async (
  userId: string,
  operations: CloudOperation[],
) => {
  if (operations.length === 0) {
    return;
  }

  const dbx = await getLocalDatabase();

  await dbx.withExclusiveTransactionAsync(async (txn) => {
    for (const operation of operations) {
      await txn.runAsync(
        "INSERT OR REPLACE INTO cloud_outbox (userId, collection, docId, payload) VALUES (?, ?, ?, ?)",
        [
          userId,
          operation.collection,
          operation.id,
          operation.payload ? toJson(operation.payload) : null,
        ],
      );
    }
  });

  const active = activeFlushes.get(userId);

  // Pick up rows queued just as a running upload was finishing.
  void (active
    ? active.then(() => flushCloudOutbox(userId))
    : flushCloudOutbox(userId));
};

export const clearCloudOutbox = async (userId: string) => {
  const dbx = await getLocalDatabase();

  await dbx.runAsync("DELETE FROM cloud_outbox WHERE userId = ?", userId);
};

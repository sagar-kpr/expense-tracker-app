import { doc, getDoc, setDoc } from "firebase/firestore";
import { Platform } from "react-native";

import { getLocalDatabase } from "@/database/localDb";
import { db } from "@/firebase";
import { getLocalProfile } from "@/repositories/profileRepository";
import { type Planning, parsePlanning } from "@/services/planning";

export const planningKey = (userId: string) => `planning:${userId}`;

export const getRemotePlanning = async (userId: string) => {
  const snapshot = await getDoc(doc(db, "users", userId));

  return parsePlanning(snapshot.data()?.planningJson);
};

// One JSON field, so removed budgets are not merged back in.
const saveRemotePlanning = (userId: string, planning: Planning) =>
  setDoc(doc(db, "users", userId), { planningJson: JSON.stringify(planning) }, { merge: true });

export const loadPlanning = async (userId: string) => {
  if (Platform.OS === "web") {
    return getRemotePlanning(userId);
  }

  const dbx = await getLocalDatabase();
  const row = await dbx.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key = ?", planningKey(userId));

  return parsePlanning(row?.value);
};

export const saveLocalPlanning = async (userId: string, planning: Planning) => {
  const dbx = await getLocalDatabase();

  await dbx.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)", planningKey(userId), JSON.stringify(planning));
};

export const backUpPlanning = async (userId: string) => saveRemotePlanning(userId, await loadPlanning(userId));

export const savePlanning = async (userId: string, planning: Planning) => {
  if (Platform.OS === "web") {
    await saveRemotePlanning(userId, planning);
    return;
  }

  await saveLocalPlanning(userId, planning);

  if ((await getLocalProfile(userId))?.syncMode === "sync_enabled") {
    void saveRemotePlanning(userId, planning).catch((error) => {
      console.log("Planning backup will retry later:", error);
    });
  }
};

import type { User } from "firebase/auth";
import { Platform } from "react-native";

import { flushCloudOutbox } from "@/repositories/cloudOutbox";
import { restoreAccountFromCloud } from "@/repositories/cloudRestore";
import { backUpPlanning } from "@/repositories/planningRepository";
import {
  ensureLocalProfile,
  ensureRemoteAccountRecord,
  getLocalProfile,
  mirrorProfileMetadataToRemote,
} from "@/repositories/profileRepository";

/** Loads the profile, using only local data when this device already has it. */
export const loadAccount = async (user: User, fallbackEmail = "") => {
  const profile = await ensureLocalProfile({
    userId: user.uid,
    email: user.email ?? fallbackEmail,
    name: user.displayName ?? "",
  });

  if (Platform.OS === "web") {
    return profile;
  }

  try {
    if (await restoreAccountFromCloud(user.uid)) {
      return (await getLocalProfile(user.uid)) ?? profile;
    }
  } catch (error) {
    // The restore stays pending and is retried on the next start.
    console.log("Cloud restore will retry later:", error);
  }

  return profile;
};

const syncAccount = async (user: User) => {
  const profile = await getLocalProfile(user.uid);

  await ensureRemoteAccountRecord(user.uid, {
    email: user.email ?? "",
    displayName: user.displayName ?? profile?.name ?? "",
    syncMode: profile?.syncMode ?? "local_only",
  });

  if (Platform.OS === "web") {
    return;
  }

  // Read again: onboarding may have changed the profile in the meantime.
  const latest = await getLocalProfile(user.uid);

  if (latest) {
    await mirrorProfileMetadataToRemote(user.uid, latest);

    if (latest.syncMode === "sync_enabled") {
      await backUpPlanning(user.uid);
      await flushCloudOutbox(user.uid);
    }
  }
};

export const syncAccountInBackground = (user: User) => {
  void syncAccount(user).catch((error) => {
    console.log("Account sync will retry later:", error);
  });
};

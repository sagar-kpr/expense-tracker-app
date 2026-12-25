import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { getPlanReminders, type Planning } from "@/services/planning";

const CHANNEL_ID = "bill-reminders";
let queue: Promise<void> = Promise.resolve();

export const remindersSupported = Platform.OS !== "web";

export const requestReminderPermission = async () => {
  if (Platform.OS === "android") {
    // Android 13 shows its permission prompt only after a channel exists.
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: "Bills and payments", importance: Notifications.AndroidImportance.HIGH });
  }

  const current = await Notifications.getPermissionsAsync();

  return current.granted || (await Notifications.requestPermissionsAsync()).granted;
};

const replaceReminders = async (planning: Planning | null) => {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();

  await Promise.all(
    scheduled
      .filter((item) => /^(?:bill|payment):/.test(item.identifier))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );

  if (!planning?.billReminders || !(await Notifications.getPermissionsAsync()).granted) {
    return;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: "Bills and payments", importance: Notifications.AndroidImportance.HIGH });
  }

  for (const reminder of getPlanReminders(planning)) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: { title: reminder.title, body: reminder.body, data: { screen: reminder.id.startsWith("payment:") ? "clients" : "planner" } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.date, channelId: CHANNEL_ID },
    });
  }
};

/** Rebuilds all reminders. Calls run in order, so the latest plan always wins. */
export const syncBillReminders = (planning: Planning | null) => {
  if (!remindersSupported) return;

  queue = queue
    .then(() => replaceReminders(planning))
    .catch((error) => {
      console.log("Bill reminder error:", error);
    });
};

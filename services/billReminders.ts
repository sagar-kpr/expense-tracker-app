import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { getBillReminders, type Planning } from "@/services/planning";

const CHANNEL_ID = "bill-reminders";
let queue: Promise<void> = Promise.resolve();

export const remindersSupported = Platform.OS !== "web";

export const requestReminderPermission = async () => {
  if (Platform.OS === "android") {
    // Android 13 shows its permission prompt only after a channel exists.
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: "Bill reminders", importance: Notifications.AndroidImportance.HIGH });
  }

  const current = await Notifications.getPermissionsAsync();

  return current.granted || (await Notifications.requestPermissionsAsync()).granted;
};

const replaceReminders = async (planning: Planning | null) => {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();

  await Promise.all(
    scheduled
      .filter((item) => item.identifier.startsWith("bill:"))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );

  if (!planning?.billReminders || !(await Notifications.getPermissionsAsync()).granted) {
    return;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: "Bill reminders", importance: Notifications.AndroidImportance.HIGH });
  }

  for (const reminder of getBillReminders(planning.bills)) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: { title: reminder.title, body: reminder.body, data: { screen: "planner" } },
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

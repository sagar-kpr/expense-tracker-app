import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import { syncBillReminders } from "@/services/billReminders";
import { usePlanningStore } from "@/store/usePlanningStore";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

/** Keeps reminders in step with the plan, and opens the plan from a reminder. Native only. */
export default function BillReminderHost({ ready }: { ready: boolean }) {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const { userId, loaded, planning } = usePlanningStore();

  useEffect(() => {
    // Signing out also removes reminders. While loading, keep the existing ones.
    if (loaded) syncBillReminders(planning);
  }, [loaded, planning]);

  useEffect(() => {
    if (ready && !userId) syncBillReminders(null);
  }, [ready, userId]);

  useEffect(() => {
    // Extends the schedule, and applies permission changes made in system settings.
    const subscription = AppState.addEventListener("change", (state) => {
      const store = usePlanningStore.getState();
      if (state === "active" && store.loaded) syncBillReminders(store.planning);
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!ready || !userId || response?.notification.request.content.data?.screen !== "planner") return;

    Notifications.clearLastNotificationResponse();
    router.push("/planner");
  }, [ready, response, router, userId]);

  return null;
}

import { Tabs } from "expo-router";
import { View } from "react-native";

import BottomNavbar from "@/components/BottomNavbar";
import ScreenSkeleton from "@/components/ScreenSkeleton";
import { useExpense } from "@/context/ExpenseContext";
import { usePendingTransactions } from "@/context/PendingTransactionContext";
import { useTheme } from "@/context/ThemeContext";
import { useIntro } from "@/store/useIntro";
import { useTransactionSheet } from "@/store/useTransactionSheet";

export default function TabLayout() {
  const { theme } = useTheme();
  const { loading: expensesLoading } = useExpense();
  const { loading: pendingLoading } = usePendingTransactions();
  const introDone = useIntro((state) => state.done);
  const openSheet = useTransactionSheet((state) => state.open);

  // Mounted when the intro clears, so the entrance animation is visible.
  if (!introDone) {
    return <View style={{ backgroundColor: theme.background, flex: 1 }} />;
  }

  if (expensesLoading || pendingLoading) {
    return <ScreenSkeleton variant="dashboard" />;
  }

  return (
    <>
      <Tabs
        screenOptions={{ animation: "shift", headerShown: false, sceneStyle: { backgroundColor: theme.background } }}
        tabBar={(props) => <BottomNavbar {...props} openModal={() => openSheet()} />}
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="history" options={{ title: "History" }} />
        <Tabs.Screen name="add" options={{ title: "Add" }} />
        <Tabs.Screen name="analytics" options={{ title: "Analytics" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      </Tabs>
    </>
  );
}

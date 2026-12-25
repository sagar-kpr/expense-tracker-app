import "react-native-get-random-values";
import "@/utils/ensureTextInputFocusCompat";

import { router, Stack, useSegments } from "expo-router";

import { useEffect } from "react";
import { Platform } from "react-native";

import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";

import "react-native-reanimated";

import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ExpenseProvider } from "@/context/ExpenseContext";
import { PendingTransactionProvider } from "@/context/PendingTransactionContext";

import { SalaryProvider } from "@/context/SalaryContext";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";
import BillReminderHost from "@/features/planner/BillReminderHost";
import AutoApprove from "@/features/subscriptions/AutoApprove";
import PaidSync from "@/features/subscriptions/PaidSync";
import TransactionSheet from "@/features/transactions/TransactionSheet";
import Intro from "@/features/intro/Intro";
import { useIntro } from "@/store/useIntro";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import CelebrationHost from "@/ui/CelebrationHost";
import { usePlanningStore } from "@/store/usePlanningStore";

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({
  duration: 400,
  fade: true,
});

const allowedStandaloneScreens = ["privacy", "pending-transactions", "planner", "subscription", "category", "report", "clients"];

function RootNavigator() {
  const { theme, dark } = useTheme();
  const introDone = useIntro((state) => state.done);
  const loadPlanning = usePlanningStore((state) => state.load);
  const { user, userData, loading } = useAuth();
  const showSuccess = useOnboardingStore((state) => state.showSuccess);

  const segments: any = useSegments();

  const inAuthGroup = segments?.[0] === "(auth)";
  const inTabsGroup = segments?.[0] === "(tabs)";
  const currentScreen = inAuthGroup || inTabsGroup ? segments?.[1] : segments?.[0];

  useEffect(() => {
    void loadPlanning(user?.uid ?? null);
  }, [loadPlanning, user?.uid]);

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!user || !userData) {
      if (!inAuthGroup) {
        router.replace("/(auth)/welcome");
      }
      return;
    }

    if (userData.onboarding && !showSuccess) {
      if (!inTabsGroup && !allowedStandaloneScreens.includes(currentScreen || "")) {
        router.replace("/(tabs)");
      }
      return;
    }

    if (!userData.type) {
      const allowedWhenTypeMissing = [
        "user-type",
        "salary-setup",
        "business-setup",
        "success",
      ];

      if (!allowedWhenTypeMissing.includes(currentScreen || "")) {
        router.replace("/(auth)/user-type");
      }
      return;
    }

    if (
      userData.type === "salary" &&
      !userData.onboarding &&
      !["salary-setup", "success"].includes(currentScreen || "")
    ) {
      router.replace("/(auth)/salary-setup");
      return;
    }

    if (
      userData.type !== "salary" &&
      !userData.onboarding &&
      !["business-setup", "success"].includes(currentScreen || "")
    ) {
      router.replace("/(auth)/business-setup");
    }
  }, [
    currentScreen,
    inAuthGroup,
    inTabsGroup,
    loading,
    showSuccess,
    user,
    userData,
  ]);

  return (
    <>
    <Stack
      screenOptions={{
        animation: "slide_from_right",
        contentStyle: { backgroundColor: theme.background },
        headerShown: false,
        title: "Expense Tracker",
      }}
    />
    {user && userData?.onboarding ? <TransactionSheet /> : null}
    {user ? <PaidSync /> : null}
    {user && userData?.onboarding ? <AutoApprove /> : null}
    {Platform.OS !== "web" ? <BillReminderHost ready={!loading} /> : null}
    <CelebrationHost />
    <Intro ready={!loading} revealColor={!loading && !user ? null : theme.background} />
    <StatusBar style={!introDone || dark || ["login", "welcome"].includes(currentScreen || "") ? "light" : "dark"} />
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {
      // Ignore splash-screen state errors in development/native reloads.
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <AuthProvider>
          <ExpenseProvider>
            <SalaryProvider>
              <PendingTransactionProvider>
                <ThemeProvider>
                  <RootNavigator />
                </ThemeProvider>
              </PendingTransactionProvider>
            </SalaryProvider>
          </ExpenseProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

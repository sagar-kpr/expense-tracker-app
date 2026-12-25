import { Stack } from "expo-router";
import "react-native-get-random-values";

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        animation: "slide_from_right",
        headerShown: false,
      }}
    >
      <Stack.Screen name="welcome" />
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen
        name="user-type"
        options={{
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="salary-setup"
        options={{
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="business-setup"
        options={{
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="success"
        options={{
          gestureEnabled: false,
        }}
      />
    </Stack>
  );
}

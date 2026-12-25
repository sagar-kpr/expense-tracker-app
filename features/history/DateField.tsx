import DateTimePicker from "@react-native-community/datetimepicker";
import { createElement, useState } from "react";
import { Platform, Text, View } from "react-native";

import { useTheme } from "@/context/ThemeContext";
import { Button } from "@/ui";

const toInput = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function DateField({ label, value, onChange, allowFuture = false }: { label: string; value: Date; allowFuture?: boolean; onChange: (date: Date) => void }) {
  const { theme, dark } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.subText, fontSize: 14, fontWeight: "700" }}>{label}</Text>
      {Platform.OS === "web" ? (
        createElement("input", {
          "aria-label": label,
          max: allowFuture ? undefined : toInput(new Date()),
          onChange: (event: { target: { value: string } }) => {
            const [year, month, day] = event.target.value.split("-").map(Number);
            if (year && month && day) onChange(new Date(year, month - 1, day));
          },
          style: { background: theme.background, border: `1px solid ${theme.border}`, borderRadius: 18, boxSizing: "border-box", color: theme.text, colorScheme: dark ? "dark" : "light", font: "600 16px sans-serif", minHeight: 54, padding: "0 16px", width: "100%" },
          type: "date",
          value: toInput(value),
        })
      ) : (
        <>
          <Button icon="calendar-outline" label={value.toLocaleDateString("en-IN", { dateStyle: "medium" })} onPress={() => setOpen(!open)} tone="soft" />
          {open ? (
            <DateTimePicker
              display={Platform.OS === "ios" ? "inline" : "default"}
              maximumDate={allowFuture ? undefined : new Date()}
              mode="date"
              onChange={(event, date) => {
                if (Platform.OS === "android") setOpen(false);
                if (event.type === "set" && date) onChange(date);
              }}
              themeVariant={dark ? "dark" : "light"}
              value={value}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

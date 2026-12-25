type DateLike = string | number | Date | { toDate?: () => Date } | null | undefined;

export const toDate = (value: DateLike) => {
  if (!value) return null;

  const date =
    typeof value === "object" && "toDate" in value && value.toDate
      ? value.toDate()
      : new Date(value as string | number | Date);

  return Number.isNaN(date.getTime()) ? null : date;
};

export const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const formatDay = (date: Date) => date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const formatRelativeDay = (date: Date | null) => {
  if (!date) return "Unknown date";

  const today = startOfDay(new Date());
  const days = Math.round((today.getTime() - startOfDay(date).getTime()) / 86_400_000);

  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  });
};

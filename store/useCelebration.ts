import { create } from "zustand";

export type Celebration = { id: number; kind: "saved" | "goal"; message: string };

export const useCelebration = create<{
  current: Celebration | null;
  show: (kind: Celebration["kind"], message: string) => void;
  clear: () => void;
}>((set) => ({
  current: null,
  show: (kind, message) => set((state) => ({ current: { id: (state.current?.id ?? 0) + 1, kind, message } })),
  clear: () => set({ current: null }),
}));

import { create } from "zustand";

/** True once the opening animation has uncovered the app. */
export const useIntro = create<{ done: boolean; finish: () => void }>((set) => ({
  done: false,
  finish: () => set({ done: true }),
}));

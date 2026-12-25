import { create } from "zustand";

type OnboardingStore = {
  showSuccess: boolean;
  setShowSuccess: (showSuccess: boolean) => void;
};

export const useOnboardingStore = create<OnboardingStore>((set) => ({
  showSuccess: false,
  setShowSuccess: (showSuccess) => set({ showSuccess }),
}));

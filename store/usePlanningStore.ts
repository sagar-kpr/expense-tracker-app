import { create } from "zustand";

import { loadPlanning, savePlanning } from "@/repositories/planningRepository";
import { emptyPlanning, type Planning } from "@/services/planning";

type PlanningStore = {
  userId: string | null;
  loaded: boolean;
  planning: Planning;
  load: (userId: string | null) => Promise<void>;
  update: (change: (planning: Planning) => Planning) => Promise<void>;
};

export const usePlanningStore = create<PlanningStore>((set, get) => ({
  userId: null,
  loaded: false,
  planning: emptyPlanning(),
  load: async (userId) => {
    set({ userId, loaded: false, planning: emptyPlanning() });

    if (!userId) {
      return;
    }

    try {
      const planning = await loadPlanning(userId);

      if (get().userId === userId) {
        set({ planning, loaded: true });
      }
    } catch (error) {
      // Stay unloaded, so an empty plan can never replace the saved one.
      console.log("Planning load error:", error);
    }
  },
  update: async (change) => {
    const { userId, loaded, planning: previous } = get();

    if (!userId || !loaded) {
      throw new Error("Your plan is still loading. Please try again.");
    }

    const planning = change(previous);
    set({ planning });

    try {
      await savePlanning(userId, planning);
    } catch (error) {
      if (get().planning === planning) {
        set({ planning: previous });
      }
      throw error;
    }
  },
}));

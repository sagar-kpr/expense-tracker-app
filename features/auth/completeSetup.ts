import { saveProfile } from "@/repositories/profileRepository";
import { upsertSalaryHistory, upsertSalarySnapshot } from "@/repositories/salaryRepository";
import { createId } from "@/repositories/shared";
import { buildSalaryCycleSnapshot, getCurrentSalaryCycle } from "@/services/salaryLedger";

export const completeSalarySetup = async (userId: string, { name, salary, salaryDate }: { name: string; salary: number; salaryDate: number }) => {
  const now = Date.now();
  const cycle = getCurrentSalaryCycle(salaryDate);

  // The profile is saved last, because it marks setup as finished.
  await upsertSalaryHistory(userId, {
    id: createId(),
    salary,
    salaryDate,
    effectiveFromMs: now,
    createdAtMs: now,
    source: "onboarding",
    note: "Baseline salary profile created during onboarding.",
  });
  await upsertSalarySnapshot(userId, {
    ...buildSalaryCycleSnapshot({
      profile: { salary, salaryDate },
      salaryHistory: [],
      expenses: [],
      cycleStart: cycle.start,
      referenceDate: cycle.start,
      preferCurrentProfile: true,
    }),
    userId,
  });
  await saveProfile(userId, { name, salary, salaryDate, type: "salary", onboarding: true });
};

export const completeBusinessSetup = (userId: string, { name, businessName }: { name: string; businessName: string }) =>
  saveProfile(userId, { name, businessName, type: "self-employed", onboarding: true });

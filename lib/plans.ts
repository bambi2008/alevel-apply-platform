import { DEFAULT_SEASON_PASS } from "./membership/config";

/** V5 catalogue. Trial grants are server-owned; checkout is unavailable. */
export const PLAN_RELEASE = {
  purchasesEnabled: false,
  trialEnabled: true,
  quotaLimitsEnabled: false,
} as const;

export const STUDY_PLANS = [
  { id: "trial", name: "7 天完整体验", nameEn: "7-day Full Trial", priceCny: 0, durationMonths: null, durationDays: 7, autoRenew: false },
  { id: "season_pass", name: "考季卡", nameEn: "Exam Season Pass", priceCny: DEFAULT_SEASON_PASS.priceFen / 100, durationMonths: DEFAULT_SEASON_PASS.months, durationDays: null, autoRenew: false },
] as const;

export type StudyPlanId = (typeof STUDY_PLANS)[number]["id"];

export const PLAN_QUOTAS: Record<StudyPlanId, {
  dailyAiFeedback: number;
  dailyPhotoFeedback: number;
  dailyStatementFeedback: number;
}> = {
  trial: { dailyAiFeedback: 20, dailyPhotoFeedback: 10, dailyStatementFeedback: 3 },
  season_pass: { dailyAiFeedback: 20, dailyPhotoFeedback: 10, dailyStatementFeedback: 3 },
};

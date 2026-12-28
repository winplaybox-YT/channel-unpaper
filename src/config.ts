import { SLOTS, START_DATE } from "./schedule";

export const CHANNEL = {
  id: "unpaper-short",
  name: "Unpaper",
  composition: "UnpaperShort",
  startDate: START_DATE,
  slots: SLOTS,
  narrated: true,
  fitScenesToVoice: true,
  requireNarration: true,
  renderQueue: false,
  autoPublish: false,
} as const;

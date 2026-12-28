export const VOICE = { edge: "hi-IN-MadhurNeural", rate: "+6%" } as const;

export const fittedSeconds = (seconds: number, audioSeconds: number): number => {
  if (!Number.isFinite(audioSeconds) || audioSeconds <= 0) throw new Error("Missing or invalid narration duration");
  return Math.max(seconds, Math.round((audioSeconds + 0.4) * 10) / 10);
};

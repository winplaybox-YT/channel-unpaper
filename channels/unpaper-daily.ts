import fs from "node:fs";
import path from "node:path";
import { dailyImages, dailyMeta, dailyProps, lookupDaily, slotOfIndex, type DailyLookup } from "@winplaybox/style-kinetic-explainer";
import { UNPAPER_DAILY } from "../content/unpaper/daily";
import { dateOfPost, slotOfPost } from "../src/schedule";

export function unpaperSlotOfPost(n: number) {
  return { date: dateOfPost(n), slot: slotOfIndex(slotOfPost(n)) };
}

export function unpaperLookup(n: number, publicDir = path.resolve("public"), table = UNPAPER_DAILY): DailyLookup {
  let at: ReturnType<typeof unpaperSlotOfPost>;
  try { at = unpaperSlotOfPost(n); } catch (e) { return { ok: false, key: `post-${n}`, reason: (e as Error).message }; }
  const r = lookupDaily(at.date, at.slot, table);
  if (!r.ok) return r;
  const missing = dailyImages(r.episode).filter((img) => !fs.existsSync(path.join(publicDir, "unpaper", img)));
  if (missing.length) return { ok: false, key: r.key, reason: `page image(s) missing in public/unpaper/: ${missing.join(", ")}` };
  return r;
}

export const unpaperSkipReason = (n: number): string | undefined => { const r = unpaperLookup(n); return r.ok ? undefined : `${r.key}: ${r.reason}`; };

function must(n: number) {
  const r = unpaperLookup(n);
  if (!r.ok) throw new Error(`Unpaper ${r.key}: ${r.reason} — slot is skipped, nothing is published`);
  return r.episode;
}

export const unpaperDailyForPost = (n: number) => dailyProps(must(n));
export const unpaperMetaForPost = (n: number) => dailyMeta(must(n));

import { unpaperDailyForPost, unpaperMetaForPost, unpaperSkipReason } from "../channels/unpaper-daily";
export { CHANNEL } from "./config";

export const resolve = unpaperDailyForPost;
export const meta = unpaperMetaForPost;
export type PostMeta = ReturnType<typeof meta> & { madeForKids?: boolean };
export const skip = unpaperSkipReason;

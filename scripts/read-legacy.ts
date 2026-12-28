import { execFileSync } from "node:child_process";
import path from "node:path";

const id = "unpaper-short";
const legacy = require(path.resolve("channels/channels")) as {
  CHANNELS: Record<string, { slots: string[]; resolve(n: number): { episode: { scenes: { seconds: number; audio?: string }[] } }; skip(n: number): string | undefined; meta(n: number): unknown }>;
  dateOfPost(id: string, n: number): string;
  postNumber(id: string, date: string, slot: number): number;
  slotTimeISO(date: string, slot: string): string;
};
const channel = legacy.CHANNELS[id]!;
const post = (n: number) => {
  const date = legacy.dateOfPost(id, n);
  const slot = (n - 1) % channel.slots.length;
  const schedule = { n, date, slot, postNumber: legacy.postNumber(id, date, slot), publishAt: legacy.slotTimeISO(date, channel.slots[slot]!) };
  const skip = channel.skip(n);
  if (skip) {
    try { channel.meta(n); } catch (e) { return { ...schedule, skip, metaError: (e as Error).message }; }
    throw new Error(`Legacy returned metadata for skipped post ${n}`);
  }
  const props = channel.resolve(n);
  if (process.argv.includes("--fit")) {
    const tag = `post-${String(n).padStart(3, "0")}`;
    props.episode.scenes.forEach((scene, i) => {
      scene.audio = `audio/${id}/${tag}/scene-${i + 1}.wav`;
      const len = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join("public", scene.audio)]).toString().trim());
      const need = Math.round((len + 0.4) * 10) / 10;
      if (need > scene.seconds) scene.seconds = need;
    });
  }
  return { ...schedule, props, meta: channel.meta(n) };
};
const n = Number(process.argv[2]);
process.stdout.write(JSON.stringify(n ? post(n) : { posts: Array.from({ length: 60 }, (_, i) => post(i + 1)) }));

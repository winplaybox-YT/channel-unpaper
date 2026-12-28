import fs from "node:fs";
import path from "node:path";
import { unpaperShortDuration } from "@winplaybox/style-kinetic-explainer";
import { CHANNEL, meta, resolve, skip } from "../src/channel";
import { MASTER_VIDEO } from "@winplaybox/video-core/core";
import { fittedSeconds, VOICE } from "../src/voice";
import { dateOfPost, postNumber, slotOfPost, slotTimeISO } from "../src/schedule";
import { qaMeta, qaVideo, type Probe } from "../src/qa";
import { capture, loudness, meanDb, normalize, remotion, renderArgs, run, seconds } from "./media";

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
if ((process.env.PUBLISH_MODE || "dry") !== "dry") throw new Error("Only dry mode is supported");
const dateArg = arg("date");
const nArg = arg("n");
if (!nArg && !dateArg) throw new Error("pass --n N or --date YYYY-MM-DD --slot K");
const n = nArg ? Number(nArg) : postNumber(dateArg!, Number(arg("slot") ?? 0));
if (!Number.isSafeInteger(n) || n < 1) throw new Error("invalid post number");

function main() {
  const date = dateOfPost(n), slot = slotOfPost(n);
  const reason = skip(n);
  if (reason) { console.log(`[dry] #${n} skipped: ${reason}`); return; }
  const tag = `post-${String(n).padStart(3, "0")}`;
  const out = path.resolve("output/unpaper-short");
  fs.mkdirSync(out, { recursive: true });
  const props = resolve(n), metadata = meta(n);
  const audio = `audio/${CHANNEL.id}/${tag}`;
  const lines = props.episode.scenes.map((s, i) => ({ file: `scene-${i + 1}.wav`, text: s.tts }));
  const spec = path.join(out, `${tag}.voice.json`);
  const propsFile = path.join(out, `${tag}.json`);
  const audioDir = path.join("public", audio);
  const voiceSpec = JSON.stringify(lines);
  if (!fs.existsSync(spec) || fs.readFileSync(spec, "utf8") !== voiceSpec) fs.rmSync(audioDir, { recursive: true, force: true });
  fs.writeFileSync(spec, voiceSpec);
  run(process.env.PYTHON || "python3", ["scripts/voice.py", "--spec", spec, "--out", audioDir, "--voice", VOICE.edge, `--rate=${VOICE.rate}`]);
  props.episode.scenes.forEach((scene, i) => {
    const src = `${audio}/${lines[i]!.file}`;
    const file = path.join("public", src);
    if (meanDb(file) < -35) throw new Error(`Silent narration: ${file}`);
    scene.audio = src;
    scene.seconds = fittedSeconds(scene.seconds, seconds(file));
  });
  const issues = qaMeta(metadata);
  if (issues.length) throw new Error(issues.join("; "));
  fs.writeFileSync(propsFile, JSON.stringify(props));
  fs.writeFileSync(path.join(out, `${tag}.meta.json`), JSON.stringify(metadata));
  if (!args.includes("--props-only")) {
    const video = path.join(out, `${tag}.mp4`);
    run(remotion(), renderArgs("src/index.tsx", CHANNEL.composition, video, propsFile));
    normalize(video);
    const probe = JSON.parse(capture("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration", "-of", "json", video])) as Probe;
    const problems = qaVideo(probe, { ...MASTER_VIDEO, seconds: unpaperShortDuration(props) / MASTER_VIDEO.fps });
    if (Math.abs(loudness(video) + 14) > 1) problems.push("expected -14 ±1 LUFS");
    if (problems.length) throw new Error(problems.join("; "));
  }
  console.log(`[dry] #${n} ${slotTimeISO(date, CHANNEL.slots[slot]!)} ${metadata.title}`);
}
main();

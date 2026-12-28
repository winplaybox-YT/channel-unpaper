import fs from "node:fs";
import path from "node:path";
import { CHANNEL, skip } from "../src/channel";
import { ledgerEnabled, ledgerStatus, decide } from "../src/ledger";
import { postNumber, startDate, todayIST } from "../src/schedule";
import { dayResult, mergeDay, streak, SHADOW_DAYS, type DayResult, type PostCheck } from "../src/shadow";
import { capture, run } from "./media";

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; };

async function main() {
  if ((process.env.PUBLISH_MODE || "dry") !== "dry") throw new Error("Only dry mode is supported");
  const today = todayIST();
  const date = arg("date") ?? today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) throw new Error("Shadow date must be today or earlier in IST");
  if (date < startDate()) { console.log(`[shadow] ${date} before ${startDate()}; no streak credit`); return; }
  const legacy = capture("bash", ["scripts/prepare-legacy.sh"]).trim();
  const sha = capture("git", ["-C", legacy, "rev-parse", "HEAD"]).trim();
  const slots = CHANNEL.slots.map((_, slot) => ({ channel: CHANNEL.id, date, slot, n: postNumber(date, slot) }));
  const rows = ledgerEnabled() ? await ledgerStatus(slots.map(({ channel, date, slot }) => ({ channel, date, slot }))) : [];
  if (!ledgerEnabled()) console.log("[shadow] ledger not configured; status reads skipped");
  for (const { n, slot } of slots) {
    const row = rows.find((r) => r.channel === CHANNEL.id && r.date === date && r.slot === slot);
    if (ledgerEnabled()) console.log(`[shadow] ledger #${n}: ${decide(n, row).reason}`);
  }
  const out = path.resolve("output/shadow");
  fs.mkdirSync(out, { recursive: true });
  const summary = path.join(out, "results.json");
  fs.rmSync(summary, { force: true });
  const valid = slots.filter(({ n }) => !skip(n));
  if (valid.length) {
    process.env.LEGACY_REFERENCE = legacy;
    process.env.GOLDEN_OUT = out;
    try { run(path.resolve("node_modules/.bin/tsx"), ["scripts/golden.ts", ...valid.map(({ n }) => String(n))]); }
    catch (error) { console.error((error as Error).message); }
  }
  const metrics: { n: number; minSsim: number; issues: string[] }[] = fs.existsSync(summary) ? JSON.parse(fs.readFileSync(summary, "utf8")) : [];
  const checks: PostCheck[] = slots.map(({ n, slot }) => {
    const reason = skip(n);
    const metric = metrics.find((item) => item.n === n);
    const differs = reason ? [`skipped: ${reason}`] : metric?.issues ?? ["no pinned video comparison"];
    return { n, slot, differs, ssim: metric ? [metric.minSsim] : [], pass: !differs.length };
  });
  const day = dayResult(date, today, sha, checks);
  fs.writeFileSync(path.join(out, "day.json"), JSON.stringify(day, null, 2));
  const historyFile = arg("history");
  const previous: Record<string, DayResult> = historyFile && fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile, "utf8")) : {};
  const history = mergeDay(previous, day);
  if (historyFile) fs.writeFileSync(historyFile, JSON.stringify(history, null, 2));
  const summaryText = [`[shadow] ${date}: streak ${streak(history, date)}/${SHADOW_DAYS}`, ...checks.map(({ n, differs }) => `#${n}: ${differs.join("; ") || "matches"}`)].join("\n");
  console.log(summaryText);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryText}\n`);
  if (!day.pass) process.exitCode = 1;
}
main().catch((e: Error) => { console.error(e.message); process.exitCode = 1; });

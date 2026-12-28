import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { unpaperLookup } from "../channels/unpaper-daily";
import { CHANNEL, meta, resolve, skip } from "../src/channel";
import { dateOfPost, postNumber, slotOfPost, slotTimeISO } from "../src/schedule";
import dated from "./golden/posts-2026-11-23.json";
import future from "./golden/posts-2099-01-01.json";
import versions from "../versions.json";

const start = process.env.START_UNPAPER_SHORT;
const vars = process.env.REPO_VARS;
beforeEach(() => { delete process.env.START_UNPAPER_SHORT; delete process.env.REPO_VARS; });
afterAll(() => {
  if (start === undefined) delete process.env.START_UNPAPER_SHORT;
  else process.env.START_UNPAPER_SHORT = start;
  if (vars === undefined) delete process.env.REPO_VARS;
  else process.env.REPO_VARS = vars;
});

describe.each([["2026-11-23", dated], ["2099-01-01", future]] as const)("%s pinned schedule and metadata", (date, fixture) => {
  test.each(fixture.posts)("#$n", (post) => {
    if (date === "2026-11-23") process.env.START_UNPAPER_SHORT = date;
    const ours = dateOfPost(post.n);
    const slot = slotOfPost(post.n);
    expect(ours).toBe(post.date);
    expect(slot).toBe(post.slot);
    expect(postNumber(ours, slot)).toBe(post.postNumber);
    expect(slotTimeISO(ours, CHANNEL.slots[slot]!)).toBe(post.publishAt);
    expect(skip(post.n)).toBe(post.skip);
    if (post.skip) expect(() => meta(post.n)).toThrow(post.metaError);
    else if ("meta" in post) {
      expect(meta(post.n)).toEqual(post.meta);
      expect(resolve(post.n)).toEqual(post.props);
    }
  });
});

test("invalid episode data and missing assets are skipped", () => {
  process.env.START_UNPAPER_SHORT = "2026-11-23";
  expect(unpaperLookup(2, "public", { "2026-11-23-pm": {} })).toMatchObject({ ok: false, reason: expect.stringContaining("invalid episode") });
  expect(unpaperLookup(2, "output/absent-assets")).toMatchObject({ ok: false, reason: expect.stringContaining("page image(s) missing") });
});

const legacy = path.resolve(process.env.LIVE_REPO_DIR || "../Remotion");
const direct = fs.existsSync(path.join(legacy, "node_modules/.bin/remotion")) ? test : test.skip;
direct("fixtures also match the pinned checkout directly", () => {
  expect(execFileSync("git", ["-C", legacy, "rev-parse", "HEAD"], { encoding: "utf8" }).trim()).toBe(versions["remotion-live"]);
  for (const [start, fixture] of [["2026-11-23", dated], [undefined, future]] as const) {
    const env = { ...process.env };
    if (start) env.START_UNPAPER_SHORT = start;
    else delete env.START_UNPAPER_SHORT;
    const actual = execFileSync(path.resolve("node_modules/.bin/tsx"), [path.resolve("scripts/read-legacy.ts")], {
      cwd: legacy, env, encoding: "utf8",
    });
    expect(JSON.parse(actual)).toEqual(fixture);
  }
});

import { reportPlatform, selectComments, type EngageComment } from "../scripts/unpaper-engage";
const now = Date.UTC(2026, 10, 23, 15);
const comment = (id: string, age: number, override: Partial<EngageComment> = {}): EngageComment =>
  ({ id, text: "Great explanation!", at: now - age * 60_000, author: "viewer", platform: "youtube", postId: "video", topic: "", repliedByUs: false, ...override });

test("screens comments, deduplicates, and prioritizes the oldest eligible comments", () => {
  const comments = [comment("recent", 5), comment("later", 60), comment("first", 100), comment("first", 100),
    comment("replied", 60, { repliedByUs: true }), comment("spam", 60, { text: "https://example.test" }), comment("expired", 8 * 24 * 60)];
  expect(selectComments(comments, now, 1)).toMatchObject({
    toReply: [{ id: "first" }], waiting: 1, alreadyReplied: 1, tooOld: 1, overCap: 1, skipped: [{ reason: "link" }],
  });
});

test("reports aggregates only, with no mutating platform methods", async () => {
  const list = jest.fn().mockResolvedValue([comment("first", 60)]);
  await expect(reportPlatform({ platform: "youtube", list }, now)).resolves.toMatchObject({ scanned: 1, selected: 1, skipped: {} });
  expect(list).toHaveBeenCalledWith(now - 7 * 86_400_000);
  await expect(reportPlatform({ platform: "youtube", list: async () => [] }, now)).resolves.toMatchObject({ scanned: 0, selected: 0 });
  await expect(reportPlatform({ platform: "youtube", list: async () => { throw new Error("read failed"); } }, now)).rejects.toThrow("read failed");
});

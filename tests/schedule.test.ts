import { dateOfPost, dueSlots, postNumber, startDate } from "../src/schedule";
test("slots are 09:00 and 19:00 IST, with no dates before the start", () => {
  const env = process.env;
  try {
    process.env = { ...env, START_UNPAPER_SHORT: "2026-11-23" };
    expect(dueSlots(Date.parse("2026-11-23T03:00:00Z"))).toEqual([{ n: 1, date: "2026-11-23", slot: 0, publishAt: "2026-11-23T03:30:00.000Z" }]);
    expect(dueSlots(Date.parse("2026-11-23T13:00:00Z"))).toEqual([{ n: 2, date: "2026-11-23", slot: 1, publishAt: "2026-11-23T13:30:00.000Z" }]);
    expect(dueSlots(Date.parse("2026-11-22T13:00:00Z"))).toEqual([]);
    expect(() => postNumber("2026-11-23", 2)).toThrow("out of range");
    delete process.env.START_UNPAPER_SHORT;
    process.env.REPO_VARS = '{"START_UNPAPER_SHORT":"2026-11-23"}';
    expect(dateOfPost(3)).toBe("2026-11-24");
    delete process.env.REPO_VARS;
    expect(startDate()).toBe("2026-11-23");
  } finally { process.env = env; }
});

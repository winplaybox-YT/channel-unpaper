import { fittedSeconds } from "../src/voice";
test("fits each scene to speech plus the pinned breathing allowance", () => {
  expect(fittedSeconds(4, 5.23)).toBe(5.6);
  expect(fittedSeconds(7, 5.23)).toBe(7);
  expect(() => fittedSeconds(4, 0)).toThrow("invalid narration");
  expect(() => fittedSeconds(4, NaN)).toThrow("invalid narration");
});

import { expect, test } from "@playwright/test";
import { resolveMark } from "@/features/projects/appearance";

test("name matching recognizes specific topics, word boundaries and both Chinese scripts", () => {
  for (const [name, icon] of [
    ["GENOMICS_notes", "dna"],
    ["Arcade gaming", "gamepad-2"],
    ["VideoStoryBoard+code", "clapperboard"],
    ["Archive data audit", "database"],
    ["語音合成", "audio-lines"],
    ["安全评测", "shield-check"],
    ["论文初稿", "file-text"],
    ["GPU inference", "cpu"],
    ["Chair", "folder"],
    ["ＷＥＢ　design", "palette"],
  ] as const)
    expect(resolveMark({ name }).icon, name).toBe(icon);
  expect(resolveMark({ name: "  No-Match  " })).toEqual(
    resolveMark({ name: "no_match" }),
  );
});

test("manual icon and color are independent of the recommendation", () => {
  const name = "Speech";
  const auto = resolveMark({ name });
  expect(resolveMark({ name, icon: "rocket" })).toEqual({
    ...auto,
    icon: "rocket",
  });
  expect(resolveMark({ name, color: "#123abc" })).toEqual({
    ...auto,
    color: "#123abc",
  });
  expect(resolveMark({ name, icon: "__proto__", color: "url(test)" })).toEqual(
    auto,
  );
});

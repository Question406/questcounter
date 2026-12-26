import { test, expect } from "@playwright/test";
import { parseCapture } from "../src/features/commands/capture";
const now = new Date(2026, 11, 25, 13, 50);
const projects = [
  { id: 3, name: "Study" },
  { id: 4, name: "Study Group" },
];
test("Chinese and English capture keep an editable title and recognize local dates", () => {
  expect(
    parseCapture(
      "明天下午三点跟 Guanyu 确认实验结果 #Study Group",
      projects,
      now,
    ),
  ).toEqual({
    title: "跟 Guanyu 确认实验结果",
    projectId: 4,
    day: "2026-12-26",
    time: "15:00",
    invalid: false,
  });
  expect(parseCapture("明日下午兩點半 檢查結果", projects, now)).toMatchObject({
    title: "檢查結果",
    day: "2026-12-26",
    time: "14:30",
  });
  expect(
    parseCapture("Review [Study] tomorrow at 3:15 pm", projects, now),
  ).toMatchObject({
    title: "Review",
    day: "2026-12-26",
    time: "15:15",
    projectId: 3,
  });
  expect(parseCapture("下周一上午十点开会", projects, now)).toMatchObject({
    day: "2026-12-28",
    time: "10:00",
    title: "开会",
  });
  expect(parseCapture("Check in 20 minutes", projects, now)).toMatchObject({
    title: "Check",
    time: "14:10",
    day: "2026-12-25",
  });
  expect(parseCapture("Review 2027-01-12 09:00", projects, now)).toMatchObject({
    title: "Review",
    time: "09:00",
    day: "2027-01-12",
  });
});
test("unknown text, ambiguous projects and invalid times stay under user control", () => {
  expect(parseCapture("Review v2.5", projects, now)).toMatchObject({
    title: "Review v2.5",
    projectId: 0,
    day: "",
    time: "",
  });
  expect(parseCapture("Review Study Group", projects, now).projectId).toBe(0);
  expect(parseCapture("明天25:80开会", projects, now).invalid).toBe(true);
  expect(parseCapture("Review 2026-02-30", projects, now).invalid).toBe(true);
  expect(parseCapture("Check 09:00", projects, now).day).toBe("2026-12-26");
});

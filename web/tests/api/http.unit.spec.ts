import { test, expect } from "@playwright/test";
import { post, read } from "@/api/http";

const original = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = original;
});

test("a lost creation response retries once with the same receipt and session", async () => {
  const attempts: RequestInit[] = [];
  globalThis.fetch = async (url, init) => {
    expect(url).toBe("/api/call/create_project");
    if (!init) throw new Error("Missing request details");
    attempts.push(init);
    if (attempts.length === 1) throw new TypeError("offline");
    return Response.json({ id: 7 });
  };
  const input = { name: "Example", requestId: "stable" };
  expect(await post("create_project", input, { session: "tab" })).toEqual({
    id: 7,
  });
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[0]?.headers).toMatchObject({
    "X-Tracker": "1",
    "X-Undo-Session": "tab",
    "Content-Type": "application/json",
  });
  expect(JSON.parse(String(attempts[0]?.body))).toEqual(input);
});
test("commands without receipts, rejected responses and aborted requests never replay", async () => {
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts++;
    throw new TypeError("offline");
  };
  await expect(post("cancel_task", { taskId: 4 })).rejects.toThrow("offline");
  expect(attempts).toBe(1);
  const controller = new AbortController();
  controller.abort();
  await expect(
    post(
      "create_project",
      { requestId: "stable" },
      { signal: controller.signal },
    ),
  ).rejects.toThrow();
  expect(attempts).toBe(2);
  globalThis.fetch = async () => {
    attempts++;
    return Response.json({ error: "conflict" }, { status: 409 });
  };
  await expect(
    post("create_project", { requestId: "stable" }),
  ).rejects.toMatchObject({ status: 409, message: "conflict" });
  expect(attempts).toBe(3);
});
test("invalid JSON retains the HTTP status and uses a safe error code", async () => {
  globalThis.fetch = async () =>
    new Response("<html>Unavailable</html>", { status: 502 });
  await expect(read("snapshot")).rejects.toMatchObject({
    status: 502,
    message: "server",
  });
});

import { test as base, type Page } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export { expect } from "@playwright/test";

const executable = fileURLToPath(new URL("../../../board", import.meta.url));
const server = fileURLToPath(new URL("./server.go", import.meta.url));

function client({ url, dir }: { url: string; dir: string }) {
  function cli(command: "overview" | "get" | "call", ...args: string[]) {
    return execFileSync(executable, [command, ...args], {
      encoding: "utf8",
      env: {
        ...process.env,
        TRACKER_TOKEN: "",
        TRACKER_URL: url,
        TRACKER_DATA: dir,
      },
    });
  }
  function call(op: string, obj: object) {
    return JSON.parse(cli("call", op, JSON.stringify(obj)));
  }
  const open = (page: Page, pid: number) => page.goto(url + "/?project=" + pid);
  return { url, open, cli, call };
}

export const test = base.extend<
  { board: ReturnType<typeof client> },
  { testHost: string }
>({
  testHost: [
    async ({}, use) => {
      const dir = mkdtempSync(join(tmpdir(), "questcounter-host-"));
      try {
        const binary = join(dir, "server");
        execFileSync(process.env.GO || "go", ["build", "-o", binary, server]);
        await use(binary);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    { scope: "worker" },
  ],
  board: async ({ testHost }, use) => {
    const host = spawn(testHost, {
      stdio: ["pipe", "pipe", "inherit"],
      env: { ...process.env, TRACKER_WEBHOOK_HOSTS: "" },
    });
    const closed = once(host, "close");
    const lines = createInterface({ input: host.stdout });
    try {
      const { value, done } = await lines[Symbol.asyncIterator]().next();
      if (done) throw new Error("Test server exited before reporting its URL");
      await use(client(JSON.parse(value)));
    } finally {
      lines.close();
      host.stdin.end();
      const [code, signal] = await closed;
      if (code !== 0)
        throw new Error(`Test server exited with ${signal || code}`);
    }
  },
  // The browser context must close its event streams before the host exits.
  baseURL: async ({ board }, use) => use(board.url),
  page: async ({ page }, use) => {
    page.on("pageerror", (err) => console.error("pageerror", err));
    page.on("console", (msg) => {
      if (msg.type() === "error") console.log("browser", msg.text());
    });
    await use(page);
  },
});

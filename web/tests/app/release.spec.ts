import { readFileSync } from "node:fs";
import { expect, test } from "../support/fixtures";

test("the health API and npm manifests report the same release", ({
  board: { cli },
}) => {
  const manifest = new URL("../../package.json", import.meta.url);
  const lockfile = new URL("../../package-lock.json", import.meta.url);
  const { version } = JSON.parse(readFileSync(manifest, "utf8"));
  const lock = JSON.parse(readFileSync(lockfile, "utf8"));

  expect(version).toEqual(expect.any(String));
  expect(lock.version).toBe(version);
  expect(lock.packages[""].version).toBe(version);
  expect(JSON.parse(cli("get", "/api/health")).version).toBe(version);
});

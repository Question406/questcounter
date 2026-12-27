import { test, expect } from "@playwright/test";
import type { Snapshot } from "@/api/snapshot";
import { createSnapshotLoader } from "@/state/snapshotLoader";

const snapshot: Snapshot = {
  agenda: [],
  projects: [],
  reviews: [],
  followups: [],
  paused: false,
  inbox: [],
  seen: [],
};

function setup() {
  type Call = {
    signal: AbortSignal;
    resolve: (value: Snapshot) => void;
    reject: (reason: unknown) => void;
  };
  const calls: Call[] = [];
  const received: Snapshot[] = [];
  const failures: unknown[] = [];
  const loader = createSnapshotLoader(
    (_, signal) =>
      new Promise((resolve, reject) => calls.push({ signal, resolve, reject })),
    (value) => received.push(value),
    (error) => failures.push(error),
  );
  function request(index: number) {
    const call = calls[index];
    if (!call) throw Error("Missing request " + index);
    return call;
  }
  return { loader, received, failures, request, calls };
}

test("a burst of invalidations shares one trailing read and skips the stale result", async () => {
  const { loader, received, request, calls } = setup();
  const first = loader.refresh("board");
  const last = loader.refresh("board");
  expect(loader.refresh("board")).toBe(last);
  expect(request(0).signal.aborted).toBe(false);
  expect(calls).toHaveLength(1);
  request(0).resolve({ ...snapshot, paused: true });
  await Promise.resolve();
  expect(received).toEqual([]);
  request(1).resolve(snapshot);
  await Promise.all([first, last]);
  expect(received).toEqual([snapshot]);
  expect(calls).toHaveLength(2);
});

test("switching projects or disconnecting ignores late data and errors", async () => {
  const { loader, received, failures, request } = setup();
  const old = loader.refresh("first");
  const next = loader.refresh("second");
  expect(request(0).signal.aborted).toBe(true);
  request(0).resolve(snapshot);
  await old;
  loader.cancel();
  expect(request(1).signal.aborted).toBe(true);
  request(1).reject(new Error("cancelled"));
  await next;
  expect(received).toEqual([]);
  expect(failures).toEqual([]);
  const again = loader.refresh("second");
  request(2).reject("offline");
  await again;
  expect(failures).toEqual(["offline"]);
});

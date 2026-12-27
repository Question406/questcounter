import type { Snapshot } from "@/api/snapshot";

type Request = {
  path: string;
  controller: AbortController;
  dirty: boolean;
  done: Promise<void>;
};

// A write and its SSE notification can both invalidate the same snapshot.
// Let that read finish, then serve all waiters with one fresh read. Changing
// projects or unmounting cancels the previous request instead.
export function createSnapshotLoader(
  read: (path: string, signal: AbortSignal) => Promise<Snapshot>,
  receive: (data: Snapshot) => void,
  fail: (error: unknown) => void,
) {
  let current: Request | undefined;
  function cancel() {
    current?.controller.abort();
    current = undefined;
  }
  async function run(job: Request) {
    const { signal } = job.controller;
    do {
      job.dirty = false;
      try {
        const data = await read(job.path, signal);
        if (!signal.aborted && !job.dirty) receive(data);
      } catch (error) {
        if (!signal.aborted && !job.dirty) fail(error);
      }
    } while (!signal.aborted && job.dirty);
    if (current === job) current = undefined;
  }
  function refresh(path: string) {
    if (current?.path === path) {
      current.dirty = true;
      return current.done;
    }
    cancel();
    const job: Request = {
      path,
      controller: new AbortController(),
      dirty: false,
      done: Promise.resolve(),
    };
    current = job;
    job.done = run(job);
    return job.done;
  }
  return { refresh, cancel };
}

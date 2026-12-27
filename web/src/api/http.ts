import { createsRecord } from "./commands";

/** A response received from the board. Network failures keep their native error. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    code: string,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

type Options = { signal?: AbortSignal; session?: string };

// Only retry a lost response for a creation with a stable receipt ID.
// Decoding or status errors happen after the send and must never trigger a replay.
async function request<T>(
  path: string,
  init: RequestInit,
  retry = false,
): Promise<T> {
  const send = () => fetch("/api/" + path, init);
  const response = await send().catch((error: unknown) => {
    if (retry && !init.signal?.aborted) return send();
    throw error;
  });
  const data: unknown = await response.json().catch((err: unknown) => {
    if (init.signal?.aborted) throw err;
    throw new ApiError(response.status, "server");
  });
  if (!response.ok) {
    const code =
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : "server";
    throw new ApiError(response.status, code);
  }
  return data as T;
}

export function read<T>(path: string, signal?: AbortSignal) {
  return request<T>(path, { signal });
}

export function post<T>(
  name: string,
  input: object,
  { signal, session }: Options = {},
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tracker": "1",
  };
  if (session) headers["X-Undo-Session"] = session;
  return request<T>(
    "call/" + name,
    { method: "POST", headers, body: JSON.stringify(input), signal },
    "requestId" in input &&
      typeof input.requestId === "string" &&
      !!input.requestId &&
      createsRecord(name, input),
  );
}

export function login(token: string) {
  return request<{ ok: true }>("session", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "X-Tracker": "1" },
  });
}

export function uploadAttachment(file: File) {
  const query = new URLSearchParams({ name: file.name || "image.png" });
  return request<{ name: string; image: boolean; url: string }>(
    "attachments?" + query,
    { method: "POST", headers: { "X-Tracker": "1" }, body: file },
  );
}

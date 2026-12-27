import { useRef } from "react";
import type { Command, Params } from "@/api/commands";
import { call } from "./mutations";

export function useCreate() {
  const last = useRef({ body: "", requestId: "" });
  return <K extends Command>(op: K, params: Params<K>) => {
    const body = JSON.stringify([op, params]);
    if (last.current.body !== body)
      last.current = {
        body,
        requestId: Array.from(crypto.getRandomValues(new Uint32Array(4))).join(
          "-",
        ),
      };
    return call(op, { ...params, requestId: last.current.requestId });
  };
}

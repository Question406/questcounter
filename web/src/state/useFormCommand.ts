import { useRef } from "react";

import { createsRecord, type Command, type Params } from "@/api/commands";

import { call } from "./mutations";

// Keep the same receipt for a manual resubmission of an unchanged form.
export function useFormCommand() {
  const last = useRef({ body: "", requestId: "" });
  return <K extends Command>(op: K, params: Params<K>) => {
    if (!createsRecord(op, params)) return call(op, params);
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

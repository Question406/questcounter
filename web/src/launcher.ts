import { create } from "zustand";

export const useLauncher = create<{ capture?: string }>(() => ({}));
export function capture(seed?: string) {
  useLauncher.setState({ capture: seed });
}

import { create } from "zustand";

export const useLauncher = create<{
  capture?: string;
  commands?: boolean;
  reminder?: number;
}>(() => ({}));
export function capture(seed?: string) {
  useLauncher.setState({ capture: seed });
}

export function commands(open: boolean) {
  useLauncher.setState({ commands: open });
}
export function startReminder(id: number) {
  useLauncher.setState({ reminder: id });
}

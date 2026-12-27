export type Prefs = {
  compact: boolean;
  owner: boolean;
  reasonLabel: boolean;
  due: boolean;
  width?: number;
  dark: boolean;
};
export function readLayout(): Prefs {
  const defaults: Prefs = {
    compact: false,
    owner: true,
    reasonLabel: true,
    due: true,
    dark: window.matchMedia("(prefers-color-scheme: dark)").matches,
  };
  try {
    const saved = JSON.parse(localStorage.getItem("layout") || "{}");
    return {
      ...defaults,
      ...saved,
      dark: typeof saved.dark === "boolean" ? saved.dark : defaults.dark,
    };
  } catch {
    return defaults;
  }
}

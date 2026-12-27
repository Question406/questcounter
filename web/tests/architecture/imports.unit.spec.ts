import { expect, test } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { posix as path } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "vite";

const root = fileURLToPath(new URL("../../src", import.meta.url));
const modules = readdirSync(root, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".d.ts"));
const id = (file: string) => file.replace(/\.tsx?$/, "");

// Parse TypeScript and TSX without executing application modules in Node.
function imports(file: string) {
  const source = readFileSync(path.join(root, file), "utf8");
  const { module, errors } = parseSync(file, source);
  if (errors.length) throw new Error(file + " " + errors[0]?.message);
  const names = [
    ...module.staticImports.map((item) => item.moduleRequest.value),
    ...module.staticExports.flatMap((item) =>
      item.entries.map((e) => e.moduleRequest?.value),
    ),
    ...module.dynamicImports.map(({ moduleRequest: { start, end } }) =>
      source.slice(start, end).slice(1, -1),
    ),
  ];
  const deps: string[] = [];
  for (const name of names) {
    if (!name || /\.(css|json)$/.test(name)) continue;
    if (name.startsWith("@/")) deps.push(id(name.slice(2)));
    else if (name.startsWith("."))
      deps.push(id(path.join(path.dirname(file), name)));
  }
  return deps;
}

const graph = new Map(modules.map((file) => [id(file), imports(file)]));

test("source imports keep application and feature dependencies out of reusable layers", () => {
  const allowed: Record<string, string[]> = {
    domain: [],
    lib: [],
    locales: ["lib"],
    api: ["domain", "lib"],
    state: ["api", "domain", "locales", "lib"],
    ui: ["lib", "locales"],
    shared: ["api", "domain", "lib", "locales", "state", "ui"],
  };
  const violations: string[] = [];
  for (const [from, deps] of graph) {
    const layer = from.split("/")[0] ?? "";
    for (const target of deps) {
      const other = target.split("/")[0] ?? "";
      if (layer === other) continue;
      if (
        (allowed[layer] && !allowed[layer].includes(other)) ||
        (layer === "features" && other === "app")
      )
        violations.push(from + " -> " + target);
    }
  }
  expect(violations).toEqual([]);
});

test("the entry point reaches all source modules without circular imports", () => {
  const seen = new Set<string>();
  function visit(file: string, parents: string[]) {
    if (parents.includes(file))
      throw new Error("Circular import " + [...parents, file].join(" -> "));
    if (seen.has(file)) return;
    const deps = graph.get(file);
    if (!deps)
      throw new Error("Unresolved import " + [...parents, file].join(" -> "));
    seen.add(file);
    for (const next of deps) visit(next, [...parents, file]);
  }
  visit("main", []);
  expect(Array.from(graph.keys()).filter((file) => !seen.has(file))).toEqual(
    [],
  );
});

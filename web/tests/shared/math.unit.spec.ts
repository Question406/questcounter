import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

test("Markdown plugins share the KaTeX installation used for the stylesheet", () => {
  const web = createRequire(import.meta.url);
  const remark = createRequire(web.resolve("remark-math"));
  const plugins = [
    web.resolve("rehype-katex"),
    remark.resolve("micromark-extension-math"),
  ];
  for (const plugin of plugins) {
    expect(createRequire(plugin).resolve("katex")).toBe(web.resolve("katex"));
  }
});

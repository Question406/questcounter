import { expect, test } from "../support/fixtures";
import { button } from "../support/controls";
import { shot } from "../support/screenshots";

test.describe("Markdown and attachments", () => {
  test.use({ locale: "en-US", colorScheme: "dark" });
  test("paste a screenshot and save code, math and a downloadable attachment", async ({
    page,
    board: { url, open, call },
  }) => {
    const id = call("create_project", { name: "Retrieval benchmarks" }).id;
    await open(page, id);
    await button(page, "New task").click();
    await page
      .getByLabel("Title", { exact: true })
      .fill("Review the scoring function");
    const description = page.getByLabel("Description", { exact: true });
    const md =
      "### Pairwise comparison\nUse the **validation** split for $s(x)=\\sum_{i=1}^n x_i^2$.\n\n```python\nscores = (vectors ** 2).sum(axis=1)\n```\n";
    await description.fill(md);
    await description.evaluate(async (node) => {
      const canvas = document.createElement("canvas");
      canvas.width = 360;
      canvas.height = 72;
      const g = canvas.getContext("2d")!;
      g.fillStyle = "#24262f";
      g.fillRect(0, 0, 360, 72);
      g.fillStyle = "#e8e8ff";
      g.font = "12px sans-serif";
      g.fillText("Retrieval score", 12, 20);
      for (let n = 0; n < 17; n++) {
        g.fillStyle = n < 9 ? "#8781ea" : "#60b9ae";
        g.fillRect(12 + n * 20, 60 - n * 1.8, 14, 4 + n * 1.8);
      }
      const image = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!)),
      );
      const data = new DataTransfer();
      data.items.add(new File([image], "curve.png", { type: "image/png" }));
      node.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await expect(description).toHaveValue(
      /!\[curve.png\]\(\/api\/attachments\//,
    );
    const picker = page.waitForEvent("filechooser");
    await button(page, "Attach files").click();
    await (
      await picker
    ).setFiles({
      name: "scores.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("score\n0.75\n"),
    });
    await expect(description).toHaveValue(/scores\.csv/);
    await button(page, "Preview Markdown").click();
    await expect(page.locator(".mdPreview .katex")).toHaveCount(1);
    await expect(page.locator(".mdPreview pre code")).toContainText("vectors");
    await expect(page.locator(".mdPreview img")).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(
      await page.evaluate(
        () =>
          Array.from(document.fonts).filter(
            (f) => f.family.startsWith("KaTeX") && f.status === "error",
          ).length,
      ),
    ).toBe(0);
    await shot(page, "markdown");
    await button(page, "Create").click();
    await page.locator(".ticket").click();
    await expect(page.locator(".details .katex")).toHaveCount(1);
    const link = page.getByRole("link", { name: "scores.csv" });
    const response = await page.request.get(
      url + (await link.getAttribute("href")),
    );
    expect(response.headers()["content-disposition"]).toContain("attachment");
    expect(await response.text()).toContain("0.75");
  });

  test("explicit line breaks create separate lines in a Markdown formula", async ({
    page,
    board: { open, call },
  }) => {
    const projectId = call("create_project", { name: "Math layout" }).id;
    call("create_tasks", {
      projectId,
      tasks: [{ title: "Two lines", description: "$a\\newline b$" }],
    });
    await open(page, projectId);
    await page.locator(".ticket").click();
    const formula = page.locator(".details .markdown .katex-html");
    await expect(formula).toBeVisible();
    const top = (symbol: string) =>
      formula
        .getByText(symbol, { exact: true })
        .evaluate((node) => node.getBoundingClientRect().top);
    expect(await top("b")).toBeGreaterThan(await top("a"));
  });

  test("display math renders a fraction with a MathML alternative", async ({
    page,
    board: { open, call },
  }) => {
    const projectId = call("create_project", { name: "Display math" }).id;
    const expression = String.raw`\frac{a}{b} + \sqrt{x}`;
    call("create_tasks", {
      projectId,
      tasks: [
        { title: "Fraction", description: ["$$", expression, "$$"].join("\n") },
      ],
    });
    await open(page, projectId);
    await page.locator(".ticket").click();
    const formula = page.locator(".details .markdown .katex-display");
    await expect(formula.locator(".katex-html")).toBeVisible();
    await expect(formula.locator("math annotation")).toHaveText(expression);
    await expect(formula.locator("math mfrac")).toHaveCount(1);
    await expect(formula.locator("math msqrt")).toHaveCount(1);
  });

  test("raw markup, remote images and unsafe links never execute", async ({
    page,
    board: { open, call },
  }) => {
    const projectId = call("create_project", { name: "Markdown policy" }).id;
    call("create_tasks", {
      projectId,
      tasks: [
        {
          title: "Inspect",
          description:
            '[link](javascript:alert(1)) ![Remote](https://example.com/log) <iframe src="https://example.com"></iframe>' +
            "\n\n$\\href{https://example.com/}{untrusted}$",
        },
      ],
    });
    await open(page, projectId);
    await page.locator(".ticket").click();
    await expect(page.locator(".details .markdown")).toContainText("Remote");
    await expect(page.locator(".details .markdown .katex-html")).toBeVisible();
    await expect(
      page.locator(".details .markdown :is(a,img,iframe)"),
    ).toHaveCount(0);
  });
});

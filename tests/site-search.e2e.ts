import { spawn, type ChildProcess } from "node:child_process";
import { expect, test } from "@playwright/test";
import { freePort } from "../lib/free-port";
import { root } from "../lib/env";

let server: ChildProcess | undefined;
let web = "";

test.beforeAll(async () => {
  const port = await freePort(0);
  web = `http://127.0.0.1:${port}`;
  server = spawn("python3", ["-B", "scripts/serve-preview.py", String(port)], { cwd: root });
  await new Promise((resolve, reject) => {
    server!.stdout?.once("data", resolve);
    server!.once("exit", () => reject(new Error("Build the website first: npm run build")));
  });
});

test.afterAll(() => {
  server?.kill();
});

test("search supports combobox keyboard navigation, click, modifier click, and middle click", async ({
  page,
  context,
}) => {
  await page.goto(web);
  await page.keyboard.press("/");
  const dialog = page.getByRole("dialog", { name: "Search projects and articles" });
  const input = dialog.getByRole("combobox", { name: "Search" });
  await expect(dialog).toBeVisible();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-autocomplete", "list");
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await expect(input).toHaveAttribute("aria-controls", "search-results");

  await input.fill("temperature");
  const options = dialog.getByRole("listbox", { name: "Results" }).getByRole("option");
  await expect(options.first()).toBeVisible();
  const count = await options.count();
  expect(count).toBeGreaterThanOrEqual(2);
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await expect(input).toHaveAttribute("aria-activedescendant", "hit-0");
  await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "false");

  // Options are the links themselves, not links nested inside options.
  expect(await options.first().evaluate((el) => el.tagName)).toBe("A");
  expect(await options.first().locator("a, button").count()).toBe(0);

  await input.press("ArrowDown");
  await expect(input).toHaveAttribute("aria-activedescendant", "hit-1");
  await expect(options.nth(0)).toHaveAttribute("aria-selected", "false");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");

  await input.press("ArrowUp");
  await expect(input).toHaveAttribute("aria-activedescendant", "hit-0");
  await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");

  // Ctrl-click opens a new tab and keeps the dialog open.
  const secondHref = await options.nth(1).getAttribute("href");
  const [ctrlTab] = await Promise.all([
    context.waitForEvent("page"),
    options.nth(1).click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] }),
  ]);
  await ctrlTab.waitForLoadState("load");
  expect(new URL(ctrlTab.url()).pathname + new URL(ctrlTab.url()).hash).toBe(secondHref);
  await ctrlTab.close();
  await expect(dialog).toBeVisible();

  // Middle-click opens a new tab and keeps the dialog open.
  const [middleTab] = await Promise.all([
    context.waitForEvent("page"),
    options.nth(1).click({ button: "middle" }),
  ]);
  await middleTab.waitForLoadState("load");
  expect(new URL(middleTab.url()).pathname + new URL(middleTab.url()).hash).toBe(secondHref);
  await middleTab.close();
  await expect(dialog).toBeVisible();

  // Hovering the second option made it active; move back up, down, and press Enter.
  await input.focus();
  await expect(input).toHaveAttribute("aria-activedescendant", "hit-1");
  await input.press("ArrowUp");
  await expect(input).toHaveAttribute("aria-activedescendant", "hit-0");
  await input.press("ArrowDown");
  await expect(input).toHaveAttribute("aria-activedescendant", "hit-1");
  await input.press("Enter");
  await page.waitForURL((url) => url.pathname + url.hash === secondHref);

  // Ctrl+K opens search again and clicking follows the link in the same tab.
  await page.keyboard.press("Control+k");
  await expect(dialog).toBeVisible();
  await input.fill("encoder");
  const firstHit = dialog.getByRole("option").first();
  const firstHref = await firstHit.getAttribute("href");
  await firstHit.click();
  await page.waitForURL((url) => url.pathname + url.hash === firstHref);
});

test("overflowing code blocks become keyboard-focusable with a label and focus ring", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${web}/reflow-hot-plate`);
  const pre = page.locator(".code-block pre").first();
  await expect(pre).toBeVisible();
  expect(await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(pre).not.toHaveAttribute("tabindex", "0");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pre).toHaveAttribute("tabindex", "0");
  await expect(pre).toHaveAttribute("role", "region");
  await expect(pre).toHaveAttribute("aria-label", "c code");
  await pre.focus();
  await page.keyboard.press("ArrowRight");
  const outline = await pre.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});

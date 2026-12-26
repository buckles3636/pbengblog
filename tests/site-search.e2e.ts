import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { freePort } from "../lib/free-port";
import { root } from "../lib/env";
import { search } from "../apps/web/lib/search";
import type { SearchEntry } from "../apps/web/lib/projects";
import type { Article, Block } from "../shared/content";

let server: ChildProcess | undefined;
let web = "";
const outDir = path.join(root, "apps/web/out");

function loadSearchIndex(): SearchEntry[] {
  return JSON.parse(readFileSync(path.join(outDir, "search-index.json"), "utf8"));
}

function pickSearchQueries(entries: SearchEntry[]) {
  const words = new Set<string>();
  for (const entry of entries) {
    const text = [
      entry.title,
      entry.summary,
      ...entry.tags,
      ...entry.headings.map((h) => h.title),
      entry.text,
    ].join(" ");
    for (const match of text.toLowerCase().matchAll(/[a-z]{4,}/g)) words.add(match[0]);
  }
  let first = "";
  let firstHits: ReturnType<typeof search> = [];
  for (const word of words) {
    const hits = search(entries, word);
    if (hits.length >= 2) {
      first = word;
      firstHits = hits;
      break;
    }
  }
  if (!first) throw new Error("No search word in search-index.json returns at least 2 results");
  const secondTarget = firstHits[1].href;
  let second = "";
  for (const word of words) {
    if (word === first) continue;
    const hits = search(entries, word);
    if (hits.length >= 1 && hits[0].href !== secondTarget) {
      second = word;
      break;
    }
  }
  if (!second) {
    for (const word of words) {
      if (search(entries, word).length >= 1) {
        second = word;
        break;
      }
    }
  }
  if (!second) throw new Error("No search word in search-index.json returns a result");
  return { first, second };
}

function builtHtml(slug: string) {
  for (const candidate of [
    path.join(outDir, `${slug}.html`),
    path.join(outDir, slug, "index.html"),
  ]) {
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  return undefined;
}

function collectCodeLanguages(blocks: Block[]): string[] {
  const languages: string[] = [];
  for (const block of blocks) {
    if (block.type === "codeBlock") {
      languages.push(block.props?.language ? String(block.props.language) : "");
    }
    if (block.children?.length) languages.push(...collectCodeLanguages(block.children));
  }
  return languages;
}

function articleCodeLanguages(slug: string): string[] | undefined {
  const source = process.env.CONTENT_SNAPSHOT || path.join(root, "site/content/articles.json");
  if (!existsSync(source)) return undefined;
  const articles = JSON.parse(readFileSync(source, "utf8")) as Article[];
  const match = articles.find((article) => article.slug === slug);
  return match ? collectCodeLanguages(match.blocks ?? []) : undefined;
}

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
  const { first, second } = pickSearchQueries(loadSearchIndex());
  await page.goto(web);
  await page.keyboard.press("/");
  const dialog = page.getByRole("dialog", { name: "Search projects and articles" });
  const input = dialog.getByRole("combobox", { name: "Search" });
  await expect(dialog).toBeVisible();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-autocomplete", "list");
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await expect(input).toHaveAttribute("aria-controls", "search-results");

  await input.fill(first);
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
  await input.fill(second);
  const firstHit = dialog.getByRole("option").first();
  const firstHref = await firstHit.getAttribute("href");
  await firstHit.click();
  await page.waitForURL((url) => url.pathname + url.hash === firstHref);
});

test("overflowing code blocks become keyboard-focusable with a label and focus ring", async ({
  page,
}) => {
  const candidates = loadSearchIndex()
    .map((entry) => entry.slug)
    .filter((slug) => builtHtml(slug)?.includes('class="code-block"'));

  let chosen: { slug: string; index: number; fitsDesktop: boolean; label: string } | undefined;
  let overflowFallback:
    { slug: string; index: number; fitsDesktop: boolean; label: string } | undefined;

  for (const slug of candidates) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${web}/${slug}`);
    const blocks = page.locator(".code-block");
    const count = await blocks.count();
    const desktopFits: boolean[] = [];
    for (let i = 0; i < count; i++) {
      const pre = blocks.nth(i).locator("pre");
      desktopFits.push(await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const langs = articleCodeLanguages(slug);
    for (let i = 0; i < count; i++) {
      const block = blocks.nth(i);
      const overflowsMobile = await block
        .locator("pre")
        .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      if (!overflowsMobile) continue;
      const langTag = block.locator(".code-lang");
      const rawLang =
        langs?.[i] ?? ((await langTag.count()) ? (await langTag.textContent())?.trim() : "") ?? "";
      const candidate = {
        slug,
        index: i,
        fitsDesktop: desktopFits[i],
        label: rawLang ? `${rawLang} code` : "Code",
      };
      if (desktopFits[i]) {
        chosen = candidate;
        break;
      }
      overflowFallback ??= candidate;
    }
    if (chosen) break;
  }

  const target = chosen ?? overflowFallback;
  test.skip(!target, "No built page has a code block that overflows at 390 px");

  const { slug, index, fitsDesktop, label } = target!;
  if (fitsDesktop) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${web}/${slug}`);
    const desktopPre = page.locator(".code-block pre").nth(index);
    await expect(desktopPre).toBeVisible();
    expect(await desktopPre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(desktopPre).not.toHaveAttribute("tabindex", "0");
    await page.setViewportSize({ width: 390, height: 844 });
  } else {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${web}/${slug}`);
  }

  const pre = page.locator(".code-block pre").nth(index);
  await expect(pre).toHaveAttribute("tabindex", "0");
  await expect(pre).toHaveAttribute("role", "region");
  await expect(pre).toHaveAttribute("aria-label", label);
  await pre.focus();
  await page.keyboard.press("ArrowRight");
  const outline = await pre.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});

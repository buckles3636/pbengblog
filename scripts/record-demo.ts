// Records the README pictures and clips from the built demo into docs/images.
// Usage: npm run build && npm run media [NAME...]     (scripts/test-db.sh starts the editor)
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { db } from "../lib/db";
import { root } from "../lib/env";
import { freePort } from "../lib/free-port";

const editor = process.env.EDITOR_ORIGIN!;
if (!process.env.DATABASE_URL?.endsWith("/publish_test"))
  throw new Error("Run this through `npm run media`: it changes articles.");
const out = path.join(root, "docs/images");
const themes = ["light", "dark"] as const;
type Theme = (typeof themes)[number];
type Box = { x: number; y: number; width: number; height: number };

/** Screenshots with the time each one stays on screen, saved as one animated WebP. */
class Clip {
  private frames: { image: Buffer; delay: number }[] = [];
  private pointer?: [number, number];
  constructor(
    readonly page: Page,
    readonly area: Box,
  ) {}

  /** Shows the page as it is now for `delay` ms. */
  async hold(delay: number) {
    let image = await this.page.screenshot({ clip: this.area });
    if (this.pointer) image = await this.withPointer(image);
    const last = this.frames.at(-1);
    if (last?.image.equals(image)) last.delay += delay;
    else this.frames.push({ image, delay });
  }
  private async withPointer(image: Buffer) {
    const { width = 0 } = await sharp(image).metadata();
    const scale = width / this.area.width;
    const [x, y] = this.pointer!;
    const arrow = `<svg xmlns="http://www.w3.org/2000/svg" width="${22 * scale}" height="${26 * scale}"
      viewBox="0 0 22 26"><path d="M3 2v18l4.6-4.2 3 7 3.6-1.5-3-6.9H17.500z" fill="#1c1d20"
      stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    const left = Math.round((x - this.area.x - 3) * scale);
    const top = Math.round((y - this.area.y - 2) * scale);
    return sharp(image)
      .composite([{ input: Buffer.from(arrow), left, top }])
      .png()
      .toBuffer();
  }
  /** Moves the pointer to the middle of an element and clicks. */
  async click(selector: string | ReturnType<Page["locator"]>, wait = 500) {
    const target = typeof selector === "string" ? this.page.locator(selector) : selector;
    const box = (await target.boundingBox())!;
    const end = [box.x + box.width / 2, box.y + box.height / 2];
    const start = this.pointer ?? [
      this.area.x + this.area.width * 0.6,
      this.area.y + this.area.height * 0.75,
    ];
    for (let i = 1; i <= 9; i++) {
      const t = i / 9;
      const ease = t * t * (3 - 2 * t);
      this.pointer = [0, 1].map((axis) => start[axis] + (end[axis] - start[axis]) * ease) as [
        number,
        number,
      ];
      await this.page.mouse.move(...this.pointer);
      await this.hold(40);
    }
    await this.hold(160);
    await target.click();
    await this.page.waitForTimeout(200);
    await this.hold(wait);
  }
  async type(value: string, delay = 60) {
    for (const key of value) {
      await this.page.keyboard.type(key);
      await this.hold(delay);
    }
  }
  /** `startAtEnd` opens the loop on its result, so it also works as a still. */
  async save(name: string, startAtEnd = false) {
    if (startAtEnd) this.frames.unshift(this.frames.pop()!);
    const file = path.join(out, `${name}.webp`);
    await sharp(
      this.frames.map((frame) => frame.image),
      { join: { animated: true } },
    )
      .webp({ quality: 92, effort: 5, loop: 0, delay: this.frames.map((frame) => frame.delay) })
      .toFile(file);
    const seconds = this.frames.reduce((sum, frame) => sum + frame.delay, 0) / 1000;
    const { byteLength } = await readFile(file);
    console.log(`${name}.webp  ${seconds.toFixed(1)} s  ${Math.round(byteLength / 1024)} KB`);
  }
}

const port = await freePort(0);
const web = `http://127.0.0.1:${port}`;
const server = spawn("python3", ["-B", "scripts/serve-preview.py", String(port)], { cwd: root });
await new Promise((resolve, reject) => {
  server.stdout.once("data", resolve);
  server.once("exit", () => reject(new Error("Build the website first: npm run build")));
});

let browser!: Browser;
let session: Awaited<ReturnType<BrowserContext["storageState"]>> | undefined;
async function open(url: string, width: number, height: number, theme: Theme = "light", scale = 2) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: theme,
    reducedMotion: "reduce",
    storageState: url.startsWith(editor) ? session : undefined,
  });
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  if (url === `${editor}/`) await page.locator(".bn-editor").waitFor();
  await page.waitForTimeout(400);
  return page;
}
async function signIn() {
  const page = await open(`${editor}/login`, 1000, 700);
  await page.getByLabel("Password", { exact: true }).fill(process.env.EDITOR_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.locator(".bn-editor").waitFor();
  session = await page.context().storageState();
  await page.context().close();
}
const publisher = {
  online: () =>
    db().query(
      `INSERT INTO publisher_state VALUES (true, now() + interval '1 hour')
       ON CONFLICT (id) DO UPDATE SET heartbeat_at = excluded.heartbeat_at`,
    ),
  report: (state: string, message: string) =>
    db().query("UPDATE publication_jobs SET state=$1, message=$2", [state, message]),
};
const text = (value: string) => [{ type: "text", text: value, styles: {} }];

/** A new draft for the camera, opened in the editor. */
async function draft(title: string, blocks: object[]) {
  await db().query("DELETE FROM posts WHERE slug='belt-tension'");
  const context = await browser.newContext({ storageState: session });
  const response = await context.request.post(`${editor}/api/posts`, {
    headers: { Origin: editor },
    data: {
      title,
      slug: "belt-tension",
      summary: "A phone and a pluck instead of a gauge.",
      category: "Mechanisms",
      cover: "",
      blocks,
    },
  });
  if (!response.ok()) throw new Error(await response.text());
  await context.close();
}

/** Pastes a demo picture the way a browser does, small enough to fit into the clip. */
async function paste(page: Page, name: string) {
  const file = await sharp(path.join(root, "site/public/media", name))
    .resize(420)
    .toBuffer();
  await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([bytes], "photo.webp", { type: "image/webp" }));
    document
      .querySelector(".bn-editor")!
      .dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }),
      );
  }, file.toString("base64"));
}

const wide = { width: 1000, height: 625 }; // half-width clips, 8:5

const jobs: Record<string, (theme: Theme) => Promise<void>> = {
  async write(theme) {
    await draft("Belt tension from its sound", [
      { id: "h", type: "heading", props: { level: 2 }, content: text("Method") },
      { id: "p", type: "paragraph", content: [] },
    ]);
    const page = await open(`${editor}/`, 1180, 1500, theme, 1.5);
    await page.locator(".bn-editor p").first().click();
    const heading = (await page.locator(".bn-editor h2").first().boundingBox())!;
    const outline = (await page.locator(".outline").boundingBox())!;
    const top = heading.y - 30;
    const height = Math.max(510, Math.ceil(outline.y + outline.height - top + 24));
    const clip = new Clip(page, { x: heading.x - 70, y: top, width: 830, height });
    await clip.hold(500);
    await clip.type("Pluck the belt. Its pitch gives the tension:", 32);
    await page.keyboard.press("Enter");
    await clip.type("/", 100);
    await page.locator(".bn-suggestion-menu").waitFor();
    await page.waitForTimeout(300);
    await clip.hold(800);
    await clip.type("equ", 130);
    await page.waitForTimeout(200);
    await clip.hold(500);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    await clip.type("T = 4 m L^2 f^2", 80);
    await clip.hold(500);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    await clip.hold(500);
    await paste(page, "camera-slider.webp");
    await page.locator('.bn-editor img[src^="/media/"]').waitFor();
    await page.locator(".bn-editor p").first().click();
    await page.waitForTimeout(500);
    await clip.hold(1800);
    await clip.save(`write-${theme}`, true);
    await page.getByRole("button", { name: "Save draft" }).click(); // the publish clip shows it
    await page.getByText("Saved · revision").waitFor();
    await page.context().close();
  },
  async search(theme) {
    const page = await open(web, wide.width, wide.height, theme, 1.2);
    const clip = new Clip(page, { x: 0, y: 0, ...wide });
    await clip.hold(900);
    await page.keyboard.press("Control+k");
    await page.waitForTimeout(400);
    await clip.hold(700);
    await clip.type("temperature", 90);
    await page.waitForTimeout(200);
    await clip.hold(1300);
    await page.keyboard.press("ArrowDown");
    await clip.hold(500);
    await page.keyboard.press("Enter");
    await page.waitForLoadState("load");
    await page.waitForTimeout(500);
    await clip.hold(1600);
    await clip.save(`search-${theme}`);
    await page.context().close();
  },
  async filter(theme) {
    const page = await open(web, wide.width, 1000, theme, 1.2);
    const { y } = (await page.locator("#projects").boundingBox())!;
    const clip = new Clip(page, { x: 0, y, ...wide });
    const button = (name: string) =>
      page.locator("#projects").getByRole("button", { name, exact: true });
    await clip.hold(900);
    await clip.click(button("Mechanisms"), 1200);
    await clip.click(button("Index"), 1300);
    await clip.click(button("All"), 1300);
    await clip.click(button("Gallery"), 800);
    await clip.save(`filter-${theme}`);
    await page.context().close();
  },
  async theme(theme) {
    const page = await open(web, wide.width, 1000, theme, 1.2);
    const clip = new Clip(page, { x: 0, y: 0, ...wide });
    await clip.hold(900);
    await clip.click(".theme-button", 2400);
    await clip.click(".theme-button", 1500);
    await clip.save(`theme-${theme}`);
    await page.context().close();
  },
  async publish(theme) {
    await db().query("DELETE FROM publication_jobs");
    const page = await open(`${editor}/`, wide.width, wide.height, theme, 1.2);
    const clip = new Clip(page, { x: 0, y: 0, ...wide });
    const notice = page.locator(".publication-status");
    const step = async (state: string, message: string, delay: number) => {
      await publisher.report(state, message);
      await notice.getByText(message).waitFor();
      await clip.hold(delay);
    };
    await clip.hold(700);
    await clip.click(page.getByRole("button", { name: "Publish to website" }), 900);
    await step("building", "Building website from the saved publication", 1300);
    await step("deploying", "Deploying website", 1200);
    await step("succeeded", "Published to website", 2000);
    await clip.save(`publish-${theme}`);
    await page.context().close();
  },
  async hero(theme) {
    const shot = async (url: string, width: number, height: number) => {
      const page = await open(url, width, height, theme);
      const image = (await page.screenshot()).toString("base64");
      await page.context().close();
      return `<img width="${width}" src="data:image/png;base64,${image}">`;
    };
    const home = await shot(web, 1280, 800);
    const article = await shot(`${web}/bench-top-torque-sensor`, 390, 760);
    const page = await open("about:blank", 1360, 900, theme, 1.5);
    await page.setContent(`<style>
        body { margin: 0; }
        img { position: absolute; left: 10px; top: 10px; border-radius: 12px;
          box-shadow: 0 0 0 1px #80808060, 0 8px 24px #00000030; }
        img + img { left: auto; right: 14px; top: 208px; width: 350px; border-radius: 28px;
          box-shadow: 0 0 0 1px #80808080, 0 0 0 9px ${theme === "light" ? "#26272b" : "#000"},
            0 16px 40px #00000050; }
      </style>${home}${article}`);
    await page.waitForTimeout(200);
    await sharp(await page.screenshot({ omitBackground: true }))
      .webp({ quality: 88 })
      .toFile(path.join(out, `hero-${theme}.webp`));
    await page.context().close();
  },
  async editor(theme) {
    const page = await open(`${editor}/`, 1280, 800, theme, 1.5);
    await page.getByRole("button", { name: /Bench-top torque sensor/ }).click();
    await page.locator(".cover-thumbnail img").waitFor();
    await page.locator(".bn-editor").waitFor();
    await page.waitForTimeout(600);
    await sharp(await page.screenshot())
      .webp({ quality: 88 })
      .toFile(path.join(out, `editor-${theme}.webp`));
    await page.context().close();
  },
};

try {
  await mkdir(out, { recursive: true });
  browser = await chromium.launch();
  await publisher.online();
  await signIn();
  const chosen = process.argv.slice(2);
  for (const [name, job] of Object.entries(jobs))
    if (!chosen.length || chosen.includes(name)) for (const theme of themes) await job(theme);
} finally {
  await browser?.close();
  server.kill();
  await db().end();
}

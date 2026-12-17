import { chromium, type Page } from "playwright";
import { lookup } from "node:dns/promises";
import ip from "ipaddr.js";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { analyze, duplicate } from "./quality";
import { interactions } from "./interactions";
import { settle, readSource, inspectViewport } from "./page-source";

export async function check(raw: string) {
  const u = new URL(raw);
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.port ||
    u.username ||
    u.password
  )
    throw Error("Use a public HTTP or HTTPS URL");
  const addresses = await lookup(u.hostname.replace(/[\[\]]/g, ""), {
    all: true,
  });
  if (
    !addresses.length ||
    addresses.some((a) => ip.process(a.address).range() !== "unicast")
  )
    throw Error("Public websites only");
  return u.href;
}

export const reasons = {
  login: "This page requires sign-in. Choose a public product page.",
  restricted: "This site restricts access. Choose another public page.",
  empty: "No usable product text or images were found on this page.",
  covered: "A dialog or overlay is covering the page. Try another public URL.",
  broken: "The main images failed to load. Try again or choose another page.",
  timeout: "The website took too long to load. Try again later.",
  network: "Could not open this website. Check the URL and try again.",
};
export class CaptureError extends Error {
  constructor(readonly code: keyof typeof reasons) {
    super(reasons[code]);
  }
}
type Box = { x: number; y: number; width: number; height: number };
type Asset = {
  id: string;
  kind: string;
  rank: number;
  file: string;
  box: Box;
  anchor: Box;
  interaction?: Box;
  descriptionBox?: Box;
  regions?: { box: Box; control: boolean }[];
  text: string;
  label: string;
  frame: boolean;
  paragraphs: string[];
  actions: string[];
  headlines: string[];
};

export async function collect(page: Page, url: string, dir?: string) {
  await page.waitForSelector("body", { state: "attached", timeout: 5000 });
  await page
    .addStyleTag({ content: "html,body{scroll-behavior:auto!important}" })
    .catch(() => {});
  await page
    .waitForSelector("h1,h2,h3,p,[role=heading]", {
      state: "visible",
      timeout: 3000,
    })
    .catch(() => {});
  await settle(page);
  const info = await readSource(page);
  if (info.reason) throw new CaptureError(info.reason);
  const assets: Asset[] = [],
    slides: { id: string; text: string; y: number; src: string }[] = [];
  const rejected: { y: number; reason: string }[] = [];
  const seen: { pixels: Buffer; frame: boolean }[] = [];
  let palette: Awaited<ReturnType<typeof analyze>> | undefined;
  const target = dir && join(dir, "capture");
  if (target) await mkdir(target, { recursive: true });
  const start = Date.now();
  const nodes = page.locator("main").first();
  const root = (await nodes.count()) ? nodes : page.locator("body");
  const headings = root.locator("h1,h2,h3,[role=heading],p");
  const visited = new Set<number>();
  for (const candidate of info.candidates) {
    if (slides.length >= 4 || visited.size >= 9 || Date.now() - start > 45000)
      break;
    const node = headings.nth(candidate.index);
    const pos = await node
      .evaluate(
        (el) => {
          const r = el.getBoundingClientRect();
          return r.bottom + scrollY < innerHeight * 0.8
            ? 0
            : Math.max(
                0,
                Math.min(
                  document.documentElement.scrollHeight - innerHeight,
                  Math.round(r.top + scrollY - 160),
                ),
              );
        },
        undefined,
        { timeout: 1200 },
      )
      .catch(() => -1);
    if (
      pos < 0 ||
      visited.has(pos) ||
      slides.some((s) => Math.abs(s.y - pos) < 440 || s.text === candidate.text)
    )
      continue;
    visited.add(pos);
    await page.evaluate((y) => scrollTo(0, y), pos);
    await settle(page);
    const view = await inspectViewport(page);
    const y = view.y;
    const anchor = view.anchors.find(
      (a) => a.text === candidate.text && a.index === candidate.index,
    );
    if (view.covered || !anchor) {
      rejected.push({ y, reason: "covered" });
      continue;
    }
    const broken = view.media.filter((m) => m.broken);
    if (broken.length) rejected.push({ y, reason: "broken" });
    if (
      broken.some(
        (m) => m.box.width * m.box.height > view.width * view.height * 0.1,
      )
    )
      continue;
    const buf = await page.screenshot({
      type: "jpeg",
      quality: 93,
      animations: "disabled",
      timeout: 8000,
    });
    const pageBox = (b: Box) => ({ ...b, x: b.x + view.x, y: b.y + y });
    async function save(
      image: Buffer,
      kind: string,
      box: Box,
      label: string,
      frame: boolean,
      mediaIndex?: number,
    ) {
      const stats = await analyze(image);
      if (
        stats.blank ||
        seen.some((s) => s.frame === frame && duplicate(s.pixels, stats.pixels))
      ) {
        rejected.push({ y, reason: stats.blank ? "blank" : "duplicate" });
        return;
      }
      const text = candidate.text;
      const id = createHash("sha256")
        .update(JSON.stringify([url, kind, frame, text, label, mediaIndex]))
        .digest("hex")
        .slice(0, 20);
      if (assets.some((a) => a.id === id)) return;
      seen.push({ pixels: stats.pixels, frame });
      const file = id + ".jpg";
      if (target) await writeFile(join(target, file), image);
      assets.push({
        id,
        kind,
        file,
        box,
        anchor: pageBox(anchor!.box),
        descriptionBox: frame
          ? view.anchors.find(
              (v) =>
                v.paragraph &&
                v.box.width >= 260 &&
                v.box.height >= 60 &&
                v.box.y >= anchor!.box.y &&
                v.box.y - anchor!.box.y < 360,
            )?.box
          : undefined,
        regions: frame ? view.regions : undefined,
        text,
        label,
        frame,
        paragraphs: frame
          ? view.anchors
              .filter(
                (a) =>
                  a.paragraph &&
                  a.text.length >= 8 &&
                  a.text.length <= 300 &&
                  Math.abs(a.box.y - anchor!.box.y) < 400,
              )
              .sort(
                (a, b) =>
                  Math.abs(a.box.y - anchor!.box.y) -
                  Math.abs(b.box.y - anchor!.box.y),
              )
              .slice(0, 4)
              .map((a) => a.text)
          : [],
        actions: frame ? view.actions : [],
        headlines: frame ? view.headlines : [],
        rank: 0,
      });
      if (frame) {
        palette ??= stats;
        slides.push({
          id,
          text,
          y,
          src: "data:image/jpeg;base64," + image.toString("base64"),
        });
      }
    }
    const media = view.media
      .filter((m) => !m.broken)
      .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
    const kind =
      y < 240
        ? "hero"
        : media.some((m) => m.kind === "product")
          ? "product"
          : "feature";
    await save(
      buf,
      kind,
      { x: view.x, y, width: view.width, height: view.height },
      "",
      true,
    );
    for (const m of media.slice(0, 6)) {
      const crop = await sharp(buf)
        .extract({
          left: m.box.x,
          top: m.box.y,
          width: m.box.width,
          height: m.box.height,
        })
        .jpeg({ quality: 93 })
        .toBuffer();
      await save(crop, m.kind, pageBox(m.box), m.label, false, m.index);
    }
  }
  if (!slides.length || !palette)
    throw new CaptureError(
      rejected.some((r) => r.reason === "broken")
        ? "broken"
        : rejected.some((r) => r.reason === "covered")
          ? "covered"
          : "empty",
    );
  for (const kind of ["logo", "hero", "product", "feature"]) {
    assets
      .filter((a) => a.kind === kind)
      .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)
      .forEach((a, i) => (a.rank = i + 1));
  }
  // Static captures are complete before clicks can change page layout.
  for (const state of await interactions(page).catch(() => [])) {
    const { kind, label, image, crop } = state;
    const id = createHash("sha256").update(image).digest("hex").slice(0, 20);
    if (assets.some((a) => a.id === id)) continue;
    const file = id + ".jpg";
    if (target) await writeFile(join(target, file), image);
    const box = { x: 0, y: 0, width: 1440, height: 900 };
    assets.push({
      id,
      file,
      kind,
      box,
      anchor: crop,
      interaction: crop,
      label,
      text: label,
      frame: true,
      paragraphs: [],
      actions: [],
      headlines: [],
      rank: 1,
    });
    slides.push({
      id,
      text: label,
      y: 0,
      src: "data:image/jpeg;base64," + image.toString("base64"),
    });
  }
  const { color, dark } = palette;
  const shots = slides.map(({ id, text, y }) => ({ id, text, y }));
  const manifest = {
    version: 2,
    url,
    domain: info.domain,
    name: info.name,
    desc: info.desc,
    descriptionSource: info.descriptionSource,
    shots,
    assets,
    rejected,
    color,
    dark,
  };
  if (target)
    await writeFile(
      join(target, "manifest.json"),
      JSON.stringify(manifest, null, 2),
    );
  return { ...manifest, slides };
}

export async function capture(url: string, dir?: string) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: "block",
      locale: "en-US",
    });
    await page.route("**/*", async (route) => {
      const req = route.request();
      try {
        if (
          ["media", "websocket"].includes(req.resourceType()) ||
          !["GET", "HEAD"].includes(req.method())
        )
          return await route.abort();
        await check(req.url());
        await route.continue();
      } catch {
        await route.abort().catch(() => {});
      }
    });
    await page.routeWebSocket("**/*", (socket) => socket.close());
    const response = await page.goto(url, {
      waitUntil: "commit",
      timeout: 30000,
    });
    if (!response?.ok())
      throw new CaptureError(
        response?.status() === 401
          ? "login"
          : [403, 429, 451].includes(response?.status() ?? 0)
            ? "restricted"
            : "network",
      );
    await page
      .waitForLoadState("domcontentloaded", { timeout: 15000 })
      .catch(() => {});
    return await collect(page, url, dir);
  } catch (e) {
    if (e instanceof CaptureError) throw e;
    if (e instanceof Error && e.name === "TimeoutError")
      throw new CaptureError("timeout");
    if (e instanceof Error && e.message.includes("net::"))
      throw new CaptureError("network");
    throw e;
  } finally {
    await browser.close();
  }
}
export type Manifest = Omit<Awaited<ReturnType<typeof capture>>, "slides">;

import { chromium } from "playwright";
import { lookup } from "node:dns/promises";
import ip from "ipaddr.js";
import sharp from "sharp";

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

export async function capture(url: string) {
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
          return route.abort();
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
    if (!response?.ok()) throw Error("Website returned " + response?.status());
    await page
      .waitForLoadState("domcontentloaded", { timeout: 15000 })
      .catch(() => {});
    await page.waitForTimeout(2000);
    await page
      .addStyleTag({
        content:
          '[id*="cookie" i],[class*="cookie-banner" i],iframe{display:none!important}html{scroll-behavior:auto!important}',
      })
      .catch(() => {});
    // tsx wraps named functions in serialized Playwright callbacks.
    await page.evaluate("window.__name = fn => fn");
    const info = await page.evaluate(() => {
      const clean = (s: string) => s.replace(/\s+/g, " ").trim();
      const visible = (el: HTMLElement) =>
        el.offsetWidth > 3 &&
        el.offsetHeight > 3 &&
        !!el.innerText.trim() &&
        !el.closest("nav,footer,dialog,[role=navigation]");
      const main = document.querySelector("main") || document.body;
      const items = [
        ...main.querySelectorAll<HTMLElement>("h1,h2,h3,[role=heading],p"),
      ].filter(visible);
      const pick = (q: string) =>
        document.querySelector<HTMLMetaElement>("meta[" + q + "]")?.content ||
        "";
      const domain = location.hostname.replace(/^www\./, "");
      const name =
        pick('property="og:site_name"') ||
        document.title
          .split(/ [|—–-] /)
          .map(clean)
          .find(
            (t) =>
              t
                .toLowerCase()
                .replace(/\W/g, "")
                .includes(domain.split(".")[0].replace(/\W/g, "")) &&
              t.length < 35,
          ) ||
        domain;
      const summary = clean(
        pick('name="description"') || pick('property="og:description"'),
      );
      const lead = items.find(
        (e) =>
          e.tagName === "P" &&
          !e.querySelector("a,button") &&
          e.innerText.length > 36 &&
          e.innerText.length < 190,
      )?.innerText;
      const desc = clean(
        (summary !== document.title && summary.length > 48 ? summary : "") ||
          lead ||
          summary ||
          document.title,
      );
      const shots: { text: string; y: number }[] = [];
      for (const el of items) {
        const text = clean(el.innerText);
        const y = Math.max(
          0,
          Math.min(
            document.documentElement.scrollHeight - innerHeight,
            el.getBoundingClientRect().top + scrollY - 160,
          ),
        );
        if (
          text.length < 3 ||
          text.length > 100 ||
          /\b(sponsors?|sponsorship|newsletter|cookies?|privacy policy)\b|赞助商|隐私政策/i.test(
            text,
          ) ||
          /^\S+\.(jsx?|tsx?|css|html|json|py)$/i.test(text) ||
          (el.tagName === "P" && items.length > 6) ||
          shots.some((s) => Math.abs(s.y - y) < 470 || s.text === text)
        )
          continue;
        shots.push({ text, y });
      }
      if (!shots.length || shots[0].y > 400)
        shots.unshift({ text: clean(document.title) || name, y: 0 });
      shots[0].y = 0;
      if (
        shots[0].text.toLowerCase() === name.toLowerCase() &&
        lead &&
        lead.length <= 95
      )
        shots[0].text = clean(lead);
      if (
        !document.body.innerText.trim() ||
        /just a moment|access denied|captcha/i.test(document.title)
      )
        throw Error("No accessible product content");
      const detail = items.find(
        (e) =>
          e.tagName === "P" &&
          !e.querySelector("a,button") &&
          e.innerText !== lead &&
          e.innerText.length > 30 &&
          e.innerText.length < 122,
      )?.innerText;
      return { domain, name, desc, detail, shots: shots.slice(0, 4) };
    });
    const slides = [];
    for (const shot of info.shots) {
      await page.evaluate((y) => scrollTo(0, y), shot.y);
      await page.waitForTimeout(600);
      const buf = await page.screenshot({
        type: "jpeg",
        quality: 93,
        animations: "disabled",
        timeout: 8000,
      });
      slides.push({
        ...shot,
        src: "data:image/jpeg;base64," + buf.toString("base64"),
      });
    }
    const pixels = await sharp(
      Buffer.from(slides[0].src.split(",")[1], "base64"),
    )
      .resize(64, 40)
      .removeAlpha()
      .raw()
      .toBuffer();
    let best = 0,
      color = [145, 170, 255],
      sum = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      const rgb = [...pixels.subarray(i, i + 3)];
      const score = Math.max(...rgb) - Math.min(...rgb);
      if (score > best) {
        color = rgb;
        best = score;
      }
      sum += rgb[1];
    }
    const dark = sum / 2560 < 125;
    const track = dark
      ? "driving-128bpm"
      : slides.length > 2
        ? "upbeat-120bpm"
        : "chill-96bpm";
    const copy = (info.desc || info.shots[0].text)
      .split(/(?<=[.!?。！？])\s+/)
      .slice(0, 2)
      .join(" ");
    const caption = [
      (copy.toLowerCase().includes(info.name.toLowerCase())
        ? ""
        : info.name + " — ") +
        (copy.length > 260 ? copy.slice(0, 255) + "…" : copy),
      url,
    ].join("\n\n");
    return { ...info, slides, color, track, caption, dark };
  } finally {
    await browser.close();
  }
}
export type Film = Awaited<ReturnType<typeof capture>>;

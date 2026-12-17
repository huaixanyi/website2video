import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
});
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  const target = process.argv[2] || "https://vuejs.org";
  const replay = target.startsWith("#");
  await page.goto("http://127.0.0.1:4173/" + (replay ? target : ""));
  const start = Date.now();
  if (!replay) {
    await page.getByLabel("Website URL").fill(target);
    await page.getByRole("button").click();
  }
  await page.locator("video,[role=alert]").first().waitFor({ timeout: 600000 });
  console.log(
    page.url(),
    (Date.now() - start) / 1000,
    await page.locator("body").innerText(),
  );
  assert.equal(await page.locator("video").count(), 1);
  assert.deepEqual(
    await page
      .locator("a[download]")
      .evaluateAll((links) => links.map((a) => a.download).sort()),
    ["caption.txt", "poster.png", "video.mp4"],
  );
  for (const a of await page.locator("a[download]").all()) {
    const [d] = await Promise.all([page.waitForEvent("download"), a.click()]);
    if (d.suggestedFilename() === "poster.png") {
      const meta = await sharp(await d.path()).metadata();
      assert.deepEqual(
        [meta.width, meta.height, meta.format],
        [1920, 1080, "png"],
      );
    }
    if (d.suggestedFilename() === "caption.txt")
      assert.ok(readFileSync(await d.path(), "utf8").trim());
    assert.deepEqual(
      readFileSync(await d.path()),
      readFileSync(
        "out/" +
          new URL(page.url()).hash.slice(1) +
          "/" +
          d.suggestedFilename(),
      ),
    );
  }
  await page.locator("video").evaluate(async (v) => {
    v.muted = true;
    await v.play();
  });
  await page.waitForFunction(
    () => document.querySelector("video").currentTime > 1,
  );
  assert.deepEqual(
    await page
      .locator("video")
      .evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)]),
    [1920, 1080, 24],
  );
  console.log("Playback and three downloads passed");
} finally {
  await browser.close();
}

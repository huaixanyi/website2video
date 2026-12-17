import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
});
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  await page.goto("http://127.0.0.1:4173/");
  const start = Date.now();
  await page
    .getByLabel("Website URL")
    .fill(process.argv[2] || "https://vuejs.org");
  await page.getByRole("button").click();
  await page.locator("video,[role=alert]").first().waitFor({ timeout: 600000 });
  console.log(
    page.url(),
    (Date.now() - start) / 1000,
    await page.locator("body").innerText(),
  );
  assert.equal(await page.locator("video").count(), 1);
  for (const a of await page.locator("a[download]").all()) {
    const [d] = await Promise.all([page.waitForEvent("download"), a.click()]);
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
  console.log("Playback and three downloads passed");
} finally {
  await browser.close();
}

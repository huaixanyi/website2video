import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: [
    "--autoplay-policy=no-user-gesture-required",
    "--allow-file-access-from-files",
  ],
});
try {
  for (const id of process.argv.slice(2)) {
    const page = await browser.newPage();
    assert.match(id, /^[a-zA-Z0-9_-]+$/);
    await page.goto(pathToFileURL(resolve("out", id, "caption.txt")).href);
    const stats = await page.evaluate(async () => {
      const v = document.createElement("video");
      document.body.replaceChildren(v);
      v.src = "video.mp4";
      v.muted = false;
      const ctx = new AudioContext();
      await ctx.resume();
      const source = ctx.createMediaElementSource(v),
        meter = ctx.createAnalyser();
      source.connect(meter);
      meter.connect(ctx.destination);
      const samples = new Float32Array(meter.fftSize);
      const seconds = Array(24).fill(0);
      const interval = setInterval(() => {
        meter.getFloatTimeDomainData(samples);
        const i = Math.floor(v.currentTime);
        if (i < 24) seconds[i] = Math.max(seconds[i], Math.max(...samples));
      }, 50);
      const done = new Promise((resolve, reject) => {
        v.onended = resolve;
        v.onerror = reject;
        setTimeout(() => reject(Error("Playback stalled")), 40000);
      });
      await v.play();
      await done;
      clearInterval(interval);
      const quality = v.getVideoPlaybackQuality();
      await ctx.close();
      return {
        ended: v.ended,
        time: v.currentTime,
        decoded: quality.totalVideoFrames,
        dropped: quality.droppedVideoFrames,
        audibleSeconds: seconds.filter((n) => n > 0.001).length,
      };
    });
    console.log(id, stats);
    assert.ok(
      stats.ended && stats.time >= 23.99 && stats.audibleSeconds === 24,
    );
    await page.close();
  }
} finally {
  await browser.close();
}

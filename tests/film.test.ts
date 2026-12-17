import { test } from "node:test";
import assert from "node:assert/strict";
import { fitText } from "../packages/renderer/typography";
import { grid, music } from "../packages/director/music";
import { execFileSync } from "node:child_process";
import { validateDelivery, checkMotion } from "../packages/encoder/delivery";
test("freeze detection ignores progress and noise, allows cumulative motion", () => {
  const stride = 96 * 54;
  const frames = Buffer.alloc(240 * stride, 90);
  for (let i = 0; i < 240; i++) {
    frames.fill(i, i * stride + stride - 96, (i + 1) * stride);
    frames.fill(90 + (i % 4), i * stride + 900, i * stride + 2000);
  }
  assert.equal(
    checkMotion(frames.subarray(0, 120 * stride)).longestStaticFrames,
    120,
  );
  assert.throws(() => checkMotion(frames), /Static video/);
  for (let i = 0; i < 240; i++)
    frames.fill(i, i * stride + 1000, i * stride + 1400);
  assert.ok(checkMotion(frames).longestStaticFrames < 30);
});
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

test("typography handles Chinese, long words and conservative minimum sizes", () => {
  for (const width of [0.55, 1, 1.1]) {
    const measure = (s: string, size: number) =>
      Array.from(s).length * size * width;
    for (const s of [
      "InternationalizationWithoutSpaces".repeat(3),
      "简洁，一目了然。这里是界面和工作区。",
      "Studio 👨‍👩‍👧‍👦 helps teams stay organized.",
      "ABC ".repeat(120),
    ]) {
      const plan = fitText(s, 620, 440, 90, 42, measure);
      assert.ok(plan.size >= 42 && plan.lines.length * plan.leading <= 440);
      assert.ok(plan.lines.every((l) => measure(l, plan.size) <= 620));
      if (plan.shortened) assert.ok(plan.lines.at(-1)?.endsWith("…"));
    }
  }
  assert.equal(
    fitText(
      "nationalgeographic.com",
      1608,
      366,
      164,
      48,
      (s, n) => s.length * n * 0.6,
    ).lines.length,
    1,
  );
});
for (const track of Object.keys(music) as (keyof typeof music)[]) {
  test(track + " waveform, pickup and cut rounding", () => {
    const bytes = execFileSync("ffmpeg", [
      "-v",
      "error",
      "-i",
      "assets/music/" + track + ".wav",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-f",
      "s16le",
      "pipe:1",
    ]);
    const pcm = new Int16Array(
      bytes.buffer,
      bytes.byteOffset,
      bytes.length / 2,
    );
    const { downbeat, bpm } = music[track];
    assert.ok(pcm.findIndex((s) => Math.abs(s) > 100) < 16);
    const energy = (i: number) =>
      pcm.slice(i, i + 800).reduce((total, x) => total + x * x, 0);
    for (let i = 1; i * downbeat < 23.99; i++) {
      const n = Math.round(16000 * i * downbeat);
      assert.ok(energy(n) > 4 * energy(n - 800));
    }
    for (let i = 1; (i * 60) / bpm < 24; i++)
      assert.ok(
        Math.abs(grid(track).frame(i) - (30 * i * 60) / bpm) <= 0.50001,
      );
  });
}
test("incomplete or corrupt outputs cannot be released", async () => {
  const dir = mkdtempSync(join(tmpdir(), "delivery-"));
  await assert.rejects(validateDelivery(dir, "ok"));
  writeFileSync(join(dir, "caption.txt"), "wrong");
  await assert.rejects(validateDelivery(dir, "ok"), /caption/);
  writeFileSync(join(dir, "caption.txt"), "ok");
  await sharp({
    create: { width: 1920, height: 1080, channels: 3, background: "black" },
  })
    .png()
    .toFile(join(dir, "poster.png"));
  await assert.rejects(validateDelivery(dir, "ok"), /poster/);
});
